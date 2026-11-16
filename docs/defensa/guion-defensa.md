# Guion Oficial para la Defensa Técnica del Proyecto AlertaSegura
## Prototipo de Verificación Criptográfica de Alertas Climáticas en el Navegador del Ciudadano (Bolivia)

**Documento:** Guion y Plan de Defensa (Hito GATE G4 · S4-41)  
**Duración Total Estimada:** 15 minutos  
**Orquestación:** ATLAS  
**Fecha:** Noviembre de 2026  
**Rama:** `JHAMILCALI/s4-ag-memoria`  
**Referencias Clave:** Memoria Técnica ([`docs/memoria/memoria-borrador.md`](../memoria/memoria-borrador.md)), Mapa de Evidencia G4 ([`docs/evidence/g4/mapa-p01-p16.md`](../evidence/g4/mapa-p01-p16.md)), Modelo de Amenazas ([`docs/threat-model/README.md`](../threat-model/README.md)).

> [!IMPORTANT]
> **Norma Estricta de Seguridad:** Este guion no contiene contraseñas, tokens de sesión ni claves privadas en texto claro. En caso de requerir autenticación durante una demostración en vivo, las credenciales se leen exclusivamente desde variables de entorno del archivo `.env` local (`process.env.SEED_ISSUER1_EMAIL`, `process.env.SEED_ISSUER1_PASSWORD`).

---

## 1. Estructura Temporal de la Presentación (15 Minutos)

```
00:00                02:00                05:00                09:30                12:30          15:00
  |--------------------|--------------------|--------------------|--------------------|--------------|
    B1: Introducción     B2: Arquitectura     B3: Demo y Video     B4: Rendimiento      B5: Cierre
    y Pregunta Central   y Confianza          de los 6 Estados     (P12) y Revocación   y Preguntas
    (2 min)              (3 min)              (4.5 min)            (P14) (3 min)        (2.5 min)
```

---

## 2. Desarrollo Detallado por Bloques

### Bloque 1: Introducción, Contexto y Pregunta Central de Investigación
- **Tiempo asignado:** 00:00 – 02:00 (2 minutos).
- **Qué se muestra:**
  - Diapositiva de portada: Título formal de la memoria, autor y filiación académica.
  - Mapa contextual de Bolivia con la tipificación de emergencias (9 departamentos, fenómenos: granizada, helada, surazo, mazamorra, lluvias intensas; niveles de alerta: Amarilla, Naranja, Roja).
  - Texto destacado con la **Pregunta Central de la Propuesta (§01)**.
- **Qué se dice:**
  - *«Señores miembros del tribunal, buenos días. Presentamos la defensa técnica de AlertaSegura, un prototipo de seguridad informática diseñado para resolver un problema crítico en sistemas de alerta temprana para la población boliviana: la vulnerabilidad de las comunicaciones cuando la red de transporte o los propios servidores centrales no son de confianza.*
  - *Tradicionalmente, el ciudadano confía en que un candado HTTPS o una notificación web proviene legítimamente de las autoridades (como el SENAMHI o VIDECI). Sin embargo, un proxy gubernamental u operador de red con una CA forzada, un atacante Man-in-the-Middle o un intruso en la base de datos pueden alterar el mensaje, cambiar la severidad o suprimir una cancelación.*
  - *Frente a esto, planteamos la pregunta central de nuestra investigación: **¿Puede una Progressive Web App (PWA) ejecutada en el navegador del ciudadano detectar localmente y de forma autónoma si una alerta climática ha sido manipulada, se encuentra vencida, fue cancelada por la autoridad o firmada con una clave revocada, sin confiar en la red ni en la API del servidor?**.*
  - *Hoy demostraremos de forma empírica y reproducible que la respuesta es afirmativa, gracias a la implementación de un paradigma Zero-Trust basado en la Web Cryptography API nativa del navegador y serialización canónica RFC 8785»*.

---

