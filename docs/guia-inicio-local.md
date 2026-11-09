# Guía de inicio local — AlertaSegura

Paso a paso para inicializar el proyecto completo en tu equipo, en el orden correcto, comprobando cada pieza
antes de pasar a la siguiente.

## Qué se levanta y en qué orden

Cada pieza depende de la anterior. Si una falla, las siguientes no funcionan:

```text
 1. Docker Desktop          el motor que ejecuta la base de datos
        │
 2. PostgreSQL (contenedor)  la base de datos, dentro de Docker            puerto 5432 (o el de POSTGRES_PORT)
        │
 3. Migraciones + rol app     crean las tablas y el rol alertasegura_app (pnpm db:deploy, pnpm db:roles)
        │
 4. Seed                     crea los usuarios para iniciar sesión
        │
 4 bis. Firmante + manifiesto  firma las alertas; el manifiesto dice qué claves son de confianza
        │
 5. API NestJS               lee y escribe en la base y pide firmas         http://localhost:3000/api/v1
        │
 6. Web React (Vite)         la interfaz; envía todo /api a la API          http://localhost:5173
        │
 7. Navegador                inicias sesión (/admin) o consultas alertas verificadas (/alertas)
```

Antes de todo eso, **solo la primera vez**, hay que preparar el proyecto: dependencias, `.env` y compilación de los
paquetes compartidos (pasos 0.1 a 0.4).

---

## Primera vez (desde cero)

### 0.1. Comprueba las herramientas

| Herramienta | Comando | Debe mostrar |
| --- | --- | --- |
| Git | `git --version` | cualquier versión |
| Node.js | `node -v` | `v24.11` o superior |
| Docker | `docker --version` | cualquier versión con Compose |

### 0.2. Clona e instala

```bash
git clone https://github.com/JHAMILCALI/notificaciones-de-alerta-segura.git alertasegura
cd alertasegura
git switch feat/semana-1        # mientras la semana 1 no esté fusionada en main
corepack enable                 # activa pnpm 12; en Windows puede pedir una terminal de administrador
pnpm install
```

✅ Comprobación: `pnpm -v` muestra `12.x` y `pnpm install` termina con `Done`.

### 0.3. Crea el `.env`

```bash
cp .env.example .env            # PowerShell: Copy-Item .env.example .env
```

Abre `.env` y cambia **solo** esto:

1. `POSTGRES_PASSWORD=` → una contraseña para la base local, por ejemplo `local-pg-2026`.
2. `DATABASE_MIGRATION_URL=` → pon **la misma** contraseña (es la conexión del propietario, para migrar y sembrar):
   `postgresql://alertasegura:local-pg-2026@localhost:5432/alertasegura`
3. `APP_DB_PASSWORD=` → una contraseña **aparte, de 16 caracteres o más**, para el rol `alertasegura_app` con el que corre
   la API. Pégala también en `DATABASE_URL=` (el usuario ya es `alertasegura_app`):
   `postgresql://alertasegura_app:LA-MISMA-CONTRASEÑA@localhost:5432/alertasegura`
   ```bash
   node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
   ```
4. `CSRF_SECRET=` → pega el resultado de:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
5. `AUDIT_HMAC_KEY=` → la clave de la cadena HMAC de la auditoría (semana 3). **La API no arranca sin ella** ni con el
   valor de ejemplo. Genérala igual que `CSRF_SECRET`, pero con **otro** valor, y no la cambies después: con otra clave,
   `pnpm audit:verify` daría por manipuladas todas las filas anteriores.
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
6. `SEED_ADMIN_PASSWORD=`, `SEED_AUDITOR_PASSWORD=`, `SEED_ISSUER1_PASSWORD=`, `SEED_ISSUER2_PASSWORD=` → las contraseñas
   con las que vas a entrar, **de 12 caracteres o más**. Anótalas.

