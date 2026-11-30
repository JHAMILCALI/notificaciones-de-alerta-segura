# Diagramas de comportamiento — AlertaSegura (semanas 1 a 3)

Cómo se conectan y se comportan las piezas del sistema. Están dibujados con **Mermaid**, que GitHub y VS Code (con la
extensión *Markdown Preview Mermaid Support*) muestran como gráficos. Todos reflejan el código real de la rama
`feat/semana-3`: los 1–6 y 8–11 no cambiaron desde la semana 1; el 7, el 12, el 13 y el 14 se actualizaron, y del 15 al 17
son nuevos.

> **Versión editable en Excalidraw:** [`diagramas/alertasegura-arquitectura.excalidraw`](diagramas/alertasegura-arquitectura.excalidraw)
> (ábrelo en https://excalidraw.com con *Abrir* o arrastrándolo). Vista previa:
>
> ![Arquitectura de AlertaSegura](diagramas/alertasegura-arquitectura.png)

| # | Diagrama | Tipo |
| --- | --- | --- |
| 1 | [Vista general: cómo se conecta todo](#1-vista-general-cómo-se-conecta-todo) | Componentes |
| 2 | [Orden de arranque](#2-orden-de-arranque) | Flujo |
| 3 | [Cadena de controles de cada petición](#3-cadena-de-controles-de-cada-petición) | Actividad |
| 4 | [Carga de la PWA y obtención del token CSRF](#4-carga-de-la-pwa-y-obtención-del-token-csrf) | Secuencia |
| 5 | [Inicio de sesión](#5-inicio-de-sesión) | Secuencia |
| 6 | [Crear un borrador](#6-crear-un-borrador) | Secuencia |
| 7 | [Publicar una alerta firmada (P02a, P02b, publicación atómica)](#7-publicar-una-alerta-firmada-p02a-p02b-publicación-atómica) | Secuencia |
| 8 | [Rate limiting (P09)](#8-rate-limiting-p09) | Secuencia |
| 9 | [Cierre de sesión](#9-cierre-de-sesión) | Secuencia |
| 10 | [Ciclo de vida de una sesión](#10-ciclo-de-vida-de-una-sesión) | Estados |
| 11 | [Laboratorio criptográfico (P13)](#11-laboratorio-criptográfico-p13) | Secuencia |
| 12 | [Roles y permisos](#12-roles-y-permisos) | Componentes |
| 13 | [Modelo de datos](#13-modelo-de-datos) | Entidad-relación |
| 14 | [Auditoría append-only con cadena HMAC (P08, P08b)](#14-auditoría-append-only-con-cadena-hmac-p08-p08b) | Secuencia |
| 15 | [Cancelación y estado firmado (P02c, P06)](#15-cancelación-y-estado-firmado-p02c-p06) | Secuencia |
| 16 | [Verificación en la PWA (P03, P04, P05, P06, P06b, P11)](#16-verificación-en-la-pwa-p03-p04-p05-p06-p06b-p11) | Actividad |
| 17 | [Modo sin conexión (P10)](#17-modo-sin-conexión-p10) | Secuencia |

---

## 1. Vista general: cómo se conecta todo

```mermaid
flowchart LR
    subgraph Navegador["🌐 Navegador (Chrome)"]
        UI["PWA React 19<br/>/alertas · /admin"]
        SW["Service worker<br/>solo el shell"]
        VE["verifyAlerta<br/>+ raíz anclada"]
        WC["Web Crypto<br/>crypto.subtle"]
        CK[("Cookies HttpOnly<br/>as_session · as_csrf")]
        LS[("localStorage<br/>versión máx. del manifiesto<br/>última respuesta firmada")]
    end

    subgraph Vite["Vite :5173"]
        PX["Proxy /api → :3000"]
    end

    subgraph API["API NestJS :3000 · /api/v1 (usuario 10002)"]
        G["Guards globales<br/>rate limit → auth → CSRF → Zod → RBAC"]
        M["Módulos<br/>auth · users · drafts · alerts · trust · audit"]
        SC["Cliente del firmante"]
        PR["PrismaService<br/>rol alertasegura_app"]
    end

    SIG["Firmante aislado<br/>(usuario 10001)<br/>única copia de la clave privada"]
    CLI["trust-cli offline<br/>raíz fuera del repo"]
    MAN[("manifest.json<br/>firmado por la raíz")]

    subgraph Docker["🐳 Docker"]
        DB[("PostgreSQL 17<br/>borradores · alertas, eventos y estados inmutables<br/>auditoría con cadena HMAC")]
    end

    UI -- "fetch /api/v1/..." --> PX
    PX --> G --> M --> PR -- "SQL" --> DB
    M --> SC -- "socket Unix / named pipe" --> SIG
    CLI --> MAN --> M
    CK -. "enviadas solas por el navegador" .-> PX
    UI --> VE --> WC
    UI --- LS
    SW -. "cachea solo HTML/JS/CSS" .-> UI
```

**Cómo se lee:**
- **Peticiones:** el navegador solo habla con Vite (`:5173`), y Vite reenvía todo `/api` a la API (`:3000`). Como para el
  navegador todo tiene el mismo origen, no hace falta CORS.
- **Cookies:** son `HttpOnly`, así que el JavaScript de la PWA no puede leerlas; el navegador las adjunta solo.
- **Base de datos:** la API es la única que habla con PostgreSQL.
- **Verificación de firmas:** ocurre en el navegador con Web Crypto, contra la clave pública raíz que va **dentro del
  bundle**. El frontend nunca tiene una clave privada.
- **Firma:** solo el firmante aislado lee la clave privada. La API le pide firmas por un socket y no puede leer la clave (P15).
- **Confianza:** la única fuente de confianza es el manifiesto firmado por la raíz offline (`trust-cli`).

---

## 2. Orden de arranque

```mermaid
flowchart TD
    A["1 · Docker Desktop<br/>Engine running"] --> B["2 · pnpm db:up<br/>PostgreSQL healthy"]
    B --> C["3 · pnpm db:deploy<br/>migraciones: tablas + triggers"]
    C --> D["4 · pnpm db:seed<br/>admin, auditor, emisor1, emisor2"]
    D --> E["5 · API NestJS<br/>lee .env, conecta a la BD"]
    E --> F["6 · Web Vite<br/>proxy hacia la API"]
    F --> G["7 · Navegador<br/>localhost:5173/login"]

    P0["0 · Solo la primera vez<br/>pnpm install · .env · pnpm build:packages"] -.-> E
    P0 -.-> F

    E -- "CSRF_SECRET de ejemplo<br/>o falta variable" --> X1["❌ La API no arranca"]
    E -- "BD apagada" --> X2["/health → database: down"]
```

---

## 3. Cadena de controles de cada petición

Los guards globales están registrados en `apps/api/src/app.module.ts` en este orden. El de **propiedad** es un guard de
ruta que Nest ejecuta después de los globales.

```mermaid
flowchart TD
    REQ(["Petición HTTP"]) --> RL{"1 · Rate limit<br/>global y login por IP<br/>¿dentro del cupo?"}
    RL -- No --> E429["429 RATE_LIMITED<br/>+ Retry-After<br/>📝 RATE_LIMITED"]
    RL -- Sí --> PUB{"¿Ruta @Public?"}

    PUB -- No --> AU{"2 · Autenticación<br/>¿cookie as_session válida,<br/>sin caducar ni revocar?"}
    AU -- "Sin cookie" --> E401["401 UNAUTHENTICATED<br/>📝 ACCESS_DENIED"]
    AU -- "Cookie inválida, caducada<br/>o revocada" --> E401b["401 UNAUTHENTICATED<br/>borra cookies<br/>📝 AUTH_SESSION_REJECTED"]
    AU -- Sí --> RU{"Rate limit por usuario<br/>120 / 60 s"}
    RU -- No --> E429
    RU -- Sí --> SAFE
    PUB -- Sí --> SAFE{"¿Método GET/HEAD?"}

    SAFE -- Sí --> ZOD
    SAFE -- "No (POST…)" --> CS{"3 · CSRF<br/>Origin = WEB_ORIGIN<br/>y X-CSRF-Token = cookie<br/>y HMAC válido para esta sesión"}
    CS -- No --> E403C["403 CSRF_INVALID<br/>📝 CSRF_REJECTED"]
    CS -- Sí --> ZOD{"4 · Validación Zod<br/>body / params estrictos"}

    ZOD -- No --> E400["400 VALIDATION_FAILED"]
    ZOD -- Sí --> RB{"5 · RBAC<br/>¿el rol tiene el permiso?"}
    RB -- No --> E403["403 FORBIDDEN<br/>📝 ACCESS_DENIED / PUBLICATION_DENIED"]
    RB -- Sí --> OW{"6 · Propiedad<br/>(solo /drafts/:id)<br/>¿es su borrador?"}
    OW -- "No existe" --> E404["404 NOT_FOUND"]
    OW -- "Es de otro" --> E403
    OW -- Sí --> OK(["✅ Controlador"])
```

📝 = evento que se escribe en `AuditLog`.

**Por qué en este orden:**
- **Rate limit primero:** frena a quien abusa antes de gastar CPU en Argon2id o en consultas a la base de datos.
- **Autenticación antes que CSRF:** un anónimo siempre recibe 401, nunca 403 (P02a).
- **Validación antes que RBAC:** un cuerpo malformado da 400 sin revelar si tienes permiso.

---

## 4. Carga de la PWA y obtención del token CSRF

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant W as PWA (React)
    participant V as Vite :5173
    participant A as API NestJS
    participant DB as PostgreSQL

    U->>W: Abre http://localhost:5173
    W->>V: GET /api/v1/auth/me
    V->>A: (proxy)
    A->>A: AuthenticationGuard: ¿cookie as_session?
    alt Sin sesión
        A-->>W: 401 UNAUTHENTICATED
        W->>W: Estado = anónimo (muestra «Ingresar»)
    else Sesión válida
        A->>DB: SELECT Session WHERE tokenHash = sha256(cookie)
        DB-->>A: sesión + usuario
        A->>DB: UPDATE lastSeenAt
        A-->>W: 200 { user, rol, permisos }
        W->>W: Estado = autenticado
    end

    Note over W: Antes del primer POST
    W->>A: GET /api/v1/auth/csrf
    A->>A: token = nonce.HMAC(CSRF_SECRET, sesión|anon · nonce)
    A-->>W: 200 { csrfToken } + Set-Cookie as_csrf
    W->>W: Guarda el token solo en memoria<br/>(nunca en localStorage)
```

---

## 5. Inicio de sesión

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant W as PWA
    participant A as API
    participant RL as RateLimitService<br/>(memoria)
    participant DB as PostgreSQL
    participant AU as AuditService

    U->>W: Escribe correo y contraseña · Ingresar
    W->>A: POST /auth/login<br/>X-CSRF-Token + cookie as_csrf (anónimo)
    A->>RL: Límite por IP (10 / 60 s)
    A->>A: CsrfGuard · ZodValidationGuard
    A->>RL: ¿Cuenta con < 5 fallos en 15 min?
    alt Cupo agotado
        A-->>W: 429 + Retry-After
    end
    A->>DB: SELECT User WHERE email
    A->>A: Argon2id.verify(hash ó señuelo, contraseña)
    alt Credenciales incorrectas, cuenta inexistente o DISABLED
        A->>RL: recordFailure(cuenta)
        A->>AU: AUTH_LOGIN_FAILED (reason)
        AU->>DB: INSERT AuditLog
        A-->>W: 401 INVALID_CREDENTIALS (mensaje genérico)
        W->>U: «Correo o contraseña incorrectos» y borra la contraseña
    else Correctas
        opt Ya había una sesión en el navegador
            A->>DB: UPDATE Session SET revokedAt (rotación)
        end
        A->>A: token = 32 bytes aleatorios
        A->>DB: INSERT Session (tokenHash = sha256(token), expira en 8 h)
        A->>A: Nuevo CSRF ligado a la sesión
        A->>AU: AUTH_LOGIN_SUCCEEDED
        AU->>DB: INSERT AuditLog
        A-->>W: 200 { user, csrfToken }<br/>Set-Cookie as_session (HttpOnly, SameSite=Strict)<br/>Set-Cookie as_csrf
        W->>U: Redirige a /panel
    end
```

---

## 6. Crear un borrador

```mermaid
sequenceDiagram
    autonumber
    actor E as Emisor 1
    participant W as PWA
    participant A as API
    participant DB as PostgreSQL

    E->>W: /panel/borradores · rellena título, cuerpo, severidad
    W->>A: POST /drafts<br/>cookies + X-CSRF-Token + Origin
    A->>A: RateLimit global → Auth (+ límite usuario 120/min) → CSRF
    A->>A: Zod: CreateDraftRequest (sin campos extra)
    A->>A: RBAC: ISSUER tiene drafts:create ✅
    alt Token CSRF caducado o rotado
        A-->>W: 403 CSRF_INVALID
        W->>A: GET /auth/csrf (token nuevo)
        W->>A: Reintenta el POST una sola vez
    end
    A->>DB: INSERT Draft (ownerId = emisor 1)
    A->>DB: INSERT AuditLog DRAFT_CREATED
    A-->>W: 201 { draft }
    W->>A: GET /drafts
    A->>DB: SELECT Draft WHERE ownerId = emisor 1
    A-->>W: 200 { drafts } (solo los suyos)
    W->>E: El borrador aparece en la lista
```

---

## 7. Publicar una alerta firmada (P02a, P02b, publicación atómica)

Desde la semana 2, quien supera todos los controles **publica de verdad**:
1. **Fuera de la transacción:** la API pide al firmante la firma de la ALERTA y la del ESTADO inicial.
2. **En una sola transacción:** inserta la alerta, el estado, la auditoría y el cambio del borrador. Si algo falla, no
   queda ninguna alerta sin firma.

```mermaid
sequenceDiagram
    autonumber
    actor X as Quien intenta publicar
    participant A as API
    participant S as Firmante aislado
    participant DB as PostgreSQL (rol app)

    X->>A: POST /drafts/:id/publish

    alt P02a · Anónimo (sin cookie)
        A->>DB: AuditLog ACCESS_DENIED (unauthenticated)
        A-->>X: 401 UNAUTHENTICATED
    else Sin X-CSRF-Token, token de otra sesión u Origin ajeno
        A->>DB: AuditLog CSRF_REJECTED
        A-->>X: 403 CSRF_INVALID
    else P02b · AUDITOR o ADMIN (sin alerts:publish)
        A->>DB: AuditLog PUBLICATION_DENIED
        A-->>X: 403 FORBIDDEN
    else P02b · Emisor B con el borrador de A
        A->>DB: AuditLog PUBLICATION_DENIED
        A-->>X: 403 FORBIDDEN
    else Cuota de publicación agotada (T8)
        A-->>X: 429 RATE_LIMITED
    else Emisor A, dueño, todo correcto
        A->>S: POST /sign ALERTA (tipo, zona, severidad, mensaje, emitida_en, expira_en)
        S-->>A: payload_canonico (JCS) + hash + firma P1363 + key_id
        A->>S: POST /sign ESTADO (VIGENTE, secuencia 0, +10 min)
        S-->>A: sobre firmado
        alt Firmante caído o con error
            A->>DB: AuditLog PUBLICATION_FAILED
            A-->>X: 503 SIGNER_UNAVAILABLE (no se escribió nada)
        else Firmas correctas
            A->>DB: BEGIN · INSERT AlertaPublicada (bytes exactos) · INSERT EstadoAlerta<br/>UPDATE Draft → PUBLISHED · INSERT AuditLog ALERT_PUBLISHED · COMMIT
            A-->>X: 201 { alerta: sobres firmados }
        end
    end
```

---

## 8. Rate limiting (P09)

Ventana deslizante en memoria. Hay cuatro límites independientes:

```mermaid
flowchart LR
    R(["Petición"]) --> GL{"Global<br/>300 / 60 s"}
    GL -->|ok| T{"¿Es login?"}
    T -->|Sí| IP{"Login por IP<br/>10 / 60 s"}
    IP -->|ok| AC{"Login por cuenta<br/>5 fallos / 15 min<br/>(solo cuentan fallos)"}
    T -->|No, con sesión| US{"Por usuario<br/>120 / 60 s"}
    AC -->|ok| SIG(["Continúa"])
    US -->|ok| SIG
    GL -->|excede| L["429 + Retry-After<br/>📝 RATE_LIMITED<br/>(máx. 1 por clave y minuto)"]
    IP -->|excede| L
    AC -->|excede| L
    US -->|excede| L
```

```mermaid
sequenceDiagram
    autonumber
    actor At as Atacante
    participant A as API
    participant RL as RateLimitService

    loop Intentos 1 a 5 con la misma cuenta
        At->>A: POST /auth/login (contraseña errónea)
        A->>RL: recordFailure(cuenta)
        A-->>At: 401
    end
    At->>A: Intento 6
    A->>RL: ensureBelow(cuenta) → agotado
    A-->>At: 429 + Retry-After (hasta 15 min)
    Note over A,RL: Otro usuario desde otra cuenta<br/>sigue pudiendo entrar (límite por cuenta)
```

---

## 9. Cierre de sesión

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant W as PWA
    participant A as API
    participant DB as PostgreSQL

    U->>W: Salir
    W->>A: POST /auth/logout + X-CSRF-Token
    A->>DB: UPDATE Session SET revokedAt = now()
    A->>DB: INSERT AuditLog AUTH_LOGOUT
    A-->>W: 204 + borra cookies as_session y as_csrf
    W->>W: Olvida el token CSRF · estado anónimo
    W->>U: Vuelve a inicio
    Note over U,DB: Si alguien reutiliza la cookie antigua → 401 (sesión revocada)
```

---

## 10. Ciclo de vida de una sesión

```mermaid
stateDiagram-v2
    [*] --> Activa: login correcto<br/>INSERT Session (8 h)
    Activa --> Activa: petición autenticada<br/>actualiza lastSeenAt
    Activa --> Inactiva: 30 min sin peticiones
    Activa --> Caducada: 8 h desde el login
    Activa --> Revocada: logout
    Activa --> Revocada: nuevo login en el mismo navegador (rotación)
    Inactiva --> [*]: 401 → volver a iniciar sesión
    Caducada --> [*]: 401 → volver a iniciar sesión
    Revocada --> [*]: 401 → volver a iniciar sesión
```

---

## 11. Laboratorio criptográfico (P13)

Comprueba que una firma hecha en **Node.js** se verifica igual en el **navegador**, y que cualquier alteración se rechaza.

```mermaid
sequenceDiagram
    autonumber
    participant N as Node.js (generador)
    participant F as p13-vectors.json<br/>(solo clave pública)
    actor U as Usuario
    participant L as Laboratorio (PWA)
    participant V as packages/verification
    participant WC as Web Crypto

    Note over N: pnpm --filter @alertasegura/verification vectors
    N->>N: Clave P-256 efímera
    N->>N: JCS(documento) → bytes canónicos
    N->>N: ECDSA-SHA256 → firma P1363 (64 bytes)
    N->>F: Escribe JWK pública + firmas
    N->>N: Descarta la clave privada 🗑️

    U->>L: Abre /laboratorio/criptografia
    L->>F: Carga los vectores
    loop Cada vector
        L->>V: verify(documento, firma, JWK)
        V->>V: Rechaza JWK con «d» (privada)
        V->>V: JCS(documento) RFC 8785
        V->>WC: importKey(JWK, ECDSA P-256)
        V->>WC: verify(SHA-256, firma, bytes)
        WC-->>L: true → «Firma válida ✅»
    end

    U->>L: Alterar un campo / añadir una clave / invertir un bit
    L->>V: verify(documento alterado, …)
    V->>WC: verify(...)
    WC-->>L: false → «Firma INVÁLIDA ❌»
    U->>L: Restaurar original → vuelve a ser válida
```

```mermaid
flowchart LR
    D["Documento JSON<br/>{ b:1, a:'x' }"] --> J["JCS RFC 8785<br/>orden de claves, números<br/>y escapes canónicos"]
    J --> B["Bytes UTF-8<br/>{&quot;a&quot;:&quot;x&quot;,&quot;b&quot;:1}"]
    B --> H["SHA-256"]
    H --> S["ECDSA P-256<br/>firma r‖s (64 bytes)<br/>base64url"]
    K["Clave pública JWK<br/>kid = SHA-256(SPKI)"] --> S
```

---

## 12. Roles y permisos

```mermaid
flowchart LR
    ADMIN(["👤 ADMIN"]) --> P1["users:read"]
    ADMIN --> P3["audit:read"]
    ISSUER(["👤 ISSUER<br/>emisor1 / emisor2"]) --> P4["drafts:create"]
    ISSUER --> P5["drafts:read-own"]
    ISSUER --> P6["alerts:publish"]
    ISSUER --> P8["alerts:cancel"]
    AUDITOR(["👤 AUDITOR"]) --> P3
    CIUD(["👤 Ciudadano<br/>(sin sesión)"]) --> P7["/alertas · /alertas/:id<br/>/laboratorio (públicos)"]
    LAB(["🧪 Responsable del laboratorio"]) --> P9["pnpm lab issuer:add<br/>trust-cli (raíz offline)"]

    P1 --> R1["GET /admin/users"]
    P3 --> R3["GET /audit"]
    P4 --> R4["POST /drafts"]
    P5 --> R5["GET /drafts · GET /drafts/:id<br/>+ propiedad"]
    P6 --> R6["POST /drafts/:id/publish<br/>+ propiedad + cuota"]
    P8 --> R8["POST /alerts/:id/cancel<br/>+ propiedad (P02c)"]
    P7 --> R7["GET /alerts · GET /alerts/:id<br/>GET /trust/manifest"]
```

**El ADMIN no publica ni cancela,** por separación de funciones: quien gestiona usuarios no emite alertas. Desde la
semana 2 (D-1) tampoco da de alta emisores: lo hace el responsable del laboratorio con un comando local auditado.

---

## 13. Modelo de datos

Versión completa y editable: [`diagramas/alertasegura-base-de-datos.excalidraw`](diagramas/alertasegura-base-de-datos.excalidraw)
y la explicación de cada tabla en [`database/README.md`](database/README.md).

```mermaid
erDiagram
    User ||--o{ Session : "tiene"
    User ||--o{ Draft : "es dueño de"
    User ||--o{ AlertaPublicada : "emite"
    User |o--o{ User : "creó (createdById)"
    Draft |o--o| AlertaPublicada : "se publica como"
    AlertaPublicada ||--o| EventoAlerta : "cancelada por (alertaId, hashAlerta)"
    AlertaPublicada ||--o{ EstadoAlerta : "estados firmados"

    User {
        uuid id PK
        string email UK "minúsculas"
        string passwordHash "Argon2id"
        Role role "ADMIN | ISSUER | AUDITOR"
    }
    Session {
        uuid id PK
        string tokenHash UK "SHA-256 del token"
        uuid userId FK
        timestamptz expiresAt "absoluta 8 h"
    }
    Draft {
        uuid id PK
        TipoAlerta tipo "14 fenómenos de Bolivia"
        Departamento departamento "9 departamentos"
        NivelAlerta severidad "AMARILLA | NARANJA | ROJA"
        int vigenciaHoras "1 a 72"
        DraftStatus status "DRAFT | PUBLISHED"
        uuid ownerId FK
    }
    AlertaPublicada {
        uuid id PK
        uuid emisorId FK
        bytea payloadCanonico "bytes JCS exactos (inmutable)"
        string hashPayload UK
        string firma "P1363 base64url"
        string keyId
    }
    EventoAlerta {
        uuid id PK
        uuid alertaId FK "una por alerta"
        string hashAlerta FK
        bytea payloadCanonico
        string firma
    }
    EstadoAlerta {
        uuid id PK
        uuid alertaId FK
        int secuencia
        bytea payloadCanonico
        timestamptz expiresAt "10 min como máximo"
    }
    ClavePublica {
        string keyId PK
        json jwk "solo pública"
    }
    AuditLog {
        uuid id PK
        bigint seq UK "cadena HMAC"
        string prevMac
        string mac
        string action
        uuid actorId "sin FK a propósito"
    }
```

`AuditLog` no tiene clave foránea hacia `User`, para que la evidencia sobreviva aunque cambie la tabla de usuarios.
`ClavePublica` es solo un inventario: la confianza la da el manifiesto firmado.

---

## 14. Auditoría append-only con cadena HMAC (P08, P08b)

```mermaid
sequenceDiagram
    autonumber
    participant A as API (AuditService)
    participant L as AuditLog
    actor X as Atacante con el rol propietario
    participant CP as Checkpoint externo<br/>(~/.alertasegura-lab)
    participant V as pnpm audit:verify

    A->>L: BEGIN · pg_advisory_xact_lock · lee el último mac
    A->>L: INSERT fila con seq = máx + 1, prevMac,<br/>mac = HMAC(AUDIT_HMAC_KEY, prevMac ‖ JCS(fila)) · COMMIT
    Note over A,L: Rol app: solo SELECT/INSERT · triggers bloquean UPDATE/DELETE/TRUNCATE

    V->>CP: pnpm audit:checkpoint guarda {seq, mac, at}
    X->>L: DISABLE TRIGGER · altera una fila · inserta otra falsa · borra el final
    V->>L: recalcula toda la cadena con la clave
    V->>CP: compara con el último checkpoint
    V-->>V: BAD_MAC en la fila alterada y en la insertada · TRUNCATED → exit 1
```

**Qué detecta:** una fila alterada, una fila insertada sin la clave, huecos y, gracias al checkpoint, un truncamiento.
**Límite:** sin checkpoint no se detecta el truncamiento del final; quien tenga la clave HMAC queda fuera de alcance.

**Eventos que se registran:**

| Evento | Cuándo |
| --- | --- |
| `AUTH_LOGIN_SUCCEEDED` / `AUTH_LOGIN_FAILED` | Login correcto o fallido (con motivo) |
| `AUTH_LOGOUT` | Cierre de sesión |
| `AUTH_SESSION_REJECTED` | Cookie ausente, inválida, caducada o revocada |
| `CSRF_REJECTED` | Falla el token CSRF o el `Origin` |
| `ACCESS_DENIED` | Petición sin sesión a una ruta protegida, o rol sin permiso |
| `RATE_LIMITED` | Se superó un límite (429) |
| `ISSUER_PROVISIONED` | El laboratorio da de alta un emisor (`lab-script`, desde la semana 2) |
| `DRAFT_CREATED` / `DRAFT_UPDATED` | Un emisor crea o modifica un borrador |
| `PUBLICATION_DENIED` | Intento de publicar denegado |
| `ALERT_PUBLISHED` / `PUBLICATION_FAILED` | Publicación firmada o fallida (firmante no disponible) |
| `ALERT_CANCELLED` / `CANCEL_DENIED` / `CANCEL_FAILED` | Cancelación aceptada, denegada (P02c) o fallida |
| `AUDIT_CHAIN_GENESIS` | Fila génesis de la cadena HMAC (la inserta la migración) |
| `PUBLICATION_AUTHORIZED` | Solo semana 1 (publicación 501); se conserva para leer registros antiguos |

---

## 15. Cancelación y estado firmado (P02c, P06)

```mermaid
sequenceDiagram
    autonumber
    actor E as Emisor
    participant A as API
    participant S as Firmante
    participant DB as PostgreSQL

    E->>A: POST /alerts/:id/cancel + CSRF
    alt Otro emisor, ADMIN o AUDITOR (P02c)
        A->>DB: AuditLog CANCEL_DENIED
        A-->>E: 403 FORBIDDEN
    else Ya cancelada
        A-->>E: 409 CONFLICT
    else Dueño
        A->>S: firma EVENTO (accion CANCELACION, hash_alerta = hash de la alerta)
        A->>S: firma ESTADO (CANCELADA, secuencia + 1, ultimo_evento_hash)
        A->>DB: BEGIN · INSERT EventoAlerta · INSERT EstadoAlerta · INSERT AuditLog ALERT_CANCELLED · COMMIT
        A-->>E: 201 { alerta con evento y estado CANCELADA }
    end
    Note over A,DB: GET /alerts/:id regenera el ESTADO (nueva fila firmada) cuando<br/>le quedan menos de 30 s, nunca modifica uno existente
```

---

## 16. Verificación en la PWA (P03, P04, P05, P06, P06b, P11)

`verifyAlerta()` (`packages/verification`) es una función pura: la PWA le pasa los sobres firmados que recibió, el
manifiesto, la raíz anclada en el bundle, la hora y la versión máxima de manifiesto ya vista. La primera comprobación que
falla decide el estado ([precedencia del plan, §3](plan-semana3.md)).

```mermaid
flowchart TD
    IN(["Sobres de /alerts/:id + manifiesto<br/>(pueden venir alterados por un proxy)"]) --> M{"1 · Manifiesto firmado por la raíz anclada,<br/>versión ≥ la vista, vigente, sin fecha futura"}
    M -- No --> NC1["NO COMPROBABLE<br/>(P11 manifiesto alterado, rollback)"]
    M -- Sí --> F{"2 · Firma de la ALERTA sobre los bytes,<br/>hash, key_id y tipo_doc"}
    F -- No --> MAN["MANIPULADA<br/>(P03, P11: mensaje o fecha alterados)"]
    F -- Sí --> K{"3 · Clave en el manifiesto, no revocada<br/>y emisor autorizado (B1)"}
    K -- No --> NCF["NO CONFIABLE<br/>(P04)"]
    K -- Sí --> EV["4 · Verificar eventos:<br/>los falsos se rechazan y se muestran"]
    EV --> C{"5 · ¿Evento de cancelación válido<br/>o ESTADO firmado CANCELADA?"}
    C -- Sí --> CAN["CANCELADA<br/>(P06; P06b aunque borren los eventos)"]
    C -- No --> V{"6 · ahora ≥ expira_en"}
    V -- Sí --> VEN["VENCIDA<br/>(P05)"]
    V -- No --> E{"7 · ESTADO válido, de esta alerta,<br/>secuencia coherente y fresco (≤ 10 min)"}
    E -- No --> NC2["NO COMPROBABLE<br/>(P10; P06b pasado el replay)"]
    E -- Sí --> VIG["✅ VIGENTE"]
```

El panel de evidencia del detalle (`/alertas/:id`) muestra cada una de estas comprobaciones con ✅ o ❌ y su motivo. La
PWA **solo muestra el contenido** de una alerta cuya firma verificó con una clave de confianza.

---

## 17. Modo sin conexión (P10)

```mermaid
sequenceDiagram
    autonumber
    actor C as Ciudadano
    participant P as PWA
    participant SW as Service worker
    participant LS as localStorage
    participant A as API

    C->>P: abre /alertas (con red)
    SW->>SW: install: guarda solo index.html, JS, CSS e iconos
    P->>A: GET /alerts y /trust/manifest (Cache-Control no-store, el SW no los toca)
    A-->>P: sobres firmados
    P->>LS: as_last_alerts = sobres firmados · as_manifest_version_max = v verificada
    P->>P: verifyAlerta(...) → VIGENTE

    Note over C,A: Se corta la red
    C->>P: recarga
    SW-->>P: shell desde la caché
    P-xA: GET /alerts falla
    P->>LS: lee la última respuesta guardada
    P->>P: verifyAlerta(..., ahora real)
    alt El ESTADO guardado sigue fresco (< 10 min)
        P-->>C: VIGENTE, con aviso de copia guardada
    else El ESTADO caducó
        P-->>C: NO COMPROBABLE: nunca se afirma VIGENTE sin un estado fresco
    end
```
