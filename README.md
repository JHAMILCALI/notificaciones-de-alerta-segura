# AlertaSegura

Monorepo con React + Vite para la PWA, NestJS para la API, PostgreSQL con Prisma y un proceso aislado para la firma digital.

## Requisitos

| Herramienta | Versión | Comprobar |
| --- | --- | --- |
| Git | cualquiera reciente | `git --version` |
| Node.js | 24.11 o superior | `node -v` |
| pnpm | 12 (se activa con Corepack, incluido en Node) | `pnpm -v` |
| Docker Desktop | con Docker Compose, **abierto y en marcha** | `docker ps` (no debe dar error) |
| Google Chrome | solo para `pnpm test:browser` (opcional) | — |

## Levantar todo en local desde cero

> **Guía detallada paso a paso:** [`docs/guia-inicio-local.md`](docs/guia-inicio-local.md). Explica qué se levanta primero
> y por qué, cómo comprobar cada paso, la rutina del día a día y qué hacer si algo falla. Abajo, la versión resumida.

Los comandos funcionan igual en PowerShell, Git Bash o una terminal de macOS/Linux, salvo donde se indica.

### 1. Clonar e instalar dependencias

```bash
git clone https://github.com/JHAMILCALI/notificaciones-de-alerta-segura.git alertasegura
cd alertasegura
git switch feat/semana-1          # mientras la semana 1 no esté fusionada en main
corepack enable                   # activa pnpm 12 (solo la primera vez; en Windows puede pedir terminal de administrador)
pnpm install
```

### 2. Crear el archivo `.env`

```bash
cp .env.example .env              # PowerShell: Copy-Item .env.example .env
```

`.env` está ignorado por Git: nunca lo subas. Ábrelo y cambia estos valores:

| Variable | Qué poner |
| --- | --- |
| `POSTGRES_PASSWORD` | Una contraseña cualquiera para la base local. **Repítela** dentro de `DATABASE_MIGRATION_URL` (`postgresql://alertasegura:<contraseña>@localhost:5432/alertasegura`), que es la conexión del propietario para migrar y sembrar. |
| `APP_DB_PASSWORD` | Otra contraseña, de 16 caracteres o más, para el rol `alertasegura_app` con el que corre la API. **Repítela** en `DATABASE_URL` (`postgresql://alertasegura_app:<contraseña>@…`). |
| `CSRF_SECRET` | Un secreto aleatorio. Genéralo con `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. La API no arranca con el valor de ejemplo. |
| `AUDIT_HMAC_KEY` | Otro secreto aleatorio, generado igual, para la cadena HMAC de la auditoría. **La API no arranca sin él.** No lo cambies después: con otra clave, la auditoría anterior dejaría de verificar. |
| `SEED_ADMIN_PASSWORD`, `SEED_AUDITOR_PASSWORD`, `SEED_ISSUER1_PASSWORD`, `SEED_ISSUER2_PASSWORD` | Las contraseñas con las que vas a iniciar sesión, de **al menos 12 caracteres**. Si dejas una vacía, ese usuario no se crea. |
| `TRUST_MANIFEST_FILE` | Ruta **absoluta** de `secrets/manifest.json` (el manifiesto de confianza; ver el paso 4 bis) |

Si el puerto 5432 ya está ocupado (por ejemplo, por un PostgreSQL instalado en Windows), usa otro (p. ej. `5433`)
en `POSTGRES_PORT` **y** en el puerto de `DATABASE_MIGRATION_URL` y `DATABASE_URL`. El resto de variables pueden quedarse
con su valor de ejemplo.

### 3. Compilar los paquetes compartidos

```bash
pnpm build:packages               # shared, database (incluye el cliente Prisma) y verification
```

### 4. Base de datos

```bash
pnpm db:up                        # arranca PostgreSQL 17 en Docker y espera a que esté listo
pnpm db:deploy                    # aplica las migraciones
pnpm db:roles                     # crea el rol alertasegura_app (sin UPDATE/DELETE sobre lo publicado ni la auditoría)
pnpm db:seed                      # crea el administrador, el auditor y los dos emisores con las contraseñas del .env
```

El seed muestra una línea por usuario (`creado`, `ya existe` u `omitido` si falta su contraseña).

### 4 bis. Firmante y manifiesto de confianza

Sin el firmante, publicar responde 503. Sin un manifiesto vigente, las alertas de `/alertas` salen «No comprobable».
La primera vez en un equipo hay que crear las claves del laboratorio (`init-root`, `keygen-signer`, `export-root-public`
e `issue-manifest`); los pasos están en la [guía detallada](docs/guia-inicio-local.md#4-bis-firmante-y-manifiesto-de-confianza-para-publicar-y-verificar).
Después, cada día:

```bash
pnpm trust:renew --hours 24 --out secrets/manifest.json            # el manifiesto de demostración dura 24 h
pnpm --filter @alertasegura/signer build
# PowerShell, en su propia terminal:
#   $env:SIGNER_PRIVATE_KEY_PATH = "$PWD\secrets\signer\private.pem"; node apps\signer\dist\main.js
```

### 5. Arrancar la API y la web

```bash
pnpm dev
```

Arranca a la vez la API en `http://localhost:3000/api/v1` y la web en **`http://localhost:5173`**. Déjalo abierto:
se detiene con `Ctrl+C`. Comprobación rápida: `http://localhost:3000/api/v1/health` debe responder
`{"status":"ok","database":"up"}`.