### Bloque 2: Arquitectura del Sistema, Aislamiento y Jerarquía de Confianza
- **Tiempo asignado:** 02:00 – 05:00 (3 minutos).
- **Qué se muestra:**
  - Diagrama de arquitectura modular de componentes ([`docs/architecture/README.md`](../architecture/README.md)): `apps/web` (PWA React 19), `apps/api` (NestJS 11), `apps/signer` (proceso firmante en socket) y `tools/trust-cli` (herramienta offline).
  - Esquema de los límites de confianza y los cinco módulos de control (M1 a M5).
- **Qué se dice:**
  - *«Para resolver esta pregunta, construimos una arquitectura monorepo en TypeScript estructurada en cinco módulos de control:*
    - ***M1 (Autenticación y RBAC):** Sesiones seguras en cookies HttpOnly y SameSite=Strict, contraseñas protegidas con Argon2id, protección CSRF y aislamiento estricto de propiedad sobre borradores bolivianos.*
    - ***M2 (Publicación Atómica):** Separación tajante entre el borrador de trabajo y la alerta publicada inmutable. Almacenamiento en PostgreSQL mediante columnas binarias `bytea` que preservan los bytes canónicos exactos que fueron firmados, impidiendo discrepancias de serialización.*
    - ***M3 (Confianza y Firmante Aislado):** El servicio firmante (`apps/signer`) opera como un proceso independiente (usuario UID 10001) comunicado exclusivamente por un socket local con permisos `0660`. La API (usuario UID 10002) no tiene acceso de lectura a la clave privada (`0400`). Demostramos en la prueba P15 que incluso si la API es comprometida, el atacante recibe `EACCES` si intenta leer la clave privada.*
    - ***M4 (Verificación en el Cliente):** La PWA ancla la clave pública raíz en su paquete compilado (`root.public.jwk.json`). La clave privada raíz reside fuera del servidor y del repositorio en el laboratorio. Mediante manifiestos firmados versionados de forma estrictamente creciente, se distribuyen y revocan las claves de los firmantes.*
    - ***M5 (Auditoría Forense):** Cada operación crítica se registra en una bitácora encadenada mediante HMAC-SHA256, verificable con puntos de control externos ante cualquier intento de alteración o truncamiento»*.

---

### Bloque 3: Demostración Práctica y Video de los 6 Estados de Verificación (Semana 3)
- **Tiempo asignado:** 05:00 – 09:30 (4.5 minutos).
- **Qué se muestra:**
  - Reproducción del video automatizado de alta definición generado por el script reproducible:
    ```bash
    node scripts/video/grabar-demo-semana3.mjs
    ```
    (Video generado: `AlertaSegura-demo-semana3.webm`, 1280×720, Playwright en Google Chrome real con letreros y resaltes en pantalla).
  - Vistas correspondientes en la PWA ciudadana (`/alertas` y `/alertas/:id`).