> **¿Tienes PostgreSQL instalado en Windows?** Ocupa el puerto 5432. Usa otro, por ejemplo 5433, en `POSTGRES_PORT=5433`
> **y** en `DATABASE_MIGRATION_URL` y `DATABASE_URL` (`...@localhost:5433/...`). Para comprobar si está libre en PowerShell:
> `Get-NetTCPConnection -LocalPort 5432 -State Listen` (si no muestra nada, está libre).

El `.env` nunca se sube a Git (está en `.gitignore`).

### 0.4. Compila los paquetes compartidos

```bash
pnpm build:packages
```

Compila `shared` (contratos), `database` (genera el cliente Prisma) y `verification` (criptografía). La API y la web
los importan ya compilados, por eso va antes de arrancarlas.

✅ Comprobación: termina sin errores (`Done` en los tres paquetes).

---

### 1. Abre Docker Desktop

Ábrelo desde el menú de inicio y espera a que indique **Engine running**.

✅ Comprobación: `docker ps` muestra una tabla (aunque esté vacía) y **no** el error `failed to connect to the docker API`.

### 2. Levanta PostgreSQL

```bash
pnpm db:up
```

Crea y arranca el contenedor `infra-postgres-1` y espera a que esté sano.

✅ Comprobación: el comando termina con `Container infra-postgres-1 Healthy`. También con `docker ps`:
debe aparecer `infra-postgres-1` con estado `(healthy)`.

### 3. Aplica las migraciones

```bash
pnpm db:deploy
```

Crea las tablas (`User`, `Session`, `Draft`, `AuditLog` y, desde la semana 2, `AlertaPublicada`, `EventoAlerta`,
`EstadoAlerta` y `ClavePublica`) y los triggers que impiden modificar la auditoría y las alertas firmadas.
Usa el rol propietario (`DATABASE_MIGRATION_URL`).

✅ Comprobación: muestra `migrations found` y `applied` la primera vez (o `No pending migrations to apply` si ya estaban).

### 3 bis. Crea el rol de la API

```bash
pnpm db:roles
```

Crea (o actualiza) el rol `alertasegura_app` con la contraseña `APP_DB_PASSWORD`. Ese rol solo puede **leer e insertar** en
las alertas publicadas, los eventos, los estados, las claves públicas y la auditoría: no puede modificarlas ni borrarlas
(prueba P07). Es idempotente; **repítelo después de cada `pnpm db:deploy`** que añada tablas.

✅ Comprobación: `[roles] alertasegura_app creado` (o `actualizado`) y una línea de permisos por tabla.

> **Un solo rol para todo el servidor PostgreSQL.** `alertasegura_app` pertenece al servidor, no a una base: si trabajas con
> varias bases (por ejemplo, un worktree por agente), usa la **misma** `APP_DB_PASSWORD` en todos los `.env`; si no, el
> último `pnpm db:roles` cambia la contraseña de los demás.

### 4. Crea los usuarios (seed)

```bash
pnpm db:seed
```

✅ Comprobación: una línea por usuario:

```text
[seed] ADMIN: creado (admin@alertasegura.local).
[seed] AUDITOR: creado (auditor@alertasegura.local).
[seed] ISSUER 1: creado (emisor1@alertasegura.local).
[seed] ISSUER 2: creado (emisor2@alertasegura.local).
```

Si aparece `omitido`, falta esa contraseña en el `.env` o tiene menos de 12 caracteres: corrígela y repite este paso.
El seed se puede repetir sin riesgo: no duplica ni modifica usuarios existentes.

### 4 bis. Firmante y manifiesto de confianza (para publicar y verificar)

Sin el firmante, publicar y cancelar responden **503**. Sin un manifiesto vigente, todas las alertas de `/alertas` salen
**NO COMPROBABLE**.

**Solo la primera vez en un equipo nuevo:** crea las claves del laboratorio. Ninguna clave privada entra en Git: la raíz
se guarda en `~/.alertasegura-lab/root` y la del firmante en `secrets/`.