### Iniciar sesión

1. Abre **`http://localhost:5173/login`** (o pulsa **Ingresar** en la barra superior).
2. Escribe el **correo** y la **contraseña** de uno de los usuarios del seed: las que pusiste en el `.env`.
3. Pulsa **Ingresar**. Llegas a **`/admin`**, que muestra tu nombre, rol, permisos y las secciones a las que puedes entrar.
4. Para salir, pulsa **Salir** en la barra superior.

| Usuario (correo por defecto) | Contraseña | Rol | Qué puede hacer |
| --- | --- | --- | --- |
| `admin@alertasegura.local` | `SEED_ADMIN_PASSWORD` | Administrador | Ver usuarios y la auditoría. **No** publica ni cancela alertas ni da de alta emisores. |
| `auditor@alertasegura.local` | `SEED_AUDITOR_PASSWORD` | Auditor | Solo consultar la auditoría |
| `emisor1@alertasegura.local` | `SEED_ISSUER1_PASSWORD` | Emisor | Crear borradores, publicarlos (firmados) y cancelar **sus** alertas |
| `emisor2@alertasegura.local` | `SEED_ISSUER2_PASSWORD` | Emisor | Igual, sobre **sus** alertas |

Los emisores nuevos los da de alta el laboratorio con `pnpm lab issuer:add --email … --name …` (D-1).

Sin iniciar sesión (ciudadano), **`/alertas`** lista las alertas y las **verifica en tu navegador**. Cada una muestra su
estado: Vigente, Vencida, Cancelada, Manipulada, No confiable o No comprobable. El detalle incluye el panel de evidencia.
También está el laboratorio criptográfico (`/laboratorio/criptografia`).

**Límites de seguridad que verás al probar:**

- Correo o contraseña incorrectos muestran siempre el mismo mensaje, para no revelar qué cuentas existen.
- Tras **5 intentos fallidos** en una misma cuenta, esa cuenta queda bloqueada **15 minutos** (respuesta 429). Desde un
  mismo equipo se admiten 10 intentos de login por minuto.
- La sesión caduca tras **30 minutos sin actividad** o 8 horas en total: vuelve a iniciar sesión.

### Problemas frecuentes

| Síntoma | Solución |
| --- | --- |
| `pnpm db:up` falla con «failed to connect to the docker API» | Abre Docker Desktop y espera a que diga *Engine running* |
| PostgreSQL no arranca: puerto 5432 en uso | Cambia `POSTGRES_PORT` y el puerto de `DATABASE_URL` (paso 2) |
| La API se cierra al arrancar con un error de configuración | Revisa el `.env`: `CSRF_SECRET` sigue con el valor de ejemplo o falta una variable |
| `Cannot find module '@alertasegura/...'` o falta el cliente Prisma | Ejecuta `pnpm build:packages` (paso 3) |
| El login dice que el correo o la contraseña son incorrectos | Usa exactamente la contraseña del `.env`. El seed **no cambia** la contraseña de un usuario que ya existe |
| «Demasiados intentos» | Espera el tiempo indicado (hasta 15 min por cuenta) o reinicia la API |
| `Port 5173 is already in use` | Ya hay otra web de Vite abierta: ciérrala o usa la que está en marcha |

