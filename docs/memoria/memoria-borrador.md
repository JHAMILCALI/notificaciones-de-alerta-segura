# Memoria Técnica del Proyecto AlertaSegura
## Prototipo de Verificación Criptográfica de Alertas Climáticas en el Navegador del Ciudadano (Bolivia)

**Documento:** Borrador Integral de Memoria Técnica (Hito GATE G4)  
**Autor:** Agente Antigravity (AG-MEMORIA · S4-32)  
**Proyecto:** AlertaSegura  
**Orquestación:** ATLAS  
**Fecha:** Noviembre de 2026  
**Rama:** `JHAMILCALI/s4-ag-memoria`  
**Referencia Oficial:** `AlertaSegura_Propuesta_Definitiva_Seguridad_4_Semanas.pdf` (§01–§13)

---

## 1. Resumen

AlertaSegura es un prototipo académico de ingeniería de software y seguridad informática diseñado para resolver un problema crítico en sistemas de alerta temprana: la vulnerabilidad de las comunicaciones ante la manipulación, falsificación, expiración y supresión de alertas en canales de distribución no confiables o infraestructuras de backend comprometidas. El proyecto contextualiza su aplicación en el Estado Plurinacional de Bolivia, modelando emergencias climáticas reales (granizadas, heladas, surazos, mazamorras, lluvias intensas) distribuidas en sus nueve departamentos con tres niveles normativos de severidad (amarilla, naranja y roja).

El sistema se fundamenta en un paradigma de *Zero Trust* en el extremo receptor: el ciudadano no confía ciegamente en la red, en proxies intermediarios ni en la API del servidor. En su lugar, una Progressive Web App (PWA) desarrollada en React 19 y Vite ejecuta localmente en el navegador, mediante la API nativa W3C Web Cryptography, la verificación de firmas digitales ECDSA P-256 calculadas sobre bytes canónicos conformes al estándar RFC 8785 (JSON Canonicalization Scheme, JCS). La confianza se ancla en una clave raíz pública embebida en el paquete de la aplicación, cuya clave privada se preserva fuera de línea en el laboratorio y emite manifiestos de confianza versionados de forma estrictamente monótona.

A lo largo de un ciclo iterativo de desarrollo de cuatro semanas estructurado en cuatro hitos de aceptación (*gates* G1 a G4), el proyecto implementó cinco módulos de control (M1 a M5) y evaluó empíricamente una batería de dieciséis pruebas oficiales de seguridad (P01–P16) con sus variantes. Los resultados obtenidos en el cierre de la Semana 4 demuestran la viabilidad técnica de la verificación en el cliente: en Google Chrome real, la verificación individual de una alerta requiere un percentil p95 de 2,3 ms (frente a una meta de ≤50 ms), y un lote de 500 alertas se verifica en un p50 de 650 ms y máximo de 865 ms (cumpliendo la meta de ≤1 s). Asimismo, la revocación de claves en caliente se propaga en una ventana medida de ~30 segundos con la pestaña activa (30 098 ms en el peor caso observado), los intentos de reversión de manifiesto (*rollback*) se bloquean deterministamente, las alteraciones de carga útil se detectan a nivel de bit clasificándose como `MANIPULADA`, y la supresión de eventos se mitiga mediante un estado firmado periódico cuya ventana de reproducción (*replay*) se observó VIGENTE al menos 582 s, hasta 599 s por diseño (transicionando a NO COMPROBABLE a los 612 s en la primera lectura caducada tras vencer la frescura de 600 s).

---

## 2. Problema y Objetivos

### 2.1. Planteamiento del Problema

Los sistemas convencionales de alertas tempranas y protección civil dependen habitualmente de la integridad del canal de transporte (tales como HTTPS/TLS) y de la inviolabilidad de los servidores centrales. Sin embargo, este modelo presenta fallas estructurales cuando:
1. Operadores de red, puntos de acceso Wi-Fi públicos maliciosos o proxies gubernamentales/corporativos interceptan el tráfico mediante autoridades certificadoras (CA) locales forzadas, alterando el contenido, severidad o área geográfica de una alerta.
2. Servidores de aplicaciones o bases de datos sufren intrusiones que permiten modificar directamente registros históricos o publicar avisos apócrifos.
3. Se producen cancelaciones legítimas de alertas que adversarios en la red ocultan o bloquean para mantener a la población en estado de pánico.
4. Claves de firma institucionales son comprometidas o sustraídas, requiriéndose mecanismos inmediatos de revocación y rotación que no dependan de una reinstalación forzada de la aplicación en los dispositivos de la ciudadanía.
5. El ciudadano pierde conectividad a Internet en plena zona de catástrofe y consulta información en caché local sin poder distinguir si la alerta continúa vigente o ha sido cancelada o modificada.

### 2.2. Objetivos del Proyecto (§01)

Conforme a la propuesta académica oficial, AlertaSegura fijó los siguientes objetivos:

- **Objetivo General:** Desarrollar y evaluar empíricamente un prototipo seguro de publicación, consulta y verificación local de alertas climáticas para Bolivia, capaz de certificar de forma determinista ante el ciudadano la autenticidad, vigencia y estado de cada comunicación mediante primitivas criptográficas estándar en el navegador web.
- **OE1 (Modelo de Amenazas y Cobertura):** Mapear las siete amenazas de seguridad de impacto alto identificadas en el modelo formal (T1–T11) hacia controles arquitectónicos implementados y pruebas empíricas verificadas al cierre del proyecto.
- **OE2 (Autenticación, Sesiones y Autorización):** Implementar mecanismos robustos de control de acceso basados en roles (RBAC), sesiones opacas autenticadas por servidor, protección contra CSRF y aislamiento estricto de propiedad sobre borradores de alertas climáticas bolivianas.
- **OE3 (Publicación Atómica y Firma Digital Aislada):** Garantizar que toda alerta publicada y evento de cancelación sea emitido con firma digital ECDSA P-256 generada por un servicio firmante completamente aislado del proceso web, registrándose en almacenamiento inmutable de solo adición (*append-only*).
- **OE4 (Jerarquía de Confianza, Revocación y Rotación):** Diseñar e implementar una estructura de confianza basada en una clave raíz fuera de línea y manifiestos firmados versionados, permitiendo la rotación de claves del firmante, la lista blanca de emisores institucionales y la revocación expedita sin alterar la raíz anclada.
- **OE5 (Verificación Ciudadana Local y Frescura):** Proveer una PWA accesible sin autenticación que ejecute localmente una máquina de estados estricta y determinista (Vigente, Cancelada, Manipulada, No Confiable, No Comprobable, Vencida), discriminando la caducidad temporal, la frescura del estado y operando de modo seguro ante desconexión de red.
- **OE6 (Auditoría Forense e Integridad Verificable):** Registrar todas las operaciones críticas de seguridad en una bitácora encadenada mediante códigos de autenticación de mensajes (HMAC) con soporte de puntos de control (*checkpoints*) externos, permitiendo la detección matemática de inserciones, modificaciones y truncamientos.