```bash
node tools/trust-cli/src/main.ts init-root
node tools/trust-cli/src/main.ts keygen-signer --out secrets/signer
node tools/trust-cli/src/main.ts export-root-public --out apps/web/src/trust/root.public.jwk.json   # ancla TU raíz en la PWA
# ids de los emisores del seed (después del paso 4):
docker exec infra-postgres-1 psql -U alertasegura -d alertasegura -tAc "SELECT string_agg(id::text, ',') FROM \"User\" WHERE role='ISSUER'"
node tools/trust-cli/src/main.ts issue-manifest --version 1 --hours 24 --signer-jwk secrets/signer/public.jwk.json --issuers <ids> --out secrets/manifest.json
```

**Cada día de trabajo (o cada 24 h):** el manifiesto de demostración caduca, así que renuévalo:

```bash
pnpm trust:renew --hours 24 --out secrets/manifest.json
```

**Arranca el firmante** en su propia terminal, con PowerShell. En Git Bash la ruta de la named pipe se corrompe:

```powershell
$env:SIGNER_PRIVATE_KEY_PATH = "$PWD\secrets\signer\private.pem"; node apps\signer\dist\main.js
```

✅ Comprobación: imprime `{"level":"info","event":"listening","key_id":"…"}`. Antes, compílalo una vez con
`pnpm --filter @alertasegura/signer build`.

En el `.env`, pon en `TRUST_MANIFEST_FILE=` la **ruta absoluta** de `secrets/manifest.json` (por ejemplo
`C:\…\alertasegura\secrets\manifest.json`). En Windows, `SIGNER_SOCKET_PATH` es `\\.\pipe\alertasegura-signer`.

### 5 y 6. Arranca la API y la web

**Opción A — un solo comando (recomendada):**

```bash
pnpm dev
```

Recompila los paquetes compartidos y arranca la API y la web a la vez en la misma terminal. Déjala abierta.

**Opción B — cada una en su terminal** (más fácil de leer los registros):

```bash
# Terminal 1: API
pnpm dev:api

# Terminal 2: web (cuando la API ya muestre «API escuchando en el puerto 3000»)
pnpm dev:web
```

✅ Comprobación de la API: abre `http://localhost:3000/api/v1/health`. Debe responder:

```json
{"status":"ok","database":"up"}
```

Si responde `"database":"down"`, PostgreSQL no está en marcha (vuelve al paso 2).

✅ Comprobación de la web: abre `http://localhost:5173`. Debe verse la página de inicio de AlertaSegura.

### 7. Inicia sesión

1. Abre `http://localhost:5173/login` o pulsa **Ingresar** en la barra superior.
2. Escribe el correo y la contraseña de un usuario (la que pusiste en el `.env`):

   | Correo | Contraseña (del `.env`) | Rol | Qué puede hacer |
   | --- | --- | --- | --- |
   | `admin@alertasegura.local` | `SEED_ADMIN_PASSWORD` | Administrador | Ver usuarios y auditoría (no publica) |
   | `auditor@alertasegura.local` | `SEED_AUDITOR_PASSWORD` | Auditor | Ver auditoría |
   | `emisor1@alertasegura.local` | `SEED_ISSUER1_PASSWORD` | Emisor | Crear y ver sus borradores |
   | `emisor2@alertasegura.local` | `SEED_ISSUER2_PASSWORD` | Emisor | Crear y ver sus borradores |

3. Pulsa **Ingresar**. Llegas a `/admin` con tu nombre, rol, permisos y las secciones disponibles.
4. **Si entraste como emisor:** en **Borradores** crea uno (tipo, departamento, nivel, mensaje y vigencia) y pulsa
   **Publicar**. Queda firmado. Para anularlo, pulsa **Cancelar**.
5. Para salir, pulsa **Salir**.

**Sin iniciar sesión:**
- **`/alertas`:** la consulta ciudadana. Cada alerta se **verifica en tu navegador** y muestra su estado (Vigente, Vencida,
  Cancelada, Manipulada, No confiable o No comprobable). El detalle de cada una incluye el panel de evidencia.
- **`/laboratorio/criptografia`:** el laboratorio criptográfico.

