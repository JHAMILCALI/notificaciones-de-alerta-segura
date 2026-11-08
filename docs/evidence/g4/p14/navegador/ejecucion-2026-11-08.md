# S4-21 · P14 observado en Chrome contra laboratorio local

## Preparación y repetición

Base de código: `f90e853` (merge S4-20 en `feat/semana-4`), rama `JHAMILCALI/s4-p14-navegador`. La medición se ejecutó antes del commit que incorpora este informe. Windows 11 10.0.26300, Ryzen 7 7445HS, 16 GB RAM, plan de energía Turbo, Node 24.14.0, pnpm 12.14.0, Chrome 156.0.8078.80, `America/La_Paz`. El servidor y Chrome corrieron en el mismo equipo, usando loopback; no hubo red externa. Cada repetición usó un contexto nuevo de Chrome, con caché normal y respuestas API `Cache-Control: no-store`. Los sobres de ALERTA, ESTADO y manifiestos fueron sintéticos; los archivos públicos firmados y las claves privadas permanecieron en la raíz temporal de la corrida, fuera de Git. La JWK raíz pública se usó **solo** para construir el bundle de ensayo y fue restaurada antes del commit.

Comandos (PowerShell, desde la raíz del worktree):

```powershell
pnpm --filter @alertasegura/shared build
pnpm --filter @alertasegura/verification build
node --test tests/security/g4-trust-lab.test.mjs
node tests/security/g4-trust-lab.mjs --port 0
```

El último comando queda activo e imprime una línea JSON. En esta corrida, `api` fue `http://127.0.0.1:58178` y `rootPublic` apuntó a una carpeta temporal `alertasegura-p14-fQ2hUY` fuera del repositorio. Para repetir, use **los valores impresos por su propia corrida**:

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

En otra terminal, con el laboratorio y Vite preview activos:

```powershell
node tests/security/g4-browser-p14.mjs --lab $labApi --web http://127.0.0.1:5174 --root-public $rootPublic --out docs/evidence/g4/p14/navegador --runs 3
```

El script verifica que el bundle contenga la JWK pública de **esa** corrida. Abre A `VIGENTE` y B `NO_CONFIABLE` bajo v1, confirma `as_manifest_version_max=1`, activa v2 mediante `POST /__lab/manifest/v2`, registra `t0`, la respuesta HTTP 200 del manifiesto v2, el momento en que la UI muestra A `NO_CONFIABLE`, marca el fin con `POST /__lab/mark`, y comprueba B `VIGENTE` y versión máxima 2. Usa contextos nuevos para las tres repeticiones. Luego prueba rollback a v1 en un perfil que ya vio v2, un perfil recién abierto con v2 y un perfil desconectado después de cargar v1. El script devuelve código 1 si alguna comprobación falla.

## Resultado

Fuente completa: [resultado.json](resultado.json). Los `t0` y `finish` de cada fila son marcas monotónicas del **mismo proceso del laboratorio**; `elapsedMs` incluye la petición `POST /__lab/mark` hecha inmediatamente después de observar el cambio de A. La recepción y observación en Chrome tienen además fecha UTC y `performance.now()` del navegador. Las fechas UTC ayudan a ordenar eventos en esta máquina, pero no se restaron relojes monotónicos de procesos distintos.

| Corrida | t0 UTC | v2 observada en Chrome UTC | A NO CONFIABLE UTC | t0 → marca final | Respuesta → UI, aprox. |
| --- | --- | --- | --- | ---: | ---: |
| 1 | 22:21:02.075 | 22:21:31.777 | 22:21:32.069 | 29 996,83 ms | 292,4 ms |
| 2 | 22:21:32.814 | 22:22:02.661 | 22:22:02.880 | **30 068,68 ms** | 219,5 ms |
| 3 | 22:22:03.563 | 22:22:33.431 | 22:22:33.596 | 30 034,33 ms | 165,0 ms |

**Peor ventana conectada observada: 30 068,68 ms.** La marca de recepción se obtiene del evento de respuesta de Playwright al analizar el sobre; la marca de UI se toma al detectar el badge. Esas dos marcas incluyen latencia de instrumentación y son cotas aproximadas, no tiempos exactos de pintura. El intervalo principal usa el reloj monotónico del laboratorio y termina tras la solicitud de cierre, por lo que es una cota superior cercana de la transición visible. Las capturas de [v1](corrida-1-v1.png) y [v2](corrida-1-v2.png), y las de las corridas [2 antes](corrida-2-v1.png), [2 después](corrida-2-v2.png), [3 antes](corrida-3-v1.png) y [3 después](corrida-3-v2.png), muestran los estados en la PWA.

| Comprobación | Resultado | Evidencia |
| --- | --- | --- |
| Rollback a v1 después de aceptar v2 en el mismo perfil | A y B `NO_COMPROBABLE`, versión máxima 2; detalle `MANIFEST_VERSION_TOO_LOW` | [captura](rollback-v1-mismo-perfil.png), `resultado.json` |
| Perfil nuevo que abre directamente v2 | A `NO_CONFIABLE`, B `VIGENTE`, versión máxima 2 | [captura](perfil-nuevo-v2.png) |
| Perfil que cargó v1 y queda sin red antes de v2 | Tras el siguiente refresco, usa copia v1: A aún `VIGENTE`, B `NO_CONFIABLE`, máximo 1, aviso de desconexión | [captura](sin-red-copia-v1.png) |

La prueba decisiva `node tests/security/g4-browser-p14.mjs ...` terminó con código **0**, `outcome=measured` y ninguna entrada en `errors`. La prueba del laboratorio `node --test tests/security/g4-trust-lab.test.mjs` terminó con código **0**: 3 pruebas aprobadas. La construcción de la PWA terminó con código **0**. El árbol de trabajo volvió a su ancla original antes de registrar estos archivos.

## Alcance y riesgo

La PWA **sí actualiza automáticamente** el manifiesto cuando `useCarga` vuelve a cargar alertas cada 30 segundos. La peor observación local está dominada por ese intervalo. Este ensayo no mide publicación por CDN, latencia de internet, cambios de pestaña en segundo plano ni dispositivos dormidos; la ventana externa podría ser mayor. Tampoco es la caducidad del ESTADO: el laboratorio emite ESTADO fresco por petición, con nueve minutos de vigencia; la política general limita su frescura a unos diez minutos. El perfil sin red puede continuar mostrando A `VIGENTE` mientras su ESTADO v1 guardado siga fresco, incluso después de la revocación servida al resto de clientes. Esta observación duró un ciclo de refresco; no se esperó la expiración del ESTADO. No hay umbral máximo de segundos para P14 en el criterio compartido. El coordinador debe decidir si el intervalo observado requiere S4-22 y repetir la prueba de aceptación; este informe no declara P14 aprobado.
