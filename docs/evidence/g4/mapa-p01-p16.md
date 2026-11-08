# Mapa de Trazabilidad y Evidencia P01–P16 (GATE G4)

**Proyecto:** AlertaSegura  
**Hito:** GATE G4 (Rendimiento, Revocación, Regresión y Cierre)  
**Fecha de Ejecución:** 2026-11-08  
**Rama:** `JHAMILCALI/s4-ag-regresion` (worktree Orca derivado de `feat/semana-4`)  
**Responsable:** AG-REGRESIÓN (Antigravity S4-31)  
**Revisión:** SHIRO (Backend)  
**Coordinación:** ATLAS  

---

## 1. Entorno de Ejecución y Parámetros de Aislamiento

La batería de regresión se ejecutó en un entorno completamente aislado para garantizar cero interferencias con las mediciones de rendimiento de MOTO (P12) y el estado global del sistema:

- **Sistema Operativo:** Windows 11 (`Windows_NT 10.0.26300 x64`), Node.js `v24.14.0`, pnpm `12.14.0`.
- **Navegador:** Google Chrome Headless `156.0.8078.80` automatizado mediante `playwright-core` `v1.56.1`.
- **Base de Datos Principal:** PostgreSQL 17 en contenedor `infra-postgres-1` (puerto host `5433`), utilizando la base de datos propia `alertasegura_g4` creada exclusivamente para esta regresión, con migraciones desplegadas (`pnpm db:deploy`), roles asignados (`pnpm db:roles`) y semilla inicializada (`pnpm db:seed`).
- **Bases de Datos Desechables:** PostgreSQL dinámico para P08 (`alertasegura_p08_*`) y P08b (`alertasegura_p08b_*`), creadas y destruidas automáticamente por el runner.
- **Servicio API:** Instancia propia compilada en `dist/main.js` escuchando en el puerto `3300`, con origen web `http://localhost:5300`, prefijo `/api/v1` y reiniciada obligatoriamente entre G1 y G2 para limpiar contadores de rate limiting en memoria.
- **Servicio Firmante:** Instancia compilada en `apps/signer/dist/main.js` enlazada a la named pipe aislada `\\.\pipe\alertasegura-signer-g4`, cargando la clave privada ECDSA P-256 de laboratorio.
- **Servicio Web PWA:** Servidor de producción `vite preview` escuchando en el puerto `5300`, con proxy `/api` redirigiendo hacia `http://localhost:3300`, permitiendo el registro y funcionamiento real del Service Worker.
- **Proxies de Manipulación:** Herramienta `tests/security/tamper-proxy.mjs` ejecutada en el puerto `8543` apuntando a `http://localhost:5300` para los 6 modos de ataque.
- **Manifiesto de Laboratorio:** Manifiesto firmado por la raíz real de laboratorio (`~/.alertasegura-lab/root`) emitido en versión **v5** con los identificadores de emisor 1 (`850b6a6e-0253-4df4-8974-c11e8e402c55`) y emisor 2 (`455a6698-14bc-4803-99c7-d8803d180a61`) dados de alta en `alertasegura_g4`.
- **Aislamiento de Secretos:** Cero secretos, tokens, credenciales o archivos `.env` versionados en Git.

---

## 2. Tabla Consolidada de Pruebas P01–P16 (con Variantes)

