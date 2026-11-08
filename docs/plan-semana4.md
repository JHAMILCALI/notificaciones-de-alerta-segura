# Plan de la semana 4 — rendimiento, revocación y cierre (GATE G4)

**Proyecto:** AlertaSegura  
**Punto de partida:** `feat/semana-3`, G3 aprobado el 1 de noviembre de 2026.  
**Integración prevista:** `feat/semana-4`.  
**Coordinación:** Codex principal; agentes de Codex y Google Antigravity en copias aisladas.  
**Estado de este documento:** ejecución iniciada en la rama de integración mediante Orca.

La semana termina cuando P12 y P14 tienen mediciones reproducibles, las pruebas P01–P16 están reunidas en un reporte
verificado y el GATE G4 se puede defender con resultados reales. El [cierre de G3](evidence/semana3-cumplimiento.md)
identifica estas obligaciones. Las pruebas de G1, G2 y G3 siguen siendo parte de la aceptación.

## 1. Resultado exigido

| Entrega | Resultado observable | Evidencia mínima |
| --- | --- | --- |
| **P12** | Tiempo de una verificación y de un lote de 500, con resultados correctos | Script repetible, datos de entrada, entorno, p50/p95/máximo y tiempo total |
| **P14** | Rotación y revocación medidas desde que se sirve el manifiesto nuevo hasta que la PWA deja de confiar en la clave anterior | Línea de tiempo, capturas, manifiestos firmados, rechazo de versión antigua y medición de la ventana |
| **Regresión** | G1, G2 y G3 siguen aprobados | Salidas nuevas en `docs/evidence/g4/regresion-*`, sin sobrescribir cierres anteriores |
| **Cierre** | Reporte P01–P16, matriz T1–T11, riesgos residuales y material de defensa | `docs/evidence/semana4-cumplimiento.md` con enlaces a cada resultado |

La propuesta definitiva de cuatro semanas (secciones 10 y 11, PDF conservado por el coordinador)
establece para **P12** las metas locales de **≤50 ms por alerta** y **≤1 s por lote de 500**, que deben contrastarse
con un equipo de referencia documentado; no son una garantía de rendimiento. Para **P14** exige revocar, rotar,
presentar un manifiesto antiguo y medir la demora: la clave revocada debe ser **NO CONFIABLE** después de la
actualización y el rollback debe rechazarse cuando existe una versión previa. No fija una ventana máxima en segundos.
La ventana de replay de estado de G3 fue **582 s**;
P14 mide otra ventana: la de distribución y aceptación del manifiesto de revocación.

## 2. Prioridad, dificultad y reparto

**Prioridad** indica si la tarea bloquea G4: `ALTA` obligatoria, `MEDIA` necesaria para la defensa o la operación,
`BAJA` mejora opcional. **Dificultad** estima el trabajo del agente: `FÁCIL` tarea acotada, `MEDIA` integración de
varios archivos, `ALTA` seguridad, medición o comportamiento entre componentes. Se asignan por separado.

| Responsable | Papel | Archivos bajo su responsabilidad |
| --- | --- | --- |
| **Codex principal** | Contratos, secuencia de tareas, revisión cruzada, integración y decisión G4 | `packages/shared/**`, `docs/plan-semana4.md`, reporte final, matriz y configuración raíz |
| **Antigravity Preparación** | Casos P12 y preparación de regresión, con procedimientos acotados | `tests/performance/fixtures/**`, `scripts/evidence/g4/**`, `docs/evidence/g4/regresion-*/**` |
| **Codex Rendimiento** | P12: benchmark y análisis de resultados | `tests/performance/**`, `docs/evidence/g4/p12/**` |
| **Codex Confianza** | P14: rotación/revocación aislada y contrato del escenario | `tools/trust-cli/**`, `apps/signer/**`, `apps/api/src/modules/trust/**`, `tests/security/g4-trust*`, `docs/evidence/g4/p14/laboratorio/**` |
| **Codex Navegador** | P14 en PWA: refresco, rollback y capturas | `apps/web/**`, `packages/verification/**` solo con contrato aprobado, `tests/security/g4-browser*`, `docs/evidence/g4/p14/navegador/**` |
| **Antigravity Evidencia** | Regresiones, borrador del reporte, defensa y configuración de demo | `scripts/evidence/g4/**`, `docs/evidence/g4/**` según la tarea; configuración de S4-42 después de G4 |

