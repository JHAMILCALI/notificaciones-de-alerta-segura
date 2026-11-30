import { z } from 'zod';

export const AUDIT_ACTIONS = [
  'AUTH_LOGIN_SUCCEEDED',
  'AUTH_LOGIN_FAILED',
  'AUTH_LOGOUT',
  'AUTH_SESSION_REJECTED',
  'ISSUER_PROVISIONED',
  /** Alguien solicitó una cuenta de emisor desde el login (queda PENDING hasta que un ADMIN la apruebe). */
  'USER_REGISTERED',
  'ACCESS_DENIED',
  'CSRF_REJECTED',
  'RATE_LIMITED',
  'DRAFT_CREATED',
  'PUBLICATION_DENIED',
  /** Solo semana 1 (publicación 501); se conserva para leer registros antiguos. */
  'PUBLICATION_AUTHORIZED',
  'DRAFT_UPDATED',
  'ALERT_PUBLISHED',
  'PUBLICATION_FAILED',
  'ALERT_CANCELLED',
  'CANCEL_DENIED',
  'CANCEL_FAILED',
  /** Fila génesis de la cadena HMAC (semana 3): la inserta la migración, con mac = 64 ceros. */
  'AUDIT_CHAIN_GENESIS',
  /** Un ADMIN suspendió o reactivó una cuenta (metadata: estado anterior y nuevo). */
  'USER_STATUS_CHANGED',
  /** Alguien con audit:verify recorrió la cadena HMAC desde la web. */
  'AUDIT_VERIFIED',
] as const;
export const AuditActionSchema = z.enum(AUDIT_ACTIONS);
export type AuditAction = z.infer<typeof AuditActionSchema>;

export const AuditOutcomeSchema = z.enum(['SUCCESS', 'DENIED', 'FAILURE']);
export type AuditOutcome = z.infer<typeof AuditOutcomeSchema>;

/** Registro de auditoría append-only. `metadata` nunca contiene contraseñas, tokens ni cookies. */
export const AuditEntrySchema = z.object({
  id: z.uuid(),
  occurredAt: z.iso.datetime(),
  action: AuditActionSchema,
  outcome: AuditOutcomeSchema,
  actorId: z.uuid().nullable(),
  targetType: z.string().nullable(),
  targetId: z.string().nullable(),
  ip: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  /** Posición en la cadena HMAC (semana 3). Los registros anteriores a la fila génesis no tienen cadena (E-5). */
  seq: z.string().regex(/^\d+$/).nullable(),
  /** HMAC-SHA256(AUDIT_HMAC_KEY, prevMac ‖ JCS de la fila) en hex; null en registros sin cadena. */
  mac: z.string().regex(/^[0-9a-f]{64}$/).nullable(),
});
export type AuditEntry = z.infer<typeof AuditEntrySchema>;

export const AuditQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

/** GET /audit → 200 (ADMIN y AUDITOR) */
export const AuditListResponseSchema = z.object({ entries: z.array(AuditEntrySchema) });
export type AuditListResponse = z.infer<typeof AuditListResponseSchema>;

/**
 * GET /audit/verify → 200 (audit:verify). Recalcula la cadena HMAC completa (misma lógica que `pnpm audit:verify`).
 * La API no tiene los checkpoints externos: sin ellos un truncamiento de la cola no se detecta, y `aviso` lo dice.
 */
export const AuditVerifyResponseSchema = z.object({
  ok: z.boolean(),
  at: z.iso.datetime(),
  rows: z.object({ total: z.number().int(), unchained: z.number().int(), chained: z.number().int() }),
  legacy: z.object({ count: z.number().int(), firstSeq: z.string().nullable(), lastSeq: z.string().nullable() }),
  genesisSeq: z.string().nullable(),
  head: z.object({ seq: z.string(), mac: z.string() }).nullable(),
  checkpoints: z.object({ total: z.number().int(), verified: z.number().int() }),
  problems: z.array(z.object({ code: z.string(), seq: z.string().nullable(), message: z.string() })),
  aviso: z.string().nullable(),
});
export type AuditVerifyResponse = z.infer<typeof AuditVerifyResponseSchema>;
