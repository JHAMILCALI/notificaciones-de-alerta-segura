-- AlertaSegura: esquema Oracle para JHAMIL.
-- Origen: prisma/schema.prisma y las cinco migraciones PostgreSQL versionadas.
-- Aplique cada sentencia en orden. Oracle confirma DDL implicitamente.
-- Esta migracion crea estructura, claves, indices y comprobaciones de formato.
-- La inmutabilidad y la comprobacion SHA-256 de BLOB requieren triggers
-- (CREATE TRIGGER y acceso a DBMS_CRYPTO), pendientes de privilegios.

CREATE TABLE "User" (
  "id"           VARCHAR2(36 CHAR) NOT NULL,
  "email"        VARCHAR2(254 CHAR) NOT NULL,
  "displayName"  VARCHAR2(100 CHAR) NOT NULL,
  "passwordHash" VARCHAR2(255 CHAR) NOT NULL,
  "role"         VARCHAR2(16 CHAR) NOT NULL,
  "status"       VARCHAR2(16 CHAR) DEFAULT 'ACTIVE' NOT NULL,
  "createdById"  VARCHAR2(36 CHAR),
  "createdAt"    TIMESTAMP(3) WITH TIME ZONE DEFAULT SYSTIMESTAMP NOT NULL,
  "updatedAt"    TIMESTAMP(3) WITH TIME ZONE NOT NULL,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "User_email_key" UNIQUE ("email"),
  CONSTRAINT "User_role_chk" CHECK ("role" IN ('ADMIN','ISSUER','AUDITOR')),
  CONSTRAINT "User_status_chk" CHECK ("status" IN ('ACTIVE','DISABLED')),
  CONSTRAINT "User_email_normalized_chk" CHECK (
    "email" = LOWER(TRIM("email")) AND LENGTH(TRIM("email")) > 0
  )
);

CREATE TABLE "Session" (
  "id"         VARCHAR2(36 CHAR) NOT NULL,
  "tokenHash"  VARCHAR2(64 CHAR) NOT NULL,
  "userId"     VARCHAR2(36 CHAR) NOT NULL,
  "createdAt"  TIMESTAMP(3) WITH TIME ZONE DEFAULT SYSTIMESTAMP NOT NULL,
  "lastSeenAt" TIMESTAMP(3) WITH TIME ZONE DEFAULT SYSTIMESTAMP NOT NULL,
  "expiresAt"  TIMESTAMP(3) WITH TIME ZONE NOT NULL,
  "revokedAt"  TIMESTAMP(3) WITH TIME ZONE,
  "ip"         VARCHAR2(64 CHAR),
  "userAgent"  VARCHAR2(2000 CHAR),
  CONSTRAINT "Session_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Session_tokenHash_key" UNIQUE ("tokenHash"),
  CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId")
    REFERENCES "User" ("id") ON DELETE CASCADE
);

CREATE TABLE "Draft" (
  "id"            VARCHAR2(36 CHAR) NOT NULL,
  "tipo"          VARCHAR2(32 CHAR) NOT NULL,
  "departamento"  VARCHAR2(16 CHAR) NOT NULL,
  "municipio"     VARCHAR2(120 CHAR),
  "severidad"     VARCHAR2(8 CHAR) NOT NULL,
  "mensaje"       VARCHAR2(1000 CHAR) NOT NULL,
  "vigenciaHoras" NUMBER(10,0) NOT NULL,
  "status"        VARCHAR2(16 CHAR) DEFAULT 'DRAFT' NOT NULL,
  "alertaId"      VARCHAR2(36 CHAR),
  "ownerId"       VARCHAR2(36 CHAR) NOT NULL,
  "createdAt"     TIMESTAMP(3) WITH TIME ZONE DEFAULT SYSTIMESTAMP NOT NULL,
  "updatedAt"     TIMESTAMP(3) WITH TIME ZONE NOT NULL,
  CONSTRAINT "Draft_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Draft_alertaId_key" UNIQUE ("alertaId"),
  CONSTRAINT "Draft_ownerId_fkey" FOREIGN KEY ("ownerId")
    REFERENCES "User" ("id"),
  CONSTRAINT "Draft_tipo_chk" CHECK ("tipo" IN (
    'LLUVIAS_INTENSAS','TORMENTA_ELECTRICA','GRANIZADA','NEVADA','HELADA',
    'OLA_DE_FRIO','OLA_DE_CALOR','VIENTOS_FUERTES','INUNDACION',
    'DESBORDE_DE_RIO','MAZAMORRA','SEQUIA','INCENDIO_FORESTAL',
    'RADIACION_UV_EXTREMA'
  )),
  CONSTRAINT "Draft_departamento_chk" CHECK ("departamento" IN (
    'LA_PAZ','ORURO','POTOSI','COCHABAMBA','CHUQUISACA','TARIJA',
    'SANTA_CRUZ','BENI','PANDO'
  )),
  CONSTRAINT "Draft_severidad_chk" CHECK ("severidad" IN (
    'AMARILLA','NARANJA','ROJA'
  )),
  CONSTRAINT "Draft_status_chk" CHECK ("status" IN ('DRAFT','PUBLISHED')),
  CONSTRAINT "Draft_vigenciaHoras_check" CHECK ("vigenciaHoras" BETWEEN 1 AND 72),
  CONSTRAINT "Draft_mensaje_check" CHECK (LENGTH("mensaje") BETWEEN 10 AND 1000)
);

