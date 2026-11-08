# Procedimiento de Regresión G1, G2 y G3 para GATE G4 (S4-30)

**Documento:** Preparación y protocolo de regresión de puertas anteriores para G4  
**Tarea Orca:** `S4-30` · **Responsable:** Antigravity Evidencia  
**Rama de trabajo:** `JHAMILCALI/s4-regresion` (worktree Orca derivado de `feat/semana-4`)  
**Siguiente tarea:** `S4-31` (Ejecución de regresión y mapa completo P01–P16)  
**Referencias:** [`docs/plan-semana4.md`](../../../plan-semana4.md), [`docs/coordination/semana4-entornos.md`](../../../coordination/semana4-entornos.md), [`docs/evidence/semana3-cumplimiento.md`](../../semana3-cumplimiento.md)

---

## 1. Alcance y Objetivos de S4-30

El cierre del GATE G4 exige demostrar que las garantías de seguridad validadas en las tres primeras semanas se mantienen intactas. Esta tarea **S4-30** realiza la preparación y validación del procedimiento para que **S4-31** ejecute la batería sin fricción.

### Principios de Aislamiento y Conservación:
1. **No sobrescribir evidencia histórica:** Toda nueva salida se confina de forma estricta a subdirectorios dinámicos bajo `docs/evidence/g4/regresion-*`. Las carpetas `docs/evidence/g1/`, `docs/evidence/g2/` y `docs/evidence/g3/` permanecen inmutables.
2. **Cero secretos en Git:** Ningún archivo `.env`, clave privada (`.pem`, `.key`, `jwk.d`), token de sesión ni dato confidencial se incluye en los commits o evidencias.
3. **Automatización reproducible:** Se provee la herramienta orquestadora [`scripts/evidence/g4/regresion.mjs`](../../../../scripts/evidence/g4/regresion.mjs) con soporte de simulación segura (`--simular`), rutas dinámicas (`--out-dir`), modo explícito de proxy (`--proxy-mode`), captura de auditoría, verificación de precondiciones (`--check-env`) y salida no cero ante errores.

---

## 2. Inventario de Pruebas y Opciones `--out`

A continuación se detalla cada script real del repositorio, sus argumentos de salida `--out` dinámicos y los archivos que generará en `docs/evidence/g4/regresion-*`:

