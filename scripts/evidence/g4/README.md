# Runner de Regresión G4 (`scripts/evidence/g4/regresion.mjs`)

Script de automatización y orquestación para la batería de regresión de los GATES G1, G2 y G3 bajo el GATE G4 de AlertaSegura.

## Características Principales

1. **Aislamiento Estricto:** Obliga a que todas las salidas se escriban en `docs/evidence/g4/regresion-*`. Bloquea en tiempo de ejecución cualquier intento de escribir o modificar `docs/evidence/g1`, `g2` o `g3`.
2. **Modo Simulación (`--simular` / `--dry-run`):** Permite verificar la sintaxis de comandos, existencia de directorios y precondiciones sin necesidad de levantar contenedores o bases de datos activas.
3. **Diagnóstico de Entorno (`--check-env`):** Evalúa la disponibilidad de Node.js (>=24), Docker daemon, Google Chrome y puertos locales requeridos (5432, 3000, 5173, 8443).
4. **Ejecución Granular:** Permite ejecutar la regresión completa (`--gate all`) o filtrar por gate específico (`--gate g1`, `--gate g2`, `--gate g3`) o por paso individual (`--step <id>`).

## Modos de Uso

### 1. Diagnóstico de Entorno
```bash
node scripts/evidence/g4/regresion.mjs --check-env
```

### 2. Simulación Segura (Dry Run)
```bash
# Simular todos los pasos y generar reporte JSON
node scripts/evidence/g4/regresion.mjs --simular --out-report docs/evidence/g4/regresion-procedimiento/simulacion-verificacion.json

# Simular solo Gate 1
node scripts/evidence/g4/regresion.mjs --simular --gate g1
```

### 3. Ejecución en Vivo (Tarea S4-31)
```bash
# Ejecutar regresión G1 contra API local
node scripts/evidence/g4/regresion.mjs --gate g1 --base http://localhost:3000/api/v1

# Ejecutar regresión G2 contra contenedor Docker
node scripts/evidence/g4/regresion.mjs --gate g2 --api-container infra-api-1 --pg-container infra-postgres-1

# Ejecutar un paso puntual
node scripts/evidence/g4/regresion.mjs --step p13-verification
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

## Reglas de Seguridad
- No se permiten credenciales ni secretos en argumentos expuestos en logs públicos.
- Se previene activamente la contaminación cruzada entre gates históricos y la evidencia de la semana 4.
