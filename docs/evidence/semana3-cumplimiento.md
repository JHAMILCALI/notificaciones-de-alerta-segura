# Reporte de cumplimiento — Semana 3 (GATE G3)

**Validación final:** 2026-11-01 (UTC).
**Entorno:**
- Windows 11, Node 24.14, pnpm 12.14 y Google Chrome 156 en modo headless.
- PostgreSQL 17 y el perfil Docker `g2` (solo para P15).

**Rama:** `feat/semana-3` · **Plan:** [`../plan-semana3.md`](../plan-semana3.md) · **Contrato:**
[`../coordination/api-contract-semana3.md`](../coordination/api-contract-semana3.md)

ATLAS repitió las pruebas de navegador (P04, P05, P06, P10) y de proxy (P06b, P11) en su **propio entorno**, independiente de
los de SHIRO y MOTO. P08 y P08b los ejecutó SHIRO sobre bases desechables; ATLAS revisó sus evidencias y comprobó la cadena
real de la base principal con `audit:verify`. El entorno de ATLAS:
- API compilada con el rol `alertasegura_app`;
- firmante aislado en su named pipe;
- web de producción, que es la única que registra el service worker;
- manifiesto **v2** emitido con la raíz real del laboratorio (`trust:renew`), con los emisores del seed autorizados (B1).

## Resultado del GATE G3: **APROBADO**

| Prueba | Escenario | Resultado observado | Evidencia | Estado |
| --- | --- | --- | --- | --- |
| **P04** | Firma válida con clave revocada (manifiesto v3) o ajena | NO CONFIABLE; el contenido no se muestra; la evidencia marca la firma ✅ y la clave ❌ «revocada»; la versión máxima recordada pasa a 3 | [`navegador/`](g3/navegador/resultado.json) · vectores `tests/fixtures/crypto/p04-vectors.json` | **APROBADO** |
| **P05** | Reloj adelantado más allá de `expira_en` | VENCIDA; el panel marca la firma ✅ y la vigencia ❌ | [`navegador/`](g3/navegador/resultado.json) | **APROBADO** |
| **P06** | Cancelación válida / evento falsificado + historial (PWA) | Cancelar desde la UI da CANCELADA con «Cancelación aceptada»; un evento firmado con otra clave sale «rechazado: su clave no es de confianza» y la alerta sigue VIGENTE | [`navegador/`](g3/navegador/resultado.json) | **APROBADO** |
| **P06b** | El proxy borra la cancelación o reproduce un estado anterior | Sin eventos: CANCELADA gracias al ESTADO firmado. Con un ESTADO antiguo reproducido (y los eventos borrados), la alerta ya cancelada siguió **VIGENTE 582 s** (máximo teórico 599 s, ≤ 600 s) y después pasó a NO COMPROBABLE; nunca volvió a VIGENTE | [`proxy/resultado-borrar-eventos.json`](g3/proxy/resultado-borrar-eventos.json) · [`proxy/resultado-estado-antiguo.json`](g3/proxy/resultado-estado-antiguo.json) | **APROBADO** con riesgo residual medido |
| **P08** | Fila de auditoría alterada e insertada | `audit:verify` sale con 1 y señala exactamente `BAD_MAC@10` y `BAD_MAC@22` | [`P08.json`](g3/P08.json) | **APROBADO** |
| **P08b** | Truncamiento de la bitácora | Detectado contra el checkpoint externo (`TRUNCATED`). Límite documentado: sin checkpoint, la misma cadena truncada pasa | [`P08b.json`](g3/P08b.json) | **APROBADO** |
| **P10** | Sin Internet, con una alerta vista antes | El service worker guardó 9 URLs del shell y **ninguna** de `/api`. Sin red y con el ESTADO caducado: NO COMPROBABLE, con aviso de copia guardada. Al recargar sin red carga el shell y sigue NO COMPROBABLE | [`navegador/`](g3/navegador/resultado.json) | **APROBADO** |
| **P11** | Proxy que altera las respuestas de la API | `alterar-mensaje` y `alterar-fecha` → MANIPULADA, sin mostrar lo alterado; `alterar-manifiesto` → NO COMPROBABLE sin subir la versión máxima. En los 6 modos, el JS servido por el proxy tiene el **mismo SHA-256** que el directo y contiene la raíz anclada | [`proxy/`](g3/proxy/) (6 `resultado-*.json`, 6 logs del proxy y 9 capturas) | **APROBADO** |