CREATE TABLE "AuditLog" (
  "id"         VARCHAR2(36 CHAR) NOT NULL,
  "occurredAt" TIMESTAMP(3) WITH TIME ZONE DEFAULT SYSTIMESTAMP NOT NULL,
  "action"     VARCHAR2(255 CHAR) NOT NULL,
  "outcome"    VARCHAR2(8 CHAR) NOT NULL,
  "actorId"    VARCHAR2(36 CHAR),
  "targetType" VARCHAR2(255 CHAR),
  "targetId"   VARCHAR2(255 CHAR),
  "ip"         VARCHAR2(64 CHAR),
  "userAgent"  VARCHAR2(2000 CHAR),
  "metadata"   CLOB NOT NULL,
  "seq"        NUMBER(19,0) NOT NULL,
  "prevMac"    VARCHAR2(64 CHAR),
  "mac"        VARCHAR2(64 CHAR),
  CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AuditLog_seq_key" UNIQUE ("seq"),
  CONSTRAINT "AuditLog_outcome_chk" CHECK ("outcome" IN (
    'SUCCESS','DENIED','FAILURE'
  )),
  CONSTRAINT "AuditLog_metadata_json_chk" CHECK ("metadata" IS JSON),
  CONSTRAINT "AuditLog_chain_chk" CHECK (
    ("mac" IS NULL AND "prevMac" IS NULL)
    OR (
      REGEXP_LIKE("mac", '^[0-9a-f]{64}$')
      AND REGEXP_LIKE("prevMac", '^[0-9a-f]{64}$')
    )
  )
);

