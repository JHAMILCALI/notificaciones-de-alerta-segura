# Coordinación multiagente

ATLAS (Opus 5.5) coordinó las semanas 1–3. La semana 4 está planificada con Codex principal como coordinador y
agentes Codex y Antigravity. Quien coordina se encarga de los contratos compartidos, la revisión, la integración,
la aceptación de caja negra, las evidencias y la documentación. Los agentes de implementación se reparten así:

| Semana | Agentes | Mecanismo | Gate |
| --- | --- | --- | --- |
| 1 | **FORGE** (backend) y **CIPHER** (frontend y criptografía), Sonnet 5.5 | Subagentes de Claude Code lanzados por ATLAS desde su sesión. Encargos: [`forge-semana1.md`](forge-semana1.md), [`cipher-semana1.md`](cipher-semana1.md) | G1 ✅ |
| 2 | **SHIRO** (backend y BD) y **MOTO** (criptografía, firmante, CLI de confianza y web) | Sesiones de Claude Code independientes. ATLAS les escribe con `SendMessage` y cada una trabaja en su **worktree** | G2 ✅ |
| 3 | **SHIRO** (backend) y **MOTO** (frontend y verificación) | Igual que en la semana 2 | G3 ✅ |
| 4 (planificada) | Agentes Codex y Antigravity | Worktrees aislados, tareas con dependencias y revisión cruzada | G4 pendiente |

**Fichas y contratos por semana:**

| Semana | Contrato | Fichas | Plan |
| --- | --- | --- | --- |
| 1 | [`api-contract.md`](api-contract.md) | [FORGE](forge-semana1.md) · [CIPHER](cipher-semana1.md) | — |
| 2 | [`api-contract-semana2.md`](api-contract-semana2.md) | [SHIRO](shiro-semana2.md) · [MOTO](moto-semana2.md) | [`plan-semana2.md`](../plan-semana2.md) |
| 3 | [`api-contract-semana3.md`](api-contract-semana3.md) | [SHIRO](shiro-semana3.md) · [MOTO](moto-semana3.md) | [`plan-semana3.md`](../plan-semana3.md) |
| 4 (planificada) | Contrato en S4-00 | [Manifiesto de tareas](semana4-tareas.json) | [Plan de la semana 4](../plan-semana4.md) |

## Worktrees y ramas (desde la semana 2)

| Agente | Carpeta | Rama | Base de datos local | Puerto de la API |
| --- | --- | --- | --- | --- |
| ATLAS | raíz del repositorio | `feat/semana-N` (integración) | `alertasegura` | 3000 |
| SHIRO | `.worktrees/shiro` | `s2/shiro`, `s3/shiro` | `alertasegura_shiro` | 3100 |
| MOTO | `.worktrees/moto` | `s2/moto`, `s3/moto` | `alertasegura_moto` | 3200 |

`.worktrees/` está en `.gitignore` y en `.dockerignore`. Los commits viven en las ramas, así que se conservan aunque se
borre la carpeta.

**Flujo de cada entrega:**
1. El agente hace commits pequeños en su rama, sin push.
2. Envía a ATLAS su reporte: commits, comandos con su resultado y temas abiertos.
3. ATLAS revisa el diff, escanea secretos y claves privadas, **repite las pruebas** y fusiona en la rama de integración
   con `--no-ff`.
4. Los agentes se sincronizan con `git merge feat/semana-N`.

## Propiedad de archivos

| Ruta | Semana 1 | Semanas 2 y 3 |
| --- | --- | --- |
| `packages/shared/**`, `docs/**`, `README.md`, `package.json` raíz | ATLAS | ATLAS |
| `tests/security/**` | ATLAS | ATLAS, salvo `tamper-proxy*` y `tls-demo.mjs` (SHIRO) y `g3-browser.mjs`, `g3-proxy.mjs` y `browser-walkthrough.mjs` (MOTO) |
| `apps/api/**`, `packages/database/**`, `infra/compose.yml`, `.env.example` | FORGE | SHIRO |
| `apps/signer/**`, `tools/trust-cli/**`, `infra/docker/signer.Dockerfile` | Nadie | MOTO |
| `apps/web/**`, `packages/verification/**`, `tests/fixtures/crypto/**` | CIPHER | MOTO |
| `apps/frontend/` | Nadie: carpeta vacía y no versionada. `apps/web` es el único frontend | Igual |

## Reglas

1. **Contratos:** viven en `packages/shared` y en `api-contract*.md`. Nadie los cambia sin pasar por ATLAS.
2. **Dependencias:** se añaden con `pnpm --filter <su-paquete> add <dep>` y se listan en el reporte. Nunca una dependencia
   para unas pocas líneas.
3. **Sin secretos en Git:**
   - Las contraseñas y claves vienen del `.env` (ignorado) o se generan en las pruebas.
   - La raíz de confianza vive fuera del repositorio; la clave del firmante, en `secrets/`.
   - En el repositorio solo hay claves públicas y firmas.
4. **Código estricto:** TypeScript estricto y nada de `any` en código de seguridad. Nunca se desactivan comprobaciones
   para que pase una prueba.
5. **Nada ficticio:** si algo no está implementado, se declara así (como el 501 de la semana 1) y no se simula.
6. **Antes de entregar:** `typecheck`, `lint`, build y pruebas del paquete propio en verde, con la salida en el reporte.
7. **Bloqueos:** se reportan sin inventar una solución. Si una acción requiere permiso del usuario (por ejemplo,
   `mkcert -install`), se le pide a él.
8. **Commits:**
   - Semana 1: solo ATLAS hace commits.
   - Desde la semana 2: cada agente hace commits en su rama y solo ATLAS fusiona en la rama de integración.