- **Qué se dice y acompaña a la pantalla:**
  - *«Veamos ahora la verificación en acción mediante el recorrido oficial registrado en Chrome real, donde observamos cómo la máquina de estados local de la PWA (`verifyAlerta`) clasifica con exactitud matemática los seis estados posibles:*
    1. ***Estado 1 · VIGENTE:** El ciudadano ingresa a `/alertas` sin iniciar sesión. La PWA descarga los sobres firmados y ejecuta localmente 7 comprobaciones deterministas: manifiesta válido, firma ECDSA P-256 intacta, clave de confianza no revocada, ausencia de eventos de cancelación, vigencia temporal no vencida y un documento ESTADO firmado fresco emitido hace menos de 10 minutos.*
    2. ***Operación del Emisor:** Mostramos el panel administrativo. El emisor inicia sesión (credenciales cargadas desde el entorno `.env`), redacta un borrador climático para Bolivia (Granizada en El Alto, severidad Roja, 6 horas de vigencia) y publica. La publicación es atómica: la API obtiene las firmas del socket aislado e inserta alerta, estado y auditoría en una única transacción de base de datos.*
    3. ***Estado 2 · CANCELADA:** El emisor cancela su alerta. Se emite un documento EVENTO firmado que incluye el hash de la alerta. La PWA lo valida en el cliente y transiciona a CANCELADA, mostrando en el panel de evidencia el historial legítimo con la justificación oficial.*
    4. ***Estado 3 · MANIPULADA (Ataque MitM):** Activamos un proxy hostil (`tamper-proxy.mjs --mode alterar-mensaje`) que intercepta el tráfico y altera una sola palabra del mensaje. La PWA calcula el hash canónico RFC 8785 y detecta la invalidez de la firma digital: la alerta se marca inmediatamente como MANIPULADA y el texto adulterado se oculta por completo al ciudadano (prueba P11).*
    5. ***Estado 4 · NO CONFIABLE (Revocación):** Simulamos la sustracción de una clave de emisor. La autoridad offline emite un manifiesto vN+1 revocando la clave. Al consultar la PWA, aunque la firma matemática sea correcta, la clave figura como revocada: la alerta transiciona a NO CONFIABLE y su contenido no se muestra (prueba P04).*
    6. ***Estado 5 · NO COMPROBABLE (Modo Sin Red):** Cortamos la conexión a Internet. El Service Worker sirve el shell estático de la aplicación sin haber cacheado respuestas de la API. Al superar los 10 minutos de antigüedad del último ESTADO firmado, la PWA advierte que la copia local no puede garantizar vigencia actual y pasa a NO COMPROBABLE (prueba P10).*
    7. ***Estado 6 · VENCIDA (Caducidad Temporal):** Adelantamos el reloj virtual del navegador más allá de la fecha `expira_en`. La firma digital sigue siendo válida (✅), pero la alerta se cataloga como VENCIDA (❌) de forma autónoma (prueba P05)»*.

---

### Bloque 4: Cierre Técnico de Semana 4: Rendimiento (P12) y Revocación en Caliente (P14)
- **Tiempo asignado:** 09:30 – 12:30 (3 minutos).
- **Qué se muestra:**
  - Ejecución en vivo o captura de consola de los comandos de benchmark y laboratorio de la Semana 4.
  - Tabla de resultados cuantitativos de P12 ([`docs/evidence/g4/p12/s4-11.md`](../evidence/g4/p12/s4-11.md)) y línea de tiempo de P14 ([`docs/evidence/g4/p14/revision/s4-23.md`](../evidence/g4/p14/revision/s4-23.md)).
- **Qué se dice:**
  - *«Durante la Semana 4 consolidamos las dos pruebas finales más exigentes del proyecto:*
  - ***Prueba P12 (Rendimiento Criptográfico):** Ejecutamos el benchmark formal reproducible sobre un lote sintético de 500 alertas firmadas:*
    ```bash
    node tests/performance/p12-benchmark.ts --out docs/evidence/g4/p12/resultado-s4-11.json
    ```
    *En Google Chrome real (el entorno donde opera el ciudadano), la verificación individual requirió un percentil p95 de apenas **2,33 ms** (meta ≤ 50 ms). El lote de 500 alertas se verificó en un p50 de **650,1 ms** y un máximo de **865,3 ms**, **cumpliendo con poco margen** la meta de ≤ 1 segundo (el peor lote está entre 865 y 947 ms, entre un 5 % y un 14 % por debajo de 1 s, y el p50 oscila entre 650 y 807 ms según la corrida y la RAM libre).*
    *En Node.js el lote requirió 1 563 ms; esto no afecta al ciudadano pues Node opera solo en backend, y nuestro diagnóstico identificó que se debe a la importación repetitiva de claves JWK que puede optimizarse con memoización.*
  - ***Prueba P14 (Ventana de Revocación y Rollback):** Mediante la suite de laboratorio independiente:*
    ```bash
    node tests/security/g4-lab-resume.mjs
    ```
    *Medimos el tiempo exacto desde que el laboratorio publica un manifiesto con clave revocada hasta que la PWA conectada deja de confiar en ella. En tres series independientes (S4-21, S4-22 y la revisión S4-23) la ventana observada fue de **unos 30 segundos con la pestaña activa** (peor caso: **30 098 ms**), gobernada por el intervalo de refresco `REFRESCO_MS` de la web (se hace notar que `useCarga.ts` usa `setInterval` sin gestionar visibilidad y Chrome limita temporizadores en segundo plano).*
    *Asimismo, comprobamos que si un adversario intenta reinyectar un manifiesto v1 previo, la PWA bloquea el rollback con el error `MANIFEST_VERSION_TOO_LOW`, protegiendo la versión máxima recordada»*.

