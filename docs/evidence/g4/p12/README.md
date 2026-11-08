# Evidencia de Preparación P12 (S4-10)

**Tarea:** S4-10 · Preparación 500 verificaciones firmadas  
**Fase:** 1 (Preparación de datos y casos para benchmark G4)  
**Responsable:** Antigravity Preparación  
**Fecha:** 2026-11-08  
**Rama:** `JHAMILCALI/s4-p12-datos`  
**Commit base de ejecución:** [`3729da43b4389526a6e4af6353f3643eb9950714`](file:///C:/Users/ASUS_TUF/orca/workspaces/alertasegura/s4-p12-datos)  
**Archivo de resultados estructurados:** [`resultado-s4-10.json`](./resultado-s4-10.json)  

---

## 1. Resumen Ejecutivo

Se implementó y verificó el generador reproducible de 500 alertas firmadas sintéticas válidas y 3 casos negativos (alterados) para el verificador real del proyecto (`verifyAlerta` del paquete `@alertasegura/verification`).

- **Generación y firma:** Se ejecutan **fuera** del tramo cronometrado de evaluación (demora de preparación de 500 alertas + estados: **143.18 ms**).
- **Verificación de 500 alertas válidas:** **500/500 aceptadas** como `VIGENTE` con `decidida_por: null` en **1,549.30 ms** (promedio individual: **3.088 ms**).
- **Casos alterados:** **3/3 rechazados** correctamente:
  - `alterada-01-payload-manipulado`: `MANIPULADA` por `firma_alerta`.
  - `alterada-02-firma-corrupta`: `MANIPULADA` por `firma_alerta`.
  - `alterada-03-emisor-no-autorizado`: `NO_CONFIABLE` por `clave_confiable` (regla B1).
- **Seguridad y secretos:** Claves efímeras ECDSA P-256 en memoria descartadas tras firmar. Sin claves privadas, secretos ni `.env` en Git.
- **Protección de evidencia histórica:** El comando `--out` está estrictamente restringido a `docs/evidence/g4/p12/`, bloqueando sobreescrituras accidentales sobre evidencias de G1, G2 y G3.

---

## 2. Entorno de Ejecución

- **SO:** Windows 11 (`Windows_NT 10.0.26300 x64`)
- **Node.js:** `v24.14.0`
- **CPU:** AMD Ryzen 7 7445HS w/ Radeon 740M Graphics (12 núcleos lógicos)
- **RAM:** 15.27 GB (Total)
- **Semilla determinista (`seed`):** `42`
- **Trazabilidad Git:** Capturado con HEAD en `3729da43b4389526a6e4af6353f3643eb9950714` sobre la rama `JHAMILCALI/s4-p12-datos`.

---

## 3. Semilla vs. Claves Efímeras

Es fundamental distinguir el rol de la semilla frente a las claves criptográficas:
1. **Semilla (`seed: 42`):** Gobierna el generador pseudoaleatorio determinista (Mulberry32). Fija de forma 100% reproducible el contenido sintético de los documentos (identificadores UUID v4, departamentos, municipios bolivianos, tipos climáticos, niveles de severidad y redacción de mensajes). Con la misma semilla, el conjunto documental generado es idéntico en cada ejecución.
2. **Claves efímeras (ECDSA P-256):** Por requisitos estrictos de seguridad y realismo criptográfico, los pares de claves (raíz y firmante) se generan en RAM en cada ejecución usando entropía del sistema operativo (`generateKeyPairSync('ec', { namedCurve: 'P-256' })`). Por tanto, cada corrida genera identificadores de clave (`kid`) y firmas digitales frescos sobre el contenido sintético determinista. Ninguna clave privada se serializa, exporta ni persiste en disco/Git.

---

## 4. Mediciones Observadas en la Comprobación

Todas las cifras textuales coinciden exactamente con los registros de [`resultado-s4-10.json`](./resultado-s4-10.json):

| Métrica | Valor Observado | Meta de Referencia P12 |
|---|---|---|
| **Preparación (500 alertas + estados + manifiesto)** | 143.18 ms | Fuera del tramo de benchmark |
| **Tiempo total de verificación (lote 500)** | 1,549.30 ms (~1.55 s) | Meta orientativa: ≤1.0 s |
| **Tiempo promedio por alerta** | 3.088 ms | Meta orientativa: ≤50 ms |
| **p50 por alerta** | 2.870 ms | — |
| **p95 por alerta** | 4.676 ms | — |
| **Mínimo por alerta** | 1.898 ms | — |
| **Máximo por alerta** | 16.198 ms (primera alerta/calentamiento) | — |

> [!NOTE]
> Las metas de la propuesta (≤50 ms por alerta y ≤1 s por lote) son objetivos locales para equipo de referencia y no constituyen una garantía universal. La verificación individual (3.088 ms) cumple holgadamente con la meta de ≤50 ms. El tiempo de lote (~1.55 s para 1,500 firmas evaluadas secuencialmente) queda a disposición de la tarea S4-11 (Codex Rendimiento) para su análisis detallado, optimizaciones de concurrencia (`Promise.all` o lotes) y mediciones estadísticas formales.

---

## 5. Validación de Restricción de Ruta (`--out`)

Para garantizar que ninguna corrida de rendimiento sobrescriba evidencias históricas de G1, G2 o G3:
- **Intento en ruta histórica (rechazado con código 1):**
  ```bash
  node tests/performance/verify-dataset.ts --out docs/evidence/g1/e2e-jest.json
  # [Error de Seguridad] La ruta de salida '--out' (docs/evidence/g1/e2e-jest.json) queda fuera del directorio permitido (docs\evidence\g4\p12).
  # Para proteger la evidencia histórica de G1, G2 y G3, solo se permite escribir bajo docs/evidence/g4/p12/.
  ```
- **Ruta permitida bajo `docs/evidence/g4/p12/` (ejecución exitosa, salida 0):**
  ```bash
  node tests/performance/verify-dataset.ts --count 500 --seed 42 --out docs/evidence/g4/p12/resultado-s4-10.json
  ```

---

## 6. Contrato para S4-11

El contrato completo (funciones, tipos, comandos y ejemplos de uso) se encuentra documentado en:
[`tests/performance/README.md`](../../../../tests/performance/README.md).
