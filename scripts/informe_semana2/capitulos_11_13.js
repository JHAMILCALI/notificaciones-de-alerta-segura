export function renderCapitulos11_13(images) {
  return `
  <!-- CAPÍTULO 11 -->
  <h1>11. Operación local, Docker y gestión de configuración</h1>

  <h2>11.1. Especificación del entorno de referencia del laboratorio</h2>
  <p>
    Toda la infraestructura y suite de pruebas de la Semana 2 se validó en un entorno de pruebas homogéneo y reproducible:
  </p>
  <table>
    <thead>
      <tr>
        <th>Componente</th>
        <th>Tecnología / Herramienta</th>
        <th>Versión Verificada</th>
        <th>Finalidad en el Proyecto</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Sistema Operativo Host</strong></td>
        <td>Microsoft Windows 11 Pro 64-bit</td>
        <td>Build 23H2 / 24H2</td>
        <td>Plataforma de desarrollo y orquestación.</td>
      </tr>
      <tr>
        <td><strong>Motor de Contenedores</strong></td>
        <td>Docker Engine / Desktop</td>
        <td>29.4.0 (Linux x86_64)</td>
        <td>Aislamiento de procesos y políticas de usuarios.</td>
      </tr>
      <tr>
        <td><strong>Entorno de Ejecución</strong></td>
        <td>Node.js</td>
        <td>v24.14.0 (LTS)</td>
        <td>Runtime de la API NestJS y CLI de confianza.</td>
      </tr>
      <tr>
        <td><strong>Gestor de Paquetes</strong></td>
        <td>pnpm (Workspaces monorepo)</td>
        <td>v12.14.0</td>
        <td>Resolución estricta de dependencias symlink.</td>
      </tr>
      <tr>
        <td><strong>Motor de Base de Datos</strong></td>
        <td>PostgreSQL</td>
        <td>v17.2 Alpine</td>
        <td>Persistencia inmutable y triggers transaccionales.</td>
      </tr>
      <tr>
        <td><strong>Navegador Automatizado</strong></td>
        <td>Google Chrome / Playwright Core</td>
        <td>156.0.8078.48</td>
        <td>Capturas y pruebas de interoperabilidad Web Crypto.</td>
      </tr>
    </tbody>
  </table>

  <h2>11.2. Procedimiento de reproducción paso a paso</h2>
  <p>
    Para reproducir integralmente los resultados y las 55 pruebas del GATE G2, se deben seguir los siguientes pasos técnicos saneados:
  </p>
  <pre># 1. Generación de claves y manifiesto de laboratorio (raíz offline fuera del repo)
node tools/trust-cli/src/main.ts init-root
node tools/trust-cli/src/main.ts keygen-signer --out secrets/signer
node tools/trust-cli/src/main.ts issue-manifest --version 1 --hours 24 \\
  --signer-jwk secrets/signer/public.jwk.json \\
  --issuers 2bb8c499-1a3b-4890-a7d1-e62a1a45920a,3cc9d5aa-2b4c-49a1-b8e2-f73b2b56a31b \\
  --out secrets/manifest.json

# 2. Despliegue de la pila multicontenedor con la API y el Firmante aislado
docker compose -f infra/compose.yml --env-file .env --profile g2 up -d --build --wait

# 3. Ejecución de la suite de aceptación de caja negra GATE G2 (55 comprobaciones)
node tests/security/g2-acceptance.mjs

# 4. Ejecución de la suite de regresión del GATE G1 (38 comprobaciones)
node tests/security/g1-acceptance.mjs --out docs/evidence/g2/regresion-g1

# 5. Ejecución de pruebas criptográficas de interoperabilidad P13
pnpm --filter @alertasegura/verification exec vitest run -t P13

# 6. Compilación y suite completa integrada de pruebas unitarias y e2e
pnpm build && pnpm typecheck && pnpm lint && pnpm test && pnpm test:e2e</pre>

  <h2>11.3. Política de protección de secretos y saneamiento en Git</h2>
  <p>
    Durante toda la Semana 2 se mantuvo una vigilancia estricta para evitar la filtración de material confidencial:
  </p>
  <ul>
    <li>El archivo <code>.gitignore</code> excluye de manera categórica las rutas <code>secrets/</code>, <code>infra/secrets/</code>, <code>*.pem</code>, <code>*.key</code> y <code>*.private.jwk</code>.</li>
    <li>La clave privada raíz del laboratorio se almacena obligatoriamente fuera del árbol del repositorio en el directorio del usuario (<code>~/.alertasegura-lab/</code>).</li>
    <li>El script de verificación automatizada <code>scripts/check-secrets.mjs</code> examinó el historial de commits y confirmó cero fugas de cadenas de clave asimétrica o variables secretas.</li>
  </ul>

  <!-- CAPÍTULO 12 -->
  <h1>12. Hallazgos, riesgos y estado del corte</h1>

  <h2>12.1. Hallazgos de auditoría identificados y resueltos</h2>
  <table>
    <thead>
      <tr>
        <th>Código</th>
        <th>Severidad</th>
        <th>Componente / Archivo</th>
        <th>Descripción del Hallazgo</th>
        <th>Estado / Resolución</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>H-1</strong></td>
        <td><span class="badge-partial">BAJA</span></td>
        <td><code>packages/verification/src/documents.ts</code></td>
        <td>La función <code>verifyManifest</code> no valida que la fecha <code>issued_at</code> no sea posterior al tiempo del sistema (<code>ahora</code>).</td>
        <td><strong>Programado para S3</strong>: Se incorporará en el Verificador PWA dentro de las validaciones de frescura temporal (P04/P14).</td>
      </tr>
      <tr>
        <td><strong>OBS-01</strong></td>
        <td><span class="badge-info">INFO</span></td>
        <td><code>apps/signer/test/signer.test.ts</code></td>
        <td>Dos pruebas unitarias de permisos de socket Unix se omiten bajo Windows nativo al requerir llamadas POSIX.</td>
        <td><strong>Resuelto</strong>: Verificadas y aprobadas en contenedor Linux Docker con log auditado en <code>socket-linux.txt</code>.</td>
      </tr>
      <tr>
        <td><strong>OBS-02</strong></td>
        <td><span class="badge-info">INFO</span></td>
        <td><code>tests/security/browser-walkthrough.mjs</code></td>
        <td>El script de automatización del navegador requería actualización en sus selectores para adaptarse al formulario de Bolivia (D-4).</td>
        <td><strong>Documentado</strong>: Prioridad baja (S2-47); la interfaz se validó mediante 74 pruebas unitarias con Testing Library.</td>
      </tr>
      <tr>
        <td><strong>OBS-03</strong></td>
        <td><span class="badge-ok">CORREGIDO</span></td>
        <td><code>tests/security/g1-acceptance.mjs</code></td>
        <td>El script de regresión sobreescribía por defecto los logs de la Semana 1.</td>
        <td><strong>Corregido</strong>: Se agregó el parámetro <code>--out</code> preservando intacta la evidencia histórica de S1.</td>
      </tr>
    </tbody>
  </table>

  <h2>12.2. Balance de ingeniería de software por agente</h2>
  <ul>
    <li><strong>ATLAS (Orquestador y Aseguramiento):</strong> Diseñó los contratos de interfaz compartidos, coordinó la arquitectura multicontenedor, ejecutó de manera independiente las pruebas en cada worktree, fusionó las ramas mediante <code>--no-ff</code>, programó la suite de aceptación de caja negra G2 y redactó el reporte de cumplimiento técnico.</li>
    <li><strong>SHIRO (Backend y Persistencia):</strong> Diseñó el modelo relacional inmutable, implementó el script de permisos SQL <code>alertasegura_app</code>, programó la publicación atómica con advisory locks, la cancelación por eventos, el control de cuotas y el Dockerfile de la API.</li>
    <li><strong>MOTO (Criptografía y Herramientas):</strong> Implementó el microservicio firmante con socket Unix no privilegiado, la CLI de confianza offline (<code>trust-cli</code>), la extensión de esquemas <code>tipo_doc</code> (P16), y adaptó el formulario web y rutas para Bolivia.</li>
  </ul>

  <h2>12.3. Dictamen final del corte y hoja de ruta hacia la Semana 3</h2>
  <div class="callout-security">
    <strong>DICTAMEN OFICIAL:</strong> El hito <strong>GATE G2 se declara APROBADO</strong> con el 100% de las pruebas contractuales superadas (55/55 aceptación, 38/38 regresión G1, 342 pruebas unitarias y 169 e2e). La plataforma AlertaSegura cuenta con una infraestructura sólida, atómica e inmutable para la emisión de alertas.
  </div>
  <p>
    <strong>Hoja de Ruta para la Semana 3 (GATE G3 — Verificador Ciudadano PWA y Auditoría Avanzada):</strong>
  </p>
  <ul>
    <li>Implementación completa del Verificador Ciudadano en la PWA (<code>/alertas</code>) con clasificación visual de 6 estados: VIGENTE, VENCIDA, CANCELADA, MANIPULADA, NO CONFIABLE y NO COMPROBABLE.</li>
    <li>Anclaje de la clave pública raíz en el bundle de la aplicación web y persistencia de versión mínima del manifiesto.</li>
    <li>Ejecución de las pruebas de seguridad P04, P05, P06 (en la PWA), P06b, P08, P08b, P10 y P11 (simulación de proxy hostil).</li>
    <li>Encadenamiento criptográfico HMAC y generación de checkpoints externos en la bitácora de auditoría (T9, P10).</li>
  </ul>

  <!-- CAPÍTULO 13 -->
  <h1>13. Glosario esencial y bibliografía de respaldo</h1>

  <h2>13.1. Glosario técnico y criptográfico</h2>
  <ul>
    <li><strong>ECDSA (Elliptic Curve Digital Signature Algorithm):</strong> Algoritmo asimétrico de firma digital basado en criptografía de curvas elípticas. En AlertaSegura se utiliza la curva estándar NIST P-256 (secp256r1) combinada con el algoritmo de resumen SHA-256.</li>
    <li><strong>JCS (JSON Canonicalization Scheme — RFC 8785):</strong> Estándar que especifica un ordenamiento canónico determinista de propiedades JSON y representación normalizada de números y caracteres para garantizar que dos representaciones de los mismos datos produzcan secuencias idénticas de bytes antes de ser firmadas.</li>
    <li><strong>IEEE P1363:</strong> Formato de codificación de firmas ECDSA consistente en la concatenación directa de los enteros <code>r || s</code> como arreglos de bytes de longitud fija (64 bytes para P-256), evitando la sobrecarga e indeterminación del formato DER / ASN.1.</li>
    <li><strong>Inmutabilidad WORM (Write Once, Read Many):</strong> Patrón de seguridad de datos donde las tablas permiten la inserción de nuevos registros pero el motor de base de datos prohíbe terminantemente su modificación o borrado a nivel de privilegios SQL.</li>
    <li><strong>Advisory Locks (<code>pg_advisory_xact_lock</code>):</strong> Mecanismo de sincronización a nivel de transacción de PostgreSQL utilizado en AlertaSegura para serializar las operaciones de emisión por emisor institucional e impedir ataques de carrera o superación de cuotas.</li>
    <li><strong>Socket de Dominio Unix (AF_UNIX):</strong> Canal de comunicación bidireccional entre procesos en el mismo sistema operativo que no utiliza la pila de red TCP/IP, gobernado estrictamente por los permisos del sistema de archivos POSIX (<code>0660</code>).</li>
    <li><strong>Manifiesto de Confianza:</strong> Estructura de metadatos firmada por la clave raíz offline que distribuye la clave pública activa del firmante, la lista blanca de emisores autorizados y el período de validez institucional.</li>
  </ul>

  <h2>13.2. Fuentes documentales y referencias normativas</h2>
  <ol>
    <li>Mamani Quea, Jhamil Calixto. <em>AlertaSegura: Propuesta Definitiva de Seguridad para Sistema de Alertas Climáticas Simuladas</em>. UMSA, La Paz, 2026.</li>
    <li>Rundgren, A., Jordan, B., & Erdtman, S. (2020). <em>RFC 8785: JSON Canonicalization Scheme (JCS)</em>. Internet Engineering Task Force (IETF).</li>
    <li>National Institute of Standards and Technology (NIST). (2023). <em>FIPS PUB 186-5: Digital Signature Standard (DSS)</em>. U.S. Department of Commerce.</li>
    <li>Jones, M., Bradley, J., & Sakimura, N. (2015). <em>RFC 7515: JSON Web Signature (JWS)</em> y <em>RFC 7517: JSON Web Key (JWK)</em>. IETF.</li>
    <li>Saltzer, J. H., & Schroeder, M. D. (1975). <em>The protection of information in computer systems</em>. Proceedings of the IEEE, 63(9), 1278-1308.</li>
  </ol>

  <h2>13.3. Nota de integridad documental</h2>
  <p>
    El presente documento técnico fue compilado automáticamente a partir de las inspecciones de código, logs de terminal reales y bancos de pruebas del repositorio <code>alertasegura</code> en su rama <code>feat/semana-2</code> al commit <code>789d364</code>. Las evidencias fotográficas y de terminal corresponden a ejecuciones efectuadas el 26 y 27 de octubre de 2026 en el laboratorio de desarrollo.
  </p>
  `;
}