---

### Bloque 5: Conclusiones, Riesgos Residuales y Cierre
- **Tiempo asignado:** 12:30 – 15:00 (2.5 minutos).
- **Qué se muestra:**
  - Tabla de cumplimiento de objetivos OE1 a OE6 y matriz T1–T11 (cubiertos, con los límites de la sección 8 de la memoria).
  - Diapositiva de riesgos residuales explicitados con rigor académico.
- **Qué se dice:**
  - *«En conclusión, AlertaSegura demuestra que la verificación criptográfica local en el navegador es una solución viable y eficiente para la protección de alertas públicas.*
  - *Cumplimos con rigor científico la política de explicitar todos los riesgos residuales y límites del diseño:*
    - *La ventana de revocación para clientes conectados es de ~30 s (P14).*
    - *La ventana de replay ante supresión de eventos por proxy es de 582 s medidos (dentro de los 600 s de frescura de P06b).*
    - *La detección de truncamiento en auditoría requiere indispensablemente la custodia externa de checkpoints (P08b).*
  - *Agradecemos a nuestro coordinador ATLAS y quedamos a disposición de los señores miembros del tribunal para responder a sus preguntas»*.

---

## 3. Banco de Preguntas Probables del Tribunal y Respuestas con Evidencia

### Pregunta 1: ¿Por qué afirman que el sistema es *Zero Trust* si la PWA depende de la API para obtener las alertas y el manifiesto?
- **Respuesta:**
  - El principio *Zero Trust* en AlertaSegura significa que el cliente no asume la integridad de ningún dato recibido por el canal de transporte ni cree ciegamente en las respuestas JSON de la API.
  - La raíz de confianza (clave pública ECDSA P-256) está **anclada de forma inmutable en el bundle compilado de la aplicación** (`apps/web/src/trust/root.public.jwk.json`). Cualquier manifiesto entregado por la API debe contar con una firma matemáticamente válida emitida por la clave privada correspondiente, la cual reside offline en el laboratorio.
  - Si un proxy malicioso o una API comprometida modifica el manifiesto, altera una alerta o introduce datos falsos, la verificación local en Web Crypto falla de inmediato catalogándose como `MANIPULADA` o `NO COMPROBABLE`, sin importar qué cabeceras o códigos HTTP devuelva el servidor.
- **Evidencia enlazada:**
  - Prueba P11 en 4 modos de ataque MitM ([`docs/evidence/g4/regresion-g3/proxy/`](../evidence/g4/regresion-g3/proxy/)).
  - Decisión arquitectónica E-1 en la documentación de arquitectura ([`docs/architecture/README.md`](../architecture/README.md)).

---

### Pregunta 2: En la prueba P12, el lote de 500 alertas tardó 1 563 ms en Node.js, superando la meta de 1 segundo de la propuesta (§10). ¿Por qué sostienen que la prueba cumple?
- **Respuesta:**
  - La propuesta oficial establece metas de referencia locales para evaluar la viabilidad práctica de la solución en el dispositivo del ciudadano.
  - En **Google Chrome real** (el entorno oficial donde el ciudadano ejecuta la PWA), la verificación de 500 alertas tardó un **p50 de 650,1 ms y un máximo de 865,3 ms**, **cumpliendo con poco margen** la meta de menos de 1 segundo (el peor lote está entre 865 y 947 ms, entre un 5 % y un 14 % por debajo de 1 s, y el p50 oscila entre 650 y 807 ms según la corrida y la RAM libre). A nivel individual, tardó **2,33 ms** (p95), por debajo de los 50 ms exigidos.
  - La medición en Node.js se documentó con total transparencia diagnóstica: en Node dominan las llamadas a `importKey` y el cálculo repetitivo del digest `kid` para cada una de las 500 alertas. Dado que Node.js es el entorno de servidor y no el cliente de consulta ciudadana, el coordinador ATLAS ratificó que la meta se juzga en el navegador.
