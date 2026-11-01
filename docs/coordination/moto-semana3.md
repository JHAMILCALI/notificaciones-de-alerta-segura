# Ficha de MOTO — Semana 3 (frontend y verificación)

**Worktree:** `C:\2026-2\Tecnico superior\alertasegura\.worktrees\moto` · **Rama:** `s3/moto` (sale de `feat/semana-3`)
**BD local:** `alertasegura_moto` · **API de pruebas:** puerto 3200
**Contratos:** [`api-contract-semana3.md`](api-contract-semana3.md), `packages/shared/src/constants/verificacion.ts`
(solo ATLAS lo edita) y la **tabla de precedencia de la sección 3 del plan**.
**Plan:** [`../plan-semana3.md`](../plan-semana3.md)

## Tus carpetas

`packages/verification`, `apps/web`, `tools/trust-cli` y `tests/fixtures/crypto/`. No edites `packages/shared`,
`apps/api`, `packages/database` ni `infra/`.

## Antes de empezar

```bash
git merge feat/semana-3 && pnpm install && pnpm build:packages
```

## Entregas, en este orden

### Entrega 1 · El verificador (ALTA)

| ID | Tarea | Aceptación |
| --- | --- | --- |
| S3-10 | `verifyAlerta({ alerta, eventos, estado, manifiesto, rootJwk, ahora, versionMinimaVista }) → ResultadoVerificacion`: una función pura que reutiliza `verifyManifest`, `verifyDocument` y `verifyCancelacion` y aplica la **precedencia exacta** de la sección 3 del plan | Tests de cada estado (6) y de cada fila de la tabla. En especial: alerta alterada con un estado VIGENTE válido → MANIPULADA; clave revocada con firma válida → NO CONFIABLE; evento falso → se rechaza y la alerta sigue VIGENTE; eventos borrados con estado CANCELADA → CANCELADA; estado caducado → NO COMPROBABLE. P13 y P16 siguen en verde |
| S3-11 | H-1: `verifyManifest` rechaza un `issued_at` mayor que `ahora + TOLERANCIA_RELOJ_SEGUNDOS`; aplica lo mismo al ESTADO | Tests nuevos |
| S3-12 | `trust-cli export-root-public --out apps/web/src/trust/root.public.jwk.json` (solo `kty`, `crv`, `x` e `y`) y exportar la raíz actual del laboratorio | El archivo no tiene `d`; un test de la web lo comprueba |
| S3-26 | Vectores P04: `tests/fixtures/crypto/p04-vectors.json` con una alerta firmada por una clave **ajena** (no está en el manifiesto) y otra por una clave **revocada** (manifiesto que la revoca), todos generados con claves efímeras | NO CONFIABLE en ambos casos |

### Entrega 2 · La PWA ciudadana (ALTA)

| ID | Tarea | Aceptación |
| --- | --- | --- |
| S3-20 | `/alertas`: listado público. Pide `/alerts` y `/trust/manifest`, verifica cada alerta con `verifyAlerta` y muestra una insignia de estado (con texto, no solo color), el nivel y el departamento, con la hora en `America/La_Paz` | Tests de la web; sin desbordamiento a 360 px |
| S3-21 | `/alertas/:id`: detalle con historial de eventos (aceptados y rechazados, con el motivo) y **panel de evidencia** con cada `Comprobacion` (✅/❌ y detalle) | Tests de la web |
| S3-22 | Versión máxima del manifiesto en `localStorage` (`as_manifest_version_max`); se actualiza solo con un manifiesto **verificado** | Test: tras ver la v2, una v1 da NO COMPROBABLE (rollback) |
| S3-23 | Service worker (`apps/web/public/sw.js`) escrito a mano: precache del shell con lista blanca y `/api` siempre a la red. Se guarda la última respuesta en `localStorage` (`as_last_alerts`) y, si la red falla, se vuelve a verificar con el `ahora` real | Sin red, la PWA carga y muestra NO COMPROBABLE (P10); un test comprueba que `caches` no contiene ninguna URL `/api` |

### Entrega 3 · Pruebas en el navegador (ALTA, con ATLAS)

| ID | Prueba | Cómo |
| --- | --- | --- |
| S3-30 | P04 | Navegador con el manifiesto de revocación (lo emite el laboratorio con `trust-cli revoke`) → NO CONFIABLE |
| S3-31 | P05 | `page.clock` de Playwright adelantado más allá de `expira_en` → VENCIDA, y el panel muestra la firma como válida |
| S3-32 | P06 | Alerta cancelada desde la UI → CANCELADA con el historial; evento falsificado (vector) → rechazado en el detalle |
| S3-36 | P10 | `context.setOffline(true)` sobre una alerta vista → NO COMPROBABLE |

Escribe los recorridos como scripts de `playwright-core`, con el estilo de `tests/security/browser-walkthrough.mjs`:
`tests/security/g3-browser.mjs`. Ese archivo es tuyo en esta semana.

### Entrega 4 · MEDIA y BAJA

| ID | Tarea | Prioridad |
| --- | --- | --- |
| S3-43 | Adaptar `browser-walkthrough.mjs` al formulario nuevo: publicar, cancelar y verificar, con capturas de los 6 estados | MEDIA |
| S3-46 | `manifest.webmanifest` e iconos para instalar la PWA | BAJA |
| S3-47 | Filtros del listado por departamento y nivel | BAJA |
| S3-48 | `pnpm trust:renew`: emite el manifiesto N+1 por 24 h para las demostraciones | BAJA |

## Reglas

1. **Commits pequeños** en `s3/moto`, terminados con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Sin push,
   sin cambiar de rama, sin fusionar.
2. **La PWA no decide nada por la API:** el estado lo calcula siempre `verifyAlerta` en el navegador. Nunca muestres
   VIGENTE sin un ESTADO fresco y verificado.
3. **Ninguna clave privada** en el bundle ni en los commits. Antes de cada commit ejecuta
   `git diff --cached | grep -iE "BEGIN (EC )?PRIVATE|\"d\":"`, que no debe encontrar nada.
4. **Nada falso:** no marques nada como aprobado sin ejecutarlo y no desactives pruebas.
5. **Al terminar cada entrega**, envía a ATLAS por SendMessage: commits, comandos ejecutados con su resultado, decisiones
   y temas abiertos. Después sigue con la siguiente entrega sin esperar.
