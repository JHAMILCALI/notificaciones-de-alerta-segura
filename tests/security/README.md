# Pruebas de seguridad

Scripts de aceptación de caja negra y herramientas de ataque de los GATES G1 a G3. **Ninguno arranca servicios**: todos
comprueban primero que la pila responde y fallan con un mensaje claro si falta algo. Las credenciales se leen del `.env`
local y nunca se escriben en las evidencias.

| Script | Pruebas | Requisitos | Evidencia por defecto |
| --- | --- | --- | --- |
| `g1-acceptance.mjs` (`pnpm test:g1`) | P01, P02a, P02b, P09 | API en marcha (`--base`). Agota a propósito el rate limiting del login: reinicia la API antes de otra prueba | `docs/evidence/g1/` (usa `--out` para una regresión) |
| `g2-acceptance.mjs` | P02c, P03, P06, P07, P15, P16 | Perfil Docker `g2` (P15 necesita el contenedor `api`), manifiesto vigente y raíz en `~/.alertasegura-lab/root` | `docs/evidence/g2/` (usa `--out` para una regresión) |
| `g3-browser.mjs` | P04, P05, P06 (PWA), P10 | Chrome; web **de producción** (`vite preview`) en el puerto de `WEB_ORIGIN`; manifiesto que autorice al emisor 1 del seed; `--root-dir` con la raíz anclada en la web | `docs/evidence/g3/navegador/` |
| `g3-proxy.mjs` | P11, P06b | Lo mismo que `g3-browser.mjs`, más `tamper-proxy.mjs` en el modo pedido (`--proxy`) o arrancado por el script (`--spawn`, con certificado) | `docs/evidence/g3/proxy/` |
| `tamper-proxy.mjs` | Herramienta de ataque | Solo la biblioteca estándar de Node. Modos: `pasar`, `alterar-mensaje`, `alterar-fecha`, `borrar-eventos`, `estado-antiguo`, `alterar-manifiesto`. Solo modifica JSON de `/api/v1/…` y nunca vuelve a firmar | stdout (una línea por modificación) |
| `tamper-proxy.test.mjs` | Pruebas del proxy (`node --test`) | Ninguno: usa una API falsa que firma de verdad | — |
| `tls-demo.mjs` | Demostración TLS (S3-44) | API compilada y certificado de mkcert en `secrets/tls/` | `docs/evidence/g3/S3-44-tls.json` |
| `browser-walkthrough.mjs` (`pnpm test:browser`) | Recorrido completo (complementario): publicar, cancelar y los 6 estados | Igual que `g3-browser.mjs` | `docs/evidence/g3/recorrido/` (`--out`) |
| `integration-web-proxy.mjs` | La PWA habla con la API a través del proxy de Vite (semana 1) | API y web en marcha | stdout |
| `cleanup-test-drafts.mjs` (`pnpm test:cleanup`) | Borra **solo** los borradores que crean estos scripts (`-- --apply`) | Base local | stdout |

Datos de prueba compartidos: `test-data.mjs` y `lib/`.

## Ejemplo: aceptación G3 completa

```bash
pnpm trust:renew --hours 24 --out secrets/manifest.json
# firmante, API (con TRUST_MANIFEST_FILE) y web de producción en :5173 — ver docs/guia-inicio-local.md
node tests/security/g3-browser.mjs --web http://localhost:5173 --root-dir ~/.alertasegura-lab/root
for m in pasar alterar-mensaje alterar-fecha alterar-manifiesto borrar-eventos estado-antiguo; do
  node tests/security/tamper-proxy.mjs --mode $m --listen 8443 --target http://localhost:5173 &
  node tests/security/g3-proxy.mjs --proxy http://localhost:8443 --mode $m --direct http://localhost:5173
  kill %1
done
```

Resultados: [semana 1](../../docs/evidence/semana1-cumplimiento.md) · [semana 2](../../docs/evidence/semana2-cumplimiento.md) ·
[semana 3](../../docs/evidence/semana3-cumplimiento.md).