- **Evidencia enlazada:**
  - Reporte de medición formal S4-11 ([`docs/evidence/g4/p12/s4-11.md`](../evidence/g4/p12/s4-11.md)).
  - Conjunto de datos crudos de medición ([`docs/evidence/g4/p12/resultado-s4-11.json`](../evidence/g4/p12/resultado-s4-11.json)).

---

### Pregunta 3: Si se compromete la clave privada de un emisor y un atacante firma una alerta falsa, ¿cuánto tiempo está desprotegido el ciudadano hasta que surte efecto la revocación (P14)?
- **Respuesta:**
  - En un **cliente conectado**, la demora máxima observada en tres series experimentales independientes es de **unos 30 segundos con la pestaña activa** (peor caso: **30 098 ms** en la serie de revisión S4-23), asociada al intervalo de sondeo periódico de la PWA (`REFRESCO_MS = 30000`). Se recalca que `useCarga.ts` usa `setInterval` sin gestionar la visibilidad de página y Chrome limita temporizadores en segundo plano. En cuanto el navegador procesa el refresco y descarga el manifiesto vN+1 con la clave revocada, la alerta pasa a `NO CONFIABLE` y su texto se oculta.
  - En un **cliente desconectado**, la alerta podría ser aceptada hasta que expire el manifiesto previamente almacenado (24 horas en el laboratorio, configurable hasta 7 días).
  - Asimismo, si el atacante intentara presentar un manifiesto antiguo (v1) para hacer creer que la clave sigue vigente, la PWA rechaza el retroceso mediante control de versión monótona (`MANIFEST_VERSION_TOO_LOW` → NO COMPROBABLE).
- **Evidencia enlazada:**
  - Reporte de repetición independiente S4-23 ([`docs/evidence/g4/p14/revision/s4-23.md`](../evidence/g4/p14/revision/s4-23.md)).
  - Capturas de rollback y nuevo perfil ([`docs/evidence/g4/p14/navegador/resultado.json`](../evidence/g4/p14/navegador/resultado.json)).

---

### Pregunta 4: ¿Cómo previene el sistema que un atacante que controle la red borre un evento de cancelación para mantener a la población desinformada (P06b, T11)?
- **Respuesta:**
  - AlertaSegura cuenta con un mecanismo de doble validación: eventos de cancelación y documento `ESTADO` firmado.
  - Si el proxy borra el evento `CANCELACION`, la PWA consulta el documento `ESTADO`. Como la autoridad emitió un estado `CANCELADA` firmado por el firmante institucional, la alerta se presenta como cancelada a pesar de la ausencia del evento.
  - Si el atacante intenta además reinyectar un documento `ESTADO` antiguo donde la alerta figuraba como vigente, este ataque de repetición (*replay*) mantiene la alerta VIGENTE **al menos 582 s**, hasta 599 s por diseño (con primera lectura NO COMPROBABLE a los 612 s tras vencer la frescura máxima de 600 s; medido en P06b). Al expirar, la alerta transiciona irreversiblemente a `NO COMPROBABLE`.
- **Evidencia enlazada:**
  - Prueba de borrado de eventos ([`docs/evidence/g4/regresion-g3/proxy/resultado-borrar-eventos.json`](../evidence/g4/regresion-g3/proxy/resultado-borrar-eventos.json)).
  - Prueba de reproducción de estado antiguo ([`docs/evidence/g4/regresion-g3/proxy/resultado-estado-antiguo.json`](../evidence/g4/regresion-g3/proxy/resultado-estado-antiguo.json)).

