# Contrato: permisos ampliados de ADMIN y AUDITOR

Rama `feat/roles-admin-auditor` (parte de `feat/semana-4`). Pedido del responsable del proyecto: el administrador y el
auditor tenían muy poco que hacer. Este documento **no sustituye** a [`api-contract-semana2.md`](api-contract-semana2.md)
(decisiones D-1 a D-4); lo complementa. La fuente única de la matriz sigue siendo
`packages/shared/src/constants/roles.ts`.

## Matriz RBAC

| Rol | Permisos |
| --- | --- |
| ADMIN | `users:read`, **`users:manage`**, **`drafts:read-all`**, `audit:read` |
| AUDITOR | **`users:read`**, **`drafts:read-all`**, `audit:read`, **`audit:verify`** |
| ISSUER | `drafts:create`, `drafts:read-own`, **`drafts:read-all`**, `alerts:publish`, `alerts:cancel` |

En negrita, lo nuevo. Ni ADMIN ni AUDITOR obtienen `alerts:publish` ni `alerts:cancel`: se mantiene la separación de
funciones de T1/P02a. El alta de emisores sigue siendo solo el comando local `issuer:add` (D-1).

## Endpoints nuevos

| Endpoint | Permiso | Respuesta |
| --- | --- | --- |
| `PATCH /admin/users/:userId/status` `{ "status": "ACTIVE" \| "DISABLED" }` | `users:manage` | 200 `{ user }`; 400 entrada inválida; 404 usuario inexistente; **409** si `userId` es la propia cuenta |
| `GET /drafts/all` | `drafts:read-all` | 200 `DraftListResponse` con los borradores de todos los emisores, más recientes primero |
| `GET /audit/verify` | `audit:verify` | 200 `AuditVerifyResponse` (informe de la cadena HMAC) |

Reglas:

- **Suspender** (`DISABLED`) bloquea el login y cualquier sesión abierta al instante: `SessionService.resolve` ya rechaza
  a un usuario no activo, así que no se revocan sesiones aparte. Repetir el mismo estado es idempotente y no deja otra fila
  de auditoría.
- Un ADMIN **no puede cambiar su propia cuenta** (409). Como solo un ADMIN activo llega a ese endpoint, siempre queda al
  menos un administrador activo.
- `GET /drafts/all` es **solo lectura**: el detalle `GET /drafts/:id`, publicar y cancelar siguen exigiendo ser el
  propietario (`DraftOwnershipGuard`). Las alertas publicadas ya eran públicas (`/alertas`), no necesitaban permiso nuevo.
- `GET /audit/verify` usa la misma lógica que `pnpm audit:verify` (`verifyChain`).

## Auditoría de estas acciones

Dos acciones nuevas en `AUDIT_ACTIONS`: `USER_STATUS_CHANGED` (metadata `anterior` y `nuevo`) y `AUDIT_VERIFIED`
(metadata `ok`, `filas`, `problemas`). `AUDIT_VERIFIED` se registra **después** de verificar para no mover la cola de la
cadena que se está comprobando.

## Límites que se aceptan (y por qué)

- **La verificación web no usa checkpoints externos.** Los checkpoints viven en un archivo fuera de la base (T7); la API no
  lo tiene. Por eso la respuesta incluye `aviso` cuando `checkpoints.total = 0`: esta comprobación detecta filas alteradas,
  insertadas o con huecos, pero **no un truncamiento de la cola**. Para eso sigue haciendo falta `pnpm audit:checkpoint` y
  `pnpm audit:verify` desde un equipo de confianza.
- `GET /audit/verify` recorre toda la cadena dentro de la petición (`shortcut` en `AuditService.verify`); con millones de
  filas hay que pasarlo a un trabajo en segundo plano.
- `GET /drafts/all` no está paginado (`shortcut` en `DraftsService.listAll`).
- El AUDITOR puede verificar la cadena pero el ADMIN no (decisión del pedido): el administrador puede suspender cuentas y
  leer la auditoría, no certificar su integridad.

## Pruebas

- Unidad: `permissions.guard.spec.ts` recorre cada rol contra cada permiso de `PERMISSIONS` y fija el reparto acordado.
- e2e: `apps/api/test/roles-admin-auditor.e2e-spec.ts` (suspender y reactivar con sesión abierta y login, idempotencia,
  auto-suspensión, 403 por rol, validación, borradores de todos, verificación íntegra y **detección de una fila alterada**).
- Web: `RolesAdminAuditor.test.tsx` (botones por rol, CSRF en el `PATCH`, secciones del panel, resultado de la verificación).

## Impacto en la evidencia de G1–G4

La evidencia aprobada de la semana 4 **no se tocó**: este cambio vive en su propia rama. P02a/P02b/P01 no cambian porque
ADMIN y AUDITOR siguen sin `alerts:publish`; las pruebas de roles de G1 deben repetirse si esta rama se integra.

## Solicitud de cuenta desde el login (autorregistro con aprobación)

Cambia la regla «no existe autorregistro» de la semana 2 sin tocar D-1: **nadie obtiene acceso ni permisos por registrarse**.

| Elemento | Contrato |
| --- | --- |
| `POST /auth/register` (público, CSRF anónimo, límite `login-ip`) | Cuerpo `{ email, displayName, password }` (estricto: un campo extra, como `role`, da 400). Responde **202** `{ received: true }` **siempre**, exista o no el correo, y no abre sesión |
| Cuenta creada | `role = ISSUER` y `status = PENDING` los fija el servidor; `createdById = null`; contraseña con Argon2id |
| `POST /auth/login` con cuenta `PENDING` | Contraseña correcta → **403 `ACCOUNT_PENDING`** (sin sesión ni cookies). Contraseña incorrecta o cuenta inexistente → 401 `INVALID_CREDENTIALS`, como siempre |
| `PATCH /admin/users/:id/status` | Sigue admitiendo solo `ACTIVE` y `DISABLED` (`PENDING` → 400). Aprobar = `ACTIVE`; rechazar = `DISABLED`. Se audita `USER_STATUS_CHANGED` con `anterior: PENDING` |
| Auditoría | `USER_REGISTERED` (`SUCCESS` si se creó; `DENIED` con `reason: email_in_use` si el correo ya existía) |
| Base de datos | `UserStatus` gana `PENDING` (migración `20261124120000_user_status_pending`; Oracle: `packages/database/oracle/migrations/004_user_status_pending.sql`, **pendiente de aplicar**) |

Segunda barrera: aun aprobada, una cuenta de emisor no publica hasta que su clave figure en `emisores_autorizados` del manifiesto firmado por la raíz.