---

## 3. Alcance y Límites de Cobertura

### 3.1. Alcance Operativo y Territorial

El alcance funcional abarca el ciclo de vida completo de la alerta:
- Provisión controlada de emisores institucionales mediante utilidades de laboratorio.
- Redacción de borradores georreferenciados en Bolivia (9 departamentos: La Paz, Oruro, Potosí, Cochabamba, Chuquisaca, Tarija, Santa Cruz, Beni, Pando; municipios representativos; fenómenos climáticos tipificados y severidades Amarilla, Naranja y Roja).
- Publicación atómica y firma digital de documentos `ALERTA` y `ESTADO`.
- Emisión de cancelaciones mediante documentos `EVENTO` vinculados al hash de la alerta.
- Distribución de manifiestos firmados `MANIFIESTO` gestionados mediante CLI offline.
- Consulta ciudadana pública y visualización detallada del panel de evidencia técnica.
- Ejecución reproducible de suites automatizadas de pruebas end-to-end, pruebas de caja negra, interceptación por proxy y benchmarks en navegador real.

### 3.2. Modelo de Adversarios y Límites de Seguridad (§02)

Para garantizar la rigurosidad científica, el modelo de amenazas delimita taxativamente las capacidades del atacante:

| Categoría | Adversario | Capacidades Modeladas | Controles Mitigantes |
| :--- | :--- | :--- | :--- |
| **Dentro de Alcance** | Atacante Anónimo Externo | Peticiones HTTP directas sin credenciales a endpoints de gestión o publicación. | Rechazo 401 Unauthorized inmediato antes de evaluar CSRF (P02a). |
| **Dentro de Alcance** | Usuario Autenticado Malicioso | Intentos de elevación de privilegios (Admin o Auditor publicando alertas; emisor B cancelando alerta de emisor A). | RBAC estricto (403 Forbidden) y validación de propiedad `emisor_id` (P02b, P02c). |
| **Dentro de Alcance** | Adversario Man-in-the-Middle (MitM) / Proxy Hostil | Interceptación y alteración de cargas útiles en tránsito, inyección de campos falsos, supresión de eventos de cancelación, retransmisión de estados obsoletos. | Firmas sobre JCS canónico, raíz anclada en el cliente, ESTADO firmado con frescura ≤ 10 min (P03, P06b, P11). |
| **Dentro de Alcance** | Base de Datos Comprometida (Rol Aplicación) | Inyección SQL o ejecución de sentencias `UPDATE`, `DELETE` o `TRUNCATE` sobre alertas o auditoría. | Rol PostgreSQL `alertasegura_app` sin permisos DML de modificación/borrado (error 42501) (P07). |
| **Dentro de Alcance** | Compromiso de Clave del Firmante | Sustracción simulada de la clave privada activa del emisor/firmante. | Emisión de nuevo manifiesto vN+1 revocando la clave comprometida; PWA transiciona a `NO CONFIABLE` (P04, P14). |
| **Fuera de Alcance** | Servidor Web Malicioso Comprometido | El atacante sustituye íntegramente el bundle JavaScript de la PWA por código hostil que desactiva la verificación. | Fuera de alcance (§02). Requiere mecanismos externos como Subresource Integrity (SRI) o distribución vía tiendas de aplicaciones auditadas. |
| **Fuera de Alcance** | Dispositivo Ciudadano Comprometido | Malware en el sistema operativo del cliente con permisos de depuración o manipulación de memoria de la PWA. | Fuera de alcance (§02). Ninguna criptografía de aplicación resiste a un entorno de ejecución hostil. |
| **Fuera de Alcance** | Reloj del Cliente Manipulado | El usuario o atacante local altera deliberadamente la hora del sistema operativo en el dispositivo. | Fuera de alcance (§02). La detección de `VENCIDA` depende de la monotonicidad y exactitud del reloj local. |
| **Fuera de Alcance** | Superusuario de Base de Datos con Claves | Acceso administrativo absoluto `postgres` poseyendo simultáneamente la clave secreta `AUDIT_HMAC_KEY`. | Fuera de alcance (§02). Mitigado proceduralmente mediante checkpoints externos almacenados fuera del host de la base de datos. |

---

## 4. Arquitectura del Sistema y Límites de Confianza

AlertaSegura está estructurado como un monorepo TypeScript modular gestionado con `pnpm workspaces`, desacoplando completamente las responsabilidades de interfaz, servicio, persistencia y criptografía.

```
+-----------------------------------------------------------------------------------+
|                           NAVEGADOR CIUDADANO (PWA)                                |
|  apps/web (React 19 + Vite 8)                                                     |
|  - /alertas, /alertas/:id con panel de evidencia                                  |
|  - src/trust/root.public.jwk.json [RAÍZ ANCLADA EN BUNDLE]                         |
|  - public/sw.js [SERVICE WORKER: Shell estático en caché, /api NUNCA se cachea]   |
|  - packages/verification [Función pura verifyAlerta(), Web Crypto API, RFC 8785] |
+------------------------------------------+----------------------------------------+
                                           | HTTP /api/v1 (no-store, sin ETag)
                                           v
+-----------------------------------------------------------------------------------+
|                             BACKEND API REST (NestJS 11)                          |
|  apps/api (UID 10002 en contenedor / proceso aislado)                             |
|  - AuthModule (Cookies HttpOnly/Strict, CSRF firmado, Argon2id, RateLimit)         |
|  - DraftsModule (Borradores territoriales de Bolivia, aislamiento de emisor)       |
|  - AlertasModule (Publicación atómica, consulta pública, eventos de cancelación)  |
|  - TrustModule (Distribución pública de manifiestos y catálogo de claves)         |
|  - AuditModule (Registro de eventos de seguridad con HMAC encadenado)             |
+--------------------+---------------------------------------+----------------------+
                     |                                       |
      Socket Unix /  |                                       | Prisma 7 (pg adapter)
      Named Pipe     |                                       | Rol: alertasegura_app
     (Permisos 0660) |                                       v
                     v                     +----------------------------------------+
+---------------------------------------+  |       BASE DE DATOS POSTGRESQL 17      |
|    MICROSERVICIO FIRMANTE AISLADO     |  |  packages/database                     |
|  apps/signer (UID 10001, sin red)     |  |  - AlertaPublicada (payload bytea)     |
|  - Único proceso con acceso a la      |  |  - EventoAlerta (hash_alerta, bytea)   |
|    clave privada PEM (permisos 0400)  |  |  - EstadoAlerta (secuencia, frescura)  |
|  - Valida esquemas Zod estrictos      |  |  - AuditLog (cadena HMAC SHA-256)      |
|  - Firma solo ALERTA, EVENTO, ESTADO  |  |  - ClavePublica (catálogo público)     |
+---------------------------------------+  |  [Sin permisos UPDATE/DELETE/TRUNCATE] |
                                           +----------------------------------------+
                     ^
                     | Manifiesto firmado (JSON)
+--------------------+---------------------------------------------------------------+
|                        HERRAMIENTA OFFLINE DE LABORATORIO                          |
|  tools/trust-cli (Ejecución aislada fuera del servidor)                            |
|  - init-root (Par de claves raíz offline en ~/.alertasegura-lab/root)              |
|  - keygen-signer (Generación de claves privadas para apps/signer)                  |
|  - issue-manifest, rotate, revoke (Emisión de manifiestos firmados vN)             |
+------------------------------------------------------------------------------------+
```

