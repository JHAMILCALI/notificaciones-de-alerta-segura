-- S3-13 (E-4, E-5): cadena HMAC en la auditoría. seq/prevMac/mac los rellena la API con AUDIT_HMAC_KEY, que
-- nunca está en la base. Los registros anteriores quedan SIN cadena (seq de serie, prevMac y mac nulos).
ALTER TABLE "AuditLog"
  ADD COLUMN "seq" BIGSERIAL NOT NULL,
  ADD COLUMN "prevMac" TEXT,
  ADD COLUMN "mac" TEXT;

CREATE UNIQUE INDEX "AuditLog_seq_key" ON "AuditLog"("seq");

-- Una fila o está encadenada (prevMac y mac en hex de 64) o no lo está (ambos nulos).
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_chain_chk" CHECK (
  ("mac" IS NULL AND "prevMac" IS NULL)
  OR ("mac" ~ '^[0-9a-f]{64}$' AND "prevMac" ~ '^[0-9a-f]{64}$')
);

-- Fila génesis: ancla el inicio de la cadena. Sin la clave no se puede firmar, así que su mac es la constante
-- de ceros; el verificador la reconoce por acción y por prevMac, y valida desde la fila siguiente.
INSERT INTO "AuditLog" ("id", "action", "outcome", "prevMac", "mac", "metadata")
VALUES (gen_random_uuid(), 'AUDIT_CHAIN_GENESIS', 'SUCCESS', repeat('0', 64), repeat('0', 64),
        '{"nota":"inicio de la cadena HMAC de la auditoria"}'::jsonb);