CREATE TABLE "AlertaPublicada" (
  "id"              VARCHAR2(36 CHAR) NOT NULL,
  "emisorId"        VARCHAR2(36 CHAR) NOT NULL,
  "draftId"         VARCHAR2(36 CHAR) NOT NULL,
  "payloadCanonico" BLOB NOT NULL,
  "hashPayload"     VARCHAR2(64 CHAR) NOT NULL,
  "firma"           VARCHAR2(86 CHAR) NOT NULL,
  "keyId"           VARCHAR2(43 CHAR) NOT NULL,
  "publishedAt"     TIMESTAMP(3) WITH TIME ZONE DEFAULT SYSTIMESTAMP NOT NULL,
  "tipo"            VARCHAR2(32 CHAR) NOT NULL,
  "departamento"    VARCHAR2(16 CHAR) NOT NULL,
  "municipio"       VARCHAR2(120 CHAR),
  "severidad"       VARCHAR2(8 CHAR) NOT NULL,
  "mensaje"         VARCHAR2(1000 CHAR) NOT NULL,
  "emitidaEn"       TIMESTAMP(3) WITH TIME ZONE NOT NULL,
  "expiraEn"        TIMESTAMP(3) WITH TIME ZONE NOT NULL,
  CONSTRAINT "AlertaPublicada_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AlertaPublicada_draftId_key" UNIQUE ("draftId"),
  CONSTRAINT "AlertaPublicada_hashPayload_key" UNIQUE ("hashPayload"),
  CONSTRAINT "AlertaPublicada_id_hashPayload_key" UNIQUE ("id","hashPayload"),
  CONSTRAINT "AlertaPublicada_emisorId_fkey" FOREIGN KEY ("emisorId")
    REFERENCES "User" ("id"),
  CONSTRAINT "AlertaPublicada_draftId_fkey" FOREIGN KEY ("draftId")
    REFERENCES "Draft" ("id"),
  CONSTRAINT "AlertaPublicada_hashPayload_fmt" CHECK (
    REGEXP_LIKE("hashPayload", '^[0-9a-f]{64}$')
  ),
  CONSTRAINT "AlertaPublicada_firma_chk" CHECK (
    REGEXP_LIKE("firma", '^[A-Za-z0-9_-]{86}$')
  ),
  CONSTRAINT "AlertaPublicada_keyId_chk" CHECK (
    REGEXP_LIKE("keyId", '^[A-Za-z0-9_-]{43}$')
  ),
  CONSTRAINT "AlertaPublicada_mensaje_chk" CHECK (
    LENGTH("mensaje") BETWEEN 1 AND 1000
  ),
  CONSTRAINT "AlertaPublicada_vigencia_chk" CHECK ("expiraEn" > "emitidaEn"),
  CONSTRAINT "AlertaPublicada_tipo_chk" CHECK ("tipo" IN (
    'LLUVIAS_INTENSAS','TORMENTA_ELECTRICA','GRANIZADA','NEVADA','HELADA',
    'OLA_DE_FRIO','OLA_DE_CALOR','VIENTOS_FUERTES','INUNDACION',
    'DESBORDE_DE_RIO','MAZAMORRA','SEQUIA','INCENDIO_FORESTAL',
    'RADIACION_UV_EXTREMA'
  )),
  CONSTRAINT "AlertaPublicada_departamento_chk" CHECK ("departamento" IN (
    'LA_PAZ','ORURO','POTOSI','COCHABAMBA','CHUQUISACA','TARIJA',
    'SANTA_CRUZ','BENI','PANDO'
  )),
  CONSTRAINT "AlertaPublicada_severidad_chk" CHECK ("severidad" IN (
    'AMARILLA','NARANJA','ROJA'
  ))
);

CREATE TABLE "EventoAlerta" (
  "id"              VARCHAR2(36 CHAR) NOT NULL,
  "alertaId"        VARCHAR2(36 CHAR) NOT NULL,
  "payloadCanonico" BLOB NOT NULL,
  "hashEvento"      VARCHAR2(64 CHAR) NOT NULL,
  "hashAlerta"      VARCHAR2(64 CHAR) NOT NULL,
  "firma"           VARCHAR2(86 CHAR) NOT NULL,
  "keyId"           VARCHAR2(43 CHAR) NOT NULL,
  "createdAt"       TIMESTAMP(3) WITH TIME ZONE DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT "EventoAlerta_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventoAlerta_alertaId_key" UNIQUE ("alertaId"),
  CONSTRAINT "EventoAlerta_hashEvento_key" UNIQUE ("hashEvento"),
  CONSTRAINT "EventoAlerta_alertaId_hashAlerta_key" UNIQUE ("alertaId","hashAlerta"),
  CONSTRAINT "EventoAlerta_alertaId_hashAlerta_fkey"
    FOREIGN KEY ("alertaId","hashAlerta")
    REFERENCES "AlertaPublicada" ("id","hashPayload"),
  CONSTRAINT "EventoAlerta_hashEvento_fmt" CHECK (
    REGEXP_LIKE("hashEvento", '^[0-9a-f]{64}$')
  ),
  CONSTRAINT "EventoAlerta_hashAlerta_chk" CHECK (
    REGEXP_LIKE("hashAlerta", '^[0-9a-f]{64}$')
  ),
  CONSTRAINT "EventoAlerta_firma_chk" CHECK (
    REGEXP_LIKE("firma", '^[A-Za-z0-9_-]{86}$')
  ),
  CONSTRAINT "EventoAlerta_keyId_chk" CHECK (
    REGEXP_LIKE("keyId", '^[A-Za-z0-9_-]{43}$')
  )
);

