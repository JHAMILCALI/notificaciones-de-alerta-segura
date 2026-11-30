# Evidencia

Resultados verificables de pruebas, mediciones y controles P01–P16.

| Semana | Gate | Reporte | Evidencias |
| --- | --- | --- | --- |
| 1 | G1 (P01, P02a, P02b, P09, P13) | [semana1-cumplimiento.md](semana1-cumplimiento.md) | [`g1/`](g1/): un JSON por prueba (pasos, esperado, observado, estado) y `logs/` con la salida real de cada comando |
| 2 | G2 (P02c, P03, P06, P07, P15, P16) | [semana2-cumplimiento.md](semana2-cumplimiento.md) | [`g2/`](g2/): un JSON por prueba, salidas de P07 y P15, y la regresión de G1 |
| 3 | G3 (P04, P05, P06, P06b, P08, P08b, P10, P11) | [semana3-cumplimiento.md](semana3-cumplimiento.md) | [`g3/`](g3/): navegador (`navegador/`, `recorrido/`), proxy (`proxy/`, con los logs del proxy), P08/P08b, TLS, regresión de G1 y G2 y `audit:verify` de la base principal |

Las evidencias no contienen contraseñas: las cookies aparecen truncadas y las credenciales del seed se leen del `.env` local, que no se versiona.