### 4.1. Descripción de Componentes
1. **`apps/web`:** Aplicación web progresiva en React 19. Implementa la interfaz ciudadana reactiva y el panel de administración de borradores. Ancla de forma inmutable la JWK pública de la raíz de laboratorio en su código fuente compilado, garantizando que un proxy de red no pueda sustituir la confianza fundamental.
2. **`apps/api`:** Servidor HTTP en NestJS 11. Expone la API RESTful bajo `/api/v1`. Aplica defensas en profundidad: limitación de tasa (*rate limiting*) en memoria, autenticación por cookies de sesión opacas, validación anti-CSRF por doble envío firmado y cabeceras estrictas de caché (`Cache-Control: no-store, no-cache`, sin ETag). Opera bajo el usuario no privilegiado `10002`.
3. **`apps/signer`:** Microservicio de firma criptográfica desacoplado. Ejecutado como un proceso independiente (usuario `10001`) comunicado exclusivamente mediante un socket local (Unix domain socket con permisos `0660` o Windows Named Pipe). Es el **único** componente con acceso de lectura a la clave privada del firmante (permisos `0400`). Aplica validación sintáctica estricta antes de firmar cualquier carga útil.
4. **`tools/trust-cli`:** Herramienta de línea de comandos para ceremonias de claves offline. Administra la clave raíz privada fuera del repositorio (`~/.alertasegura-lab/root`), genera claves para los firmantes y ensambla manifiestos firmados que contienen la versión monótona, la lista de claves activas, las revocaciones y los emisores institucionales autorizados.
5. **`packages/shared`:** Biblioteca compartida con definiciones de esquemas Zod estrictos, contratos de datos para formatos ESM y CommonJS, constantes geográficas y tipificaciones de alertas de Bolivia.
6. **`packages/database`:** Capa de persistencia con Prisma 7 y cliente nativo `pg`. Contiene migraciones SQL, definición de esquemas, configuración del rol limitado `alertasegura_app`, utilidades para generación de puntos de control (`pnpm audit:checkpoint`) y verificación forense de la cadena (`pnpm audit:verify`).
7. **`packages/verification`:** Biblioteca de función pura, agnóstica de plataforma. Implementa la canonicalización JSON según RFC 8785, decodificación base64url, cálculo de huellas digitales `kid` (SHA-256 de la clave pública SPKI) y el motor de decisión de seis estados `verifyAlerta()`.

---

## 5. Controles de Seguridad por Módulo (M1–M5)

### 5.1. Módulo M1: Autenticación, Sesiones y Autorización (OE2)
- **Hashing de Contraseñas:** Empleo de Argon2id con parámetros recomendados por OWASP ($m=19456\text{ KiB}, t=2, p=1$), mitigando ataques de fuerza bruta basados en GPU y ASIC.
- **Ciclo de Vida de Sesiones:** Emisión de tokens de sesión aleatorios de 256 bits generados con entropía criptográfica (`crypto.randomBytes`). El token en texto claro se entrega exclusivamente al cliente mediante una cookie `as_session` con directivas `HttpOnly`, `SameSite=Strict`, `Path=/` y bandera `Secure` en producción o TLS de laboratorio. En la base de datos únicamente se almacena el digest SHA-256 del token, imposibilitando el secuestro de sesiones ante una fuga del almacén SQL.
- **Control RBAC y Separación de Funciones:** Definición de roles `ADMIN`, `AUDITOR` y `EMISOR`. El rol `ADMIN` administra usuarios pero tiene expresamente prohibida la publicación de alertas (403 Forbidden). El rol `AUDITOR` consulta registros forenses. El rol `EMISOR` gestiona borradores y publica alertas. La provisión de emisores está deshabilitada en la API y restringida al script offline de laboratorio (`pnpm lab issuer:add`).
- **Defensa Anti-CSRF:** Implementación del patrón *signed double-submit cookie*. Cada mutación requiere la cabecera `X-CSRF-Token` emparejada criptográficamente con la cookie `as_csrf`, verificando concurrentemente que la cabecera `Origin` coincida de manera exacta con el dominio configurado (`WEB_ORIGIN`).
- **Aislamiento Horizontal de Recursos (Anti-IDOR):** Guardias de propiedad en NestJS (`DraftOwnershipGuard`) que comprueban que el `emisor_id` del token autenticado sea idéntico al creador del borrador o alerta antes de autorizar cualquier modificación o cancelación (probado en P02c).
- **Protección contra Abuso:** Limitadores de tasa por cuenta de usuario (5 intentos fallidos devuelven 401; el 6.º devuelve 429 con cabecera `Retry-After: 900`), por IP de origen (máximo 10 peticiones/minuto) y por usuario autenticado (máximo 120 peticiones/minuto). Adicionalmente, se aplica control transaccional de cuota máxima de alertas simultáneas activas por emisor.

### 5.2. Módulo M2: Publicación y Cancelación de Alertas (OE3)
- **Separación de Borrador y Alerta Publicada:** La entidad mutable `BorradorAlerta` almacena los datos de trabajo del emisor. Al publicarse, se transforma en una fila inmutable de la tabla `AlertaPublicada`, almacenando el JSON canónico firmado en una columna binaria de tipo `bytea` (`payloadCanonico`). Se prohíbe reconstruir la carga útil serializándola nuevamente al leerla, garantizando identidad binaria absoluta.
- **Transacción Atómica de Publicación:** Protocolo de dos fases: en primer lugar, la API solicita externamente al firmante las firmas ECDSA para el sobre `ALERTA` y el sobre `ESTADO`. Posteriormente, se abre una única transacción en PostgreSQL que inserta la alerta publicada, el estado inicial (`VIGENTE`), el evento de auditoría `ALERT_PUBLISHED` y marca el borrador como publicado. Si cualquier inserción falla, la operación se revierte sin dejar registros huérfanos.
- **Cancelación Criptográfica mediante Eventos:** La revocación de una alerta no modifica ni elimina la fila publicada. El emisor propietario emite una petición que instruye al firmante generar un sobre `EVENTO` con `accion: 'CANCELACION'`, el cual incluye explícitamente el campo `hash_alerta` (hash SHA-256 de los bytes de la alerta que anula). Acto seguido, se inserta el evento en la tabla `EventoAlerta` y se firma un nuevo sobre `ESTADO` con estado `CANCELADA` y secuencia incremental.
- **Inmutabilidad en Almacenamiento (WORM):** El rol de base de datos `alertasegura_app` carece de privilegios `UPDATE`, `DELETE` y `TRUNCATE` en las tablas de publicación, eventos, estados y claves públicas. Cualquier intento de alteración directa es bloqueado a nivel del motor relacional con error 42501 (P07).