### Apagar

`Ctrl+C` en la terminal de `pnpm dev`, y `pnpm db:down` para parar PostgreSQL (los datos se conservan para la próxima vez).

### Otras variables

- `COOKIE_SECURE=true` es obligatorio detrás de HTTPS: activa `Secure` y el prefijo `__Host-` en las cookies.
- `RATE_*` y `SESSION_*` ajustan los límites y caducidades (valores por defecto en `docs/coordination/api-contract.md`).

## Verificación

```bash
pnpm typecheck              # todo el monorepo
pnpm build
pnpm test                   # unitarias: api (Jest), web y verification (Vitest)
pnpm test:e2e               # API contra PostgreSQL real (crea y borra su propia base)
pnpm --filter @alertasegura/verification vectors   # regenera los vectores P13 con una clave efímera
pnpm test:g1                # aceptación G1 de caja negra contra la API en marcha
pnpm test:browser           # complementaria: recorrido en Google Chrome real (requiere Chrome instalado)
pnpm test:cleanup           # simulación de limpieza de borradores de prueba; `pnpm test:cleanup -- --apply` los borra
pnpm audit:checkpoint       # guarda un punto de control de la auditoría fuera de la BD
pnpm audit:verify           # comprueba la cadena HMAC de la auditoría (exit 0 = íntegra)
```

Aceptación de las semanas 2 y 3 (G2, G3, navegador y proxy): [`tests/security/README.md`](tests/security/README.md).

**Resultados y evidencias:** [semana 1](docs/evidence/semana1-cumplimiento.md) ·
[semana 2](docs/evidence/semana2-cumplimiento.md) · [semana 3](docs/evidence/semana3-cumplimiento.md).

## Proyectos

- `apps/web`: interfaz React, rutas y funciones PWA. Es el único frontend (`apps/frontend` no se usa).
- `apps/api`: API NestJS, autenticación, permisos, alertas y auditoría.
- `apps/signer`: proceso aislado, el único que lee la clave privada. Firma ALERTA, EVENTO y ESTADO por un socket.
- `packages/database`: esquema, migraciones y semilla de Prisma.
- `packages/shared`: contratos de datos compartidos (Zod), en ESM y CommonJS.
- `packages/verification`: canonicalización JCS (RFC 8785) y verificación ECDSA P-256 con Web Crypto.
- `tools/trust-cli`: administración de claves, manifiestos y revocación.

## Módulos de seguridad

| Módulo | Implementación | Estado tras la semana 3 |
| --- | --- | --- |
| M1. Identidad y acceso | `apps/api/src/modules/auth`, `users`, `common/guards` | Argon2id, sesiones, CSRF, RBAC, propiedad, rate limiting y cuota de publicación |
| M2. Ciclo de vida | `apps/api/src/modules/drafts` y `alerts` | Borradores de Bolivia, publicación atómica firmada, cancelación por EVENTO firmado y ESTADO firmado fresco |
| M3. Firma y claves | `apps/signer`, `tools/trust-cli`, `apps/api/src/modules/trust` | Firmante aislado (P15), raíz offline, manifiesto con revocación y rotación; falta medir la ventana (P14, S4) |
| M4. Verificador PWA | `apps/web/src/features/alertas` y `packages/verification` | `/alertas` verifica en el navegador con 6 estados y evidencia; offline seguro con un service worker que solo guarda el shell |
| M5. Auditoría | `apps/api/src/modules/audit`, `packages/database` | Append-only, rol SQL mínimo, cadena HMAC con checkpoint externo y `audit:verify` (P08/P08b) |

La API y la PWA nunca leen la clave privada: solo el firmante, con su propio usuario del sistema. La PWA solo recibe
material público y verifica con Web Crypto contra la raíz anclada en su bundle.

## Documentación

[Arquitectura](docs/architecture/README.md) · [Base de datos](docs/database/README.md) · [Diagramas](docs/diagramas-comportamiento.md) · [Modelo de amenazas](docs/threat-model/README.md) · Contrato API ([S1](docs/coordination/api-contract.md), [S2](docs/coordination/api-contract-semana2.md), [S3](docs/coordination/api-contract-semana3.md)) · Planes ([S2](docs/plan-semana2.md), [S3](docs/plan-semana3.md), [S4](docs/plan-semana4.md)) · [Coordinación](docs/coordination/README.md)
