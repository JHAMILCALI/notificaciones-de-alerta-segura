# GATE G4 · Cumplimiento de la semana 4

**Proyecto:** AlertaSegura · Seguridad de la Información, Bolivia  
**Fecha de cierre:** 2026-11-08  
**Rama evaluada:** `feat/semana-4`  
**Responsable del dictamen:** ATLAS

## Veredicto

**APROBADO CON LÍMITES.** El [mapa de trazabilidad](g4/mapa-p01-p16.md) registra 21 pruebas o variantes aprobadas; P15 quedó completa tras repetir la comprobación A el 2026-11-15. P12 cumple las metas locales en Chrome, el cliente del ciudadano, con poco margen para el lote; Node no cumple la meta del lote. P14 demuestra la revocación y el rechazo de rollback, con una ventana conectada medida de unos 30 segundos **con la pestaña activa**. La comprobación A de P15 se repitió bien el 2026-11-15 (A1–A3, B y C PASS, exit 0). Este dictamen no convierte una prueba omitida o una corrida interrumpida en aprobación.

## Tabla P01–P16

La tabla resume la **evidencia de G4 ya ejecutada**. Los detalles de entorno, procedimiento, variantes y resultados están en el [mapa completo](g4/mapa-p01-p16.md).

| Prueba | Evidencia G4 | Resultado |
| --- | --- | --- |
| P01 | [Regresión de acceso](g4/regresion-g1/P01.json) | Aprobada |
| P02a, P02b, P02c | [Roles](g4/regresion-g1/P02a.json), [publicación](g4/regresion-g1/P02b.json), [propiedad](g4/regresion-g2/P02c.json) | Aprobadas |
| P03 | [Integridad de alerta](g4/regresion-g2/P03.json) | Aprobada |
| P04 | [Navegador, clave revocada](g4/regresion-g3/navegador/resultado.json) | Aprobada |
| P05 | [Navegador, caducidad](g4/regresion-g3/navegador/resultado.json) | Aprobada |
| P06 backend, PWA y P06b | [Backend](g4/regresion-g2/P06.json), [PWA](g4/regresion-g3/navegador/resultado.json), [eventos suprimidos](g4/regresion-g3/proxy/resultado-borrar-eventos.json), [estado antiguo](g4/regresion-g3/proxy/resultado-estado-antiguo.json) | Aprobadas, con ventana de replay |
| P07 | [Permisos SQL](g4/regresion-g2/P07.json) | Aprobada |
| P08 y P08b | [Cadena HMAC](g4/regresion-g3/P08.json), [checkpoint externo](g4/regresion-g3/P08b.json) | Aprobadas, con dependencia del checkpoint |
| P09 | [Límites de tasa](g4/regresion-g1/P09.json) | Aprobada |
| P10 | [Sin red y Service Worker](g4/regresion-g3/navegador/resultado.json) | Aprobada |
| P11 | [Cuatro modos de proxy](g4/regresion-g3/proxy/) | Aprobada |
| P12 | [Medición formal](g4/p12/s4-11.md), [datos](g4/p12/resultado-s4-11.json) | Aprobada en Chrome; lote Node fuera de meta |
| P13 | [Interoperabilidad](g4/regresion-g1/P13-vitest-s4-31.json) | Aprobada |
| P14 | [Revisión independiente](g4/p14/revision/s4-23.md), [datos](g4/p14/revision/resultado.json) | Aprobada con ventana medida |
| P15 | [Corrida G4](g4/regresion-g2/P15.json), [aislamiento B/C](g4/regresion-g2/P15-aislamiento-bc.txt), [repetición A–C](g4/regresion-g2/P15-repeticion-A.txt) | Aprobada: A1–A3, B y C PASS en la repetición |
| P16 | [Tipos de documento](g4/regresion-g2/P16.json) | Aprobada |

## Mediciones y límites decisivos

- **P12:** 500 alertas válidas y tres alteradas rechazadas. En Chrome 156, individual p95 **2,33 ms** frente a ≤ 50 ms; lote p50 **650 ms** y máximo **865 ms** frente a ≤ 1 s. En la otra corrida conservada el máximo llegó a 947 ms: el margen es pequeño y depende de la RAM. Node 24 dio lote p50 **1 563 ms**, fuera de meta. La verificación repetida del manifiesto representa aproximadamente el 38 % del lote de Chrome y el 49 % del de Node. Son mediciones de S4-11, no mediciones nuevas de este cierre.
- **P14:** tres series sobre el laboratorio aislado: peores observaciones **30 069, 30 055 y 30 098 ms**. El último resultado es la repetición independiente S4-23. Se confirmó rollback rechazado, perfil nuevo con A revocada y B activa, y copia sin red en NO COMPROBABLE. El intervalo de ~30 s se observó **con la pestaña activa**; Chrome puede limitar temporizadores en segundo plano. Un cliente sin red conserva el manifiesto previo hasta su caducidad: 24 h en la demo y hasta 7 días según el diseño.
- **P15:** `P15.json` registra `preparation.container = "--pg-container"`; por esa invocación A1 y A3 fallaron sin medir correctamente el contenedor API. B confirmó `EACCES` para UID 10002 y C confirmó lectura por UID 10001. La prueba histórica G2 sí tuvo 6/6, pero no sustituye la repetición G4. En este cierre se intentó construir el perfil G2 con el contenedor correcto; se interrumpió al caer la RAM libre a ~136 MB, antes de ejecutar A. Véase el [registro del intento](g4/s4-40-p15-compose.txt). **Repetición posterior (2026-11-15 20:15, La Paz):** se levantó el perfil g2 con `docker compose --profile g2 up -d --no-build` (imágenes `infra-*` ya construidas, `infra/` sin cambios desde S3) y se ejecutó `bash infra/scripts/p15-api-isolation.sh infra-api-1` con el contenedor correcto: A1 (UID 10002), A2 (sin ruta de secretos), A3 (`ENOENT`), B (`EACCES`) y C (`LEIDA`) PASS, exit 0. Salida en [`P15-repeticion-A.txt`](g4/regresion-g2/P15-repeticion-A.txt). `P15.json` se conserva sin cambios como corrida fallida.