| Prueba | Qué demuestra | Evidencia (Archivo) | Procedimiento / Comando | Resultado | Estado | Quién la ejecutó |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **P01** | Login seguro, credenciales inválidas (401), cookies HttpOnly/SameSite=Strict/Path=/, ausencia de `passwordHash`, roles RBAC (ADMIN/AUDITOR/EMISOR), provisión por script de laboratorio auditada e invalidación de sesión al logout. | [`regresion-g1/P01.json`](./regresion-g1/P01.json) | `node tests/security/g1-acceptance.mjs --base http://127.0.0.1:3300/api/v1 --out docs/evidence/g4/regresion-g1` | 18/18 comprobaciones OK | **APROBADO** | AG-REGRESIÓN (S4-31) |
| **P02a** | Creación de borradores con campos territoriales de Bolivia (D-4) y rechazo estricto (401) de solicitudes de publicación y lectura provenientes de usuarios anónimos (con y sin token CSRF). | [`regresion-g1/P02a.json`](./regresion-g1/P02a.json) | `node tests/security/g1-acceptance.mjs --base http://127.0.0.1:3300/api/v1 --out docs/evidence/g4/regresion-g1` | 4/4 comprobaciones OK | **APROBADO** | AG-REGRESIÓN (S4-31) |
| **P02b** | Control positivo de publicación real (201) de alerta meteorológica firmada digitalmente; rechazo de publicación por AUDITOR (403), ADMIN (403) y emisor no propietario (403); validación estricta de CSRF/Origin y registro en auditoría. | [`regresion-g1/P02b.json`](./regresion-g1/P02b.json) | `node tests/security/g1-acceptance.mjs --base http://127.0.0.1:3300/api/v1 --out docs/evidence/g4/regresion-g1` | 10/10 comprobaciones OK | **APROBADO** | AG-REGRESIÓN (S4-31) |
| **P02c** | Aislamiento horizontal de emisores: emisor B intenta cancelar una alerta creada por emisor A → rechazo 403 (CANCEL_DENIED); auditoría registra intento y alerta permanece VIGENTE. | [`regresion-g2/P02c.json`](./regresion-g2/P02c.json) | `node tests/security/g2-acceptance.mjs --base http://127.0.0.1:3300/api/v1 --api-container "" --pg-container infra-postgres-1 --out docs/evidence/g4/regresion-g2` | 6/6 comprobaciones OK | **APROBADO** | AG-REGRESIÓN (S4-31) |
| **P03** | Integridad criptográfica ante alteración de mensaje, fecha de expiración, severidad o departamento servidos por API; verificación de coincidencia exacta de bytes (`bytea`) y SHA-256 en PostgreSQL. | [`regresion-g2/P03.json`](./regresion-g2/P03.json) | `node tests/security/g2-acceptance.mjs --base http://127.0.0.1:3300/api/v1 --api-container "" --pg-container infra-postgres-1 --out docs/evidence/g4/regresion-g2` | 8/8 comprobaciones OK | **APROBADO** | AG-REGRESIÓN (S4-31) |
| **P04** | Revocación de clave en caliente mediante emisión de manifiesto v6 en navegador real; transición inmediata a NO CONFIABLE sin renderizar el texto de la alerta y retención de la versión máxima. | [`regresion-g3/navegador/resultado.json`](./regresion-g3/navegador/resultado.json) (capturas `04-p04-no-confiable.png`, `05-p04-evidencia.png`) | `node tests/security/g3-browser.mjs --web http://localhost:5300 --root-dir ~/.alertasegura-lab/root --out docs/evidence/g4/regresion-g3/navegador` | 4/4 comprobaciones OK | **APROBADO** | AG-REGRESIÓN (S4-31) |
| **P05** | Caducidad temporal: avance del reloj virtual (`page.clock`) más allá de `expira_en` → estado VENCIDA en panel ciudadano con evidencia mostrando firma intacta (✅) y vigencia expirada (❌). | [`regresion-g3/navegador/resultado.json`](./regresion-g3/navegador/resultado.json) (capturas `06-p05-vencida.png`, `07-p05-evidencia.png`) | `node tests/security/g3-browser.mjs --web http://localhost:5300 --root-dir ~/.alertasegura-lab/root --out docs/evidence/g4/regresion-g3/navegador` | 3/3 comprobaciones OK | **APROBADO** | AG-REGRESIÓN (S4-31) |
| **P06** (Backend) | Cancelación legítima por emisor genera evento firmado; eventos falsificados con claves ajenas o hash alterado son rechazados; historial de cancelaciones visible en consulta pública. | [`regresion-g2/P06.json`](./regresion-g2/P06.json) | `node tests/security/g2-acceptance.mjs --base http://127.0.0.1:3300/api/v1 --api-container "" --pg-container infra-postgres-1 --out docs/evidence/g4/regresion-g2` | 9/9 comprobaciones OK | **APROBADO** | AG-REGRESIÓN (S4-31) |
| **P06** (PWA) | Cancelación ciudadana desde la UI web y rechazo en navegador de eventos manipulados o con clave no confiable; la alerta se mantiene VIGENTE. | [`regresion-g3/navegador/resultado.json`](./regresion-g3/navegador/resultado.json) (capturas `08-p06-cancelada-en-panel.png`, `09-p06-cancelada-detalle.png`, `10-p06-evento-falsificado.png`) | `node tests/security/g3-browser.mjs --web http://localhost:5300 --root-dir ~/.alertasegura-lab/root --out docs/evidence/g4/regresion-g3/navegador` | 3/3 comprobaciones OK | **APROBADO** | AG-REGRESIÓN (S4-31) |
| **P06b** | Resistencia ante proxy malicioso: borrado de eventos mantiene estado CANCELADA gracias al ESTADO firmado; replay de ESTADO antiguo mantiene VIGENTE durante ventana acotada (582 s ≤ 600 s) y transiciona a NO COMPROBABLE. | [`regresion-g3/proxy/resultado-borrar-eventos.json`](./regresion-g3/proxy/resultado-borrar-eventos.json), [`regresion-g3/proxy/resultado-estado-antiguo.json`](./regresion-g3/proxy/resultado-estado-antiguo.json) (capturas asociadas) | `node tests/security/g3-proxy.mjs --proxy http://localhost:8543 --mode borrar-eventos|estado-antiguo --direct http://localhost:5300 --out docs/evidence/g4/regresion-g3/proxy` | 8/8 comprobaciones OK | **APROBADO** | AG-REGRESIÓN (S4-31) |
| **P07** | Inmutabilidad SQL: rol `alertasegura_app` recibe error 42501 (permission denied) ante cualquier intento de UPDATE, DELETE o TRUNCATE sobre `AlertaPublicada`, `EventoAlerta`, `EstadoAlerta`, `AuditLog` y `ClavePublica`; métodos PUT/PATCH/DELETE en API devuelven 404. | [`regresion-g2/P07.json`](./regresion-g2/P07.json) | `node tests/security/g2-acceptance.mjs --base http://127.0.0.1:3300/api/v1 --api-container "" --pg-container infra-postgres-1 --out docs/evidence/g4/regresion-g2` | 20/20 comprobaciones OK | **APROBADO** | AG-REGRESIÓN (S4-31) |
| **P08** | Detección de alteración e inserción maliciosa en bitácora HMAC (`AuditLog`) mediante `audit:verify` en base desechable (`alertasegura_p08_*`); el verificador reporta código 1 y localiza con precisión `BAD_MAC@10` y `BAD_MAC@22`. | [`regresion-g3/P08.json`](./regresion-g3/P08.json) | `pnpm --filter @alertasegura/database p08:evidence -- --mode p08 --out ../../docs/evidence/g4/regresion-g3/P08.json` | 9/9 pasos OK, salida código 1 detectando manipulación | **APROBADO** | AG-REGRESIÓN (S4-31) |
| **P08b** | Detección de truncamiento en bitácora HMAC mediante checkpoint externo (`TRUNCATED@18`); límite documentado: sin checkpoint la cadena truncada pasa. | [`regresion-g3/P08b.json`](./regresion-g3/P08b.json) | `pnpm --filter @alertasegura/database p08:evidence -- --mode p08b --out ../../docs/evidence/g4/regresion-g3/P08b.json` | 10/10 pasos OK, truncamiento detectado | **APROBADO** | AG-REGRESIÓN (S4-31) |
| **P09** | Rate limiting por cuenta (5 intentos fallidos 401 y el 6to 429 con `Retry-After: 900`), por IP (intento 11 devuelve 429) y por usuario autenticado (120 peticiones permitidas, 121 devuelve 429); evento `RATE_LIMITED` registrado en auditoría. | [`regresion-g1/P09.json`](./regresion-g1/P09.json) | `node tests/security/g1-acceptance.mjs --base http://127.0.0.1:3300/api/v1 --out docs/evidence/g4/regresion-g1` | 6/6 comprobaciones OK | **APROBADO** | AG-REGRESIÓN (S4-31) |
| **P10** | Modo sin conexión: Service Worker en build de producción sirve 9 URLs de shell sin almacenar en caché `/api`; sin red y con ESTADO caducado la alerta pasa a NO COMPROBABLE con aviso de copia guardada; recarga sin conexión sirve la UI offline. | [`regresion-g3/navegador/resultado.json`](./regresion-g3/navegador/resultado.json) (capturas `11-p10-sin-red-no-comprobable.png`, `12-p10-recarga-sin-red.png`) | `node tests/security/g3-browser.mjs --web http://localhost:5300 --root-dir ~/.alertasegura-lab/root --out docs/evidence/g4/regresion-g3/navegador` | 6/6 comprobaciones OK | **APROBADO** | AG-REGRESIÓN (S4-31) |
| **P11** | Interceptación de red en 6 modos: en todos ellos el JS servido por el proxy es idéntico al directo (mismo SHA-256) y contiene la raíz anclada; detección de manipulación de mensajes y fechas como MANIPULADA; manifiesto alterado resulta en NO COMPROBABLE sin elevar versión recordada. | [`regresion-g3/proxy/`](./regresion-g3/proxy/) (`resultado-pasar.json`, `resultado-alterar-mensaje.json`, `resultado-alterar-fecha.json`, `resultado-alterar-manifiesto.json`) | `node tests/security/g3-proxy.mjs --proxy http://localhost:8543 --mode <modo> --direct http://localhost:5300 --out docs/evidence/g4/regresion-g3/proxy` | 4/4 modos P11 OK (16 comprobaciones) | **APROBADO** | AG-REGRESIÓN (S4-31) |
| **P12** | Rendimiento y benchmark de verificación criptográfica: evaluación pura de 500 alertas firmadas sintéticas válidas y 3 casos negativos alterados fuera del tiempo de preparación. | [`g4/p12`](./p12/) (archivos `README.md`, `resultado-s4-10.json`) | Ejecución delegada a MOTO (S4-11) sobre la base sintética preparada por S4-10 | 500/500 válidas y 3/3 alteradas detectadas en preparación (S4-10); pendiente consolidación final de S4-11 | **PENDIENTE** | MOTO (S4-11) / AG (S4-10) |
| **P13** | Interoperabilidad criptográfica entre Node.js (`node:crypto`) y Web Crypto nativo del navegador (ECDSA P-256, SHA-256, RFC 8785 y decodificación base64url). | [`regresion-g1/P13-vitest.json`](./regresion-g1/P13-vitest.json) | `pnpm --filter @alertasegura/verification exec vitest run -t P13 --reporter=json --outputFile=docs/evidence/g4/regresion-g1/P13-vitest.json` | 46/46 pruebas unitarias aprobadas, 0 fallos | **APROBADO** | AG-REGRESIÓN (S4-31) |
| **P14** | Distribución de manifiesto y revocación de clave de emisor en caliente; comportamiento observado por el ciudadano ante rotación y retroceso de versiones. | [`g4/p14`](./p14/) (subdirectorios `laboratorio/` y `navegador/`) | Ejecución coordinada por S4-21 y S4-22 | Casos de laboratorio y navegador ejecutados; pendiente consolidación final de GATE G4 | **PENDIENTE** | AG (S4-21 / S4-22) |
| **P15** | Aislamiento de clave privada del firmante: usuario de la API (10002) no puede leer la clave privada del firmante (10001, modo 0400). Comprobaciones B (API montando clave da EACCES) y C (control firmante da LEIDA) aprobadas sobre imagen `infra-api:latest`. | [`regresion-g2/P15.json`](./regresion-g2/P15.json), [`regresion-g2/P15-aislamiento-bc.txt`](./regresion-g2/P15-aislamiento-bc.txt), [`regresion-g2/P15-salida.txt`](./regresion-g2/P15-salida.txt) | `bash infra/scripts/p15-api-isolation.sh` con `API_IMAGE=infra-api:latest` | Comprobaciones B y C exitosas (exit 0). Comprobación A omitida por contención de RAM y puertos | **PARCIAL** (Límite documentado) | AG-REGRESIÓN (S4-31) |
| **P16** | Rechazo de tipos cruzados sobre documentos reales: firma de EVENTO usada como ALERTA (y viceversa), ESTADO como EVENTO, transposición de firmas sobre bytes reales y alteración de `tipo_doc`. | [`regresion-g2/P16.json`](./regresion-g2/P16.json) | `node tests/security/g2-acceptance.mjs --base http://127.0.0.1:3300/api/v1 --api-container "" --pg-container infra-postgres-1 --out docs/evidence/g4/regresion-g2` | 6/6 comprobaciones OK (rechazos por `TIPO_DOC_MISMATCH` y `SIGNATURE_INVALID`) | **APROBADO** | AG-REGRESIÓN (S4-31) |