| Gate | Prueba | Descripción | Comando Real / Script | Opción `--out` | Archivos de Salida en G4 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **G1** | P01 | Login seguro, sesiones HttpOnly, CSRF y roles | `tests/security/g1-acceptance.mjs` | `--out docs/evidence/g4/regresion-g1` | `P01.json` |
| **G1** | P02a | Borrador Bolivia y rechazo por campos faltantes | `tests/security/g1-acceptance.mjs` | `--out docs/evidence/g4/regresion-g1` | `P02a.json` |
| **G1** | P02b | Control positivo de publicación real (201) | `tests/security/g1-acceptance.mjs` | `--out docs/evidence/g4/regresion-g1` | `P02b.json` |
| **G1** | P09 | Rate limiting por cuenta, IP y usuario | `tests/security/g1-acceptance.mjs` | `--out docs/evidence/g4/regresion-g1` | `P09.json` |
| **G1** | P13 | Interoperabilidad Node.js <-> Web Crypto nativo | `vitest run -t P13` | `--outputFile=.../regresion-g1/P13-vitest.json` | `P13-vitest.json` |
| **G2** | P02c | Emisor B intenta cancelar alerta de emisor A (403) | `tests/security/g2-acceptance.mjs` | `--out docs/evidence/g4/regresion-g2` | `P02c.json` |
| **G2** | P03 | Integridad de payload alterado y concordancia SQL | `tests/security/g2-acceptance.mjs` | `--out docs/evidence/g4/regresion-g2` | `P03.json` |
| **G2** | P06 | Cancelación válida y rechazo de eventos falsificados | `tests/security/g2-acceptance.mjs` | `--out docs/evidence/g4/regresion-g2` | `P06.json` |
| **G2** | P07 | UPDATE/DELETE/TRUNCATE con rol `alertasegura_app` (42501) | `tests/security/g2-acceptance.mjs` | `--out docs/evidence/g4/regresion-g2` | `P07.json` |
| **G2** | P15 | Aislamiento de clave privada del firmante vs API | `tests/security/g2-acceptance.mjs` | `--out docs/evidence/g4/regresion-g2` | `P15.json`, `P15-salida.txt` |
| **G2** | P16 | Rechazo de tipos cruzados (EVENTO como ALERTA) | `tests/security/g2-acceptance.mjs` | `--out docs/evidence/g4/regresion-g2` | `P16.json` |
| **G3** | P04 | Firma válida con clave revocada en manifiesto vN+1 | `tests/security/g3-browser.mjs` | `--out docs/evidence/g4/regresion-g3/navegador` | `resultado.json`, capturas PNG |
| **G3** | P05 | Adelanto de reloj virtual (alerta vencida) | `tests/security/g3-browser.mjs` | `--out docs/evidence/g4/regresion-g3/navegador` | `resultado.json`, capturas PNG |
| **G3** | P06 PWA | Cancelación desde UI y rechazo de evento falso | `tests/security/g3-browser.mjs` | `--out docs/evidence/g4/regresion-g3/navegador` | `resultado.json`, capturas PNG |
| **G3** | P10 | Modo sin conexión: shell en Service Worker, sin /api | `tests/security/g3-browser.mjs` | `--out docs/evidence/g4/regresion-g3/navegador` | `resultado.json`, capturas PNG |
| **G3** | P11 | Proxy de manipulación en 6 modos (`--spawn --modes ...` o iteración) | `tests/security/g3-proxy.mjs` | `--out docs/evidence/g4/regresion-g3/proxy` | `resultado-*.json` (6 modos) |
| **G3** | P06b | Proxy de manipulación: borrado de eventos y replay | `tests/security/g3-proxy.mjs` | `--out docs/evidence/g4/regresion-g3/proxy` | `resultado-*.json` |
| **G3** | P08 | Detección de alteración e inserción en bitácora HMAC | `packages/database/lab/p08-evidence.ts` | `--out .../regresion-g3/P08.json` | `P08.json` |
| **G3** | P08b | Detección de truncamiento con checkpoint externo | `packages/database/lab/p08-evidence.ts` | `--out .../regresion-g3/P08b.json` | `P08b.json` |
| **G3** | Auditoría | Verificación de cadena en base de datos principal | `pnpm audit:checkpoint && pnpm audit:verify` | Redirección de stdout | `audit-verify-principal.txt` |

---

## 3. Matriz de Precondiciones Técnicas

### 3.1. Base de Datos (PostgreSQL 17)
- **Servicio activo:** Servidor PostgreSQL escuchando en el puerto configurado (puerto 5432 o asignado al worktree).
- **Esquema y roles:** Migraciones ejecutadas (`pnpm db:deploy`) y roles configurados (`pnpm db:roles`). El rol `alertasegura_app` debe tener permisos restringidos de solo inserción/lectura sin UPDATE/DELETE/TRUNCATE.
- **Datos semilla:** `pnpm db:seed` aplicado con cuentas de administrador, auditor y emisor.
- **Bases desechables (P08 y P08b):** El script `p08-evidence.ts` requiere permisos de conexión con el rol propietario para crear dinámicamente `alertasegura_p08_*` y `alertasegura_p08b_*`, migrarlas y destruirlas al terminar.
- **Clave HMAC:** Variable `AUDIT_HMAC_KEY` configurada en `.env` para la cadena y checkpoints de auditoría.
- **Generación de cliente Prisma:** Debe ejecutarse `pnpm db:generate` previamente para que el código TypeScript acceda a los modelos.

