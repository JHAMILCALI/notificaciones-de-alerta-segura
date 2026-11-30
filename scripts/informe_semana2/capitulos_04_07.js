export function renderCapitulos04_07(images) {
  return `
  <!-- CAPÍTULO 04 -->
  <h1>04. Arquitectura de software y despliegue</h1>

  <h2>4.1. Diagrama de contexto — Semana 2</h2>
  <p>
    La arquitectura de AlertaSegura en la Semana 2 consolida una topología de microservicios locales desacoplados con aislamiento físico de privilegios. A diferencia de la arquitectura inicial donde la API ejecutaba firmas efímeras en su propio hilo, la Semana 2 introduce un límite infranqueable de procesos:
  </p>
  
  <div class="svg-diagram-container">
    <svg width="700" height="280" viewBox="0 0 700 280" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="700" height="280" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
      
      <!-- Navegador -->
      <g transform="translate(20, 40)">
        <rect width="140" height="190" rx="6" fill="#ffffff" stroke="#0284c7" stroke-width="1.5"/>
        <rect width="140" height="28" rx="6" fill="#0284c7"/>
        <text x="70" y="18" font-family="sans-serif" font-size="9.5" font-weight="bold" fill="#ffffff" text-anchor="middle">Navegador / PWA</text>
        <text x="10" y="55" font-family="sans-serif" font-size="8" fill="#1e293b">• React 19 + TypeScript</text>
        <text x="10" y="75" font-family="sans-serif" font-size="8" fill="#1e293b">• Web Crypto nativo</text>
        <text x="10" y="95" font-family="sans-serif" font-size="8" fill="#1e293b">• Cookies HttpOnly</text>
        <text x="10" y="115" font-family="sans-serif" font-size="8" fill="#1e293b">• Consulta /alertas</text>
        <text x="10" y="135" font-family="sans-serif" font-size="8" fill="#1e293b">• Panel emisor /admin</text>
        <rect x="10" y="150" width="120" height="24" rx="4" fill="#e0f2fe" stroke="#38bdf8"/>
        <text x="70" y="165" font-family="sans-serif" font-size="7.5" font-weight="bold" fill="#0369a1" text-anchor="middle">Puerto :5173</text>
      </g>

      <!-- API NestJS -->
      <g transform="translate(200, 30)">
        <rect width="170" height="210" rx="6" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
        <rect width="170" height="28" rx="6" fill="#0f172a"/>
        <text x="85" y="18" font-family="sans-serif" font-size="9.5" font-weight="bold" fill="#ffffff" text-anchor="middle">API Backend (UID 10002)</text>
        <text x="10" y="52" font-family="sans-serif" font-size="8" fill="#1e293b">• NestJS / Express Engine</text>
        <text x="10" y="70" font-family="sans-serif" font-size="8" fill="#1e293b">• Prisma ORM / Connection Pool</text>
        <text x="10" y="88" font-family="sans-serif" font-size="8" fill="#1e293b">• RBAC & Session Management</text>
        <text x="10" y="106" font-family="sans-serif" font-size="8" fill="#1e293b">• Quota & Rate Limiters</text>
        <text x="10" y="124" font-family="sans-serif" font-size="8" fill="#1e293b">• Manejo de Publicación Atómica</text>
        <rect x="10" y="145" width="150" height="22" rx="4" fill="#fee2e2" stroke="#fca5a5"/>
        <text x="85" y="159" font-family="sans-serif" font-size="7.5" font-weight="bold" fill="#991b1b" text-anchor="middle">Sin clave privada (P15)</text>
        <rect x="10" y="175" width="150" height="22" rx="4" fill="#fef3c7" stroke="#fcd34d"/>
        <text x="85" y="189" font-family="sans-serif" font-size="7.5" font-weight="bold" fill="#92400e" text-anchor="middle">Rol SQL App Limitado (P07)</text>
      </g>

      <!-- Proceso Firmante -->
      <g transform="translate(420, 20)">
        <rect width="130" height="130" rx="6" fill="#0f172a" stroke="#059669" stroke-width="2"/>
        <rect width="130" height="26" rx="6" fill="#059669"/>
        <text x="65" y="17" font-family="sans-serif" font-size="9" font-weight="bold" fill="#ffffff" text-anchor="middle">Firmante (UID 10001)</text>
        <text x="10" y="48" font-family="sans-serif" font-size="7.5" fill="#f8fafc">• HTTP sobre Socket Unix</text>
        <text x="10" y="65" font-family="sans-serif" font-size="7.5" fill="#f8fafc">• Permisos 0660 / Umask 0117</text>
        <text x="10" y="82" font-family="sans-serif" font-size="7.5" fill="#f8fafc">• JCS RFC 8785 + P-256</text>
        <text x="10" y="99" font-family="sans-serif" font-size="7.5" fill="#f8fafc">• Validación Zod Estricta</text>
        <text x="10" y="116" font-family="sans-serif" font-size="7.5" fill="#34d399">• Clave modo 0400 privada</text>
      </g>

      <!-- Base de Datos PostgreSQL -->
      <g transform="translate(420, 165)">
        <rect width="130" height="95" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.5"/>
        <rect width="130" height="24" rx="6" fill="#334155"/>
        <text x="65" y="16" font-family="sans-serif" font-size="9" font-weight="bold" fill="#ffffff" text-anchor="middle">PostgreSQL 17</text>
        <text x="10" y="44" font-family="sans-serif" font-size="7.5" fill="#1e293b">• AlertaPublicada (bytea)</text>
        <text x="10" y="60" font-family="sans-serif" font-size="7.5" fill="#1e293b">• EventoAlerta / Estado</text>
        <text x="10" y="76" font-family="sans-serif" font-size="7.5" fill="#1e293b">• AuditLog inmutable</text>
      </g>

      <!-- Trust CLI Offline -->
      <g transform="translate(580, 70)">
        <rect width="105" height="130" rx="6" fill="#f1f5f9" stroke="#64748b" stroke-width="1.5" stroke-dasharray="3 3"/>
        <text x="52" y="22" font-family="sans-serif" font-size="8.5" font-weight="bold" fill="#0f172a" text-anchor="middle">Trust-CLI (Offline)</text>
        <text x="8" y="48" font-family="sans-serif" font-size="7" fill="#475569">• init-root (fuera repo)</text>
        <text x="8" y="66" font-family="sans-serif" font-size="7" fill="#475569">• keygen-signer</text>
        <text x="8" y="84" font-family="sans-serif" font-size="7" fill="#475569">• issue-manifest v1</text>
        <text x="8" y="102" font-family="sans-serif" font-size="7" fill="#475569">• revoke & rotate</text>
        <text x="8" y="120" font-family="sans-serif" font-size="7" font-weight="bold" fill="#059669">→ manifest.json</text>
      </g>

      <!-- Conexiones -->
      <line x1="160" y1="120" x2="200" y2="120" stroke="#0284c7" stroke-width="2"/>
      <line x1="370" y1="80" x2="420" y2="80" stroke="#059669" stroke-width="2"/>
      <text x="395" y="74" font-family="sans-serif" font-size="7" font-weight="bold" fill="#059669" text-anchor="middle">socket</text>

      <line x1="370" y1="190" x2="420" y2="190" stroke="#334155" stroke-width="2"/>
      <text x="395" y="184" font-family="sans-serif" font-size="7" font-weight="bold" fill="#334155" text-anchor="middle">TCP 5432</text>

      <line x1="580" y1="140" x2="370" y2="140" stroke="#64748b" stroke-width="1" stroke-dasharray="3 3"/>
    </svg>
    <div class="figure-caption">Figura 4.1: Diagrama de Contexto de Seguridad de la Semana 2 mostrando la triple barrera: PWA, API, y Firmante Aislado.</div>
  </div>

  <h2>4.2. Arquitectura multicontenedor Docker y aislamiento de privilegios</h2>
  <p>
    Para garantizar que la evaluación de seguridad del GATE G2 sea auténtica y representativa de un entorno productivo endurecido, el despliegue se orquestó mediante <code>infra/compose.yml</code> bajo el perfil <code>--profile g2</code>:
  </p>
  <ul>
    <li><strong>Contenedor <code>alertasegura-signer</code>:</strong> Ejecuta como el usuario Linux no privilegiado <code>UID 10001 (gid 10001)</code>. Monta el volumen de secretos en solo lectura donde reside <code>signer-private-key.pem</code> (permisos <code>0400</code>). Expone un socket de dominio Unix en el volumen compartido <code>/run/signer/signer.sock</code>. No tiene puertos de red expuestos hacia el host ni hacia la red bridge.</li>
    <li><strong>Contenedor <code>alertasegura-api</code>:</strong> Ejecuta bajo el usuario no privilegiado <code>UID 10002</code> pero incluye en su configuración de Docker el grupo suplementario <code>group_add: ["10001"]</code>. Esto le concede permisos exclusivos de lectura/escritura (<code>0660</code>) sobre el archivo socket del firmante, pero le impide acceder a la carpeta de claves privadas.</li>
    <li><strong>Aislamiento de Secretos Comprobado (P15):</strong> El contenedor de la API no monta la carpeta de claves privadas ni variables con material asimétrico sensible. Toda invocación a <code>fs.readFileSync('/run/secrets/signer-private-key.pem')</code> desde la API termina en <code>ENOENT</code> o <code>EACCES</code>.</li>
  </ul>

  <h2>4.3. Decisiones de diseño consolidadas (D-1 a D-6)</h2>
  <table>
    <thead>
      <tr>
        <th>Código</th>
        <th>Decisión Adoptada</th>
        <th>Justificación Técnica de Seguridad</th>
        <th>Impacto de Implementación</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>D-1</strong></td>
        <td>Aprovisionamiento de emisores por CLI de laboratorio (<code>pnpm lab issuer:add</code>). Retiro de <code>POST /admin/issuers</code>.</td>
        <td>Mitiga la amenaza T10 (escalada de privilegios del administrador). Ningún usuario autenticado puede autoasignarse credenciales de emisión desde la interfaz HTTP.</td>
        <td>El endpoint devuelve 404. El comando local audita como actor <code>lab-script</code>.</td>
      </tr>
      <tr>
        <td><strong>D-2</strong></td>
        <td>Mantenimiento del rol especializado <code>AUDITOR</code>.</td>
        <td>Cumplimiento del principio de separación de funciones: el auditor supervisa la bitácora inmutable pero no posee permisos mutables sobre alertas.</td>
        <td>Acceso de solo lectura a <code>GET /audit</code>; 403 en endpoints mutables.</td>
      </tr>
      <tr>
        <td><strong>D-3</strong></td>
        <td>Estandarización de rutas públicas (<code>/alertas</code>) y privadas (<code>/admin</code>).</td>
        <td>Desacopla la superficie de ataque: la consulta ciudadana opera sin dependencias de sesión ni credenciales en <code>/alertas</code>.</td>
        <td>Redirecciones transparentes desde las rutas previas <code>/</code> y <code>/panel</code>.</td>
      </tr>
      <tr>
        <td><strong>D-4</strong></td>
        <td>Catálogo de Bolivia (9 departamentos, 14 amenazas, severidades y zona).</td>
        <td>Validez institucional del contenido firmado. Lo que se firma criptográficamente es inmutable; debía reflejar el modelo definitivo.</td>
        <td>Migración Prisma en base de datos y validadores Zod en shared.</td>
      </tr>
      <tr>
        <td><strong>D-5</strong></td>
        <td>TLS de laboratorio con <code>mkcert</code> y cookies <code>Secure</code>.</td>
        <td>Preparación de canal seguro para validación de cookies seguras y PWA.</td>
        <td>Configuración en <code>vite.config.ts</code> y certificados locales.</td>
      </tr>
      <tr>
        <td><strong>D-6</strong></td>
        <td>NestJS sobre Express (<code>@nestjs/platform-express</code>).</td>
        <td>Estructura modular orientada a inyección de dependencias para facilitar mocks de reloj y servicios criptográficos.</td>
        <td>Preserva compatibilidad con middlewares Express probados en S1.</td>
      </tr>
    </tbody>
  </table>

  <!-- CAPÍTULO 05 -->
  <h1>05. Modelo entidad–relación y base de datos relacional</h1>

  <h2>5.1. Esquema relacional operativo de la Semana 2</h2>
  <p>
    El modelo de datos relacional implementado en PostgreSQL 17 mediante Prisma ORM se expandió en la Semana 2 para dar soporte al ciclo de vida inmutable de publicaciones, cancelaciones y manifiestos de confianza:
  </p>

  <div class="figure-box">
    <img src="${images.ER_BASE_DATOS}" alt="Diagrama de Base de Datos AlertaSegura"/>
    <div class="figure-caption">Figura 5.1: Modelo Entidad-Relación y Tablas Inmutables de AlertaSegura implementadas en PostgreSQL 17.</div>
  </div>

  <h2>5.2. Tablas inmutables y política SQL de mínimo privilegio (P07)</h2>
  <p>
    El logro arquitectónico más crítico en la base de datos durante la Semana 2 fue la aplicación de la política <code>APP_ROLE_POLICY</code> mediante el script <code>packages/database/src/roles.ts</code> (ejecutado con <code>pnpm db:roles</code>). Este script crea el rol <code>alertasegura_app</code> y aplica revocaciones terminantes:
  </p>
  <pre>-- Política de Inmutabilidad Forzada (packages/database/src/roles.ts)
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM alertasegura_app;
GRANT SELECT, INSERT ON TABLE "AlertaPublicada", "EventoAlerta", "EstadoAlerta", "AuditLog", "ClavePublica" TO alertasegura_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "Usuario", "Session", "Borrador" TO alertasegura_app;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE "AlertaPublicada", "EventoAlerta", "EstadoAlerta", "AuditLog", "ClavePublica" FROM alertasegura_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE UPDATE, DELETE, TRUNCATE ON TABLES FROM alertasegura_app;</pre>

  <p>
    Esta configuración transforma a las tablas de seguridad en un almacenamiento <strong>WORM (Write Once, Read Many)</strong>. Como se demostró en la prueba <strong>P07</strong>, incluso si un atacante obtuviera inyección SQL en la API, PostgreSQL deniega de inmediato cualquier intento de <code>UPDATE</code>, <code>DELETE</code> o <code>TRUNCATE</code> con el error <code>42501 (permission denied for table)</code>.
  </p>

  <h2>5.3. Diccionario de datos de entidades operativas en Semana 2</h2>
  <table>
    <thead>
      <tr>
        <th>Tabla / Columna</th>
        <th>Tipo SQL</th>
        <th>Restricciones</th>
        <th>Propósito de Seguridad</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><code>AlertaPublicada.id</code></td>
        <td>UUID</td>
        <td>PRIMARY KEY</td>
        <td>Identificador único no secuencial anti-enumeración.</td>
      </tr>
      <tr>
        <td><code>AlertaPublicada.payloadCanonico</code></td>
        <td>BYTEA</td>
        <td>NOT NULL</td>
        <td><strong>Bytes canónicos exactos (JCS RFC 8785)</strong> que fueron firmados. No se reconstruyen desde JSON.</td>
      </tr>
      <tr>
        <td><code>AlertaPublicada.hashPayload</code></td>
        <td>VARCHAR(64)</td>
        <td>NOT NULL, UNIQUE</td>
        <td>Digest SHA-256 en hexadecimal calculado sobre <code>payloadCanonico</code>.</td>
      </tr>
      <tr>
        <td><code>AlertaPublicada.firma</code></td>
        <td>VARCHAR(86)</td>
        <td>NOT NULL</td>
        <td>Firma asimétrica ECDSA P-256 en formato P1363 (64 bytes codificados en base64url).</td>
      </tr>
      <tr>
        <td><code>AlertaPublicada.keyId</code></td>
        <td>VARCHAR(43)</td>
        <td>NOT NULL</td>
        <td>Huella SHA-256 de la JWK pública del firmante activo.</td>
      </tr>
      <tr>
        <td><code>EventoAlerta.hashAlerta</code></td>
        <td>VARCHAR(64)</td>
        <td>NOT NULL, FK</td>
        <td><strong>Enlace criptográfico indivisible</strong>: SHA-256 de los bytes de la alerta cancelada.</td>
      </tr>
      <tr>
        <td><code>EstadoAlerta.estado</code></td>
        <td>VARCHAR(20)</td>
        <td>NOT NULL</td>
        <td>Estado firmado: <code>VIGENTE</code> o <code>CANCELADA</code>.</td>
      </tr>
      <tr>
        <td><code>EstadoAlerta.expiresAt</code></td>
        <td>TIMESTAMP</td>
        <td>NOT NULL</td>
        <td>Vigencia máxima de 10 minutos (600 segundos) para evitar ataques de repetición.</td>
      </tr>
    </tbody>
  </table>

  <!-- CAPÍTULO 06 -->
  <h1>06. Modelo estático: clases, módulos y contratos</h1>

  <h2>6.1. Organización modular del monorepo</h2>
  <p>
    El código se estructura bajo arquitectura monolítica modular con TypeScript estricto gestionado mediante pnpm workspaces:
  </p>
  <ul>
    <li><code>apps/api</code>: Servidor NestJS con módulos <code>AuthModule</code>, <code>UsersModule</code>, <code>DraftsModule</code>, <code>AlertasModule</code>, <code>TrustModule</code>, <code>AuditModule</code>.</li>
    <li><code>apps/signer</code>: Microservicio HTTP ligero aislado (Node.js nativo <code>http</code>) que escucha en el socket Unix.</li>
    <li><code>apps/web</code>: Aplicación React 19 + Vite con rutas ciudadanas (<code>/alertas</code>) y de gestión (<code>/admin</code>).</li>
    <li><code>packages/shared</code>: Esquemas de validación Zod, constantes bolivianas, enums de severidad y contratos de interfaz.</li>
    <li><code>packages/verification</code>: Biblioteca pura de canonicalización JCS (RFC 8785), base64url y verificación de firmas Web Crypto y Node.</li>
    <li><code>tools/trust-cli</code>: Utilidad de línea de comandos offline para ceremonias de claves.</li>
  </ul>

  <h2>6.2. Contratos criptográficos y esquemas Zod estrictos</h2>
  <p>
    El proceso firmante aplica el principio de <strong>validación exhaustiva antes del cómputo</strong>. El esquema <code>SignRequestSchema</code> rechaza cualquier solicitud con campos desconocidos (<code>.strict()</code>), prohíbe firmar documentos con <code>tipo_doc: 'MANIFIESTO'</code> (que solo puede firmar la raíz offline), y exige que las marcas de tiempo estén previamente normalizadas a UTC en segundos:
  </p>
  <pre>// Validación estricta en el Firmante (apps/signer/src/signer-service.ts)
export const SignRequestSchema = z.discriminatedUnion('tipo_doc', [
  AlertaPayloadSchema.extend({ tipo_doc: z.literal('ALERTA') }),
  EventoPayloadSchema.extend({ tipo_doc: z.literal('EVENTO') }),
  EstadoPayloadSchema.extend({ tipo_doc: z.literal('ESTADO') }),
]).strict();</pre>

  <!-- CAPÍTULO 07 -->
  <h1>07. Modelos dinámicos: secuencia, actividad y estados</h1>

  <h2>7.1. Flujo dinámico de publicación atómica de alertas (D7)</h2>
  <p>
    La emisión de una alerta involucra una coreografía de seguridad diseñada para evitar inconsistencias transaccionales o alertas huérfanas:
  </p>

  <div class="svg-diagram-container">
    <svg width="680" height="290" viewBox="0 0 680 290" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="680" height="290" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
      <!-- Actores columnas -->
      <g transform="translate(40, 20)">
        <rect width="90" height="26" rx="4" fill="#0284c7"/>
        <text x="45" y="17" font-family="sans-serif" font-size="8.5" font-weight="bold" fill="#ffffff" text-anchor="middle">Emisor Web</text>
        <line x1="45" y1="26" x2="45" y2="260" stroke="#0284c7" stroke-width="1" stroke-dasharray="3 3"/>
      </g>
      <g transform="translate(190, 20)">
        <rect width="90" height="26" rx="4" fill="#0f172a"/>
        <text x="45" y="17" font-family="sans-serif" font-size="8.5" font-weight="bold" fill="#ffffff" text-anchor="middle">API NestJS</text>
        <line x1="45" y1="26" x2="45" y2="260" stroke="#0f172a" stroke-width="1" stroke-dasharray="3 3"/>
      </g>
      <g transform="translate(350, 20)">
        <rect width="100" height="26" rx="4" fill="#059669"/>
        <text x="50" y="17" font-family="sans-serif" font-size="8.5" font-weight="bold" fill="#ffffff" text-anchor="middle">Firmante Socket</text>
        <line x1="50" y1="26" x2="50" y2="260" stroke="#059669" stroke-width="1" stroke-dasharray="3 3"/>
      </g>
      <g transform="translate(520, 20)">
        <rect width="100" height="26" rx="4" fill="#334155"/>
        <text x="50" y="17" font-family="sans-serif" font-size="8.5" font-weight="bold" fill="#ffffff" text-anchor="middle">PostgreSQL 17</text>
        <line x1="50" y1="26" x2="50" y2="260" stroke="#334155" stroke-width="1" stroke-dasharray="3 3"/>
      </g>

      <!-- Pasos -->
      <line x1="85" y1="65" x2="235" y2="65" stroke="#0284c7" stroke-width="1.5"/>
      <text x="160" y="58" font-family="sans-serif" font-size="7.5" fill="#0284c7" text-anchor="middle">1. POST /drafts/:id/publish</text>

      <line x1="235" y1="95" x2="400" y2="95" stroke="#059669" stroke-width="1.5"/>
      <text x="315" y="88" font-family="sans-serif" font-size="7.5" fill="#059669" text-anchor="middle">2. Firma documento ALERTA (JCS)</text>

      <line x1="400" y1="125" x2="235" y2="125" stroke="#059669" stroke-width="1.5" stroke-dasharray="2 2"/>
      <text x="315" y="118" font-family="sans-serif" font-size="7.5" fill="#059669" text-anchor="middle">3. Retorna bytes, hash y firma P1363</text>

      <rect x="225" y="145" width="355" height="75" rx="4" fill="#eff6ff" stroke="#3b82f6" stroke-dasharray="2 2"/>
      <text x="240" y="160" font-family="sans-serif" font-size="8" font-weight="bold" fill="#1e40af">Transacción Atómica ($transaction)</text>
      
      <line x1="235" y1="175" x2="570" y2="175" stroke="#334155" stroke-width="1.5"/>
      <text x="400" y="170" font-family="sans-serif" font-size="7" fill="#334155" text-anchor="middle">INSERT AlertaPublicada (bytea) + INSERT Estado (VIGENTE)</text>

      <line x1="235" y1="195" x2="570" y2="195" stroke="#334155" stroke-width="1.5"/>
      <text x="400" y="190" font-family="sans-serif" font-size="7" fill="#334155" text-anchor="middle">INSERT AuditLog (ALERT_PUBLISHED) + UPDATE Draft (PUBLISHED)</text>

      <line x1="235" y1="240" x2="85" y2="240" stroke="#0284c7" stroke-width="1.5" stroke-dasharray="2 2"/>
      <text x="160" y="234" font-family="sans-serif" font-size="7.5" font-weight="bold" fill="#059669" text-anchor="middle">HTTP 201 Created (Alerta Firmada)</text>
    </svg>
    <div class="figure-caption">Figura 7.1: Secuencia de Publicación Atómica: la firma ocurre FUERA de la transacción SQL para evitar bloqueos prolongados.</div>
  </div>

  <h2>7.2. Máquina de estados y ciclo de vida de una alerta climática</h2>
  <p>
    Una alerta atraviesa tres estados formales con transiciones unidireccionales gobernadas por firmas criptográficas:
  </p>
  <ul>
    <li><strong>BORRADOR (DRAFT):</strong> Estado inicial mutable almacenado en la tabla <code>Borrador</code>. Modificable únicamente por su creador (<code>emisor_id</code>).</li>
    <li><strong>VIGENTE:</strong> Estado alcanzado tras la publicación atómica. Su registro en <code>AlertaPublicada</code> es inmutable. El estado firmado posee vigencia de 10 minutos (<code>expires_at</code>). Si el plazo expira sin eventos, el verificador la clasifica como <strong>VENCIDA</strong>.</li>
    <li><strong>CANCELADA:</strong> Estado terminal provocado por la emisión de un <code>EventoAlerta</code> firmado por el mismo emisor que la publicó. El historial de eventos se almacena en orden secuencial encadenando el hash de la alerta.</li>
  </ul>
  `;
}