### 5.3. Módulo M3: Jerarquía de Confianza y Firmante Aislado (OE4)
- **Anclaje de Raíz Offline:** La clave privada raíz de laboratorio reside en un directorio local seguro fuera del repositorio Git y de los contenedores Docker (`~/.alertasegura-lab/root`). Se utiliza exclusivamente de forma offline para firmar el manifiesto de confianza mediante `tools/trust-cli`.
- **Manifiesto de Confianza Versionado:** Documento JSON canonicalizado y firmado por la raíz que contiene: versión monótona entera (`version`), fecha de emisión (`issued_at`), fecha de expiración (`expires_at`), catálogo de claves públicas activas de los firmantes (`claves`), lista de claves revocadas (`revocadas`) y catálogo de emisores autorizados (`emisores_autorizados`).
- **Aislamiento Físico y de Procesos del Firmante:** El firmante opera como un servicio autónomo bajo el UID de Linux `10001` (o proceso desacoplado en Windows). La API opera bajo el UID `10002`. La comunicación se realiza mediante un canal IPC local (`0660` asignado al grupo compartido `10001`). Si la API resulta comprometida por una inyección remota, el proceso no puede acceder al sistema de archivos del firmante ni leer la clave privada (P15).
- **Separación de Tipos de Documento:** El discriminador canónico `tipo_doc` previene ataques de transposición de firmas. El firmante únicamente firma documentos con `tipo_doc` igual a `ALERTA`, `EVENTO` o `ESTADO`. El tipo `MANIFIESTO` es rechazado terminantemente si se presenta en el socket, pues solo puede ser firmado por la raíz offline (P16).

### 5.4. Módulo M4: Verificación Ciudadana en el Cliente (OE5)
- **Biblioteca Pura `verifyAlerta`:** La decisión del estado de una alerta se realiza íntegramente en la PWA ejecutando en el navegador del ciudadano contra la raíz pública anclada. La API del servidor jamás le indica a la PWA qué estado tiene una alerta; únicamente entrega los sobres criptográficos firmados.
- **Precedencia Estricta de la Máquina de Estados:** La función evaluadora aplica una precedencia determinista e invariable de comprobaciones:
  1. *Manifiesto Válido:* Si el manifiesto no verifica con la raíz anclada, su firma es inválida, su `issued_at` es futuro (>5 min) o su versión es menor a la versión máxima previamente recordada en `localStorage` (ataque de rollback), el estado es `NO COMPROBABLE`.
  2. *Firma de la Alerta:* El sobre de la alerta solo porta el identificador `key_id` (sin incluir claves públicas en el mensaje). La clave pública JWK se extrae exclusivamente del **manifiesto verificado con la raíz anclada** (`packages/verification/src/verify-alerta.ts`). Si el `key_id` no figura en el catálogo de claves del manifiesto, la firma no puede comprobarse y se trata como clave ajena (P04). Si figura, se verifica la firma digital ECDSA P-256 sobre los bytes canónicos RFC 8785; si los bytes no coinciden con el hash o la firma falla, el estado es `MANIPULADA`.
  3. *Confianza y Emisor:* Si la clave de la alerta está en la lista de revocadas del manifiesto, no figura en las claves activas, o el emisor no está en `emisores_autorizados`, el estado es `NO CONFIABLE` (el contenido de la alerta se oculta visualmente al ciudadano).
  4. *Eventos de Cancelación:* Si existe un evento de cancelación legítimo firmado por una clave de confianza con `hash_alerta` coincidente, el estado es `CANCELADA`. Si se detectan eventos falsificados, se reportan como rechazados en el panel de auditoría visual y se continúa la evaluación.
  5. *Vigencia Temporal:* Si la fecha actual del sistema supera el campo `expira_en` de la alerta, el estado es `VENCIDA` (la firma se muestra válida ✅, pero la vigencia expirada ❌).
  6. *Frescura y Reglas del ESTADO Firmado:* Para declarar una alerta como `VIGENTE`, es obligatorio que exista un sobre `ESTADO` firmado por una clave de confianza con `estado: "VIGENTE"`. La regla del ESTADO exige que `expires_at` se encuentre en el futuro respecto a la hora del cliente, que la vigencia declarada sea como máximo de 600 s (`(expira - emitido) / 1000 <= 600`), y que el campo `secuencia` sea exactamente igual al número de eventos aceptados (`secuencia === aceptados`). Si el ESTADO caducó, no cumple estas reglas o no hay red, la alerta transiciona deterministamente a `NO COMPROBABLE`.
- **Estrategia de Almacenamiento Offline Seguro:** El Service Worker de producción (`apps/web/public/sw.js`) no intercepta ni cachea `/api`. Implementa una estrategia diferenciada: va primero a la red para la navegación (`mode === 'navigate'`, recurriendo a `/index.html` en caché si la red falla) y primero a la caché para los assets con hash generados por el build. No guarda tipografías: almacena 7 rutas fijas (`/`, `/index.html`, `/favicon.svg`, `/manifest.webmanifest`, `/icon-192.png`, `/icon-512.png`, `/icon-maskable-512.png`) más los assets citados en `index.html`. La última copia de respuestas vistas para consulta sin conexión se preserva en `localStorage` bajo la clave `as_last_alerts` (nunca en la caché del service worker ni meramente en memoria volátil). Al recargar sin red, la PWA reevalúa localmente los datos guardados en `localStorage`: si el ESTADO superó su vigencia (10 min), transiciona a `NO COMPROBABLE` indicando visualmente que se trata de una copia guardada.

### 5.5. Módulo M5: Auditoría e Integridad Forense (OE6)
- **Cadena Criptográfica HMAC:** Cada fila de la tabla `AuditLog` incluye una columna `mac` calculada recursivamente mediante HMAC-SHA256 sobre la concatenación del MAC previo y la serialización canónica JCS de la fila:
  $$\text{mac}_n = \text{HMAC-SHA256}(\text{AUDIT\_HMAC\_KEY}, \text{prevMac}_{n-1} \parallel \text{JCS}(\text{fila}_n))$$
