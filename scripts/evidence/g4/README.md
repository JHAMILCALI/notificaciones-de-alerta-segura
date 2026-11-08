# Runner de Regresión G4 (`scripts/evidence/g4/regresion.mjs`)

Script de automatización y orquestación para la batería de regresión de los GATES G1, G2 y G3 bajo el GATE G4 de AlertaSegura.

## Características Principales

1. **Aislamiento Estricto y Rutas Dinámicas:** Obliga a que todas las salidas se escriban bajo `docs/evidence/g4/regresion-*` (o la ruta provista en `--out-dir`). Todos los comandos y argumentos `--out` se resuelven dinámicamente. Bloquea en tiempo de ejecución cualquier intento de sobrescribir `docs/evidence/g1`, `g2` o `g3`.
2. **Invocación Segura de pnpm:** En Windows, Node >= 20.12 rechaza `.cmd`/`.bat` sin shell y produce `ENOENT` o `EINVAL`. El runner resuelve el entrypoint JS directo (`pnpm.js`) y lo ejecuta con Node sin intermediación de shell (`shell: false`), evitando vulnerabilidades de interpolación de argumentos (DEP0190).
3. **Modo Simulación (`--simular` / `--dry-run`):** Permite verificar rutas de salida, mapeo de suites y precondiciones sin requerir la ejecución de servicios ni alterar el estado del sistema.
4. **Diagnóstico de Entorno (`--check-env`):** Evalúa la disponibilidad de Node.js (>=24), Docker daemon, Google Chrome y puertos locales requeridos (5432, 3000, 5173, 8443).
5. **Soporte de Proxy con Modo Válido:** Soporta `--proxy-mode all|<modo>` (por defecto `all`). En modo `all` emplea `--spawn` con certificados de laboratorio o iteración sobre los 6 modos. En un modo individual advierte que es solo un control de escenario aislado y no cobertura completa de P11/P06b.
6. **Captura de Auditoría:** Captura la salida de `pnpm audit:checkpoint && pnpm audit:verify` y la guarda directamente en `docs/evidence/g4/regresion-g3/audit-verify-principal.txt`.
7. **Control de Código de Salida:** Devuelve código de salida no cero (1) ante la ausencia de precondiciones (.env) o el fallo de cualquier paso durante la ejecución en vivo.

## Modos de Uso

### 1. Diagnóstico de Entorno
```bash
node scripts/evidence/g4/regresion.mjs --check-env
```

### 2. Simulación Segura (Dry Run)
```bash
# Simular todos los pasos y generar reporte JSON
node scripts/evidence/g4/regresion.mjs --simular --out-report docs/evidence/g4/regresion-procedimiento/simulacion-verificacion.json

# Simular con directorio base personalizado (debe estar bajo docs/evidence/g4)
node scripts/evidence/g4/regresion.mjs --simular --out-dir docs/evidence/g4/prueba-regresion
```

### 3. Ejecución en Vivo (Tarea S4-31)
```bash
# Ejecutar regresión G1 contra API local
node scripts/evidence/g4/regresion.mjs --gate g1 --base http://localhost:3000/api/v1

# Ejecutar regresión G2 contra contenedor Docker
node scripts/evidence/g4/regresion.mjs --gate g2 --api-container infra-api-1 --pg-container infra-postgres-1

# Ejecutar paso de proxy con modo específico
node scripts/evidence/g4/regresion.mjs --step g3-proxy --proxy-mode alterar-mensaje
```

## Opciones Disponibles

| Opción | Descripción | Valor por Defecto |
| :--- | :--- | :--- |
| `--help`, `-h` | Muestra la ayuda y sale | — |
| `--simular`, `--dry-run` | Valida rutas y argumentos sin ejecutar procesos | `false` |
| `--check-env` | Diagnostica estado de herramientas y puertos | `false` |
| `--gate <g1\|g2\|g3\|all>` | Filtra los pasos a simular o ejecutar | `all` |
| `--step <id>` | Ejecuta o simula un único paso específico | `null` |
| `--out-report <ruta>` | Guarda el reporte JSON de simulación | `null` |
| `--out-dir <ruta>` | Directorio base de salida de G4 | `docs/evidence/g4` |
| `--base <url>` | URL base de la API | `http://localhost:3000/api/v1` |
| `--web <url>` | URL de la PWA web | `http://localhost:5173` |
| `--api-container <nombre>` | Contenedor API para Docker | `infra-api-1` |
| `--pg-container <nombre>` | Contenedor Postgres para Docker | `infra-postgres-1` |
| `--root-dir <ruta>` | Directorio de la clave raíz | `~/.alertasegura-lab/root` |
| `--proxy-port <puerto>` | Puerto de escucha para tamper-proxy | `8443` |
| `--proxy-mode <all\|modo>` | Modo para tamper-proxy (`all` o modo individual) | `all` |
| `--spawn` | Usa `--spawn` en g3-proxy con certificados TLS | `false` |
| `--cert <ruta>` | Certificado TLS para proxy | `secrets/tls/localhost.pem` |
| `--key <ruta>` | Clave TLS para proxy | `secrets/tls/localhost-key.pem` |

## Reglas de Seguridad
- Prohibición absoluta de sobrescribir carpetas históricas de evidencia (`g1`, `g2`, `g3`).
- No se permiten credenciales ni secretos en argumentos expuestos en logs públicos.