El service worker del modo sin conexión solo se activa con la web de producción
(`pnpm --filter @alertasegura/web build` y luego `vite preview`), no con `pnpm dev`.

---

## Día a día (cuando ya está inicializado)

No hay que repetir la instalación. Solo:

1. Abrir **Docker Desktop** y esperar a *Engine running*.
2. `pnpm db:up`
3. `pnpm dev`
4. Abrir `http://localhost:5173`.

Repite pasos de la primera vez solo en estos casos:

| Si… | Ejecuta |
| --- | --- |
| Hiciste `git pull` y cambiaron dependencias (`package.json` o `pnpm-lock.yaml`) | `pnpm install` y `pnpm build:packages` |
| Llegaron migraciones nuevas (`packages/database/prisma/migrations`) | `pnpm db:deploy` y `pnpm db:roles` |
| Necesitas una cuenta de emisor nueva (ya no hay alta por HTTP) | `pnpm --filter @alertasegura/database lab issuer:add --email correo@ejemplo.bo --name "Nombre"` (la contraseña se pide sin mostrarla, o va en `LAB_ISSUER_PASSWORD`) |
| Añadiste una contraseña `SEED_*` que antes faltaba | `pnpm db:seed` |
| Las alertas salen «No comprobable» y el manifiesto caducó (24 h) | `pnpm trust:renew --hours 24 --out secrets/manifest.json` |
| Quieres comprobar que nadie manipuló la auditoría | `pnpm audit:checkpoint` (guarda un punto de control fuera de la BD) y `pnpm audit:verify` |

## Semana 2: todo en Docker (perfil `g2`)

Levanta PostgreSQL, las migraciones, el firmante y la API en contenedores, con las mismas restricciones que tendrá
en producción: la API corre como el usuario `10002`, con el rol SQL `alertasegura_app` y **sin** la clave privada; solo
el contenedor `signer` (usuario `10001`) la monta.

Necesitas en el `.env`: `APP_DB_PASSWORD`, `CSRF_SECRET` y `SIGNER_PRIVATE_KEY_FILE` (ruta de la clave PEM PKCS#8 de
laboratorio; está en `secrets/`, que Git ignora).

```bash
docker compose -f infra/compose.yml --env-file .env --profile g2 up -d --build
```

Qué ocurre, en orden: `postgres` (sano) → `migrate` (aplica las migraciones y crea el rol `alertasegura_app`, y termina) →
`signer` (sano) → `api`. El perfil no cambia `pnpm db:up`, que sigue levantando solo PostgreSQL.

✅ Comprobación: `docker compose -f infra/compose.yml --env-file .env --profile g2 ps` muestra `postgres`, `signer` y `api`
en `healthy`, y `curl http://127.0.0.1:3000/api/v1/health` responde `{"status":"ok","database":"up"}`.

Para publicar necesitas un emisor. El alta ya no es por HTTP; usa el comando de laboratorio contra la base del
contenedor (el puerto es `POSTGRES_PORT`):

```bash
pnpm --filter @alertasegura/database lab issuer:add --email emisor@ejemplo.bo --name "Nombre del emisor"
```

Para apagarlo: `docker compose -f infra/compose.yml --env-file .env --profile g2 down` (añade `-v` para borrar también la
base y el volumen del socket).

> **Si ya tienes el PostgreSQL de `pnpm db:up` en marcha**, ejecuta el perfil con otro nombre de proyecto y otros puertos para
> no pisarlo: `POSTGRES_PORT=5439 API_PORT=3190 docker compose -p alertasegura-g2 -f infra/compose.yml --env-file .env --profile g2 up -d --build`.

**Pruebas de aislamiento incluidas:** `bash infra/scripts/p15-api-isolation.sh <contenedor-api>` (P15, lado API) y
`pnpm --filter @alertasegura/database p07:evidence` (P07, con `DATABASE_URL` = el rol de la app).

## Demostración pública con ngrok

