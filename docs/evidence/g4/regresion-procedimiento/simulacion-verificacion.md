# Reporte de Verificación de Simulación Segura y Ejecución Controlada (S4-30)

**Fecha de actualización:** 2026-11-08T22:05:00Z  
**Entorno de ejecución:** Windows 11 x64 · Node.js v24.14.0 · Docker v29.4.0 · Google Chrome disponible  
**Herramienta ejecutora:** `scripts/evidence/g4/regresion.mjs`  

---

## 1. Resumen Ejecutivo de la Verificación

| Métrica | Valor Observado | Criterio de Aceptación | Estado |
| :--- | :--- | :--- | :--- |
| **Invocación portable de pnpm en Windows** | `resolvePnpmCommand()` ejecutando entrypoint JS sin shell | Evita ENOENT/EINVAL y vulnerabilidades DEP0190 | **CORRECTO** |
| **Paso seguro P13 ejecutado realmente** | 46 pruebas aprobadas (0 fallos, 177 omitidas ajenas) | Archivo generado en `docs/evidence/g4/regresion-g1/P13-vitest.json` | **EJECUTADO Y APROBADO** |
| **Configuración de proxy en simulación** | `--proxy-mode all` usa `--spawn --modes ...` (6 modos); modo individual advierte control parcial | Cobertura P11/P06b completa modelada sin rechazos de sintaxis | **CORRECTO** |
| **Enrutamiento dinámico de salidas** | 100% bajo `docs/evidence/g4/regresion-*` | Opciones `--out` dinámicas por suite | **CORRECTO** |
| **Protección evidencia histórica** | Sobrescritura de `g1`, `g2`, `g3` estrictamente bloqueada | Prohibición absoluta de sobrescritura | **CORRECTO** |
| **Ejecución en vivo G1, G2 y G3 completa** | Pospuesta para S4-31 (requiere levantar pila de BD, API, Web y Docker) | Delimitación estricta de responsabilidades S4-30 vs S4-31 | **PENDIENTE (S4-31)** |

---

## 2. Ejecución Real Realizada: Paso Seguro P13

Para verificar de forma empírica y reproducible la resolución de `pnpm` sin shell ni interpolación de argumentos en Windows Node 24, se ejecutó en vivo el paso criptográfico independiente `p13-verification`:

```powershell
node scripts/evidence/g4/regresion.mjs --step p13-verification
```

### Salida observada:
```text
========================================================================
   EJECUCIÓN EN VIVO DE REGRESIÓN G4
   Nota: La preparación y simulación de S4-30 se realiza con `--simular`.
========================================================================

>>> Ejecutando [p13-verification] (G1): P13: Interoperabilidad criptográfica Node.js <-> Web Crypto nativo
JSON report written to C:/Users/ASUS_TUF/orca/workspaces/alertasegura/s4-regresion/docs/evidence/g4/regresion-g1/P13-vitest.json
✔ Paso [p13-verification] completado exitosamente.

[ÉXITO] Todos los pasos seleccionados se completaron sin errores.
```
* **Archivo de evidencia real generado:** [`docs/evidence/g4/regresion-g1/P13-vitest.json`](file:///C:/Users/ASUS_TUF/orca/workspaces/alertasegura/s4-regresion/docs/evidence/g4/regresion-g1/P13-vitest.json) (73.8 KB, 46 pruebas passed, `success: true`).
* **Demostración de corrección de pnpm:** La invocación no produjo `ENOENT` ni `EINVAL`, ni advertencias de deprecación `DEP0190`, validando el funcionamiento en Windows Node 24.

---

## 3. Configuración del Proxy en Simulación

Se validaron los dos comportamientos del proxy:

### 3.1. Cobertura Completa Multi-Modo (`--proxy-mode all`, por defecto)
```powershell
node scripts/evidence/g4/regresion.mjs --simular --out-report docs/evidence/g4/regresion-procedimiento/simulacion-verificacion.json
```
* **Comando mapeado:**
  `node tests/security/g3-proxy.mjs --spawn --target http://localhost:5173 --cert secrets/tls/localhost.pem --key secrets/tls/localhost-key.pem --modes pasar,alterar-mensaje,alterar-fecha,alterar-manifiesto,borrar-eventos,estado-antiguo --out docs/evidence/g4/regresion-g3/proxy`
* **Archivos esperados:** Los 6 resultados JSON (`resultado-pasar.json`, `resultado-alterar-mensaje.json`, `resultado-alterar-fecha.json`, `resultado-alterar-manifiesto.json`, `resultado-borrar-eventos.json`, `resultado-estado-antiguo.json`).
* **Resolución de sintaxis:** No pasa `--mode all` a `--proxy` (que era rechazado por `g3-proxy.mjs`), sino `--spawn` con `--modes` de laboratorio.
* **Estado de cobertura:** La cobertura P11/P06b completa queda explícitamente marcada como **PENDIENTE DE EJECUCIÓN LIVE EN S4-31**.

### 3.2. Modo de Control Parcial (`--proxy-mode pasar`)
```powershell
node scripts/evidence/g4/regresion.mjs --simular --proxy-mode pasar
```
* **Comando mapeado:**
  `node tests/security/g3-proxy.mjs --proxy http://localhost:8443 --mode pasar --direct http://localhost:5173 --out docs/evidence/g4/regresion-g3/proxy`
* **Advertencia registrada:**
  `AVISO: El modo 'pasar' evalúa únicamente un escenario aislado. NO constituye cobertura completa de P11/P06b (requiere los 6 modos en S4-31).`

---

## 4. Pruebas Adversas de Ruta

Se confirmó que la protección de inmutabilidad histórica rechaza cualquier intento de sobrescribir `g1`, `g2` o `g3`:
1. `node scripts/evidence/g4/regresion.mjs --simular --out-dir docs/evidence/g1` → Error de seguridad y salida 1.
2. `node scripts/evidence/g4/regresion.mjs --simular --out-dir docs/evidence/g2` → Error de seguridad y salida 1.
3. `node scripts/evidence/g4/regresion.mjs --simular --out-dir docs/evidence/g3` → Error de seguridad y salida 1.

---

## 5. Delimitación y Traspaso a S4-31
* **S4-30:** Concluye con el runner reparado y verificado (invocación pnpm segura en Windows, soporte proxy corregido, rutas dinámicas y P13 verificado en vivo).
* **S4-31:** Asume la ejecución live integral de G1, G2 y G3, la ejecución de los 6 modos del proxy y la consolidación del mapa P01–P16 una vez completadas las tareas S4-11 y S4-23.
