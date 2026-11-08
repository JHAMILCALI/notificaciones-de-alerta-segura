# S4-22 · vigencia sin red y repetición P14

## Cambio verificado

La [línea base S4-21](../ejecucion-2026-11-08.md) mostró A `VIGENTE` sin red, aunque v2 ya la había revocado en el laboratorio. Ahora, cuando una lectura falla y la PWA usa su copia guardada, presenta **todas** las alertas como `NO_COMPROBABLE`, incluso si el ESTADO firmado de esa copia aún es fresco. El resultado criptográfico local se conserva aparte para mostrar las firmas, la cadena de confianza y el historial de esa copia. El listado y el detalle avisan que no se puede confirmar la vigencia actual. El script de Chrome exige el nuevo estado para A y B y abre el detalle sin red para comprobar que la evidencia sigue visible.

## Entorno y pasos repetibles

Código base de la corrida: `8ec9aa5`, rama `JHAMILCALI/s4-p14-navegador`; los cambios S4-22 aún no estaban commiteados al medir. Windows 11 10.0.26300, AMD Ryzen 7 7445HS, 16 GB RAM, plan Turbo, Node 24.14.0, pnpm 12.14.0, Chrome 156.0.8078.80, `America/La_Paz`. Chrome y el laboratorio corrieron por loopback en el mismo equipo. Contexto de navegador nuevo por repetición; caché normal, API con `Cache-Control: no-store`. La JWK raíz pública del bundle se verificó contra **la misma corrida** del laboratorio. Las claves privadas y el ancla temporal nunca se copiaron a Git.

Desde la raíz del worktree, iniciar una corrida nueva del laboratorio:

```powershell
pnpm --filter @alertasegura/shared build
pnpm --filter @alertasegura/verification build
node tests/security/g4-trust-lab.mjs --port 0
```

El último comando permanece activo y entrega `api` y `rootPublic` en una línea JSON. En esta ejecución fueron `http://127.0.0.1:56604` y una ruta en el temporal de Windows bajo `alertasegura-p14-NXUADe`. Usar esos dos valores de **la misma línea** para construir y ejecutar:

```powershell
$labApi = '<api de la línea JSON>'
$rootPublic = '<rootPublic de la misma línea JSON>'
$rootBundled = 'apps/web/src/trust/root.public.jwk.json'
$backup = Join-Path $env:TEMP 'p14-root-original.json'
Copy-Item $rootBundled $backup
try {
  Copy-Item $rootPublic $rootBundled -Force
  pnpm --filter @alertasegura/web build
} finally {
  Copy-Item $backup $rootBundled -Force
}
$env:API_TARGET = $labApi
pnpm --filter @alertasegura/web preview --host 127.0.0.1 --port 5174
```

En otra terminal, definir de nuevo `$labApi` y `$rootPublic` con los valores impresos y ejecutar:

```powershell
node tests/security/g4-browser-p14.mjs --lab $labApi --web http://127.0.0.1:5174 --root-public $rootPublic --out docs/evidence/g4/p14/navegador/s4-22 --runs 3
```

La prueba terminó con código **0** y `errors=[]`. `pnpm --filter @alertasegura/web test -- src/features/alertas/AlertasPage.test.tsx` terminó con **23/23**; `pnpm --filter @alertasegura/web test` terminó con **118/118**; `pnpm --filter @alertasegura/web typecheck`, `pnpm --filter @alertasegura/web build` y `node --check tests/security/g4-browser-p14.mjs` terminaron con código **0**. El archivo de ancla de producción volvió a su contenido original antes de guardar la evidencia.

## Resultados observados

[resultado.json](resultado.json) contiene UTC, `performance.now()` del navegador, `t0` y `finish` monotónicos del laboratorio, código de respuesta y versión del manifiesto, entorno y capturas. Cada duración `t0 → finish` usa solo el reloj monotónico del servidor y **incluye** el POST que marca el fin después de detectar A `NO_CONFIABLE`; la recepción y el cambio visible se registran también con el reloj del navegador.

| Corrida | t0 UTC | v2 recibida UTC | A NO CONFIABLE UTC | t0 → finish | Recepción → UI, aprox. |
| --- | --- | --- | --- | ---: | ---: |
| 1 | 22:33:47.996 | 22:34:17.812 | 22:34:18.043 | 30 050,31 ms | 230,7 ms |
| 2 | 22:34:18.788 | 22:34:48.638 | 22:34:48.840 | **30 054,99 ms** | 202,4 ms |
| 3 | 22:34:49.549 | 22:35:19.376 | 22:35:19.576 | 30 032,29 ms | 199,9 ms |

La peor ventana conectada local observada fue **30 054,99 ms**. En las tres corridas A empezó `VIGENTE` con v1 y pasó a `NO_CONFIABLE` con v2, mientras B pasó a `VIGENTE`; [capturas de antes](corrida-1-v1.png) y [después](corrida-1-v2.png), más las corridas [2](corrida-2-v2.png) y [3](corrida-3-v2.png). El rollback a v1 dentro de un perfil que vio v2 mostró `NO_COMPROBABLE` con `MANIFEST_VERSION_TOO_LOW` y versión máxima 2 ([captura](rollback-v1-mismo-perfil.png)). Un perfil nuevo con v2 mostró A `NO_CONFIABLE`, B `VIGENTE` ([captura](perfil-nuevo-v2.png)).

Con v1 guardada, se cortó la red y se activó v2 en el laboratorio. Tras el refresco, **A y B se mostraron `NO_COMPROBABLE`**; el máximo local siguió en 1, apareció el aviso de desconexión y no hubo badge `VIGENTE` ([listado](sin-red-copia-v1.png)). Al abrir A sin red, el detalle conservó las comprobaciones de firma de la copia, con una nota explícita de que no confirman vigencia actual ([detalle](sin-red-detalle-evidencia.png)).

## Límites y riesgos

El cambio evita afirmar vigencia cuando falla la lectura y hay copia guardada. No revoca en un dispositivo desconectado ni le entrega v2: la evidencia offline sigue describiendo v1 y lo indica como tal. Si no hay copia guardada, se muestra el error de conexión. La ventana conectada medida sigue dominada por el refresco de 30 segundos y es local; no incluye publicación, CDN, latencia externa, suspensión de pestañas o dispositivos, ni la caducidad del ESTADO (nueve minutos en este laboratorio). La marca de respuesta y la detección del badge incluyen sobrecarga de Playwright. El coordinador debe repetir la aceptación y decidir el estado de P14; esta medición no declara aprobado el gate.