- **Aislamiento de la Clave Secreta:** La clave `AUDIT_HMAC_KEY` se carga dinámicamente desde variables de entorno y no se almacena en la base de datos ni en el repositorio.
- **Serialización Transaccional:** La inserción de filas encadenadas utiliza bloqueos consultivos a nivel de transacción de PostgreSQL invocando `pg_advisory_xact_lock(AUDIT_CHAIN_LOCK_KEY)` (`packages/database/src/audit-chain.ts:76`), impidiendo condiciones de carrera o bifurcaciones en la secuencia ante peticiones concurrentes.
- **Verificación Forense y Puntos de Control:** La herramienta `pnpm audit:verify` recalcula la cadena desde la fila génesis. Para detectar ataques de truncamiento (eliminación física de las últimas filas de la tabla por parte de un intruso con privilegios de base de datos), el sistema contrasta la secuencia y el último hash contra archivos de punto de control (*checkpoints*) generados periódicamente y exportados fuera de la base de datos (`~/.alertasegura-lab/audit-checkpoints/`).

---

## 6. Resultados Empíricos P01–P16 (GATE G4)

La tabla consolidada integra los resultados históricos alcanzados durante las tres semanas iniciales (G1, G2 y G3) junto con las mediciones y regresiones definitivas efectuadas en la Semana 4 (GATE G4):