---

### Pregunta 5: Si un atacante vulnera el servidor y obtiene privilegios de superusuario en PostgreSQL, ¿puede alterar la bitácora de auditoría sin ser detectado (P08, P08b)?
- **Respuesta:**
  - No puede alterar ni insertar filas: cada registro de `AuditLog` está encadenado criptográficamente mediante HMAC-SHA256 con una clave secreta (`AUDIT_HMAC_KEY`) que no reside en la base de datos. Cualquier cambio de contenido genera un error `BAD_MAC` localizado exactamente por `pnpm audit:verify` (verificado en P08 con `BAD_MAC@10` y `BAD_MAC@22`).
  - Respecto al truncamiento (borrado físico de las últimas filas de la tabla): reconocemos que matemáticamente es indetectable solo con la fórmula recursiva. Por ello, el sistema incorpora el procedimiento de **puntos de control externos (*checkpoints*)**, generados con `pnpm audit:checkpoint` y resguardados fuera de la base de datos. En la prueba P08b se demostró que el verificador detecta el truncamiento (`TRUNCATED@18`) al contrastarlo contra el archivo de control externo.
- **Evidencia enlazada:**
  - Reporte de prueba de manipulación HMAC P08 ([`docs/evidence/g4/regresion-g3/P08.json`](../evidence/g4/regresion-g3/P08.json)).
  - Reporte de prueba de truncamiento con checkpoint P08b ([`docs/evidence/g4/regresion-g3/P08b.json`](../evidence/g4/regresion-g3/P08b.json)).
  - Verificación de cadena íntegra principal con 241 filas ([`docs/evidence/g4/regresion-g3/audit-verify-principal.txt`](../evidence/g4/regresion-g3/audit-verify-principal.txt)).

---

### Pregunta 6: ¿Por qué P15 figuró como «parcial» en la corrida G4 y ahora está aprobada?
- **Respuesta:**
  - Figuró parcial porque la comprobación A del script (`infra/scripts/p15-api-isolation.sh`) falló porque el runner se invocó sin el contenedor de la API correcto (registrado en `P15.json` exactamente como `"container": "--pg-container"`, lo que provocó que `docker exec` fallara en A1 y A3 con `unknown flag: --pg-container`), no por un fallo del mecanismo de seguridad ni por problemas de memoria RAM.
  - Las dos comprobaciones deterministas del control de aislamiento se ejecutaron contra la imagen oficial `infra-api:latest` y resultaron completamente aprobadas con estado PASS:
    - **Comprobación B (PASS):** El usuario de la API (`10002`) montando la ruta de la clave privada recibe estrictamente `EACCES` (permiso denegado bajo permisos Linux `0400`).
    - **Comprobación C (PASS):** El usuario del firmante (`10001`) sí puede leer la clave (`LEIDA`).
  - La comprobación A se repitió el 2026-11-15 con el contenedor correcto (`bash infra/scripts/p15-api-isolation.sh infra-api-1`): A1 (UID 10002), A2 (sin ruta de secretos), A3 (`ENOENT`), B y C dieron PASS, exit 0 (`docs/evidence/g4/regresion-g2/P15-repeticion-A.txt`). P15 queda aprobada; `P15.json` se conserva como corrida fallida por invocación.
- **Evidencia enlazada:**
  - Reporte de ejecución de aislamiento P15 ([`docs/evidence/g4/regresion-g2/P15.json`](../evidence/g4/regresion-g2/P15.json)).
  - Salida de ejecución B/C en contenedor ([`docs/evidence/g4/regresion-g2/P15-aislamiento-bc.txt`](../evidence/g4/regresion-g2/P15-aislamiento-bc.txt)).
  - Registro de regresión consolidado ([`docs/evidence/g4/mapa-p01-p16.md`](../evidence/g4/mapa-p01-p16.md)).

---
*Fin del Guion de la Defensa — AlertaSegura (S4-41)*