**Totales de la validación de ATLAS:**
- **Navegador:** 20/20 (P04, P05, P06, P10 y la base).
- **Proxy:** 6/6 modos (24 comprobaciones).
- **Auditoría:** P08 y P08b con sus evidencias.

### Regresión

| Gate | Pruebas | Resultado | Evidencia |
| --- | --- | --- | --- |
| G1 | P01, P02a, P02b, P09 | 4/4 APROBADO | [`regresion-g1/`](g3/regresion-g1/) |
| G1 | P13 (Node ⇄ Web Crypto) | 46/46 | `vitest -t P13` |
| G2 | P02c 6/6, P03 8/8, P06 9/9, P07 20/20, P15 6/6, P16 6/6 | APROBADO | [`regresion-g2/`](g3/regresion-g2/) (P15 contra el contenedor `api` del perfil `g2`: [`P15-salida-docker.txt`](g3/regresion-g2/P15-salida-docker.txt)) |

**Pruebas automáticas en la integración:**

| Suite | Resultado |
| --- | --- |
| API unitarias | 79/79 |
| API e2e | 190/190 (16 suites) |
| `verification` | 223/223 |
| web | 116/116 |
| `trust-cli` | 30/30 |
| `tamper-proxy` | 11/11 |
| Compilación y tipos | `typecheck` y `vite build` sin errores |

**Cadena de auditoría real** (base principal, tras la aceptación): 111 filas encadenadas, 300 anteriores a la génesis (E-5)
y 1 checkpoint verificado → **CADENA ÍNTEGRA** ([`audit-verify-principal.txt`](g3/audit-verify-principal.txt)).

## Evidencia complementaria

| Evidencia | Contenido |
| --- | --- |
| [`recorrido/`](g3/recorrido/) | Recorrido de MOTO en Chrome (25/25): crear, publicar y cancelar desde la UI y capturas de los **6 estados**, en el entorno de MOTO |
| [`S3-44-tls.json`](g3/S3-44-tls.json) | Demostración TLS de SHIRO (11/11): certificado de mkcert con TLS 1.3, cookies `__Host-` Secure, HSTS, CSP y login por HTTPS; un `Origin` HTTP da 403 |

## Entregables de la semana 3 (sección 11)

| Día | Entregable | Responsable | Estado |
| --- | --- | --- | --- |
| D11 | Librería `verifyAlerta` (función pura con precedencia fija y evidencia) | MOTO | ✅ |
| D12 | Listado `/alertas`, detalle `/alertas/:id` y panel de evidencia | MOTO | ✅ |
| D13 | Caché solo del shell y modo offline seguro | MOTO | ✅ |
| D14 | HMAC encadenado y checkpoint externo con verificador | SHIRO | ✅ |
| D15 | Integración y proxy de manipulación | SHIRO + ATLAS | ✅ |

**Además, según el plan:**

| Tarea | Prioridad | Estado |
| --- | --- | --- |
| H-1: `issued_at` futuro en manifiesto y ESTADO | MEDIA | ✅ |
| B1: emisor autorizado en el manifiesto (cambio de precedencia decidido por ATLAS) | ALTA | ✅ |
| Recorrido en Chrome con publicar, cancelar y los 6 estados (deuda S2-47) | MEDIA | ✅ |
| Demostración TLS con mkcert (deuda D-5) | MEDIA | ✅ Con un límite: la CA no está en el almacén de Windows (abajo) |
| Documentación: verificador, offline, cadena de auditoría y proxy; diagramas actualizados (S3-45) | MEDIA | ✅ Completada en la revisión final (abajo) |
| PWA instalable, filtros y `trust:renew` | BAJA | ✅ |

## Decisiones (E-1 a E-6)