| Prueba | Qué demuestra | Evidencia Oficial enlazada | Resultado Histórico (G1–G3) | Medición y Resultado en Semana 4 (GATE G4) | Estado G4 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **P01** | Autenticación robusta, ciclo de sesión, cookies `HttpOnly; SameSite=Strict`, ausencia de `passwordHash`, RBAC y alta auditada. | [`docs/evidence/g4/regresion-g1/P01.json`](../evidence/g4/regresion-g1/P01.json) | Aprobado en G1 (19/19 checks, [`g1/P01.json`](../evidence/semana1-cumplimiento.md)) | 18/18 checks superados. Login legítimo 200, contraseñas inválidas 401, logout invalida sesión, cookies seguras verificadas. | **APROBADO** |
| **P02a** | Creación de borradores territoriales y rechazo taxativo (401) de solicitudes anónimas. | [`docs/evidence/g4/regresion-g1/P02a.json`](../evidence/g4/regresion-g1/P02a.json) | Aprobado en G1 (4/4 checks, [`g1/P02a.json`](../evidence/semana1-cumplimiento.md)) | 4/4 checks superados. Intentos de publicación anónima (con/sin CSRF) devuelven 401; borrador intacto. | **APROBADO** |
| **P02b** | Publicación legítima (201) y denegación estricta (403) a roles no autorizados (ADMIN, AUDITOR) o con fallas de CSRF/Origin. | [`docs/evidence/g4/regresion-g1/P02b.json`](../evidence/g4/regresion-g1/P02b.json) | Aprobado en G1 (10/10 checks, [`g1/P02b.json`](../evidence/semana1-cumplimiento.md)) | 10/10 checks superados. Publicación exitosa (201) por emisor; rechazos 403 auditados como `PUBLICATION_DENIED`. | **APROBADO** |
| **P02c** | Aislamiento horizontal de emisores: emisor B intenta cancelar alerta de emisor A. | [`docs/evidence/g4/regresion-g2/P02c.json`](../evidence/g4/regresion-g2/P02c.json) | Aprobado en G2 (6/6 checks, [`g2/P02c.json`](../evidence/semana2-cumplimiento.md)) | 6/6 checks superados. Emisor B recibe 403 Forbidden; evento `CANCEL_DENIED` registrado en auditoría; alerta permanece VIGENTE. | **APROBADO** |
| **P03** | Detección de manipulación en API/BD: alteración de mensaje, fecha, severidad o depto invalida la firma ECDSA. | [`docs/evidence/g4/regresion-g2/P03.json`](../evidence/g4/regresion-g2/P03.json) | Aprobado en G2 (8/8 checks, [`g2/P03.json`](../evidence/semana2-cumplimiento.md)) | 8/8 checks superados. Alteraciones provocan `SIGNATURE_INVALID` o `HASH_MISMATCH`; identidad binaria exacta verificada en `bytea`. | **APROBADO** |
| **P04** | Revocación de clave en navegador: emisión de manifiesto vN+1 en caliente transiciona la alerta a `NO CONFIABLE`. | [`docs/evidence/g4/regresion-g3/navegador/resultado.json`](../evidence/g4/regresion-g3/navegador/resultado.json) | Aprobado en G3 (capturas 04 y 05, [`g3/navegador/`](../evidence/semana3-cumplimiento.md)) | 4/4 checks superados en Chrome Headless. Alerta pasa a NO CONFIABLE sin renderizar el texto; versión máxima retenida. | **APROBADO** |
| **P05** | Caducidad temporal: avance del reloj de la PWA más allá de `expira_en` transiciona la alerta a `VENCIDA`. | [`docs/evidence/g4/regresion-g3/navegador/resultado.json`](../evidence/g4/regresion-g3/navegador/resultado.json) | Aprobado en G3 (capturas 06 y 07, [`g3/navegador/`](../evidence/semana3-cumplimiento.md)) | 3/3 checks superados. Transición visual a VENCIDA; panel de evidencia muestra firma intacta (✅) y vigencia expirada (❌). | **APROBADO** |
| **P06** | Cancelación legítima genera evento firmado con `hash_alerta`; eventos falsificados son rechazados en backend y PWA. | [`docs/evidence/g4/regresion-g2/P06.json`](../evidence/g4/regresion-g2/P06.json) (backend) y [`navegador/resultado.json`](../evidence/g4/regresion-g3/navegador/resultado.json) (PWA) | Aprobado en G2 backend (9/9) y G3 PWA (3/3) | Backend: 9/9 checks OK. PWA: 3/3 checks OK. Historial muestra cancelación legítima aceptada; eventos con claves espurias rechazados. | **APROBADO** |
| **P06b** | Resistencia ante proxy malicioso: supresión de eventos y ataque de repetición (*replay*) de estado firmado anterior. | [`docs/evidence/g4/regresion-g3/proxy/resultado-borrar-eventos.json`](../evidence/g4/regresion-g3/proxy/resultado-borrar-eventos.json) y [`resultado-estado-antiguo.json`](../evidence/g4/regresion-g3/proxy/resultado-estado-antiguo.json) | Aprobado en G3 (582 s medidos de replay, [`g3/proxy/`](../evidence/semana3-cumplimiento.md)) | 9/9 pasos superados. Con eventos borrados, ESTADO mantiene CANCELADA. Con ESTADO antiguo reproducido, permanece VIGENTE **582 s**, pasando a NO COMPROBABLE. | **APROBADO** |
| **P07** | Inmutabilidad SQL: rol `alertasegura_app` recibe error 42501 ante UPDATE, DELETE o TRUNCATE; API sin verbos mutables. | [`docs/evidence/g4/regresion-g2/P07.json`](../evidence/g4/regresion-g2/P07.json) | Aprobado en G2 (20/20 sentencias, [`g2/P07.json`](../evidence/semana2-cumplimiento.md)) | 20/20 checks superados. 15 sentencias SQL denegadas por el motor con error 42501; endpoints PUT/PATCH/DELETE responden 404. | **APROBADO** |
| **P08** | Detección determinista de manipulación e inserción de filas en bitácora HMAC mediante `audit:verify`. | [`docs/evidence/g4/regresion-g3/P08.json`](../evidence/g4/regresion-g3/P08.json) | Aprobado en G3 (código 1, [`g3/P08.json`](../evidence/semana3-cumplimiento.md)) | 9/9 pasos superados en base desechable. `audit:verify` termina con exit 1 y localiza con precisión `BAD_MAC@10` y `BAD_MAC@22`. | **APROBADO** |
| **P08b** | Detección de truncamiento en bitácora HMAC mediante punto de control (*checkpoint*) externo. | [`docs/evidence/g4/regresion-g3/P08b.json`](../evidence/g4/regresion-g3/P08b.json) | Aprobado en G3 (truncamiento detectado, [`g3/P08b.json`](../evidence/semana3-cumplimiento.md)) | 10/10 pasos superados. Detección exitosa `TRUNCATED@18`. Confirmado límite de diseño: sin checkpoint externo, el truncamiento pasa inadvertido. | **APROBADO** |
| **P09** | Mitigación de fuerza bruta y denegación de servicio por rate limiting en login, IP y usuario autenticado. | [`docs/evidence/g4/regresion-g1/P09.json`](../evidence/g4/regresion-g1/P09.json) | Aprobado en G1 (6/6 checks, [`g1/P09.json`](../evidence/semana1-cumplimiento.md)) | 6/6 checks superados. 6.º fallo de login devuelve 429 con `Retry-After: 900`; 11.ª petición por IP devuelve 429; evento `RATE_LIMITED` auditado. | **APROBADO** |
| **P10** | Modo sin conexión: Service Worker guarda solo el shell (9 URLs) sin cachear `/api`; recarga offline segura. | [`docs/evidence/g4/regresion-g3/navegador/resultado.json`](../evidence/g4/regresion-g3/navegador/resultado.json) | Aprobado en G3 (capturas 11 y 12, [`g3/navegador/`](../evidence/semana3-cumplimiento.md)) | 6/6 checks superados. Sin red y con ESTADO expirado (>600 s) transiciona a NO COMPROBABLE; recarga offline sirve el shell manteniendo la alerta protegida. | **APROBADO** |
| **P11** | Resistencia ante proxy MitM en 4 modos (los 6 de `tamper-proxy.mjs` incluyen los 2 de P06b): alteración de mensaje/fecha da MANIPULADA; JS idéntico con raíz anclada. | [`docs/evidence/g4/regresion-g3/proxy/`](../evidence/g4/regresion-g3/proxy/) | Aprobado en G3 (4 modos P11, 16 checks, [`g3/proxy/`](../evidence/semana3-cumplimiento.md)) | 15 pasos superados en 4 archivos de proxy. Hash SHA-256 del bundle JS servido a través del proxy es idéntico al directo. | **APROBADO** |
| **P12** | Rendimiento y benchmark criptográfico de verificación individual (meta ≤50 ms) y lote de 500 (meta ≤1 s). | [`docs/evidence/g4/p12/s4-11.md`](../evidence/g4/p12/s4-11.md) y [`resultado-s4-11.json`](../evidence/g4/p12/resultado-s4-11.json) | Pendiente en G1–G3 (programada para S4) | **Google Chrome 156 (Navegador real del ciudadano):**<br>- Individual: p50 1,30 ms; p95 2,33 ms; máx. 3,26 ms (**CUMPLE ≤50 ms**).<br>- Lote 500: p50 650,1 ms; p95 865,3 ms; máx. 865,3 ms (**CUMPLE ≤1 s**).<br>**Node.js v24.14.0 (Proceso de backend):**<br>- Individual: p50 3,63 ms; p95 5,73 ms; máx. 7,15 ms (**CUMPLE**).<br>- Lote 500: p50 1 563,5 ms; máx. 2 234,0 ms (**NO CUMPLE ≤1 s**). Evaluado en navegador por decisión de ATLAS. | **APROBADO en Navegador** (Límite caracterizado en Node) |
| **P13** | Interoperabilidad criptográfica entre Node.js (`node:crypto`) y Web Cryptography API nativa del navegador. | [`docs/evidence/g4/regresion-g1/P13-vitest.json`](../evidence/g4/regresion-g1/P13-vitest.json) | Aprobado en G1 (46/46 pruebas unitarias, [`g1/P13-vitest.json`](../evidence/semana1-cumplimiento.md)) | 46/46 pruebas unitarias (`vitest -t P13`) aprobadas, 0 fallos. Equivalencia estricta de serialización canónica JCS y firmas ECDSA IEEE P1363. | **APROBADO** |
| **P14** | Medición de la ventana de revocación/rotación, rechazo de rollback de manifiesto y clientes sin conexión. | [`docs/evidence/g4/p14/revision/s4-23.md`](../evidence/g4/p14/revision/s4-23.md) | Pendiente en G1–G3 (programada para S4) | **Tres series de medición temporal:**<br>- S4-21: peor caso 30 069 ms.<br>- S4-22: peor caso 30 055 ms.<br>- S4-23 (Revisión independiente): peor caso **30 098 ms** (~30 s con la pestaña activa, intervalo `REFRESCO_MS`).<br>**Comprobaciones complementarias:**<br>- Rollback v1 rechazado con `MANIFEST_VERSION_TOO_LOW` (NO COMPROBABLE).<br>- Perfil nuevo reconoce A revocada (NO CONFIABLE) y B activa (VIGENTE).<br>- Desconexión de red transiciona a NO COMPROBABLE. | **APROBADO** |
| **P15** | Aislamiento de clave privada del firmante: usuario API (10002) no puede leer clave de firma (10001, modo 0400). | [`docs/evidence/g4/regresion-g2/P15.json`](../evidence/g4/regresion-g2/P15.json) y [`P15-aislamiento-bc.txt`](../evidence/g4/regresion-g2/P15-aislamiento-bc.txt) | Aprobado en G2 en Docker (6/6 checks, [`g2/P15.json`](../evidence/semana2-cumplimiento.md)) | Comprobaciones B (usuario API 10002 montando clave recibe `EACCES`) y C (firmante 10001 lee `LEIDA`) aprobadas con éxito (PASS) sobre imagen `infra-api:latest`. La comprobación A falló porque el runner se invocó sin el contenedor de la API correcto (registrado en `P15.json` exactamente como `"container": "--pg-container"`), no por omisión de RAM. Repetida el 2026-11-15 con el contenedor correcto: A1–A3, B y C PASS, exit 0 ([`P15-repeticion-A.txt`](../evidence/g4/regresion-g2/P15-repeticion-A.txt)). | **APROBADO** |
| **P16** | Rechazo de tipos cruzados sobre documentos reales: firma de EVENTO en ALERTA, ESTADO en EVENTO y transposición. | [`docs/evidence/g4/regresion-g2/P16.json`](../evidence/g4/regresion-g2/P16.json) | Aprobado en G2 (6/6 checks, [`g2/P16.json`](../evidence/semana2-cumplimiento.md)) | 6/6 checks superados. Discriminador `tipo_doc` previene confusión criptográfica, generando `TIPO_DOC_MISMATCH` y `SIGNATURE_INVALID`. | **APROBADO** |