ngrok publica **un solo puerto**. Se expone la web (`vite preview`, puerto 5173), que ya reenvía `/api` a la API
(puerto 3000), así el navegador ve un único origen HTTPS y las cookies de sesión (`SameSite=Strict`) siguen funcionando.
La API y PostgreSQL **no** se exponen.

```
navegador ──HTTPS──▶ ngrok ──HTTP──▶ vite preview :5173 ──/api──▶ API :3000
                  (X-Forwarded-For/Proto/Host)
```

**Antes de la primera vez** (una sola vez, fuera del repositorio):

1. Instala ngrok y crea una cuenta gratuita. En el panel de ngrok, **Domains**, reclama tu **dominio estático gratuito**
   (algo como `<nombre>.ngrok-free.app`; no cambia entre sesiones, así el `.env` no se toca cada vez).
2. Guarda tu token en tu equipo: `ngrok config add-authtoken <TU_TOKEN>`. El token **nunca** va a Git, al `.env` ni a
   capturas de pantalla.

### 1. Cambia el `.env`

Sustituye `<dominio>` por tu dominio estático (sin barra final):

| Variable | Valor | Por qué |
| --- | --- | --- |
| `WEB_ORIGIN` | `https://<dominio>` | La API solo acepta peticiones de ese origen (`Origin`, CSRF). Con el origen `http://localhost:5173` el login por el túnel falla con `CSRF_INVALID`. |
| `COOKIE_SECURE` | `true` | Las cookies pasan a `__Host-as_session` / `__Host-as_csrf` con `Secure`; el navegador las acepta porque el origen es HTTPS. |
| `TRUST_PROXY` | `1` | ngrok es el único proxy delante: la API toma la IP real del cliente de `X-Forwarded-For`. Sin esto el límite por IP vería a todos como una sola IP (`127.0.0.1`); con un número mayor que el de proxies reales, un cliente podría falsear su IP. `true` equivale a `1`. |

Reinicia la API (`pnpm dev:api`) para que lea los cambios. Antes de la demostración renueva el manifiesto de confianza
(`pnpm trust:renew`; dura 24 h) y compila la web.

### 2. Levanta la web y el túnel

```powershell
# Terminal 1: API (con el .env anterior)
pnpm dev:api

# Terminal 2: web compilada. WEB_ALLOWED_HOSTS permite SOLO ese host exacto además de localhost (sin comodines, sin «.dominio», sin https://).
pnpm --filter @alertasegura/web build
$env:WEB_ALLOWED_HOSTS = "<dominio>"
pnpm --filter @alertasegura/web preview

# Terminal 3: el túnel hacia el puerto de la web
ngrok http --url=https://<dominio> 5173
```

Sin `WEB_ALLOWED_HOSTS`, Vite responde `Blocked request. This host is not allowed` al dominio de ngrok. En bash:
`WEB_ALLOWED_HOSTS=<dominio> pnpm --filter @alertasegura/web preview`.

✅ Comprobación: abre `https://<dominio>/login` (la versión gratuita muestra antes una página de aviso de ngrok; acepta
y sigue), entra con un usuario del paso 7 y comprueba en las herramientas del navegador que las cookies empiezan por
`__Host-` y llevan `Secure`.

### 3. Aviso de exposición

- Mientras el túnel está abierto, **cualquiera con la URL puede llegar al login** desde Internet. Usa contraseñas
  fuertes (las `SEED_*` de ejemplo del paso 0.3 no sirven para esto) y crea los usuarios solo con lo que vas a
  mostrar. No cargues datos reales.
- **Apaga el túnel al terminar** (`Ctrl+C` en la terminal de ngrok) y, si cambiaste las contraseñas para la demo, rótalas.
- No subas a Git el token de ngrok, el `.env` ni la URL de una sesión; el dominio estático es tuyo, no lo publiques en el repositorio.
- Al terminar, devuelve `WEB_ORIGIN=http://localhost:5173`, `COOKIE_SECURE=false` y `TRUST_PROXY=false` para el
  trabajo local con `pnpm dev`.

## Apagar (en orden inverso)

