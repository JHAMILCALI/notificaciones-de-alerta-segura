# Contrato del laboratorio P14 para S4-21

## Preparación y artefactos

Desde la raíz de un worktree con Node 24 y dependencias instaladas:

```powershell
pnpm --filter @alertasegura/shared build
pnpm --filter @alertasegura/verification build
node --test tests/security/g4-trust-lab.test.mjs
node tests/security/g4-trust-lab.mjs --port 0
```

El último comando crea un directorio nuevo bajo el temporal del sistema, imprime una línea JSON con `dir`, `api`, `rootPublic`, `manifestV1`, `manifestV2`, `alerts`, `rootKeyId`, `keyA`, `keyB` y `results`, y mantiene la API local activa. Se puede pasar `--dir` para elegir un directorio **nuevo fuera de cualquier repositorio** y `--port` para fijar el puerto. Cada ejecución genera una raíz P-256 distinta y las claves A y B. No reutilizar el ancla de confianza del entorno principal. Los PEM privados quedan solo en `<dir>/root` y `<dir>/private`; no copiarlos al repositorio ni a evidencias.

S4-21 consume estos artefactos públicos de **la misma corrida**:

| Campo JSON | Uso |
| --- | --- |
| `rootPublic` | Ancla pública para construir la PWA de ensayo. En el worktree de S4-21, copiar temporalmente a `apps/web/src/trust/root.public.jwk.json` **antes** de `pnpm --filter @alertasegura/web build`; no incluir este cambio en el commit. La aplicación actual fija el ancla en el bundle. |
| `manifestV1` | Sobre firmado v1: A activa, B ausente. Respuesta inicial de la API. |
| `manifestV2` | Sobre firmado v2: A en `revocadas`, B activa, ambas JWK públicas presentes. |
| `alerts` | Sobres sintéticos de ALERTA firmados por A y B e IDs fijos; la API sirve esas alertas y firma un ESTADO fresco en cada lectura. |
| `api` | Destino de `API_TARGET` para el proxy de Vite. Solo escucha en `127.0.0.1`; no requiere BD, credenciales ni firmante principal. |

La PWA usa `GET /api/v1/trust/manifest`, `GET /api/v1/alerts` y `GET /api/v1/alerts/:id` mediante su proxy `/api`. Todas las respuestas llevan `Cache-Control: no-store`. Los cuerpos cumplen `TrustManifestResponseSchema`, `AlertaListResponseSchema` y `AlertaResponseSchema`. La alerta A debe ser **VIGENTE** con v1 y **NO_CONFIABLE** con v2. B debe ser **NO_CONFIABLE** con v1 y **VIGENTE** con v2. La vigencia de cada ALERTA es de 24 horas desde la generación; el ESTADO se renueva por petición durante nueve minutos. Generar una corrida nueva antes de medir.

## Control y reloj

Los controles son solo locales y se invocan desde el script de S4-21 contra la URL `api` impresa; no pasan por el proxy Vite:

| Solicitud | Efecto |
| --- | --- |
| `POST /__lab/manifest/v1` | Sirve v1. Usar antes de cada corrida o para el intento de rollback. No reinicia el almacenamiento de la PWA. |
| `POST /__lab/manifest/v2` | Activa v2 y devuelve `{version:2,t0:{utc,monotonicNs}}`. El servidor marca **t0 después de activar v2**, cuando las siguientes respuestas de `/trust/manifest` ya contienen v2. |
| `GET /__lab/status` | Consulta versión activa y último `t0`. |
| `POST /__lab/mark` | Marca `finish` con el mismo reloj del servidor y devuelve `elapsedMs = finish - t0`. Invocar en cuanto la UI haya mostrado A como **NO_CONFIABLE**. |

`t0.monotonicNs` y `finish.monotonicNs` proceden del mismo proceso (`process.hrtime.bigint()`), por lo que `elapsedMs` mide la ventana conectada del ensayo sin restar relojes de procesos diferentes. Conservar también `utc` y `performance.now()` del navegador para ordenar recepción del manifiesto y cambio visible. `POST /__lab/mark` incluye el tiempo de la petición de cierre; reportar esa cota explícitamente. Para repetir, restablecer v1 y usar un contexto nuevo o limpiar el almacenamiento de la PWA. Para rollback, mantener el contexto que ya verificó v2, volver a servir v1 y comprobar `MANIFEST_VERSION_TOO_LOW`/`NO_COMPROBABLE`. Para desconexión, usar el mismo cliente tras cargar v2 y distinguir la caducidad del ESTADO de la ventana de revocación.

## Alcance

Esta API es un sustituto local de las **lecturas públicas** necesarias para P14; no reproduce la BD, autenticación, publicación ni latencia de una red real. La prueba automatizada usa los verificadores de producción y comprueba firmas, versiones y resultados, pero la medición visual y temporal de la PWA corresponde a S4-21. El servicio NestJS existente relee `TRUST_MANIFEST_FILE` por petición; para repetir allí el escenario se debe arrancar una instancia separada con su propio archivo y BD, nunca apuntar el entorno principal a estas claves.