### 3.2. Servicios de Aplicación (API, Signer y Web PWA)
- **Compilación previa:** Ejecutar `pnpm build:packages` y compilar las aplicaciones (`pnpm --filter @alertasegura/api build`, `pnpm --filter @alertasegura/signer build`, `pnpm --filter @alertasegura/web build`).
- **Firmante en proceso aislado:** `node apps/signer/dist/main.js` con variable `SIGNER_PRIVATE_KEY_PATH` apuntando a la clave privada de laboratorio (fuera de Git). En Docker, corre bajo el usuario `10001`.
- **API con manifiesto de laboratorio:** `node apps/api/dist/main.js` con `TRUST_MANIFEST_FILE` apuntando al manifiesto vigente (`pnpm trust:renew --hours 24`), `RATE_PUBLISH_LIMIT=500` y `NODE_ENV=production`.
- **Web en modo Producción (`vite preview`):**
  > [!IMPORTANT]
  > El Service Worker de AlertaSegura **solo se registra en la build de producción**. Las pruebas de navegador de G3 (P04, P05, P06, P10) y proxy (P11, P06b) deben ejecutarse contra `vite preview --port 5173` (con `API_TARGET=http://localhost:3000`), nunca contra `vite dev`.

### 3.3. Navegador (Google Chrome Headless con Playwright)
- Google Chrome instalado en el sistema operativo (detectado en `C:\Program Files\Google\Chrome\Application\chrome.exe`).
- Biblioteca `playwright-core` (v1.56+) instalada.
- Permisos para manipular el reloj de página (`page.clock`) y simular desconexión de red (`context.setOffline(true)`).

### 3.4. Proxy de Manipulación (`tamper-proxy.mjs` y `g3-proxy.mjs`)
- Módulo nativo en Node sin dependencias externas (`tests/security/tamper-proxy.mjs`).
- Modos requeridos: `pasar`, `alterar-mensaje`, `alterar-fecha`, `alterar-manifiesto`, `borrar-eventos`, `estado-antiguo`.
- El ejecutor `g3-proxy.mjs` requiere explícitamente el argumento `--mode <modo>` cuando corre con `--proxy`.
- Puerto libre disponible para escucha (por defecto `8443`).

### 3.5. Docker (Perfil `g2`)
- Motor Docker daemon activo (`Docker version 29.4+`).
- Perfil `g2` levantado mediante:
  ```bash
  docker compose -f infra/compose.yml --env-file .env --profile g2 up -d --build --wait
  ```
- Contenedores requeridos: `infra-postgres-1`, `infra-signer-1`, `infra-api-1`.
- Aislamiento verificado: el script `infra/scripts/p15-api-isolation.sh` se ejecuta contra el contenedor API comprobando que corre como usuario `10002` y no puede leer la clave privada del firmante (`10001`).

---

## 4. Guía de Ejecución Paso a Paso para S4-31

Cuando las tareas previas de G4 (`S4-11` de rendimiento y `S4-23` de confianza) estén listas, el agente responsable de `S4-31` debe seguir esta secuencia:

### Fase 0: Preparación de Entorno y Compilación
```bash
# 1. Asegurar dependencias y paquetes base
pnpm build:packages

# 2. Generar cliente de base de datos
pnpm db:generate

# 3. Levantar base de datos y sembrar datos de prueba
pnpm db:up && pnpm db:deploy && pnpm db:roles && pnpm db:seed

# 4. Renovar manifiesto de laboratorio (24 horas)
pnpm trust:renew --hours 24 --out secrets/manifest.json

# 5. Compilar API, firmante y web
pnpm --filter @alertasegura/signer build
pnpm --filter @alertasegura/api build
pnpm --filter @alertasegura/web build
```

### Fase 1: Regresión G1
```bash
# Levantar firmante y API localmente
# Terminal A (Firmante):
$env:SIGNER_PRIVATE_KEY_PATH="$PWD\secrets\signer\private.pem"; node apps\signer\dist\main.js
# Terminal B (API):
$env:TRUST_MANIFEST_FILE="$PWD\secrets\manifest.json"; $env:RATE_PUBLISH_LIMIT="500"; node apps\api\dist\main.js

# Terminal C (Ejecución G1):
node scripts/evidence/g4/regresion.mjs --gate g1 --base http://localhost:3000/api/v1
```
*Salidas generadas:* `docs/evidence/g4/regresion-g1/P01.json`, `P02a.json`, `P02b.json`, `P09.json`, `P13-vitest.json`.