---

## 3. Verificación de Integridad de la Cadena HMAC Principal

Tras completar las baterías de integración de G1, G2 y G3 sobre la base de datos `alertasegura_g4`, se generó el checkpoint externo y se verificó la cadena principal:

- **Archivo de Salida:** [`docs/evidence/g4/regresion-g3/audit-verify-principal.txt`](./regresion-g3/audit-verify-principal.txt)
- **Resultado:**
  - Filas encadenadas: **241** fila(s) encadenada(s) intactas.
  - Filas anteriores a la génesis: **0**.
  - Checkpoints externos verificados: **1 de 1** (`alertasegura_g4.jsonl`, seq 241).
  - Estado: **CADENA ÍNTEGRA** (código de salida 0).

---

## 4. Riesgos Residuales y Límites Documentados

1. **P15 Parcial:** Conforme al plan de contingencia por recursos y aislamiento de puertos, se ejecutaron las comprobaciones **B** y **C** de `infra/scripts/p15-api-isolation.sh` empleando la imagen compilada `infra-api:latest` en un contenedor efímero con permisos idénticos al Compose (`10002:10002`, `--group-add 10001`, `--read-only`, `--cap-drop ALL`, `no-new-privileges`). Se comprobó que el usuario API recibe `EACCES` incluso si la clave estuviese montada, y que el usuario firmante (`10001`) sí puede leerla (`LEIDA`). La comprobación A (contenedor `infra-api-1` en ejecución continua) se omitió para evitar colisión en el puerto 3000 y preservar la memoria RAM libre.
2. **P06b Ventana de Replay:** En el escenario adverso donde un proxy malicioso reproduce un ESTADO previo y suprime eventos de cancelación, la alerta permanece visible como `Vigente` durante un máximo de **582 segundos** (tolerancia teórica acordada ≤ 600 segundos). Transcurrida dicha ventana, la alerta pasa estrictamente a `No comprobable` y jamás regresa a `Vigente`.
3. **P08b Dependencia de Checkpoint:** El truncamiento físico de la bitácora HMAC es indetectable mediante `audit:verify` si no se dispone de un checkpoint externo previamente almacenado (límite arquitectónico documentado y validado en la prueba).
4. **P12 y P14:** Ambas pruebas quedan registradas como **PENDIENTE** en este mapa hasta que ATLAS y los agentes asignados (MOTO para S4-11 y AG para S4-22/S4-23) consoliden sus mediciones finales para el reporte de cierre del GATE G4.

---

## 5. Resumen Cuantitativo del GATE G4

- **Total de pruebas / variantes evaluadas:** 21
- **APROBADO:** 18 (P01, P02a, P02b, P02c, P03, P04, P05, P06 backend, P06 PWA, P06b, P07, P08, P08b, P09, P10, P11, P13, P16)
- **PARCIAL:** 1 (P15: B y C aprobadas en Docker, A omitida por contención de RAM)
- **FALLA:** 0
- **PENDIENTE:** 2 (P12 y P14: enlazadas a sus respectivas evidencias en `docs/evidence/g4/p12` y `docs/evidence/g4/p14`, pendientes de cierre consolidado del GATE)
- **Estado Global de Regresión:** **SATISFACTORIO**