CREATE TABLE "EstadoAlerta" (
  "id"              VARCHAR2(36 CHAR) NOT NULL,
  "alertaId"        VARCHAR2(36 CHAR) NOT NULL,
  "secuencia"       NUMBER(10,0) NOT NULL,
  "payloadCanonico" BLOB NOT NULL,
  "hashPayload"     VARCHAR2(64 CHAR) NOT NULL,
  "firma"           VARCHAR2(86 CHAR) NOT NULL,
  "keyId"           VARCHAR2(43 CHAR) NOT NULL,
  "expiresAt"       TIMESTAMP(3) WITH TIME ZONE NOT NULL,
  "createdAt"       TIMESTAMP(3) WITH TIME ZONE DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT "EstadoAlerta_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EstadoAlerta_alertaId_fkey" FOREIGN KEY ("alertaId")
    REFERENCES "AlertaPublicada" ("id"),
  CONSTRAINT "EstadoAlerta_secuencia_chk" CHECK ("secuencia" >= 0),
  CONSTRAINT "EstadoAlerta_hashPayload_fmt" CHECK (
    REGEXP_LIKE("hashPayload", '^[0-9a-f]{64}$')
  ),
  CONSTRAINT "EstadoAlerta_firma_chk" CHECK (
    REGEXP_LIKE("firma", '^[A-Za-z0-9_-]{86}$')
  ),
  CONSTRAINT "EstadoAlerta_keyId_chk" CHECK (
    REGEXP_LIKE("keyId", '^[A-Za-z0-9_-]{43}$')
  )
);

CREATE TABLE "ClavePublica" (
  "keyId"           VARCHAR2(43 CHAR) NOT NULL,
  "jwk"             CLOB NOT NULL,
  "versionRegistro" NUMBER(10,0) NOT NULL,
  "creadoEn"        TIMESTAMP(3) WITH TIME ZONE DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT "ClavePublica_pkey" PRIMARY KEY ("keyId"),
  CONSTRAINT "ClavePublica_jwk_json_chk" CHECK ("jwk" IS JSON),
  CONSTRAINT "ClavePublica_keyId_chk" CHECK (
    REGEXP_LIKE("keyId", '^[A-Za-z0-9_-]{43}$')
  ),
  CONSTRAINT "ClavePublica_versionRegistro_chk" CHECK ("versionRegistro" >= 1)
);

ALTER TABLE "User" ADD CONSTRAINT "User_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL;

ALTER TABLE "Draft" ADD CONSTRAINT "Draft_alertaId_fkey"
  FOREIGN KEY ("alertaId") REFERENCES "AlertaPublicada" ("id");

CREATE INDEX "User_role_idx" ON "User" ("role");
CREATE INDEX "User_createdById_idx" ON "User" ("createdById");
CREATE INDEX "Session_userId_revokedAt_idx" ON "Session" ("userId","revokedAt");
CREATE INDEX "Session_expiresAt_idx" ON "Session" ("expiresAt");
CREATE INDEX "Draft_ownerId_createdAt_idx" ON "Draft" ("ownerId","createdAt" DESC);
CREATE INDEX "AuditLog_occurredAt_idx" ON "AuditLog" ("occurredAt" DESC);
CREATE INDEX "AuditLog_action_occurredAt_idx" ON "AuditLog" ("action","occurredAt" DESC);
CREATE INDEX "AuditLog_actorId_occurredAt_idx" ON "AuditLog" ("actorId","occurredAt" DESC);
CREATE INDEX "AlertaPublicada_publishedAt_idx" ON "AlertaPublicada" ("publishedAt" DESC);
CREATE INDEX "AlertaPublicada_emisorId_publishedAt_idx"
  ON "AlertaPublicada" ("emisorId","publishedAt" DESC);
CREATE INDEX "EstadoAlerta_alertaId_secuencia_createdAt_idx"
  ON "EstadoAlerta" ("alertaId","secuencia" DESC,"createdAt" DESC);
