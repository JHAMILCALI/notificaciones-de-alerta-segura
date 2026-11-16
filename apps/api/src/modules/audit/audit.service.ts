import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Request } from 'express';
import {
  appendToChain,
  AuditOutcome,
  Prisma,
  verifyChain,
  type AuditDbRow,
} from '@alertasegura/database';
import type {
  AuditAction,
  AuditEntry,
  AuditOutcome as AuditOutcomeValue,
  AuditVerifyResponse,
} from '@alertasegura/shared';
import { APP_CONFIG } from '../../config/config.module';
import type { AppConfig } from '../../config/env';
import { PrismaService } from '../../database/prisma.service';
import { clientIp, userAgentOf } from '../../common/http/request-context';

const FORBIDDEN_KEY =
  /pass(word)?|token|cookie|secret|authorization|hash|csrf/i;
const MAX_DEPTH = 4;
const VERIFY_PAGE = 500;

/** Elimina cualquier clave que pueda contener credenciales; el metadata nunca debe llevarlas. */
export function sanitizeMetadata(
  value: unknown,
  depth = 0,
): Prisma.InputJsonValue {
  if (value === null || value === undefined) return {};
  if (typeof value === 'string') return value.slice(0, 500);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (depth >= MAX_DEPTH) return '[truncado]';
  if (Array.isArray(value)) {
    return value
      .slice(0, 50)
      .map((item) => sanitizeMetadata(item, depth + 1) ?? null);
  }
  if (typeof value === 'object') {
    const out: Record<string, Prisma.InputJsonValue> = {};
    for (const [key, inner] of Object.entries(
      value as Record<string, unknown>,
    )) {
      if (FORBIDDEN_KEY.test(key)) continue;
      out[key] = sanitizeMetadata(inner, depth + 1);
    }
    return out;
  }
  // Solo pueden llegar bigint, symbol o function: nunca se serializan objetos arbitrarios.
  return typeof value === 'bigint' ? value.toString() : '[no serializable]';
}

export interface AuditRecord {
  action: AuditAction;
  outcome: AuditOutcomeValue;
  actorId?: string | null;
  targetType?: string | null;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
  /** Petición de origen: de ella se toman IP y user-agent. */
  req?: Request;
  ip?: string | null;
  userAgent?: string | null;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * Registra un evento. Si la escritura falla, el error va al log del proceso y la petición
   * continúa (la auditoría no debe tumbar el servicio), pero nunca se silencia.
   */
  async record(entry: AuditRecord): Promise<void> {
    try {
      await this.prisma.$transaction((tx) => this.append(tx, entry));
    } catch (error) {
      this.logger.error(
        `FALLO DE AUDITORIA action=${entry.action} outcome=${entry.outcome} actor=${entry.actorId ?? '-'}: ` +
          (error instanceof Error ? error.message : 'error desconocido'),
      );
    }
  }

  /**
   * Registra un evento DENTRO de la transacción de la operación que audita (publicar, cancelar). A
   * diferencia de `record`, un fallo no se silencia: propaga el error para que la transacción
   * completa se deshaga, de modo que no exista una publicación sin su registro de auditoría.
   */
  async recordInTransaction(
    tx: Prisma.TransactionClient,
    entry: AuditRecord,
  ): Promise<void> {
    await this.append(tx, entry);
  }

  private async append(
    tx: Prisma.TransactionClient,
    entry: AuditRecord,
  ): Promise<void> {
    await appendToChain(tx, this.config.auditHmacKey, this.toData(entry));
  }

  private toData(entry: AuditRecord): Prisma.AuditLogUncheckedCreateInput {
    return {
      action: entry.action,
      outcome: AuditOutcome[entry.outcome],
      actorId: entry.actorId ?? null,
      targetType: entry.targetType ?? null,
      targetId: entry.targetId ?? null,
      ip: entry.ip ?? (entry.req ? clientIp(entry.req) : null),
      userAgent: entry.userAgent ?? (entry.req ? userAgentOf(entry.req) : null),
      metadata: sanitizeMetadata(entry.metadata ?? {}),
    };
  }

  async list(limit: number): Promise<AuditEntry[]> {
    const rows = await this.prisma.auditLog.findMany({
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    return rows.map((row) => ({
      id: row.id,
      occurredAt: row.occurredAt.toISOString(),
      action: row.action as AuditAction,
      outcome: row.outcome,
      actorId: row.actorId,
      targetType: row.targetType,
      targetId: row.targetId,
      ip: row.ip,
      metadata: (row.metadata ?? {}) as Record<string, unknown>,
      // Las filas anteriores a la cadena (mac nulo) no tienen posición en ella (E-5).
      seq: row.mac ? row.seq.toString() : null,
      mac: row.mac,
    }));
  }

  /** Recorre AuditLog por seq en páginas (keyset), como `pnpm audit:verify`, sin cargar toda la tabla. */
  private async *chainRows(): AsyncGenerator<AuditDbRow> {
    let after = BigInt(-1);
    for (;;) {
      const rows = await this.prisma.auditLog.findMany({
        where: { seq: { gt: after } },
        orderBy: { seq: 'asc' },
        take: VERIFY_PAGE,
      });
      for (const row of rows) {
        yield { ...row, seq: row.seq.toString(), outcome: String(row.outcome) };
      }
      const last = rows[rows.length - 1];
      if (rows.length < VERIFY_PAGE || !last) return;
      after = last.seq;
    }
  }

  // shortcut: recorre toda la cadena dentro de la petición y sin checkpoints (esos viven en un archivo externo
  // a la base); con millones de filas hay que moverlo a un trabajo en segundo plano.
  async verify(): Promise<AuditVerifyResponse> {
    const report = await verifyChain(
      this.chainRows(),
      this.config.auditHmacKey,
    );
    return {
      ...report,
      at: new Date().toISOString(),
      aviso:
        report.checkpoints.total === 0
          ? 'Sin checkpoints externos: esta comprobación no detecta que alguien haya truncado el final de la bitácora. Usa `pnpm audit:checkpoint` y `pnpm audit:verify` desde un equipo de confianza.'
          : null,
    };
  }
}