### 6.1. Resumen Cuantitativo Consolidado de la Regresión (GATE G4)
- **Total de pruebas / variantes evaluadas:** 21
- **APROBADO:** 21 (P01, P02a, P02b, P02c, P03, P04, P05, P06 backend, P06 PWA, P06b, P07, P08, P08b, P09, P10, P11, P12 en Chrome, P13, P14, P15, P16)
- **PARCIAL:** 0 (P15 aprobada tras repetir la comprobación A el 2026-11-15)
- **FALLA:** 0
- **Estado Global de Regresión:** SATISFACTORIO (documentado conforme al mapa oficial de trazabilidad [`docs/evidence/g4/mapa-p01-p16.md`](../evidence/g4/mapa-p01-p16.md); veredicto final reservado a ATLAS).

---

## 7. Respuesta a la Pregunta Central de la Propuesta

### Pregunta Central (§01):
> **«¿Puede una aplicación web progresiva (PWA) ejecutada en el navegador del ciudadano detectar localmente y de forma autónoma si una alerta climática ha sido manipulada, se encuentra vencida, ha sido cancelada por la autoridad emisora o fue firmada con una clave criptográfica revocada, sin confiar en la red de transporte ni en la honestidad de la API del servidor?»**

### Respuesta Conclusiva y Demostración Técnica:
**SÍ.** La investigación y el prototipo experimental AlertaSegura demuestran de manera empírica, concluyente y reproducible que una Progressive Web App operando sobre navegadores estándar de última generación es plenamente capaz de efectuar dicha discriminación local con garantías criptográficas formales.

Esta capacidad descansa en cuatro pilares de ingeniería verificados a lo largo de las pruebas:
1. **Detección Determinista de Manipulación (`MANIPULADA`):** Al deserializar el sobre firmado y aplicar el algoritmo RFC 8785 (JCS), cualquier modificación arbitraria introducida por un proxy de red, una inyección SQL o un atacante en la base de datos (incluso la alteración de un único bit en el texto del mensaje, el nivel de severidad, el departamento o las coordenadas) altera el hash SHA-256 o produce una discrepancia en la curva elíptica ECDSA P-256 evaluada por `crypto.subtle.verify()`. Esto fue ratificado en P03 y en los cuatro modos de ataque de P11, donde la PWA bloqueó la visualización del contenido adulterado y alertó al usuario.
2. **Detección Local de Caducidad (`VENCIDA`):** La PWA no solicita al servidor si una alerta continúa vigente. Al evaluar localmente la marca temporal `expira_en` contenida en la carga canónica firmada contra la hora del dispositivo (`new Date()` en cada ciclo de verificación y refresco de 30 s en `apps/web/src/features/alertas/verificar.ts:84` y `:107`), la PWA clasifica la alerta como `VENCIDA` al detectarse su vencimiento (validado en P05 mediante avance de reloj virtual), exhibiendo al ciudadano que la firma original es válida pero que la emergencia ha expirado.
3. **Procesamiento Verificado de Cancelaciones (`CANCELADA`):** La emisión de cancelaciones no destruye el registro histórico ni confía en un flag booleano de la API. La PWA valida el documento `EVENTO` firmado por la autoridad emisora que referencia el hash criptográfico exacto de la alerta previa. Si un atacante de red suprime los eventos de cancelación, el documento periódico `ESTADO` firmado previene el engaño al sostener el estado cancelado (P06, P06b).
4. **Resistencia a Compromiso de Claves (`NO CONFIABLE`):** Mediante la raíz de confianza anclada en el código compilado de la PWA (`root.public.jwk.json`), el navegador valida la autenticidad de los manifiestos de confianza emitidos offline por la autoridad. En cuanto un emisor o firmante sufre un compromiso de clave y se publica un manifiesto vN+1 con dicha clave en la lista de revocadas, la PWA transiciona en caliente cualquier alerta firmada por dicha clave a `NO CONFIABLE` sin requerir actualización de la aplicación ni reinstalación (verificado en P04 y P14).
5. **Mitigación de Red Caída y Replay (`NO COMPROBABLE`):** El límite de frescura temporal de 600 segundos impuesto a los documentos `ESTADO` firmado garantiza que un dispositivo sin conexión a Internet o sometido a un ataque de congelamiento de estado jamás presentará indefinidamente una alerta cancelada como vigente, transicionando forzosamente a `NO COMPROBABLE` transcurrida la ventana de tolerancia (demostrado en P06b y P10).

---

## 8. Riesgos Residuales y Límites

En cumplimiento de las buenas prácticas de divulgación científica y de la sección 13 de la propuesta original, se explicitan los siguientes límites y riesgos residuales:

1. **Ventana de Exposición ante Revocación de Claves (P14):**
   - Para clientes conectados a Internet, la revocación de una clave comprometida se midió **con la pestaña activa**: depende del ciclo de refresco periódico del manifiesto en la PWA (`REFRESCO_MS = 30000`). La ventana observada en tres series experimentales independientes es de **unos 30 segundos con la pestaña activa** (peor caso: **30 098 ms** en [`S4-23`](../evidence/g4/p14/revision/s4-23.md)). Se destaca que `useCarga.ts` utiliza `setInterval` sin gestionar la visibilidad de página, y Chrome limita los temporizadores de pestañas en segundo plano. Durante ese intervalo, una firma generada por el atacante continuará siendo aceptada como válida.
   - Para clientes desconectados de la red, la ventana se extiende hasta la expiración formal del manifiesto en caché (24 horas en el entorno de pruebas, hasta 7 días en la especificación).
2. **Ventana de Replay de Estado Firmado (P06b, T11):**
   - Un adversario con control del canal de red que capture y retransmita un sobre `ESTADO` emitido antes de una cancelación, suprimiendo concurrentemente los eventos nuevos, puede mantener una alerta cancelada bajo apariencia de VIGENTE **al menos 582 s**, hasta 599 s por diseño (con primera lectura NO COMPROBABLE a los 612 s tras vencer la frescura de 600 s, verificado en [`regresion-g3/proxy/resultado-estado-antiguo.json`](../evidence/g4/regresion-g3/proxy/resultado-estado-antiguo.json)). Al expirar dicho plazo, la alerta decae irreversiblemente a `NO COMPROBABLE`.
