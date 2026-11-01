import { createHmac } from 'node:crypto';
import type { Prisma } from './generated/client';

/** Cadena HMAC de la auditoría (S3-13). La comparten la API (que escribe) y el verificador (que recalcula). */
export const AUDIT_GENESIS_ACTION = 'AUDIT_CHAIN_GENESIS';
/** prevMac de la fila génesis y mac de la fila génesis (la migración no tiene la clave). */
export const ZERO_MAC = '0'.repeat(64);
/** Clave del bloqueo asesor que serializa las inserciones en la cadena. */
export const AUDIT_CHAIN_LOCK_KEY = 7_300_013;

export interface ChainRow {
  seq: bigint | string;
  occurredAt: Date;
  action: string;
  outcome: string;
  actorId: string | null;
  targetType: string | null;
  targetId: string | null;
  ip: string | null;
  userAgent: string | null;
  metadata: unknown;
}

/**
 * JCS (RFC 8785) para valores JSON: claves ordenadas por unidades UTF-16, sin espacios, números como ECMAScript.
 * shortcut: copia local del `canonicalize` de @alertasegura/verification, que es ESM puro y no se puede importar
 * desde la API (CommonJS, también bajo Jest); unificar cuando verification publique una versión CJS o dual.
 * Mientras tanto, apps/api/test/s3-13-audit-chain.e2e-spec.ts exige bytes idénticos con el paquete.
 */
export function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) {
      throw new Error('NaN e Infinity no son JSON válido');
    }
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalize(v)}`).join(',')}}`;
}

/** Los campos que entran en el MAC, tal como los dicta el contrato (sin `id`). */
export function chainPayload(row: ChainRow): string {
  return canonicalize({
    seq: row.seq.toString(),
    occurredAt: row.occurredAt.toISOString(),
    action: row.action,
    outcome: row.outcome,
    actorId: row.actorId,
    targetType: row.targetType,
    targetId: row.targetId,
    ip: row.ip,
    userAgent: row.userAgent,
    metadata: row.metadata,
  });
}

/** mac = HMAC-SHA256(clave, prevMac ‖ JCS(fila)), en hexadecimal minúsculo. */
export function computeMac(key: string, prevMac: string, row: ChainRow): string {
  return createHmac('sha256', key).update(prevMac).update(chainPayload(row)).digest('hex');
}

/**
 * Añade un registro a la cadena. Debe llamarse dentro de una transacción: bajo un bloqueo asesor global lee el
 * último eslabón, toma seq = máximo + 1 (sin huecos aunque otra transacción se haya revertido) y firma
 * prevMac ‖ JCS(fila). El bloqueo dura hasta el fin de la transacción, así que dos inserciones nunca bifurcan la
 * cadena. Todo escritor de AuditLog (la API y el comando de laboratorio) pasa por aquí.
 */
export async function appendToChain(
  tx: Pick<Prisma.TransactionClient, '$executeRaw' | 'auditLog'>,
  key: string,
  data: Prisma.AuditLogUncheckedCreateInput,
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${AUDIT_CHAIN_LOCK_KEY})`;
  const [top, link] = await Promise.all([
    tx.auditLog.findFirst({ orderBy: { seq: 'desc' }, select: { seq: true } }),
    tx.auditLog.findFirst({
      where: { mac: { not: null } },
      orderBy: { seq: 'desc' },
      select: { mac: true },
    }),
  ]);
  if (!top || !link?.mac) throw new Error('La cadena de auditoría no tiene fila génesis');
  const seq = top.seq + 1n;
  const occurredAt = new Date();
  const mac = computeMac(key, link.mac, {
    seq,
    occurredAt,
    action: data.action,
    outcome: data.outcome,
    actorId: data.actorId ?? null,
    targetType: data.targetType ?? null,
    targetId: data.targetId ?? null,
    ip: data.ip ?? null,
    userAgent: data.userAgent ?? null,
    metadata: data.metadata,
  });
  await tx.auditLog.create({ data: { ...data, seq, occurredAt, prevMac: link.mac, mac } });
}