| # | Decisión |
| --- | --- |
| E-1 | La raíz pública va anclada en `apps/web/src/trust/root.public.jwk.json` y se exporta con la CLI |
| E-2 | Precedencia fija (plan §3), con la fila 3 ampliada por B1 |
| E-3 | Service worker escrito a mano que solo guarda el shell; `/api` nunca se guarda |
| E-4 | `AUDIT_HMAC_KEY` solo en `.env`; checkpoints en `~/.alertasegura-lab/audit-checkpoints/`; `pg_advisory_xact_lock` |
| E-5 | La cadena empieza en la fila génesis; los registros anteriores se informan como «sin cadena» |
| E-6 | Proxy propio en Node (`tests/security/tamper-proxy.mjs`), sin dependencias |

## Revisión de las entregas

| Entrega | Agente | Fusión | Pruebas repetidas por ATLAS |
| --- | --- | --- | --- |
| 1 · `verifyAlerta`, H-1, raíz anclada, vectores P04 | MOTO | `8ba588d` | `verification` 220/220, P13 46/46, `trust-cli` 25/25 |
| 2 · PWA `/alertas`, versión mínima, service worker, B1 | MOTO | `da3318e` | `verification` 223/223, web 111/111, build y bundle sin privados |
| 3 · `g3-browser.mjs` (P04, P05, P06, P10) | MOTO | `ca8a1dd` | Escaneo de secretos; raíz commiteada real |
| 4 · Recorrido, PWA instalable, `trust:renew`, corrección de resultado obsoleto | MOTO | `52f3fa5` | web 116/116, `trust-cli` 30/30 |
| 5 · `g3-proxy.mjs` (P11, P06b) | MOTO | `b9ae2b9` | Ejecutado por ATLAS con el proxy real: 6/6 |
| 1 · Cadena HMAC | SHIRO | `7476b6f` | Unitarias 66/66, e2e 176/176 |
| 2 · Checkpoint, `audit:verify`, P08/P08b | SHIRO | `746febd` | Unitarias 79/79, e2e 184/184, `audit:verify` real |
| 3 · `no-store` sin ETag, `tamper-proxy` | SHIRO | `1f26ed7` | e2e 190/190, proxy 11/11 |
| 4 · Demostración TLS | SHIRO | `79e431c` | Escaneo de secretos |

**Hallazgos durante la semana:**

| Hallazgo | Quién | Estado |
| --- | --- | --- |
| Sin red, el detalle podía seguir mostrando VIGENTE con un ESTADO caducado, porque se conservaba el resultado anterior | MOTO | Corregido (`9321df9`) con prueba de reloj falso |
| `ORDER BY seq` ordenaba por el alias de texto (1, 10, 11, …, 2) | SHIRO | Corregido, con una prueba de más de 12 filas |
| Express añadía un ETag débil que permitía revalidar respuestas con `no-store` | SHIRO | Desactivado |
| `emisores_autorizados` del manifiesto no se comprobaba | MOTO lo detectó; ATLAS decidió | Añadido a la fila 3 (B1) |
| `g2-acceptance.mjs` sobrescribía la evidencia de la semana 2 | ATLAS | Opción `--out` añadida |
| La web en un puerto distinto de `WEB_ORIGIN` → login rechazado por CSRF en la aceptación | ATLAS | Error de configuración del entorno de prueba, no del código; es el control funcionando |
| **Revisión final:** la documentación seguía en la semana 1 (S2-44 y S3-45 pendientes). README y guía de inicio sin `AUDIT_HMAC_KEY` (la API no arrancaba desde cero), sin el firmante ni el manifiesto; arquitectura, modelo SQL, diagrama ER de Excalidraw y diagramas de comportamiento sin las tablas ni los flujos de las semanas 2 y 3 | ATLAS | **Corregido**: README, [guía de inicio](../guia-inicio-local.md), [arquitectura](../architecture/README.md), [base de datos](../database/README.md) con el ER nuevo (8 tablas), [diagramas](../diagramas-comportamiento.md) (19, con 3 flujos nuevos), [matriz y riesgos](../threat-model/README.md), [índice de evidencias](README.md) y [pruebas de seguridad](../../tests/security/README.md) |