El Codex principal asigna un dueño único a cada archivo compartido. Los agentes entregan ramas y resultados; la
aceptación de cada prueba la repite el integrador. Las tareas de dificultad ALTA de P12 y P14 se asignan a Codex;
Antigravity recibe las tareas FÁCIL y MEDIA.

## 3. Aislamiento y automatización de los agentes

1. Crear `feat/semana-4` desde el cierre validado de `feat/semana-3`, conservando los archivos sin seguimiento del
   usuario. No reutilizar las ramas `s3/*` como ramas de trabajo de S4.
2. Cada agente trabaja en un worktree y rama propios creados desde **Orca**. El coordinador inicia los encargos con
   `orca orchestration worker-start --worktree new-child --agent codex|antigravity`, registra sus Dispatch IDs y
   dirige los cambios por el buzón de Orca. Ningún agente edita simultáneamente la raíz de integración.
3. Leer este plan y el [manifiesto de tareas](coordination/semana4-tareas.json). El prompt de delegación debe incluir
   **un ID**, rama base, rutas permitidas, dependencias satisfechas y prueba de aceptación. Ejemplo:

   ```text
   Ejecuta el ID asignado del manifiesto docs/coordination/semana4-tareas.json en tu worktree.
   Lee docs/plan-semana4.md y docs/evidence/semana3-cumplimiento.md.
   Modifica solo las rutas asignadas. Entrega commits pequeños, comandos y resultados,
   evidencia, riesgos y un resumen de los cambios. No fusiones en feat/semana-4.
   ```

4. Estados de seguimiento de cada tarea: `pendiente → lista → en_curso → revision → aprobada` o `bloqueada`.
   Solo pasa a `lista` cuando todas sus dependencias están `aprobada`; una tarea `revision` espera comprobación del
   Codex principal. El manifiesto JSON es la fuente de IDs, dependencias, dificultad y dueño.
5. La entrega de un agente contiene: commit(s), diff frente a `feat/semana-4`, comandos exactos con código de salida,
   archivos de evidencia y pendientes. El integrador revisa el diff, busca secretos, repite la prueba decisiva y
   fusiona. Después avisa al agente que sincronice su worktree.