### Fase 2: Regresión G2
```bash
# Levantar contenedor Docker con perfil g2 (requerido para P15 y P07)
docker compose -f infra/compose.yml --env-file .env --profile g2 up -d --build --wait

# Ejecutar batería G2
node scripts/evidence/g4/regresion.mjs --gate g2 --base http://localhost:3000/api/v1
```
*Salidas generadas:* `docs/evidence/g4/regresion-g2/P02c.json`, `P03.json`, `P06.json`, `P07.json`, `P15.json`, `P15-salida.txt`, `P16.json`.

### Fase 3: Regresión G3
```bash
# Iniciar Web PWA en modo preview de producción
API_TARGET=http://localhost:3000 pnpm --filter @alertasegura/web exec vite preview --port 5173

# Pruebas de navegador (P04, P05, P06, P10)
node tests/security/g3-browser.mjs --web http://localhost:5173 --root-dir ~/.alertasegura-lab/root --out docs/evidence/g4/regresion-g3/navegador

# Pruebas de proxy (P11, P06b) en cada uno de los 6 modos:
for m in pasar alterar-mensaje alterar-fecha alterar-manifiesto borrar-eventos estado-antiguo; do
  node tests/security/tamper-proxy.mjs --mode $m --listen 8443 --target http://localhost:5173 &
  node tests/security/g3-proxy.mjs --proxy http://localhost:8443 --mode $m --direct http://localhost:5173 --out docs/evidence/g4/regresion-g3/proxy
  # detener proceso de proxy en segundo plano
done

# Pruebas de manipulación de bitácora HMAC (P08 y P08b)
pnpm --filter @alertasegura/database p08:evidence -- --mode p08 --out ../../docs/evidence/g4/regresion-g3/P08.json
pnpm --filter @alertasegura/database p08:evidence -- --mode p08b --out ../../docs/evidence/g4/regresion-g3/P08b.json

# Checkpoint y verificación de cadena principal
pnpm audit:checkpoint
pnpm audit:verify > docs/evidence/g4/regresion-g3/audit-verify-principal.txt
```

---

## 5. Verificación de Rutas, Simulación y Prueba Real de Invocación (S4-30)

Como comprobación de esta tarea, se ejecutó la simulación controlada y la prueba real de invocación de pnpm:

```powershell
# 1. Simulación y verificación de mapeo
node scripts/evidence/g4/regresion.mjs --simular --out-report docs/evidence/g4/regresion-procedimiento/simulacion-verificacion.json

# 2. Prueba real de invocación de pnpm sin shell (paso criptográfico seguro P13)
node scripts/evidence/g4/regresion.mjs --step p13-verification
```

### Resultados de la Verificación:
- **Invocación portable de pnpm en Windows:** Resuelta mediante `resolvePnpmCommand()` ejecutando el entrypoint JS sin invocación de shell (`shell: false`), evitando errores `ENOENT`/`EINVAL` y advertencias de seguridad `DEP0190`.
- **Paso real P13 verificado:** 46 pruebas criptográficas ejecutadas y aprobadas en vivo, generando `docs/evidence/g4/regresion-g1/P13-vitest.json`.
- **Configuración de proxy corregida:** `--proxy-mode all` mapea `--spawn` con los 6 modos y certificados de laboratorio, y la selección de un modo individual (p.ej. `pasar`) advierte explícitamente que es un control parcial y no cobertura completa.
- **Rutas dinámicas comprobadas:** La opción `--out-dir` propaga correctamente rutas relativas dinámicas a todos los comandos y argumentos.
- **Protección contra sobrescritura:** 100% verificado mediante pruebas adversas hacia `docs/evidence/g1`, `g2` y `g3` (aborto inmediato con error).
- **Delimitación de ejecución:** La ejecución completa de la batería de integración G1, G2 y G3 permanece programada para S4-31 (requiere levantar PostgreSQL, contenedores Docker y servidores Web/API).
