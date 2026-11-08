# Entornos y protocolo de evidencia de G4

- **Base de integración:** `feat/semana-4`, worktree Orca `semana4-integracion`, creado desde `feat/semana-3` en `d21924b`.
- **Fuente de aceptación:** propuesta definitiva de seguridad de cuatro semanas, secciones 10 y 11, PDF local del coordinador. P12 propone ≤50 ms por alerta y ≤1 s por lote de 500 en equipo de referencia documentado. Son metas locales, no una garantía. P14 exige revocación, rotación, medición de demora y rechazo del manifiesto anterior si el cliente ya vio la versión nueva; no indica un máximo de segundos.
- **Relojes:** `performance.now()` o `process.hrtime.bigint()` para duraciones, junto con fecha UTC para ordenar eventos entre procesos. Registrar zona horaria, desfase observado entre equipos y fuente del tiempo. No restar marcas monotónicas de procesos distintos.
- **Formato:** cada corrida conserva commit, versión de Node y navegador, CPU/RAM/SO, modo de energía, configuración de caché, entradas o semilla, comando exacto, salida y criterio evaluado. Guardar salidas nuevas bajo `docs/evidence/g4/`; nunca sobrescribir evidencia G1–G3.
- **Aislamiento:** cada trabajador recibe un worktree Orca nuevo. Las claves P14 son de laboratorio y quedan fuera de Git; no revocar la raíz usada por el entorno principal. Usar BD y puertos propios por trabajador. Al iniciar, 3100, 3200, 3101 y 3201 no estaban escuchando; cada trabajador verificará disponibilidad antes de reservarlos.
- **Seguridad de entrega:** sin `.env`, claves privadas, tokens ni datos reales en commits o evidencia. El integrador revisa el diff, repite la prueba decisiva y registra el veredicto.

## Worktrees asignados

| Tarea | Agente | Worktree Orca | Despacho |
| --- | --- | --- | --- |
| S4-10 | Antigravity | `s4-p12-datos` | `ctx_e4d003428413` |
| S4-20 | Codex | `s4-p14-confianza` | `ctx_695e057f5900` |
| S4-30 | Antigravity | `s4-regresion` | `ctx_65562e758498` |
| S4-21 | Codex | `s4-p14-navegador` | `ctx_4482a949a421` |
| S4-11 | Codex | `s4-p12-rendimiento` | `ctx_3fc9118e97a9` |
| S4-22 | Codex | `s4-p14-navegador` | `ctx_9f4ce2d80ac4` |

Run Orca: `run_8dfbac084569`. Terminal adicional de seguimiento: `G4 monitor`. Los tres
trabajadores deben registrar sus puertos y bases de laboratorio efectivos antes de ejecutar pruebas que los usen.
El inicio de S4-20 quedó inicialmente como `turn_start_unobserved` en Orca; el transcript confirmó que Codex
recibió la tarea y está inspeccionando el código. No se reenvió el despacho para evitar duplicar el trabajo.
S4-20 se integró después de repetir sus tres pruebas. El inicio de S4-21 también quedó como
`turn_start_unobserved`; el coordinador conserva el despacho y espera evidencia de inicio o entrega,
sin duplicar la tarea.
S4-10 se integró tras comprobar 500 casos válidos, tres rechazos y bloqueo de rutas históricas.
S4-30 se integró tras repetir P13 con el runner de Windows (código 0); la regresión completa
G1–G3 sigue asignada a S4-31. La suite del proxy requiere certificados TLS para los seis modos.
El primer inicio de S4-11 (`ctx_0c3871de0612`) falló antes de lanzar agente por
`terminal_surface_ownership_unavailable`; Orca conservó el worktree y el reintento de la misma tarea
en ese worktree quedó listo con `ctx_3fc9118e97a9`.
El despacho S4-21 quedó inicialmente `turn_start_unobserved`; la indicación enviada por Orca
permitió recibir su entrega sin duplicar el encargo.
S4-21 entregó tres ventanas conectadas de 29 996,83, 30 068,68 y 30 034,33 ms, junto con
rollback correcto. La captura sin red mostró indebidamente A como VIGENTE bajo la copia v1;
S4-22 corrige ese estado antes de la repetición independiente P14.