1. `Ctrl+C` en la terminal (o terminales) de `pnpm dev`: detiene la web y la API.
2. `pnpm db:down`: detiene PostgreSQL. **Los datos se conservan** para la próxima vez.
3. Opcional: cerrar Docker Desktop.

## Si algo falla

| Paso | Síntoma | Causa y solución |
| --- | --- | --- |
| 0.2 | `pnpm` no se reconoce | Ejecuta `corepack enable` (como administrador en Windows) y abre una terminal nueva |
| 2 | `failed to connect to the docker API` | Docker Desktop no está abierto o aún no arrancó |
| 2 | `port is already allocated` / puerto 5432 en uso | Otro PostgreSQL ocupa el puerto: cambia `POSTGRES_PORT` y `DATABASE_URL` (paso 0.3) |
| 3 | `P1000: Authentication failed` | La contraseña de `DATABASE_URL` no coincide con `POSTGRES_PASSWORD`. Si cambiaste la contraseña después de crear la base, la base conserva la antigua: vuelve a poner la original |
| 3–4 | `Can't reach database server` | PostgreSQL no está arriba: repite el paso 2 |
| 4 | `[seed] …: omitido` | Falta la contraseña de ese usuario o tiene menos de 12 caracteres |
| 5 | La API se cierra con un error de configuración | Falta una variable en `.env`, o `CSRF_SECRET` o `AUDIT_HMAC_KEY` siguen con el valor de ejemplo |
| 5 | Publicar o cancelar responde 503 `SIGNER_UNAVAILABLE` | El firmante no está en marcha (paso 4 bis) |
| 5 | `/trust/manifest` responde 503 | `TRUST_MANIFEST_FILE` vacío o con una ruta que no existe (paso 4 bis) |
| 7 | Todas las alertas salen «No comprobable» | El manifiesto caducó (renuévalo con `pnpm trust:renew`), o la raíz anclada en la web no es la que firmó el manifiesto (vuelve a hacer `export-root-public` y compila la web) |
| 7 | Todas las alertas salen «No confiable» | Los emisores no figuran en `emisores_autorizados` del manifiesto (emítelo con sus `id`) |
| 7 | Login desde la web: 403 `CSRF_INVALID` | La web corre en un puerto distinto de `WEB_ORIGIN` (por defecto, `http://localhost:5173`) |
| 5 | `Cannot find module '@alertasegura/…'` o falta el cliente Prisma | Ejecuta `pnpm build:packages` (paso 0.4) |
| 5 | `EADDRINUSE :3000` | Ya hay una API corriendo: ciérrala o usa esa |
| 6 | `Port 5173 is already in use` | Ya hay una web de Vite abierta: ciérrala o usa esa |
| 7 | «Correo o contraseña incorrectos» | Usa exactamente la contraseña del `.env`. El seed no cambia la contraseña de un usuario ya existente |
| 7 | «Demasiados intentos» | 5 fallos bloquean esa cuenta 15 minutos; reiniciar la API también los reinicia |
| 7 | Te devuelve al login tras un rato | La sesión caduca a los 30 minutos sin actividad o a las 8 horas |

## Verificar que todo está bien (opcional)

Con la API y la web en marcha:

```bash
pnpm test                 # pruebas unitarias
pnpm test:e2e             # pruebas de la API contra PostgreSQL (usan su propia base temporal)
pnpm test:g1              # aceptación de la semana 1 (P01, P02a, P02b, P09); tarda ~1 min
pnpm test:cleanup         # muestra los borradores que dejaron las pruebas; añade -- --apply para borrarlos
pnpm audit:verify         # cadena HMAC de la auditoría íntegra (exit 0)
```

Las pruebas en el navegador y por el proxy de las semanas 2 y 3 están en [`tests/security/README.md`](../tests/security/README.md).

**Resultados de referencia:**
[semana 1](evidence/semana1-cumplimiento.md) · [semana 2](evidence/semana2-cumplimiento.md) ·
[semana 3](evidence/semana3-cumplimiento.md).