## Matriz final T1–T11

| ID | Amenaza | Estado G4 | Evidencia y límite |
| --- | --- | --- | --- |
| T1 | Publicación sin rol | Mitigada | [P01/P02a/P02b](g4/regresion-g1/) |
| T2 | Alteración de API o BD | Mitigada | [P03/P07](g4/regresion-g2/), [P11](g4/regresion-g3/proxy/) |
| T3 | Firma con clave robada | Mitigada con límites | [P04](g4/regresion-g3/navegador/resultado.json), [P14](g4/p14/revision/s4-23.md); ventana de revocación; P15 aprobada |
| T4 | Alerta caducada | Mitigada | [P05](g4/regresion-g3/navegador/resultado.json); depende del reloj local |
| T5 | Cancelación falsa | Mitigada | [P06](g4/regresion-g2/P06.json) y [PWA](g4/regresion-g3/navegador/resultado.json) |
| T6 | Escritura en publicado | Mitigada | [P07](g4/regresion-g2/P07.json) |
| T7 | Auditoría modificada | Mitigada con dependencia | [P08/P08b](g4/regresion-g3/); truncamiento requiere checkpoint externo previo |
| T8 | Fuerza bruta y abuso | Mitigada en nodo único | [P09](g4/regresion-g1/P09.json); límites en memoria por proceso |
| T9 | Copia obsoleta en PWA | Mitigada | [P10](g4/regresion-g3/navegador/resultado.json); sin red se muestra NO COMPROBABLE |
| T10 | Emisor afecta alerta ajena | Mitigada | [P02c](g4/regresion-g2/P02c.json) |
| T11 | Cancelación suprimida | Mitigada con riesgo residual | [P06b](g4/regresion-g3/proxy/resultado-estado-antiguo.json); replay de al menos 582 s medidos y hasta 599 s por diseño |

Los riesgos residuales centrales son: replay de un ESTADO firmado antiguo hasta el límite de frescura; truncamiento de la cola HMAC sin checkpoint externo; revocación no instantánea para clientes conectados y hasta la caducidad del manifiesto para clientes desconectados. Persisten además los límites de [R-03 y R-04](../threat-model/README.md): rate limiting en memoria de un proceso y posible bloqueo temporal de una cuenta conocida.

## Revisión cruzada, pruebas nuevas e incidentes

- MOTO ejecutó P12 formal; ATLAS revisó sus cifras y corrigió la proporción de coste del manifiesto. MOTO revisó S4-42 de SHIRO. SHIRO revisó la regresión S4-31 de AG-REGRESIÓN. ATLAS repitió P14 en S4-23 y revisó la memoria y el guion de AG-MEMORIA antes del merge `--no-ff`.
- El defecto S4-21 por el que una copia sin red mostraba VIGENTE se corrigió y la repetición S4-23 confirmó NO COMPROBABLE. El e2e nuevo de S4-42 se ejecutó en integración: [16 suites y 191 pruebas aprobadas](g4/s4-40-e2e.txt), exit 0. La repetición ligera del laboratorio P14 dio [3/3 pruebas aprobadas](g4/s4-40-p14-unit.txt), exit 0. Estas dos son las ejecuciones nuevas de este cierre; no se volvió a cronometrar P12 ni a ejecutar la secuencia temporal completa de P14.
- La revisión de `feat/semana-3..feat/semana-4` cubrió 133 archivos, con foco en los cambios de verificación sin red, configuración de hosts, e2e, scripts P12/P14 y evidencia. El escaneo de los nueve valores sensibles presentes en `.env` no encontró coincidencias en el diff; Git no rastrea `.env`, claves `.pem` ni `secrets/`. Los archivos de laboratorio copiados al workspace de integración están ignorados por Git.
- El intento de P15 de este cierre no produjo resultado de la comprobación A. El build de Docker se detuvo por su sesión de proceso al observar ~136 MB de RAM libre; la API y el firmante no se levantaron. No se apagó PostgreSQL, que ya estaba sano antes del intento. No se modificó evidencia G1–G3.

**Decisión:** G4 queda cerrado como **APROBADO CON LÍMITES** en `feat/semana-4`. P15 A quedó resuelta con la repetición del 2026-11-15; los límites restantes son P12 en Node, la ventana de P14 y los riesgos residuales listados arriba. No se fusiona a `main` ni se hace push.
