# Reporte de Verificación de Simulación Segura (S4-30)

**Fecha:** 2026-11-08T21:55:30Z  
**Entorno de ejecución:** Windows 11 x64 · Node.js v24.14.0 · Docker v29.4.0 · Chrome disponible  
**Herramienta ejecutora:** `scripts/evidence/g4/regresion.mjs`  
**Comando ejecutado:**
```powershell
node scripts/evidence/g4/regresion.mjs --simular --out-report docs/evidence/g4/regresion-procedimiento/simulacion-verificacion.json
```

---

## 1. Resumen Ejecutivo de la Verificación

| Métrica | Valor Observado | Criterio de Aceptación | Estado |
| :--- | :--- | :--- | :--- |
| **Cobertura de suites de regresión** | 8 suites mapeadas para G1, G2 y G3 | Mapeo integral de pruebas | **CORRECTO** |
| **Enrutamiento dinámico de salidas** | 100% bajo `docs/evidence/g4/regresion-*` | Opciones `--out` dinámicas por suite | **CORRECTO** |
| **Protección evidencia histórica** | Sobrescritura de `g1`, `g2`, `g3` estrictamente bloqueada | Prohibición absoluta de sobrescritura | **CORRECTO** |
| **Validación de rutas y mapeo** | 8/8 suites con rutas de salida seguras | Salidas independientes sin interferencias | **CORRECTO** |
| **Sintaxis y ejecución en vivo** | Pospuesta para S4-31 (requiere levantar pila completa) | Servicios de base de datos, API, proxy y Docker | **PENDIENTE (S4-31)** |

> [!NOTE]
> La simulación de S4-30 valida la corrección de las rutas de salida, la resolución dinámica de `--out`, el mapeo de suites P01–P16 y el aislamiento respecto a las semanas 1–3. La validación sintáctica ejecutable completa y la emisión de veredictos funcionales se realizan en la tarea S4-31 con la pila en vivo.

---

## 2. Detalle de Pasos Validados

### Paso 1: `g1-acceptance` (GATE G1)
- **Pruebas asociadas:** P01, P02a, P02b, P09
- **Comando mapeado:** `node tests/security/g1-acceptance.mjs --base http://localhost:3000/api/v1 --out docs/evidence/g4/regresion-g1`
- **Directorio de salida:** `docs/evidence/g4/regresion-g1` (dinámico según `--out-dir`)
- **Archivos esperados:** `P01.json`, `P02a.json`, `P02b.json`, `P09.json`
- **Validación de ruta:** Salida confinada en G4; no modifica `docs/evidence/g1`.

### Paso 2: `p13-verification` (GATE G1)
- **Pruebas asociadas:** P13 (Interoperabilidad criptográfica)
- **Comando mapeado:** `pnpm --filter @alertasegura/verification exec vitest run -t P13 --reporter=json --outputFile=docs/evidence/g4/regresion-g1/P13-vitest.json`
- **Directorio de salida:** `docs/evidence/g4/regresion-g1`
- **Archivos esperados:** `P13-vitest.json`
- **Validación de ruta:** Salida confinada en G4.

### Paso 3: `g2-acceptance` (GATE G2)
- **Pruebas asociadas:** P02c, P03, P06, P07, P15, P16
- **Comando mapeado:** `node tests/security/g2-acceptance.mjs --base http://localhost:3000/api/v1 --api-container infra-api-1 --pg-container infra-postgres-1 --root-jwk ~/.alertasegura-lab/root/root.public.jwk.json --out docs/evidence/g4/regresion-g2`
- **Directorio de salida:** `docs/evidence/g4/regresion-g2`
- **Archivos esperados:** `P02c.json`, `P03.json`, `P06.json`, `P07.json`, `P15.json`, `P15-salida.txt`, `P16.json`
- **Validación de ruta:** Salida confinada en G4; no modifica `docs/evidence/g2`.

### Paso 4: `g3-browser` (GATE G3)
- **Pruebas asociadas:** P04, P05, P06 (PWA), P10
- **Comando mapeado:** `node tests/security/g3-browser.mjs --web http://localhost:5173 --root-dir ~/.alertasegura-lab/root --out docs/evidence/g4/regresion-g3/navegador`
- **Directorio de salida:** `docs/evidence/g4/regresion-g3/navegador`
- **Archivos esperados:** `resultado.json` y capturas PNG de verificación
- **Validación de ruta:** Salida confinada en G4; no modifica `docs/evidence/g3/navegador`.

