# Reporte de Verificación de Simulación Segura (S4-30)

**Fecha:** 2026-11-08T21:48:30Z  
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
| **Total de suites simuladas** | 8 suites principales | Cobertura G1, G2 y G3 | **CORRECTO** |
| **Enrutamiento de salidas** | 100% bajo `docs/evidence/g4/regresion-*` | Sin escape fuera de G4 | **CORRECTO** |
| **Protección evidencia histórica** | `g1`, `g2`, `g3` bloqueados | Prohibición absoluta de sobrescritura | **CORRECTO** |
| **Verificación sintáctica de comandos** | 8/8 comandos validados con opciones `--out` reales | Comandos ejecutables sin dependencias ocultas | **CORRECTO** |
| **Detección de precondiciones** | Diagnosticadas para BD, Docker, Chrome, Proxy y API | Matriz documentada | **CORRECTO** |

---

## 2. Detalle de Pasos Validados

### Paso 1: `g1-acceptance` (GATE G1)
- **Pruebas asociadas:** P01, P02a, P02b, P09
- **Comando:** `node tests/security/g1-acceptance.mjs --base http://localhost:3000/api/v1 --out docs/evidence/g4/regresion-g1`
- **Directorio de salida:** `docs/evidence/g4/regresion-g1`
- **Archivos esperados:** `P01.json`, `P02a.json`, `P02b.json`, `P09.json`
- **Validación de ruta:** Salida confinada en G4; no modifica `docs/evidence/g1`.

### Paso 2: `p13-verification` (GATE G1)
- **Pruebas asociadas:** P13 (Interoperabilidad criptográfica)
- **Comando:** `pnpm --filter @alertasegura/verification exec vitest run -t P13 --reporter=json --outputFile=docs/evidence/g4/regresion-g1/P13-vitest.json`
- **Directorio de salida:** `docs/evidence/g4/regresion-g1`
- **Archivos esperados:** `P13-vitest.json`
- **Validación de ruta:** Salida confinada en G4.

### Paso 3: `g2-acceptance` (GATE G2)
- **Pruebas asociadas:** P02c, P03, P06, P07, P15, P16
- **Comando:** `node tests/security/g2-acceptance.mjs --base http://localhost:3000/api/v1 --api-container infra-api-1 --pg-container infra-postgres-1 --root-jwk ~/.alertasegura-lab/root/root.public.jwk.json --out docs/evidence/g4/regresion-g2`
- **Directorio de salida:** `docs/evidence/g4/regresion-g2`
- **Archivos esperados:** `P02c.json`, `P03.json`, `P06.json`, `P07.json`, `P15.json`, `P15-salida.txt`, `P16.json`
- **Validación de ruta:** Salida confinada en G4; no modifica `docs/evidence/g2`.

### Paso 4: `g3-browser` (GATE G3)
- **Pruebas asociadas:** P04, P05, P06 (PWA), P10
- **Comando:** `node tests/security/g3-browser.mjs --web http://localhost:5173 --root-dir ~/.alertasegura-lab/root --out docs/evidence/g4/regresion-g3/navegador`
- **Directorio de salida:** `docs/evidence/g4/regresion-g3/navegador`
- **Archivos esperados:** `resultado.json` y 11 capturas PNG de verificación
- **Validación de ruta:** Salida confinada en G4; no modifica `docs/evidence/g3/navegador`.

### Paso 5: `g3-proxy` (GATE G3)
- **Pruebas asociadas:** P11, P06b
- **Comando:** `node tests/security/g3-proxy.mjs --proxy http://localhost:8443 --direct http://localhost:5173 --out docs/evidence/g4/regresion-g3/proxy`
- **Directorio de salida:** `docs/evidence/g4/regresion-g3/proxy`
- **Archivos esperados:** `resultado-pasar.json`, `resultado-alterar-mensaje.json`, `resultado-alterar-fecha.json`, `resultado-alterar-manifiesto.json`, `resultado-borrar-eventos.json`, `resultado-estado-antiguo.json`
- **Validación de ruta:** Salida confinada en G4; no modifica `docs/evidence/g3/proxy`.

### Paso 6: `p08-evidence` (GATE G3)
- **Pruebas asociadas:** P08 (Manipulación de AuditLog detectada por `audit:verify`)
- **Comando:** `pnpm --filter @alertasegura/database p08:evidence -- --mode p08 --out docs/evidence/g4/regresion-g3/P08.json`
- **Directorio de salida:** `docs/evidence/g4/regresion-g3`
- **Archivos esperados:** `P08.json`
- **Validación de ruta:** Salida confinada en G4; no modifica `docs/evidence/g3/P08.json`.

### Paso 7: `p08b-evidence` (GATE G3)
- **Pruebas asociadas:** P08b (Truncamiento de AuditLog detectado contra checkpoint)
- **Comando:** `pnpm --filter @alertasegura/database p08:evidence -- --mode p08b --out docs/evidence/g4/regresion-g3/P08b.json`
- **Directorio de salida:** `docs/evidence/g4/regresion-g3`
- **Archivos esperados:** `P08b.json`
- **Validación de ruta:** Salida confinada en G4; no modifica `docs/evidence/g3/P08b.json`.

### Paso 8: `audit-verify-principal` (GATE G3)
- **Pruebas asociadas:** Integridad de cadena de auditoría principal
- **Comando:** `pnpm audit:checkpoint && pnpm audit:verify > docs/evidence/g4/regresion-g3/audit-verify-principal.txt`
- **Directorio de salida:** `docs/evidence/g4/regresion-g3`
- **Archivos esperados:** `audit-verify-principal.txt`
- **Validación de ruta:** Salida confinada en G4; no modifica `docs/evidence/g3/audit-verify-principal.txt`.

---

## 3. Prueba de Seguridad: Bloqueo de Sobrescritura Accidental

Se ejecutó deliberadamente una prueba adversa para intentar forzar la escritura en una carpeta histórica:
```powershell
node scripts/evidence/g4/regresion.mjs --simular --out-dir docs/evidence/g1
```

**Resultado obtenido:**
```text
Error: [SEGURIDAD] Prohibido sobrescribir evidencia histórica: OUT_G1 apunta a .../docs/evidence/g1
    at assertSafePath (scripts/evidence/g4/regresion.mjs:86)
```
La ejecución fue abortada de inmediato con código de salida 1 sin crear ni alterar ningún archivo.

---

## 4. Conclusiones y Traspaso a S4-31
- La tarea **S4-30** queda cumplida: rutas, comandos reales, opciones `--out`, precondiciones y herramientas han sido debidamente preparadas y verificadas.
- La ejecución real de las suites y la recopilación del mapa P01–P16 serán realizadas en **S4-31** una vez que las tareas de rendimiento (S4-11) y confianza (S4-23) concluyan.