**Secretos:** ningún valor secreto del `.env` aparece en el código fusionado ni en las evidencias de G3. Se escanearon los
7 valores y los patrones de clave privada PEM y JWK.

## Matriz T1–T11 tras la semana 3

Detalle en [`docs/threat-model`](../threat-model/README.md).

| Estado | Amenazas |
| --- | --- |
| **Mitigado** | T1, T2, T4, T5, T6, T7, T8, T9, T10, T11 (con riesgo residual medido) |
| **Parcial** | T3: falta P14, la ventana de revocación y rotación (semana 4) |

## Riesgos residuales y límites

- **Replay del estado (T11):** un atacante que controle la red y borre los eventos puede sostener una alerta cancelada
  como VIGENTE **hasta 10 min**. Se midieron 582 s. Es el límite de diseño de §07.3 y §13.
- **Truncamiento sin checkpoint (T7):** sin checkpoint, un truncamiento de la cola no se detecta. Hace falta ejecutar
  `pnpm audit:checkpoint` periódicamente.
- **mkcert (opcional, decisión del autor del 2026-11-03):** la CA de mkcert existe, pero no está en el almacén de Windows.
  No se instalará: para las demostraciones públicas se usará **ngrok** y, más adelante, **Vercel**, que ya dan HTTPS con un
  certificado válido. mkcert solo haría más fiel P11 por HTTPS: es la CA *del atacante* de laboratorio. P11 ya está
  aprobada por HTTP, porque lo que se prueba es que la firma protege aunque TLS falle. Las pruebas del navegador de G3
  se hicieron en `localhost`, que el navegador trata como contexto seguro.
- **El manifiesto de demostración dura 24 h:** antes de cada demostración hay que renovarlo con `pnpm trust:renew`.
- **Reloj del dispositivo:** si está manipulado, VENCIDA puede no detectarse. Está fuera de alcance (§02).

## Pendiente para la semana 4 (G4)

- **P12:** latencia de una verificación y de un lote de 500.
- **P14:** revocación y rotación con medición de la ventana, y manifiesto antiguo rechazado.
- **Reporte completo de P01 a P16**, memoria, matrices finales y defensa.
- **Publicación para demostraciones con ngrok** (preparación pendiente: `WEB_ORIGIN` con el dominio de ngrok,
  `COOKIE_SECURE=true`, `TRUST_PROXY=true` y `allowedHosts` en Vite). Vercel queda para después: solo la PWA, porque la
  API, el firmante (P15) y PostgreSQL necesitan un servicio de contenedores.

## Cómo reproducir

```bash
pnpm db:up && pnpm db:deploy && pnpm db:roles && pnpm db:seed
pnpm build:packages && pnpm --filter @alertasegura/api build && pnpm --filter @alertasegura/signer build && pnpm --filter @alertasegura/web build
pnpm trust:renew --hours 24 --out secrets/manifest.json         # manifiesto fresco con la raíz real
# Firmante (PowerShell): $env:SIGNER_PRIVATE_KEY_PATH="$PWD\secrets\signer\private.pem"; node apps\signer\dist\main.js
# API (PowerShell): $env:TRUST_MANIFEST_FILE="$PWD\secrets\manifest.json"; $env:RATE_PUBLISH_LIMIT="500"; node apps\api\dist\main.js
API_TARGET=http://localhost:3000 pnpm --filter @alertasegura/web exec vite preview --port 5173   # puerto = WEB_ORIGIN
node tests/security/g3-browser.mjs --web http://localhost:5173 --root-dir ~/.alertasegura-lab/root
node tests/security/tamper-proxy.mjs --mode <modo> --listen 8443 --target http://localhost:5173 &
node tests/security/g3-proxy.mjs --proxy http://localhost:8443 --mode <modo> --direct http://localhost:5173
node tests/security/g1-acceptance.mjs --out docs/evidence/g3/regresion-g1
docker compose -f infra/compose.yml --env-file .env --profile g2 up -d --build --wait   # para P15
node tests/security/g2-acceptance.mjs --out docs/evidence/g3/regresion-g2
pnpm audit:checkpoint && pnpm audit:verify
```