### Paso 5: `g3-proxy` (GATE G3)
- **Pruebas asociadas:** P11, P06b
- **Comando mapeado:** `node tests/security/g3-proxy.mjs --proxy http://localhost:8443 --mode pasar --direct http://localhost:5173 --out docs/evidence/g4/regresion-g3/proxy`
- **Directorio de salida:** `docs/evidence/g4/regresion-g3/proxy`
- **Modos válidos del proxy:** `pasar`, `alterar-mensaje`, `alterar-fecha`, `alterar-manifiesto`, `borrar-eventos`, `estado-antiguo` (configurable con `--proxy-mode <modo>`).
- **Archivos esperados:** `resultado-<modo>.json`
- **Validación de ruta:** Salida confinada en G4; no modifica `docs/evidence/g3/proxy`.

### Paso 6: `p08-evidence` (GATE G3)
- **Pruebas asociadas:** P08 (Manipulación de AuditLog detectada por `audit:verify`)
- **Comando mapeado:** `pnpm --filter @alertasegura/database p08:evidence -- --mode p08 --out docs/evidence/g4/regresion-g3/P08.json`
- **Directorio de salida:** `docs/evidence/g4/regresion-g3`
- **Archivos esperados:** `P08.json`
- **Validación de ruta:** Salida confinada en G4; no modifica `docs/evidence/g3/P08.json`.

### Paso 7: `p08b-evidence` (GATE G3)
- **Pruebas asociadas:** P08b (Truncamiento de AuditLog detectado contra checkpoint)
- **Comando mapeado:** `pnpm --filter @alertasegura/database p08:evidence -- --mode p08b --out docs/evidence/g4/regresion-g3/P08b.json`
- **Directorio de salida:** `docs/evidence/g4/regresion-g3`
- **Archivos esperados:** `P08b.json`
- **Validación de ruta:** Salida confinada en G4; no modifica `docs/evidence/g3/P08b.json`.

### Paso 8: `audit-verify-principal` (GATE G3)
- **Pruebas asociadas:** Integridad de cadena de auditoría principal
- **Comando mapeado:** `pnpm audit:checkpoint && pnpm audit:verify > docs/evidence/g4/regresion-g3/audit-verify-principal.txt`
- **Directorio de salida:** `docs/evidence/g4/regresion-g3`
- **Captura:** Redirección controlada del resultado a `audit-verify-principal.txt`.
- **Validación de ruta:** Salida confinada en G4; no modifica `docs/evidence/g3/audit-verify-principal.txt`.

---

## 3. Pruebas Adversas de Ruta: Protección Contra Sobrescritura

Se ejecutaron tres pruebas adversas para intentar forzar la escritura en directorios históricos:

1. **Intento de sobrescritura de G1:**
   ```powershell
   node scripts/evidence/g4/regresion.mjs --simular --out-dir docs/evidence/g1
   ```
   *Resultado:* `Error: [SEGURIDAD] Prohibido sobrescribir evidencia histórica: OUT_G1 (...) apunta a .../docs/evidence/g1` (Código de salida: 1).

2. **Intento de sobrescritura de G2:**
   ```powershell
   node scripts/evidence/g4/regresion.mjs --simular --out-dir docs/evidence/g2
   ```
   *Resultado:* Aborto inmediato por regla de seguridad (Código de salida: 1).

3. **Intento de sobrescritura de G3:**
   ```powershell
   node scripts/evidence/g4/regresion.mjs --simular --out-dir docs/evidence/g3
   ```
   *Resultado:* Aborto inmediato por regla de seguridad (Código de salida: 1).

En todos los casos la protección impidió la ejecución y bloqueó la creación o modificación de archivos.

---

## 4. Control de Fallos en Ejecución en Vivo

El runner `scripts/evidence/g4/regresion.mjs` implementa control estricto de terminación:
- Si se invoca sin `--simular` y falta `.env` o falla alguna de las suites en vivo, devuelve **código de salida 1**.
- Cada fallo se registra individualmente con `failedCount` para evitar reportes falsos positivos en el pipeline de CI/CD.

---

## 5. Conclusiones y Traspaso a S4-31
- La preparación de **S4-30** queda corregida y verificada: rutas dinámicas, opciones `--out` completas, modo explícito de proxy y captura de auditoría listos.
- La ejecución en vivo y la emisión del mapa P01–P16 se realizarán en **S4-31** una vez concluidas las mediciones de rendimiento (S4-11) y confianza (S4-23).