6. El coordinador abre una terminal adicional en Orca para revisar el estado y la salida de cada trabajador con
   `orca orchestration worker-read` y `orca terminal read` cuando exista terminal. Las instrucciones y correcciones
   se envían con `orca orchestration send`, sin escribir en la terminal del trabajador. Orca admite los agentes
   `codex` y `antigravity` en `worker-start`; en este equipo también está `agy` 1.5.3, pero Orca conserva el
   seguimiento de las tareas. Antigravity documenta el [uso de worktrees](https://antigravity.google/docs/projects/).

Se ejecutan **como máximo tres agentes trabajadores a la vez** mientras Codex principal coordina. Al comienzo pueden
avanzar Preparación, Confianza y Evidencia; Rendimiento espera los casos de Preparación y Navegador espera S4-20.

### Recursos compartidos

- **Base de datos y puertos:** cada worktree usa su propia BD de laboratorio y puertos. Se mantienen las convenciones
  de S2/S3 (`3100` backend, `3200` frontend) solo si están libres; el integrador registra las asignaciones reales.
- **Claves:** los escenarios P14 usan una **copia temporal** de la raíz de laboratorio fuera de Git y claves nuevas.
  No se revoca la clave del entorno principal para probar. Ningún secreto, `.env`, clave privada o token de ngrok entra
  en commits ni evidencias.
- **Evidencia:** todas las pruebas nuevas escriben en `docs/evidence/g4/`. Los scripts existentes reciben `--out` para
  conservar G1–G3. Cada corrida incluye fecha, commit, entorno y resultado.
- **Conflictos:** `packages/shared`, scripts raíz y contratos los modifica solo el integrador. Cualquier cambio de
  contrato se propone por escrito antes de codificarlo en otro worktree.

## 4. Tareas delegables por fases

El JSON enlazado aporta criterios de aceptación completos. Esta tabla da el orden de ejecución y permite repartir
trabajo sin leer el código de otro agente.

| ID | Fase | Tarea | Prioridad | Dificultad | Responsable | Depende de |
| --- | --- | --- | --- | --- | --- | --- |
| S4-00 | 0 | Recuperar criterio oficial P12/P14, fijar reloj, entorno y contrato de evidencia | ALTA | MEDIA | Codex principal | — |
| S4-01 | 0 | Preparar rama, worktrees, puertos, datos y manifiesto de confianza aislado | ALTA | MEDIA | Codex principal | S4-00 |
| S4-10 | 1 | Generar 500 casos firmados válidos y casos negativos fuera del tramo cronometrado | ALTA | MEDIA | Antigravity Preparación | S4-00, S4-01 |
| S4-11 | 2 | Medir P12 individual y lote 500; guardar muestras y estadísticas | ALTA | ALTA | Codex Rendimiento | S4-10 |
| S4-20 | 1 | Preparar rotación/revocación en laboratorio aislado y manifiestos vN/vN+1 | ALTA | ALTA | Codex Confianza | S4-01 |
| S4-21 | 2 | P14 en navegador: clave revocada, clave nueva, rollback y ventana temporal | ALTA | ALTA | Codex Navegador | S4-20 |
| S4-22 | 2 | Ajustar el refresco del manifiesto si la medición P14 revela una ventana fuera del criterio | ALTA condicional | ALTA | Codex Navegador | S4-21 |
| S4-23 | 3 | Repetir P14 de forma independiente y contrastar la línea de tiempo | ALTA | ALTA | Codex principal | S4-21, S4-22 si aplica |
| S4-30 | 1 | Preparar ejecución de regresión G1–G3 con salidas separadas | ALTA | FÁCIL | Antigravity Evidencia | S4-01 |
| S4-31 | 3 | Ejecutar regresión y recopilar P01–P16 con enlaces, sin cambiar resultados históricos | ALTA | MEDIA | Antigravity Evidencia | S4-11, S4-23, S4-30 |
| S4-32 | 3 | Borrador de memoria, matriz T1–T11 y riesgos residuales | ALTA | MEDIA | Antigravity Evidencia | S4-31 |
| S4-40 | 4 | Revisión de seguridad, pruebas repetidas, fusión y reporte G4 final | ALTA | ALTA | Codex principal | S4-11, S4-23, S4-32 |
| S4-41 | 4 | Guion de defensa y recorrido reproducible de P12/P14 | MEDIA | FÁCIL | Antigravity Evidencia | S4-40 |
| S4-42 | 4 | Preparar configuración y guía de demo HTTPS por ngrok | MEDIA | MEDIA | Antigravity Evidencia | S4-40 |

Se pueden iniciar **S4-10, S4-20 y S4-30 en paralelo** después de S4-01. S4-21 espera los manifiestos de S4-20.
S4-31 espera las mediciones cerradas. S4-22 existe solo si P14 muestra un problema reproducible.

## 5. Pruebas de aceptación

### P12 — medición sin mezclar preparación y ejecución

1. Construir los casos antes de arrancar el cronómetro. Incluir 500 documentos firmados que `verifyAlerta()` acepte;
   comprobar también que una muestra alterada se rechaza.
2. Fijar hardware, versión de Node/Chrome, commit, modo de energía, tamaño de lote y política de caché. Hacer
   calentamiento y al menos 30 repeticiones de la verificación individual; repetir el lote completo varias veces.
3. Medir por separado el coste criptográfico/local y, si se evalúa el flujo completo, la obtención por red. Informar
   tiempos individuales, p50, p95, máximo y total de 500, además de fallos. No contar generación de claves ni firma
   dentro del tiempo de verificación.
4. Comparar las mediciones con las metas propuestas de ≤50 ms/alerta y ≤1 s/lote en el equipo documentado.
   Informar cualquier incumplimiento sin ocultarlo ni presentar la meta como garantía universal.

### P14 — medir el comportamiento que ve el ciudadano

1. En un entorno aislado, crear un manifiesto firmado vN con clave A y alertas válidas. Capturar el estado inicial
   **VIGENTE** y la versión máxima vista por la PWA.
2. Emitir vN+1 que revoque A y active B. Marcar `t0` cuando el manifiesto nuevo **queda disponible por la API**;
   registrar cuándo lo recibe el navegador y cuándo la alerta firmada con A pasa a **NO CONFIABLE**. La diferencia
   `t_fin - t0` es la ventana conectada observada. Medir varias veces y reportar la peor observación.
3. Verificar que una alerta firmada con B se acepta; entregar de nuevo vN después de haber visto vN+1 y comprobar
   el rechazo de rollback. Probar también un cliente recién abierto y uno que estuvo desconectado.
4. Separar la ventana de distribución del manifiesto, la caducidad del ESTADO (10 min) y el riesgo de un dispositivo
   sin red. No presentar un escenario simulado como latencia real de red.
5. Guardar capturas, tiempos monotónicos, respuestas necesarias de la API, versión y resultado del verificador.
   El integrador repite el caso decisivo en otro worktree.

### Regresión y cierre

- G1: P01, P02a, P02b, P09 y P13. G2: P02c, P03, P06 backend, P07, P15 y P16.
- G3: P04, P05, P06 PWA, P06b, P08, P08b, P10 y P11, con sus proxies y checkpoint.
- G4: P12 y P14. El reporte final mapea **P01–P16**, incluidas las variantes `b` y `c`, a archivo, entorno,
  procedimiento, resultado y riesgo residual. Una prueba sin evidencia queda pendiente, no aprobada.
- La matriz T1–T11 solo pasa T3 a “mitigado” si P14 cumple el criterio acordado; de otro modo conserva “parcial” y
  documenta la ventana medida. El riesgo de replay de T11 y la dependencia del checkpoint de T7 se mantienen visibles.

## 6. Política de recorte y bloqueos

1. Se posponen primero S4-42 y el pulido de la defensa. S4-41 puede reducirse a un guion corto.
2. No se recortan P12, P14, la regresión, la revisión independiente ni el reporte P01–P16.
3. Si el refresco de manifiesto necesita un cambio de contrato, S4-22 se detiene hasta que Codex principal lo apruebe
   y publique la nueva interfaz para los dos agentes de P14.
4. Si Antigravity no está disponible al iniciar la ejecución, Codex principal reasigna sus tareas de preparación
   y evidencia a agentes Codex sin cambiar el criterio. Si falta un entorno de laboratorio, se informa la limitación
   y se continúa con la preparación reproducible sin alterar la base principal.

## 7. Inicio y final de cada tarea

Para iniciar: comprobar dependencias, worktree limpio, rutas permitidas, entorno aislado y prompt con ID. Para cerrar:
el agente entrega commits, salida de pruebas, evidencia y riesgos; Codex principal verifica el cambio y marca la
tarea como `aprobada` en su seguimiento. **Ningún agente declara aprobado G4 por sí solo.**

Fuentes del proyecto: propuesta definitiva en `C:\Users\ASUS_TUF\Downloads\AlertaSegura_Propuesta_Definitiva_Seguridad_4_Semanas.pdf`,
[plan S3](plan-semana3.md), [cierre G3](evidence/semana3-cumplimiento.md),
[coordinación existente](coordination/README.md) y [pruebas de seguridad](../tests/security/README.md).
