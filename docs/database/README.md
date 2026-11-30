# Base de datos

PostgreSQL 17 en Docker (`infra/compose.yml`), esquema gestionado con Prisma 7 (`packages/database/prisma/schema.prisma`)
y migraciones SQL versionadas en `packages/database/prisma/migrations`. El cliente se genera en CommonJS dentro de
`packages/database/src/generated` (ignorado en Git) y se conecta mediante `@prisma/adapter-pg`.

## Modelo (semanas 1 a 3)

Diagrama entidad-relación editable en Excalidraw:
[`docs/diagramas/alertasegura-base-de-datos.excalidraw`](../diagramas/alertasegura-base-de-datos.excalidraw)
(ábrelo en https://excalidraw.com arrastrando el archivo o con *Abrir*).

![Modelo de datos de AlertaSegura](../diagramas/alertasegura-base-de-datos.png)

| Tabla | Para qué sirve | Mutabilidad |
| --- | --- | --- |
| `User` | Personal interno: correo único y normalizado, hash Argon2id, rol (ADMIN, ISSUER, AUDITOR) y estado | La app lee, inserta y actualiza |
| `Session` | Sesiones del servidor; solo el SHA-256 del token, con inactividad de 30 min y caducidad de 8 h | La app también borra (purga) |
| `Draft` | Borrador del emisor con los campos de Bolivia: `tipo`, `departamento`, `municipio`, `severidad`, `mensaje`, `vigenciaHoras`, `status` (DRAFT/PUBLISHED) y `alertaId` | La app lee, inserta y actualiza; solo su dueño |
| `AlertaPublicada` | Alerta firmada: `payloadCanonico` (**bytea**, los bytes JCS exactos), `hashPayload`, `firma`, `keyId` y un resumen **no verificado** para listar | **Inmutable** (solo `SELECT, INSERT`) |
| `EventoAlerta` | Cancelación firmada (`tipo_doc = EVENTO`) con `hashAlerta`; **una por alerta** | **Inmutable** |
| `EstadoAlerta` | ESTADO firmado con `secuencia` y caducidad de ≤ 10 min. Cada regeneración es una fila nueva | **Inmutable** |
| `ClavePublica` | Inventario de claves públicas del manifiesto. **No** es una fuente de confianza: la única es el manifiesto firmado | **Inmutable** |
| `AuditLog` | Bitácora de seguridad con cadena HMAC (`seq`, `prevMac`, `mac`) desde la semana 3 | **Append-only** |

```text
User 1 ──< Session                    (CASCADE)
User 1 ──< Draft (ownerId)            (RESTRICT)
User 1 ──< AlertaPublicada (emisorId) (RESTRICT)
User 0..1 ──< User (createdById)      (SET NULL)
Draft 1 ── 0..1 AlertaPublicada       (draftId UNIQUE / alertaId UNIQUE)
AlertaPublicada 1 ── 0..1 EventoAlerta  FK compuesta (alertaId, hashAlerta) → (id, hashPayload)
AlertaPublicada 1 ──< EstadoAlerta
AuditLog                               sin FK a propósito: la evidencia sobrevive a cambios en usuarios
```

**Enums:**

| Enum | Valores |
| --- | --- |
| `Role` | ADMIN, ISSUER, AUDITOR |
| `UserStatus` | ACTIVE, DISABLED |
| `TipoAlerta` | 14 fenómenos de Bolivia, de LLUVIAS_INTENSAS a RADIACION_UV_EXTREMA |
| `Departamento` | Los 9 departamentos de Bolivia |
| `NivelAlerta` | AMARILLA, NARANJA, ROJA |
| `DraftStatus` | DRAFT, PUBLISHED |
| `AuditOutcome` | SUCCESS, DENIED, FAILURE |

## Invariantes de integridad

| Invariante | Dónde se impone |
| --- | --- |
| Correo único y normalizado | `UNIQUE` + `CHECK (email = lower(btrim(email)))` |
| Solo el hash del token de sesión en la BD | `Session.tokenHash UNIQUE`; la API guarda `sha256(token)` |
| Contraseñas con Argon2id | `passwordHash` siempre empieza por `$argon2id$` (comprobado en e2e P01) |
| Borrador válido | `CHECK` de `vigenciaHoras` (1–72) y de la longitud de `mensaje` (10–1000) |
| Lo publicado no se modifica | Triggers `*_inmutable` (fila) y `*_no_truncate` (sentencia) en `AlertaPublicada`, `EventoAlerta` y `EstadoAlerta`; además, el rol app no tiene `UPDATE`/`DELETE`/`TRUNCATE` (**P07**) |
| Hashes, firmas y `keyId` bien formados | `CHECK` con expresiones regulares (hex de 64, base64url de 86, base64url de 43) y `hashPayload = sha256(payloadCanonico)` |
| Un evento solo cancela la alerta cuyo hash conoce | FK compuesta `EventoAlerta(alertaId, hashAlerta) → AlertaPublicada(id, hashPayload)` |
| Una cancelación por alerta | `EventoAlerta.alertaId UNIQUE` |
| Auditoría inmutable | Triggers `AuditLog_no_update_delete` y `AuditLog_no_truncate` |
| Auditoría con manipulación detectable | Cadena HMAC (ver abajo), comprobada con `pnpm audit:verify` (**P08/P08b**) |

## Cadena HMAC de la auditoría (semana 3)

- **Fila génesis:** `action = AUDIT_CHAIN_GENESIS`, con `prevMac` y `mac` en 64 ceros. La inserta la migración
  `20261101120000_audit_hmac_chain`. Las filas anteriores quedan **sin cadena** y se informan aparte (decisión E-5).
- **MAC de cada fila nueva:** `mac = HMAC-SHA256(AUDIT_HMAC_KEY, prevMac ‖ JCS({seq, occurredAt, action, outcome, actorId,
  targetType, targetId, ip, userAgent, metadata}))`. La clave vive solo en el `.env` de la API, nunca en la base.
- **Inserciones en orden:** `appendToChain` (`packages/database/src/audit-chain.ts`) las serializa con
  `pg_advisory_xact_lock` y fija `seq = máximo + 1`. Así no hay huecos ni bifurcaciones, aunque una transacción se revierta.
- **`CHECK`:** una fila está encadenada (`prevMac` y `mac` en hex de 64) o no lo está (ambos nulos).
- **`pnpm audit:checkpoint`:** guarda `{seq, mac, at}` **fuera de la BD y del repositorio**, en
  `~/.alertasegura-lab/audit-checkpoints/<base>.jsonl`. Se niega a guardar un checkpoint si la cadena ya está manipulada.
- **`pnpm audit:verify`:** recalcula toda la cadena y la contrasta con los checkpoints. Sale con 0 si está íntegra, 1 si
  hay manipulación (`BAD_MAC`, `GAP`, `BROKEN_LINK`, `TRUNCATED`, `UNCHAINED_ROW`, …) y 2 si no se pudo verificar.
  - **Límite:** sin checkpoint, un truncamiento del final de la cadena no se detecta.

## Roles SQL (semana 2)

| Rol | Uso | Permisos |
| --- | --- | --- |
| `alertasegura` (propietario) | Migraciones, seed y comandos de laboratorio (`DATABASE_MIGRATION_URL`) | Todo |
| `alertasegura_app` | La API en ejecución (`DATABASE_URL`) | `SELECT, INSERT` en `AlertaPublicada`, `EventoAlerta`, `EstadoAlerta`, `ClavePublica` y `AuditLog` (+ `USAGE` en `AuditLog_seq_seq`); `SELECT, INSERT, UPDATE` en `Draft` y `User`; `SELECT, INSERT, UPDATE, DELETE` en `Session`; nada en `_prisma_migrations`; sin `CREATE` en el esquema |

Lo crea y actualiza `pnpm db:roles` (`packages/database/src/roles.ts`, idempotente) con la contraseña `APP_DB_PASSWORD`.
Si aparece una tabla nueva que no figura en `APP_ROLE_POLICY`, el script se detiene. Repítelo después de cada
`pnpm db:deploy`. El rol es del servidor PostgreSQL, así que todas las bases y worktrees deben usar la misma contraseña.

## Índices

| Tabla | Índices | Para qué |
| --- | --- | --- |
| `Session` | `(userId, revokedAt)`, `(expiresAt)` | Resolver y purgar sesiones |
| `Draft` | `(ownerId, createdAt DESC)` | «Mis borradores» |
| `AlertaPublicada` | `(publishedAt DESC)`, `(emisorId, publishedAt DESC)` | Listado público |
| `EstadoAlerta` | `(alertaId, secuencia DESC, createdAt DESC)` | Último ESTADO de una alerta |
| `AuditLog` | `seq UNIQUE`, `(occurredAt DESC)`, `(action, occurredAt DESC)`, `(actorId, occurredAt DESC)` | Consultas de auditoría y recorrido de la cadena |

## Migraciones

| Migración | Semana | Contenido |
| --- | --- | --- |
| `20261019211004_init` | 1 | Tablas iniciales, enums, índices, FKs, CHECK del correo y triggers append-only de `AuditLog` |
| `20261019213000_audit_append_only_error_code` | 1 | El error del trigger no se confunde con una violación de FK en Prisma |
| `20261026120000_draft_campos_bolivia` | 2 | Borrador con los campos de Bolivia (D-4), con migración de los datos existentes |
| `20261026130000_alertas_inmutables` | 2 | `AlertaPublicada`, `EventoAlerta`, `EstadoAlerta`, `ClavePublica`, CHECKs y triggers de inmutabilidad |
| `20261101120000_audit_hmac_chain` | 3 | `seq`, `prevMac` y `mac` en `AuditLog`, CHECK de cadena y fila génesis |

Comandos (desde la raíz): `pnpm db:up`, `pnpm db:deploy` (aplica las migraciones), `pnpm db:roles`, `pnpm db:seed`,
`pnpm db:migrate` (solo desarrollo, crea migraciones nuevas), `pnpm audit:checkpoint` y `pnpm audit:verify`.

## Seed y comandos de laboratorio

- **`pnpm db:seed`:** es idempotente. Crea el ADMIN, el AUDITOR y dos ISSUER con las contraseñas `SEED_*` del `.env` (que
  no se versiona) y borradores ficticios de Bolivia. No modifica usuarios existentes.
- **`pnpm lab issuer:add --email … --name …`:** da de alta un emisor (D-1), con la contraseña por stdin o por
  `LAB_ISSUER_PASSWORD`. Audita `ISSUER_PROVISIONED` encadenado, así que necesita `AUDIT_HMAC_KEY`.
- **`pnpm --filter @alertasegura/database p08:evidence -- --mode p08|p08b`:** genera la evidencia de P08 y P08b sobre una
  base **desechable** que crea y borra él mismo.
