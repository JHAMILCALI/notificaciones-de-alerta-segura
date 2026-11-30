# Ejecución S4-20 — 2026-11-08

- **Commit probado:** `7c46691a0b0dc13ba00dd44a8010ee9c8571d845` (`JHAMILCALI/s4-p14-confianza`).
- **Fecha y reloj:** 2026-11-08T17:46:05-04:00, zona `SA Western Standard Time` (America/La_Paz). Las duraciones del control API usan `process.hrtime.bigint()` del mismo proceso.
- **Entorno:** Windows 11 Home 10.0.26300; AMD Ryzen 7 7445HS; 16 GB RAM; Node v24.14.0; pnpm 12.14.0; plan de energía Turbo. Prueba local, sin navegador, BD ni red externa.
- **Datos:** raíz P-256 y claves A/B aleatorias generadas en un directorio temporal nuevo fuera del repositorio en cada corrida; emisor e IDs de alertas sintéticos. v1 confía en A; v2 revoca A y activa B. Los secretos se eliminan al terminar la prueba.

| Comando exacto | Salida relevante | Código |
| --- | --- | --- |
| `pnpm build:packages` | Shared completó; Database detuvo el comando porque `DATABASE_URL` no está definido en este worktree. No se requiere BD para S4-20. | 1 |
| `pnpm --filter @alertasegura/shared build` | `tsc -p tsconfig.json && tsc -p tsconfig.cjs.json` completado | 0 |
| `pnpm --filter @alertasegura/verification build` | `tsc -p tsconfig.build.json` completado | 0 |
| `node --test tests/security/g4-trust-lab.test.mjs` | `tests 1`, `pass 1`, `fail 0`, duración total 1065 ms | 0 |
| `pnpm --filter @alertasegura/trust-cli typecheck` | `tsc -p tsconfig.json` completado | 0 |
| `git diff --check` | Sin observaciones | 0 |

**Criterio evaluado:** `verifyManifest` valida las dos firmas con la misma raíz temporal y versiones consecutivas; la API empieza en v1 y, tras `POST /__lab/manifest/v2`, entrega v2. `verifyAlerta` da A `VIGENTE` con v1, A `NO_CONFIABLE` con v2, B `VIGENTE` con v2 y rollback de v1 `NO_COMPROBABLE` por `MANIFEST_VERSION_TOO_LOW`. Las respuestas de lecturas públicas pasan los esquemas compartidos. `POST /__lab/mark` devuelve una duración monotónica no negativa desde el t0 de activación.

**Límite:** esta prueba verifica el laboratorio y el contrato de API; S4-21 debe medir la aceptación y la ventana observada en la PWA. No se extrapola esta duración de prueba a latencia de distribución ni se da por aprobado P14.