3. **Dependencia de Checkpoints en Auditoría Forense (P08b, T7):**
   - La estructura de cadena HMAC previene de forma absoluta la alteración o inserción de registros intermedios en la bitácora `AuditLog`. Sin embargo, si un intruso obtiene acceso a nivel de superusuario de PostgreSQL (`postgres`) y elimina físicamente las últimas $N$ filas de la tabla (truncamiento de la cola), la fórmula matemática recursiva es incapaz de detectar la supresión a menos que se disponga de un punto de control (*checkpoint*) almacenado en un medio externo inmutable (validado en [`P08b.json`](../evidence/g4/regresion-g3/P08b.json)).
4. **Heterogeneidad de Rendimiento Criptográfico (P12):**
   - En Google Chrome (entorno del ciudadano con Web Cryptography API nativa), el rendimiento de verificación **cumple con poco margen** en lote: 500 alertas verificadas en p50 de 650,1 ms y máximo de 865,3 ms (el peor lote está entre 865 y 947 ms, entre un 5 % y un 14 % por debajo de 1 s, y el p50 oscila entre 650 y 807 ms según la corrida y la memoria RAM libre), e individual en p95 de 2,33 ms (cumple la meta de ≤50 ms).
   - En Node.js v24.14.0 (entorno de backend), el lote de 500 alertas requiere un p50 de 1 563,5 ms (**no cumple la meta local de 1 s**), debido a la sobrecarga de importación reiterada de claves JWK (`importKey`) y cálculo de huellas `kid` por cada alerta. Al ser la PWA web el cliente oficial del ciudadano, ATLAS ratificó el cumplimiento de P12 evaluado en el navegador ([`p12/s4-11.md`](../evidence/g4/p12/s4-11.md)).
5. **Aislamiento de Claves del Firmante (P15):**
   - El aislamiento estricto de la clave privada del firmante (permisos `0400` y UID no compartidos) opera nativamente bajo contenedores Docker en plataformas Linux.
   - En la regresión G4, las comprobaciones de aislamiento real B (el usuario API 10002 montando la ruta de la clave recibe `EACCES`) y C (el usuario firmante 10001 lee `LEIDA`) fueron verificadas con éxito (`PASS`) sobre la imagen oficial `infra-api:latest`.
   - La comprobación A falló porque el runner se invocó sin el contenedor de la API correcto (registrado en `P15.json` exactamente como `"container": "--pg-container"`, provocando error en `docker exec`), no por un problema de contención de RAM ni fallo de aislamiento. Por ello, en la corrida G4 `P15.json` quedó NO APROBADO por ese error de invocación; se repitió el 2026-11-15 con `bash infra/scripts/p15-api-isolation.sh infra-api-1` y A1–A3, B y C dieron PASS (exit 0, [`P15-repeticion-A.txt`](../evidence/g4/regresion-g2/P15-repeticion-A.txt)). P15 queda **APROBADA**.

---

## 9. Conclusiones

1. **Factibilidad del Paradigma *Zero-Trust* en Navegadores Web:** El proyecto AlertaSegura demuestra que los navegadores web modernos disponen de la madurez criptográfica necesaria (mediante Web Cryptography API y serialización canónica RFC 8785) para emancipar al ciudadano de la confianza ciega en la infraestructura de transporte y en los servidores de backend.
2. **Eficacia del Modelo de Decisión en 6 Estados:** La implementación de una máquina de estados con precedencia estricta (`verifyAlerta`) elimina toda ambigüedad interpretativa: categoriza con precisión matemática contingencias tan disímiles como ataques MitM activos (`MANIPULADA`), sustracción de claves institucionales (`NO CONFIABLE`), emergencias fenecidas (`VENCIDA`), cancelaciones gubernamentales (`CANCELADA`) e incertidumbre por desconexión prolongada (`NO COMPROBABLE`).
3. **Cumplimiento de Objetivos:** Los seis objetivos específicos (OE1–OE6) se encuentran cubiertos, con los límites y riesgos residuales detallados en la sección 8:
   - OE1 cubierto: las siete amenazas altas tienen controles y pruebas empíricas, considerando los límites documentados para T3 (ventana P14 con la pestaña activa), T7 (dependencia de checkpoint P08b) y T11 (frescura P06b).
   - OE2 cubierto mediante autenticación robusta, RBAC estricto, protección CSRF y aislamiento de emisores.
   - OE3 cubierto con publicación atómica inmutable y microservicio firmante desacoplado.
   - OE4 cubierto con jerarquía de confianza basada en raíz offline y manifiestos versionados.
   - OE5 cubierto con la PWA ciudadana, service worker seguro y benchmarks de rendimiento en navegador (con poco margen en lote).
   - OE6 cubierto mediante bitácora encadenada HMAC y verificación forense ante manipulaciones y truncamiento (sujeto a checkpoint externo).
4. **Metodología de Desarrollo Rigurosa y Reproducible:** El esquema de trabajo orquestado con agentes especializados en worktrees independientes de Orca/Git, soportado por pipelines automatizados de pruebas de caja negra, proxies de manipulación y suites unitarias/e2e, permitió una trazabilidad transparente donde cada afirmación técnica cuenta con un artefacto de evidencia verificable.

---

## 10. Trabajo Futuro

1. **Optimización de Verificación por Lote en el Cliente:** Aplicar las optimizaciones arquitectónicas diagnosticadas en P12 ([`p12/s4-11.md`](../evidence/g4/p12/s4-11.md)): memoización de la verificación del manifiesto de confianza por sesión (reducción estimada del 38 % en el tiempo de procesamiento) y almacenamiento en caché de objetos `CryptoKey` importados indexados por la tupla canónica de coordenadas de curva elíptica (`x`, `y`).
2. **Notificaciones Push Criptográficamente Autenticadas:** Integración del estándar Web Push Protocol (RFC 8030) transportando directamente los sobres firmados en el payload de la notificación, permitiendo que el Service Worker en segundo plano verifique la firma antes de desplegar la notificación visual al usuario.
3. **Módulos de Seguridad de Hardware (HSM) y Enclaves Seguros:** Migración del microservicio firmante local hacia infraestructuras de enclaves de computación confidencial o HSM en la nube (FIPS 140-3 Nivel 3) para la custodia de las claves privadas institucionales de los organismos de protección civil de Bolivia (SENAMHI / VIDECI).
4. **Bitácora de Transparencia Pública (*Append-Only Log Transparency*):** Implementación de árboles de Merkle públicos basados en especificaciones RFC 6962 / Sigstore, permitiendo que auditores independientes y medios de comunicación fiscalicen en tiempo real la emisión de cualquier alerta climática sin comprometer la privacidad.
5. **Despliegue Multi-Región en Redes de Distribución de Contenido (CDN):** Empaquetado de la PWA estática para distribución global inmutable mediante redes IPFS o CDNs perimetrales con cabeceras estrictas de Content Security Policy (CSP) y Subresource Integrity (SRI), garantizando disponibilidad continua ante catástrofes que afecten la infraestructura de telecomunicaciones nacional.

---
*Fin del Borrador de Memoria Técnica — AlertaSegura (S4-32)*
