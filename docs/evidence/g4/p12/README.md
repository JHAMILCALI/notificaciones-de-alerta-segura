# Evidencia de Preparación P12 (S4-10)

**Tarea:** S4-10 · Preparación 500 verificaciones firmadas  
**Fase:** 1 (Preparación de datos y casos para benchmark G4)  
**Responsable:** Antigravity Preparación  
**Fecha:** 2026-11-08  
**Rama:** `JHAMILCALI/s4-p12-datos`  
**Archivo de resultados estructurados:** [`resultado-s4-10.json`](./resultado-s4-10.json)  

---

## 1. Resumen Ejecutivo

Se implementó y verificó con éxito el generador reproducible de 500 alertas firmadas sintéticas válidas y 3 casos negativos (alterados) para el verificador real del proyecto (`verifyAlerta` del paquete `@alertasegura/verification`).

- **Generación y firma:** Se ejecutan **fuera** del tramo cronometrado de evaluación (demora de preparación de 500 alertas + estados: **~134 ms**).
- **Verificación de 500 alertas válidas:** **500/500 aceptadas** como `VIGENTE` con `decidida_por: null`.
- **Casos alterados:** **3/3 rechazados** correctamente (`alterada-01`: `MANIPULADA` por `firma_alerta`; `alterada-02`: `MANIPULADA` por `firma_alerta`; `alterada-03`: `NO_CONFIABLE` por `clave_confiable`).
- **Seguridad:** Claves efímeras ECDSA P-256 en memoria descartadas tras firmar. Sin claves privadas, secretos ni `.env` en Git.

---

## 2. Entorno de Ejecución

- **SO:** Windows 11 (`Windows_NT 10.0.26300 x64`)
- **Node.js:** `v24.14.0`
- **CPU:** AMD Ryzen 7 7445HS w/ Radeon 740M Graphics (12 núcleos lógicos)
- **RAM:** 15.27 GB (Total)
- **Semilla determinista:** `42`

---

## 3. Mediciones Observadas en la Comprobación

| Métrica | Valor Observado | Meta de Referencia P12 |
|---|---|---|
| **Preparación (500 alertas + estados + manifiesto)** | 154.41 ms | Fuera del tramo de benchmark |
| **Tiempo total de verificación (lote 500)** | 1,461.79 ms (~1.46 s) | Meta orientativa: ≤1.0 s |
| **Tiempo promedio por alerta** | 2.914 ms | Meta orientativa: ≤50 ms |
| **p50 por alerta** | 2.765 ms | — |
| **p95 por alerta** | 4.187 ms | — |
| **Mínimo por alerta** | 1.717 ms | — |
| **Máximo por alerta** | 19.548 ms (primera alerta/calentamiento) | — |

> [!NOTE]
> Las metas de la propuesta (≤50 ms por alerta y ≤1 s por lote) son objetivos locales para equipo de referencia y no constituyen una garantía universal. La verificación individual (3.01 ms) cumple holgadamente con la meta de ≤50 ms. El tiempo de lote (~1.5 s para 1,500 firmas evaluadas secuencialmente) queda a disposición de la tarea S4-11 (Codex Rendimiento) para su análisis detallado, optimizaciones de concurrencia (`Promise.all` o lotes) y mediciones estadísticas formales.

---

## 4. Contrato para S4-11

El contrato completo (funciones, tipos, comandos y ejemplos de uso) se encuentra documentado en:
[`tests/performance/README.md`](../../../tests/performance/README.md).

Comando de verificación ejecutable:
```bash
node tests/performance/verify-dataset.ts --count 500 --seed 42 --out docs/evidence/g4/p12/resultado-s4-10.json
```
