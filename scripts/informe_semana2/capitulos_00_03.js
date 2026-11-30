export function renderCapitulos00_03(images) {
  return `
  <!-- PORTADA -->
  <div class="cover">
    <div class="cover-decor"></div>
    <div class="cover-top">
      <div class="cover-badge">Universidad Mayor de San Andrés · Carrera de Informática</div>
      <div class="cover-brand">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="color: #38bdf8;">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
          <path d="M9 12l2 2 4-4"/>
        </svg>
        Alerta<span>Segura</span>
      </div>
    </div>

    <div class="cover-middle">
      <div class="cover-title">
        INFORME INTEGRAL DE INGENIERÍA Y ARQUITECTURA DE SOFTWARE — SEMANA 2
      </div>
      <div class="cover-subtitle">
        Firma digital asimétrica aislada, publicación atómica inmutable, revocación y cancelación criptográfica por eventos encadenados, jerarquía de confianza offline y evaluación formal GATE G2.
      </div>
    </div>

    <div class="cover-meta">
      <div class="meta-group">
        <span class="meta-label">Estudiante / Autor</span>
        <span class="meta-value">Jhamil Calixto Mamani Quea</span>
      </div>
      <div class="meta-group">
        <span class="meta-label">Mención Académica</span>
        <span class="meta-value">Seguridad de la Información</span>
      </div>
      <div class="meta-group">
        <span class="meta-label">Proyecto de Grado / Modalidad</span>
        <span class="meta-value">Técnico Superior · Proyecto de Grado</span>
      </div>
      <div class="meta-group">
        <span class="meta-label">Dictamen de Evaluación</span>
        <span class="meta-value" style="color: #4ade80;">GATE G2 APROBADO (100% Cobertura)</span>
      </div>
      <div class="meta-group">
        <span class="meta-label">Corte Técnico</span>
        <span class="meta-value">26 de octubre de 2026 (Commit 789d364)</span>
      </div>
      <div class="meta-group">
        <span class="meta-label">Versión Documental</span>
        <span class="meta-value">v2.0 Oficial · Integración ATLAS</span>
      </div>
    </div>

    <div class="cover-footer">
      <span>AlertaSegura · Sistema web y PWA para alertas climáticas simuladas con firma digital</span>
      <span>La Paz, Bolivia · Octubre 2026</span>
    </div>
  </div>

  <div class="page-break"></div>

  <!-- TARJETAS DE IMPACTO Y RESUMEN EJECUTIVO -->
  <div class="summary-grid">
    <div class="summary-card">
      <div class="number">55 / 55</div>
      <div class="label">Aceptación G2 Caja Negra</div>
    </div>
    <div class="summary-card">
      <div class="number">38 / 38</div>
      <div class="label">Regresión G1 Aprobada</div>
    </div>
    <div class="summary-card">
      <div class="number">342 / 342</div>
      <div class="label">Pruebas Unitarias</div>
    </div>
    <div class="summary-card">
      <div class="number">169 / 169</div>
      <div class="label">Pruebas Integración E2E</div>
    </div>
  </div>

  <div class="callout-security">
    <strong>DICTAMEN OFICIAL DEL GATE G2 (SEMANA 2): APROBADO PLENAMENTE.</strong> Todas las pruebas de seguridad de caja negra se ejecutaron contra la pila Docker real multicontenedor (<code>docker compose --profile g2 up -d --build --wait</code>), con la API operando bajo el rol PostgreSQL restringido <code>alertasegura_app</code> (sin privilegios UPDATE, DELETE ni TRUNCATE), el proceso firmante aislado físicamente en su contenedor bajo UID 10001 comunicándose exclusivamente por socket Unix (0660), y la verificación ciudadana anclada a la clave pública distribuida por el manifiesto de confianza v1 firmado por la raíz offline.
  </div>

  <!-- ÍNDICE DE CONTENIDOS -->
  <h1>Índice de Contenidos</h1>
  <ul class="toc-list">
    <li class="toc-item"><span class="toc-item-chapter">00. Guía de lectura y alcance documental</span><span class="toc-dots"></span><span class="toc-page">Pág. 3</span></li>
    <li class="toc-item"><span class="toc-item-chapter">01. Presentación del sistema y delimitación temporal</span><span class="toc-dots"></span><span class="toc-page">Pág. 4</span></li>
    <li class="toc-item"><span class="toc-item-chapter">02. Requerimientos de software y trazabilidad</span><span class="toc-dots"></span><span class="toc-page">Pág. 5</span></li>
    <li class="toc-item"><span class="toc-item-chapter">03. Actores, permisos y casos de uso</span><span class="toc-dots"></span><span class="toc-page">Pág. 6</span></li>
    <li class="toc-item"><span class="toc-item-chapter">04. Arquitectura de software y despliegue</span><span class="toc-dots"></span><span class="toc-page">Pág. 7</span></li>
    <li class="toc-item"><span class="toc-item-chapter">05. Modelo entidad–relación y base de datos relacional</span><span class="toc-dots"></span><span class="toc-page">Pág. 8</span></li>
    <li class="toc-item"><span class="toc-item-chapter">06. Modelo estático: clases, módulos y contratos</span><span class="toc-dots"></span><span class="toc-page">Pág. 9</span></li>
    <li class="toc-item"><span class="toc-item-chapter">07. Modelos dinámicos: secuencia, actividad y estados</span><span class="toc-dots"></span><span class="toc-page">Pág. 10</span></li>
    <li class="toc-item"><span class="toc-item-chapter">08. Seguridad, modelo de amenazas y decisiones transversales</span><span class="toc-dots"></span><span class="toc-page">Pág. 11</span></li>
    <li class="toc-item"><span class="toc-item-chapter">09. Aseguramiento de calidad y evidencias del GATE G2</span><span class="toc-dots"></span><span class="toc-page">Pág. 12</span></li>
    <li class="toc-item"><span class="toc-item-chapter">10. Diseño de interfaz, interacción y experiencia de usuario</span><span class="toc-dots"></span><span class="toc-page">Pág. 13</span></li>
    <li class="toc-item"><span class="toc-item-chapter">11. Operación local, Docker y gestión de configuración</span><span class="toc-dots"></span><span class="toc-page">Pág. 16</span></li>
    <li class="toc-item"><span class="toc-item-chapter">12. Hallazgos, riesgos y estado del corte</span><span class="toc-dots"></span><span class="toc-page">Pág. 17</span></li>
    <li class="toc-item"><span class="toc-item-chapter">13. Glosario esencial y bibliografía de respaldo</span><span class="toc-dots"></span><span class="toc-page">Pág. 18</span></li>
    <li class="toc-item"><span class="toc-item-chapter">Anexo A: Matriz integral de trazabilidad ampliada</span><span class="toc-dots"></span><span class="toc-page">Pág. 19</span></li>
    <li class="toc-item"><span class="toc-item-chapter">Anexo B: Galería técnica de capturas de interfaz y evidencia</span><span class="toc-dots"></span><span class="toc-page">Pág. 20</span></li>
    <li class="toc-item"><span class="toc-item-chapter">Anexo C: Diagramas de ingeniería en página completa</span><span class="toc-dots"></span><span class="toc-page">Pág. 24</span></li>
    <li class="toc-item"><span class="toc-item-chapter">Anexo D: Fichas técnicas de escenarios GATE G2</span><span class="toc-dots"></span><span class="toc-page">Pág. 25</span></li>
    <li class="toc-item"><span class="toc-item-chapter">Anexo E: Salidas de terminal y registros reales saneados</span><span class="toc-dots"></span><span class="toc-page">Pág. 26</span></li>
  </ul>

  <div class="page-break"></div>

  <!-- CAPÍTULO 00 -->
  <h1>00. Guía de lectura y alcance documental</h1>

  <h2>00.1. Fuentes normativas y orden de prioridad</h2>
  <p>
    El presente informe constituye la auditoría técnica exhaustiva del desarrollo y aseguramiento de la <strong>Semana 2</strong> del proyecto de grado <strong>AlertaSegura</strong>. Su formulación se rige por una estricta jerarquía de verdad:
  </p>
  <ol>
    <li><strong>Documento Normativo (Alcance Oficial):</strong> <code>AlertaSegura_Propuesta_Definitiva_Seguridad_4_Semanas.pdf</code> (Secciones 03, 06, 07, 08, 10 y 11), el cual establece los compromisos contractuales del hito GATE G2: pruebas P02c, P03, P06, P07, P15 y P16.</li>
    <li><strong>Fuente de Verdad de Implementación:</strong> El repositorio git local en su rama integrada <code>feat/semana-2</code> (commit <code>789d364</code>), los esquemas de base de datos PostgreSQL, las migraciones Prisma, los Dockerfiles de producción multicontenedor, y la ejecución reproducible de los bancos de prueba.</li>
    <li><strong>Referencia Metodológica Editorial:</strong> La estructura documental, rigor analítico y profundidad técnica adaptada de la guía de auditoría de software de alta exigencia académica.</li>
  </ol>

  <h2>00.2. Criterios de clasificación y taxonomía de verificación</h2>
  <p>
    Para garantizar absoluta transparencia e integridad científica, cada componente analizado se clasifica sin ambigüedades en una de las siguientes cinco categorías:
  </p>
  <ul>
    <li><span class="badge-ok">IMPLEMENTADO Y VERIFICADO</span>: Código fuente existente, integrado en el repositorio y comprobado mediante pruebas automatizadas locales o de caja negra con resultados reproducibles.</li>
    <li><span class="badge-partial">IMPLEMENTADO SIN VERIFICAR</span>: Funcionalidad implementada en código pero cuya prueba formal exhaustiva corresponde a un hito posterior (por ejemplo, componentes preparatorios para la PWA de la Semana 3).</li>
    <li><span class="badge-info">DISEÑADO / PREPARADO</span>: Esquemas de datos, contratos de interfaz o definiciones arquitectónicas formalizadas pero cuya lógica operativa no ha sido activada en esta fase.</li>
    <li><span class="badge-danger">PENDIENTE</span>: Requerimiento programado para semanas posteriores (Semana 3 o 4) según el cronograma oficial del proyecto.</li>
    <li><span class="badge-danger">NO COMPROBABLE</span>: Funcionalidad dependiente de infraestructura física de producción no disponible en el laboratorio local.</li>
  </ul>

  <h2>00.3. Síntesis académica del ciclo D6–D10 y GATE G2</h2>
  <p>
    Durante la Semana 2 se realizó un salto cualitativo trascendental respecto a la Semana 1: mientras que la Semana 1 resolvió la identidad, sesiones y primitivas criptográficas JCS (dejando la publicación de alertas respondiendo <code>501 Not Implemented</code>), la Semana 2 materializó la <strong>emisión de alertas firmadas reales</strong>, la <strong>cancelación por eventos criptográficos</strong>, el <strong>aislamiento del material privado del firmante en un proceso no privilegiado</strong>, y la <strong>inmutabilidad forzada a nivel de motor de base de datos</strong>.
  </p>

  <h2>00.4. Diferenciación técnica: Corte Semana 1 vs. Corte Semana 2</h2>
  <table>
    <thead>
      <tr>
        <th>Dimensión de Seguridad</th>
        <th>Estado al Cierre de Semana 1 (G1)</th>
        <th>Estado al Cierre de Semana 2 (G2)</th>
        <th>Impacto de Seguridad</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Publicación de Alertas</strong></td>
        <td>Borradores mutables; endpoint de publicación en 501.</td>
        <td><span class="badge-ok">IMPLEMENTADO</span> Publicación atómica firmada en 201.</td>
        <td>Generación de alertas auténticas no repudiables.</td>
      </tr>
      <tr>
        <td><strong>Custodia de Clave Privada</strong></td>
        <td>Clave efímera en memoria durante pruebas Node.js.</td>
        <td><span class="badge-ok">AISLADO</span> Proceso independiente UID 10001, permiso 0400.</td>
        <td>API comprometida no puede extraer la clave privada (P15).</td>
      </tr>
      <tr>
        <td><strong>Privilegios en Base de Datos</strong></td>
        <td>Conexión con rol superusuario / propietario.</td>
        <td><span class="badge-ok">RESTRINGIDO</span> Rol <code>alertasegura_app</code> sin UPDATE/DELETE.</td>
        <td>Inmutabilidad de evidencias criptográficas (P07).</td>
      </tr>
      <tr>
        <td><strong>Ciclo de Vida de Alertas</strong></td>
        <td>Solo estado borrador (DRAFT).</td>
        <td><span class="badge-ok">DINÁMICO</span> VIGENTE, CANCELADA por evento firmado (P06).</td>
        <td>Revocación trazable sin eliminación física de registros.</td>
      </tr>
      <tr>
        <td><strong>Jerarquía de Confianza</strong></td>
        <td>Vectores criptográficos individuales.</td>
        <td><span class="badge-ok">FORMAL</span> Raíz offline y manifiesto firmado v1 (D9).</td>
        <td>Distribución segura y rotación de claves públicas.</td>
      </tr>
    </tbody>
  </table>

  <!-- CAPÍTULO 01 -->
  <h1>01. Presentación del sistema y delimitación temporal</h1>

  <h2>1.1. Propósito, problema y carácter académico</h2>
  <p>
    <strong>AlertaSegura</strong> es un prototipo de investigación aplicada diseñado para resolver la crisis de confianza y manipulación en sistemas de mensajería de emergencia climática. En canales masivos contemporáneos (redes sociales, mensajería instantánea), los avisos de desastre carecen de autenticidad criptográfica verificable, permitiendo la diseminación de pánico mediante capturas falsificadas o la manipulación maliciosa de niveles de severidad y plazos de vigencia.
  </p>
  <div class="callout">
    <strong>Delimitación Académica Obligatoria:</strong> AlertaSegura es un sistema de software para la emisión y verificación de <em>alertas meteorológicas simuladas</em>. No predice fenómenos meteorológicos, no sustituye a las agencias oficiales del Estado Plurinacional de Bolivia (como el SENAMHI o el VIDECI), y su firma digital ECDSA P-256 acredita exclusivamente la <strong>autenticidad técnica de origen y la integridad matemática del mensaje emitido</strong>, no la veracidad empírica del clima.
  </div>

  <h2>1.2. Adaptación a la realidad territorial de Bolivia (Decisión D-4)</h2>
  <p>
    En consonancia con la Decisión Técnica D-4 formalizada al inicio de la Semana 2, el modelo de datos de AlertaSegura fue adaptado integralmente a la geografía y patrones de amenaza climática de Bolivia (documentado en <code>packages/shared/src/constants/bolivia.ts</code>):
  </p>
  <ul>
    <li><strong>Cobertura Territorial:</strong> 9 departamentos oficiales (La Paz, Cochabamba, Santa Cruz, Oruro, Potosí, Chuquisaca, Tarija, Beni, Pando) con especificación municipal complementaria.</li>
    <li><strong>Catálogo de 14 Fenómenos Meteorológicos Reales:</strong> Granizada, Helada, Surazo, Mazamorra, Incendio Forestal, Inundación, Vientos Fuertes, Sequía, Desborde de Río, Tormenta Eléctrica, Deslizamiento, Ola de Calor, Ola de Frío y Radiación UV Extrema.</li>
    <li><strong>Niveles de Severidad Institucional:</strong> Amarilla (aviso de prevención), Naranja (riesgo importante) y Roja (amenaza extrema).</li>
    <li><strong>Estandarización Temporal:</strong> Fechas y plazos normalizados estrictamente en UTC con segundos a nivel de firma criptográfica JCS, y representados en el huso local <code>America/La_Paz</code> (UTC−4) en interfaces ciudadanas.</li>
  </ul>

  <h2>1.3. Límites de confianza y fronteras operativas</h2>
  <p>
    El sistema opera bajo un riguroso modelo de defensa en profundidad donde cada participante posee fronteras de confianza herméticas:
  </p>
  <table>
    <thead>
      <tr>
        <th>Actor / Componente</th>
        <th>Límite de Confianza</th>
        <th>Superficie Expuesta</th>
        <th>Riesgos Mitigados</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Ciudadano Anónimo</strong></td>
        <td>Cero confianza. Solo lectura pública.</td>
        <td>Rutas públicas <code>/alerts</code>, <code>/alerts/:id</code>, <code>/trust/manifest</code>.</td>
        <td>Denegación inmediata (401) ante intentos de emisión (P02a).</td>
      </tr>
      <tr>
        <td><strong>Emisor Institucional</strong></td>
        <td>Autenticado. Acceso restringido por rol y propiedad.</td>
        <td>Panel privado, creación de borradores, publicación y cancelación.</td>
        <td>No puede cancelar alertas ajenas (P02c). Cuota de publicación (T8).</td>
      </tr>
      <tr>
        <td><strong>API NestJS (UID 10002)</strong></td>
        <td>Semiconfiable. Expuesta a red web.</td>
        <td>Controladores HTTP, validación Zod, middleware CSRF/RBAC.</td>
        <td>No posee la clave privada ni permisos SQL de modificación (P15, P07).</td>
      </tr>
      <tr>
        <td><strong>Firmante Aislado (UID 10001)</strong></td>
        <td>Alta confianza. Aislado de red TCP.</td>
        <td>Socket Unix exclusivo en <code>/run/signer/signer.sock</code>.</td>
        <td>Firma únicamente documentos válidos bajo esquema estricto (D6).</td>
      </tr>
      <tr>
        <td><strong>Motor PostgreSQL 17</strong></td>
        <td>Almacenamiento persistente.</td>
        <td>Conexión TCP interna con rol <code>alertasegura_app</code>.</td>
        <td>Tablas de seguridad protegidas contra borrado o alteración (P07).</td>
      </tr>
    </tbody>
  </table>

  <h2>1.4. Estado verificable al cierre de la Semana 2 (Entregables D6–D10)</h2>
  <table>
    <thead>
      <tr>
        <th>Hito</th>
        <th>Compromiso Contractual</th>
        <th>Responsable</th>
        <th>Evidencia en Repositorio</th>
        <th>Estado</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>D6</strong></td>
        <td>Proceso firmante aislado (socket Unix, UID 10001, Zod estricto).</td>
        <td>MOTO</td>
        <td><code>apps/signer</code>, <code>signer.Dockerfile</code>, 20 tests.</td>
        <td><span class="badge-ok">VERIFICADO</span></td>
      </tr>
      <tr>
        <td><strong>D7</strong></td>
        <td>Publicación atómica: firma fuera de TX y commit SQL indivisible.</td>
        <td>SHIRO</td>
        <td><code>AlertasService.publishDraft</code>, e2e <code>s2-21</code> a <code>s2-24</code>.</td>
        <td><span class="badge-ok">VERIFICADO</span></td>
      </tr>
      <tr>
        <td><strong>D8</strong></td>
        <td>Cancelación criptográfica por EVENTO firmado con <code>hash_alerta</code>.</td>
        <td>SHIRO / MOTO</td>
        <td><code>verifyCancelacion</code>, prueba P06 (9/9).</td>
        <td><span class="badge-ok">VERIFICADO</span></td>
      </tr>
      <tr>
        <td><strong>D9</strong></td>
        <td>CLI de confianza offline (raíz, generación, manifiesto v1, rotación).</td>
        <td>MOTO</td>
        <td><code>tools/trust-cli</code>, 23 tests, manifiesto v1 firmado.</td>
        <td><span class="badge-ok">VERIFICADO</span></td>
      </tr>
      <tr>
        <td><strong>D10</strong></td>
        <td>Documento ESTADO firmado de corta duración (frescura 600 s).</td>
        <td>SHIRO / MOTO</td>
        <td><code>EstadoAlerta</code> en BD, validación de caducidad.</td>
        <td><span class="badge-ok">VERIFICADO</span></td>
      </tr>
      <tr>
        <td><strong>ROL</strong></td>
        <td>Rol SQL <code>alertasegura_app</code> sin UPDATE/DELETE/TRUNCATE.</td>
        <td>SHIRO</td>
        <td><code>packages/database/src/roles.ts</code>, prueba P07 (20/20).</td>
        <td><span class="badge-ok">VERIFICADO</span></td>
      </tr>
    </tbody>
  </table>

  <!-- CAPÍTULO 02 -->
  <h1>02. Requerimientos de software y trazabilidad</h1>

  <h2>2.1. Metodología de especificación y codificación</h2>
  <p>
    La trazabilidad de ingeniería de AlertaSegura vincula cada objetivo formal de la propuesta de grado con sus requerimientos funcionales (RF), no funcionales (RNF), módulos de código fuente, amenazas del modelo STRIDE y casos de prueba automatizados. Se prohíbe la declaración de requerimientos sin verificación empírica rastreable en el código.
  </p>

  <h2>2.2. Requerimientos Funcionales Implementados en la Semana 2</h2>
  <ul>
    <li><strong>RF-S2-01 (Publicación Atómica de Alertas):</strong> El sistema permite al emisor convertir un borrador en una alerta publicada inmutable mediante un proceso atómico de dos fases: firma externa sobre socket Unix y transacción única en PostgreSQL (<code>AlertaPublicada</code> + <code>EstadoAlerta</code> + <code>AuditLog</code>). <em>(Código: <code>AlertasService.ts</code>; Prueba: P02b, P03)</em>.</li>
    <li><strong>RF-S2-02 (Cancelación por Evento Criptográfico):</strong> El emisor propietario puede revocar su alerta emitiendo un documento <code>EVENTO</code> firmado que referencia el hash criptográfico SHA-256 de la alerta original, actualizando el estado a CANCELADA sin destruir el registro histórico. <em>(Código: <code>cancelAlert</code>; Prueba: P06, P02c)</em>.</li>
    <li><strong>RF-S2-03 (Estado Firmado de Alta Frescura):</strong> Cada alerta cuenta con un documento de estado firmado periódicamente cuya vigencia máxima es de 10 minutos (600 segundos), impidiendo ataques de repetición o congelamiento de estado. <em>(Código: <code>SigningService.ts</code>; Prueba: P06)</em>.</li>
    <li><strong>RF-S2-04 (Gestión Offline de Jerarquía de Confianza):</strong> Herramienta CLI independiente para generación de par de claves raíz fuera del repositorio (<code>init-root</code>), generación de claves de firmantes (<code>keygen-signer</code>) y emisión de manifiestos firmados con lista blanca de emisores autorizados. <em>(Código: <code>tools/trust-cli</code>; Prueba: 23 unitarias)</em>.</li>
    <li><strong>RF-S2-05 (Catálogo Boliviano de Emergencias):</strong> Validación estricta de departamento, municipio, tipo de fenómeno y nivel de severidad mediante esquemas Zod unificados. <em>(Código: <code>packages/shared</code>; Prueba: unitarias de shared y web)</em>.</li>
    <li><strong>RF-S2-06 (Control de Cuota de Publicación):</strong> Límite de publicaciones activas simultáneas por emisor institucional para mitigar denegación de servicio por saturación. <em>(Código: <code>AlertasModule</code>; Prueba: e2e <code>s2-26</code>)</em>.</li>
  </ul>

  <h2>2.3. Requerimientos No Funcionales y Restricciones de Seguridad</h2>
  <ul>
    <li><strong>RNF-S2-01 (Aislamiento Físico de Material Criptográfico):</strong> La clave privada de firma reside exclusivamente en el contenedor del firmante con permisos <code>0400</code>, inaccesible para el proceso API (UID 10002) que recibe <code>EACCES</code> ante cualquier intento de lectura. <em>(Verificado: P15)</em>.</li>
    <li><strong>RNF-S2-02 (Inmutabilidad Estructural en Almacenamiento):</strong> El rol de base de datos de la aplicación carece de permisos <code>UPDATE</code>, <code>DELETE</code> y <code>TRUNCATE</code> en tablas críticas, garantizando persistencia inmutable tipo WORM (Write Once, Read Many). <em>(Verificado: P07)</em>.</li>
    <li><strong>RNF-S2-03 (Separación Criptográfica de Tipos de Documento):</strong> Rechazo tajante de reutilización de firmas entre diferentes tipos de mensajes (<code>ALERTA</code>, <code>EVENTO</code>, <code>ESTADO</code>) mediante discriminador canónico <code>tipo_doc</code>. <em>(Verificado: P16)</em>.</li>
    <li><strong>RNF-S2-04 (Detección Determinista de Manipulación):</strong> Cualquier alteración en un solo bit del contenido publicado (mensaje, severidad, fecha, zona) invalida la firma digital ECDSA P-256 o produce discrepancia de hash (<code>HASH_MISMATCH</code>). <em>(Verificado: P03)</em>.</li>
    <li><strong>RNF-S2-05 (Defensa Anti-IDOR en Operaciones Mutables):</strong> Validación estricta de propiedad de recurso (<code>owner_id</code>): ningún emisor puede revocar o alterar recursos creados por otro emisor institucional. <em>(Verificado: P02c)</em>.</li>
    <li><strong>RNF-S2-06 (Auditoría Integral Inmutable):</strong> Registro obligatorio de eventos críticos (<code>ALERT_PUBLISHED</code>, <code>ALERT_CANCELLED</code>, <code>CANCEL_DENIED</code>, <code>ISSUER_PROVISIONED</code>) conteniendo sello de tiempo UTC, ID de actor e IP de origen. <em>(Verificado: P02c, P01)</em>.</li>
  </ul>

  <!-- CAPÍTULO 03 -->
  <h1>03. Actores, permisos y casos de uso</h1>

  <h2>3.1. Catálogo de actores y matriz de privilegios</h2>
  <p>
    El sistema define seis entidades diferenciadas con permisos mínimos estrictos:
  </p>
  <table>
    <thead>
      <tr>
        <th>Actor</th>
        <th>Tipo</th>
        <th>Identificación</th>
        <th>Privilegios Asignados</th>
        <th>Operaciones Denegadas (403/401)</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Ciudadano Anónimo</strong></td>
        <td>Humano</td>
        <td>Sin autenticación</td>
        <td><code>alerts:read</code>, <code>trust:read</code></td>
        <td>Crear borradores, publicar, cancelar, auditar.</td>
      </tr>
      <tr>
        <td><strong>Emisor Institucional</strong></td>
        <td>Humano</td>
        <td>Email + Argon2id + Cookie</td>
        <td><code>drafts:*</code>, <code>alerts:publish</code>, <code>alerts:cancel</code></td>
        <td>Cancelar alertas ajenas, auditar sistema, crear emisores.</td>
      </tr>
      <tr>
        <td><strong>Administrador</strong></td>
        <td>Humano</td>
        <td>Email + Argon2id + Cookie</td>
        <td><code>users:read</code>, <code>audit:read</code></td>
        <td>Publicar o cancelar alertas (separación de deberes).</td>
      </tr>
      <tr>
        <td><strong>Auditor</strong></td>
        <td>Humano</td>
        <td>Email + Argon2id + Cookie</td>
        <td><code>audit:read</code> (solo lectura)</td>
        <td>Cualquier modificación o emisión.</td>
      </tr>
      <tr>
        <td><strong>Proceso Firmante</strong></td>
        <td>Servicio</td>
        <td>UID 10001 (Linux Socket)</td>
        <td>Firma ECDSA sobre ALERTA/EVENTO/ESTADO</td>
        <td>Acceso a base de datos, red TCP externa.</td>
      </tr>
      <tr>
        <td><strong>Rol SQL App</strong></td>
        <td>Base de Datos</td>
        <td><code>alertasegura_app</code></td>
        <td><code>SELECT, INSERT</code> en publicaciones/auditoría</td>
        <td><code>UPDATE, DELETE, TRUNCATE</code> (Error 42501).</td>
      </tr>
    </tbody>
  </table>

  <h2>3.2. Diagrama de Casos de Uso — Semana 2</h2>
  <div class="svg-diagram-container">
    <svg width="680" height="260" viewBox="0 0 680 260" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="680" height="260" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
      <!-- Actores -->
      <g transform="translate(40, 40)">
        <circle cx="20" cy="20" r="14" fill="#0284c7" stroke="#0369a1" stroke-width="2"/>
        <text x="20" y="52" font-family="sans-serif" font-size="10" font-weight="bold" fill="#0f172a" text-anchor="middle">Emisor Inst.</text>
      </g>
      <g transform="translate(40, 160)">
        <circle cx="20" cy="20" r="14" fill="#64748b" stroke="#475569" stroke-width="2"/>
        <text x="20" y="52" font-family="sans-serif" font-size="10" font-weight="bold" fill="#0f172a" text-anchor="middle">Ciudadano</text>
      </g>
      <!-- Sistema Box -->
      <rect x="140" y="20" width="380" height="220" rx="8" fill="#ffffff" stroke="#94a3b8" stroke-width="1" stroke-dasharray="4 4"/>
      <text x="155" y="40" font-family="sans-serif" font-size="10" font-weight="bold" fill="#64748b">Límite del Sistema AlertaSegura (Semana 2)</text>
      <!-- Casos de Uso Elipses -->
      <ellipse cx="260" cy="70" rx="90" ry="20" fill="#f0f9ff" stroke="#0284c7" stroke-width="1.5"/>
      <text x="260" y="74" font-family="sans-serif" font-size="9" font-weight="bold" fill="#0369a1" text-anchor="middle">UC-S2-01: Publicar Alerta Atómica</text>

      <ellipse cx="260" cy="125" rx="90" ry="20" fill="#f0f9ff" stroke="#0284c7" stroke-width="1.5"/>
      <text x="260" y="129" font-family="sans-serif" font-size="9" font-weight="bold" fill="#0369a1" text-anchor="middle">UC-S2-02: Cancelar Alerta Criptográfica</text>

      <ellipse cx="320" cy="180" rx="80" ry="20" fill="#f0fdf4" stroke="#059669" stroke-width="1.5"/>
      <text x="320" y="184" font-family="sans-serif" font-size="9" font-weight="bold" fill="#065f46" text-anchor="middle">UC-S2-03: Consultar Alertas y Estado</text>

      <ellipse cx="440" cy="70" rx="65" ry="18" fill="#fef2f2" stroke="#dc2626" stroke-width="1.2"/>
      <text x="440" y="74" font-family="sans-serif" font-size="8.5" font-weight="bold" fill="#991b1b" text-anchor="middle">&lt;&lt;include&gt;&gt; Firmar</text>

      <!-- Actor Firmante -->
      <g transform="translate(580, 50)">
        <rect x="0" y="0" width="70" height="40" rx="4" fill="#0f172a" stroke="#334155"/>
        <text x="35" y="24" font-family="sans-serif" font-size="9" font-weight="bold" fill="#f8fafc" text-anchor="middle">Firmante Aislado</text>
      </g>
      <!-- Conectores -->
      <line x1="75" y1="60" x2="170" y2="70" stroke="#0284c7" stroke-width="1.5"/>
      <line x1="75" y1="60" x2="170" y2="125" stroke="#0284c7" stroke-width="1.5"/>
      <line x1="75" y1="180" x2="240" y2="180" stroke="#64748b" stroke-width="1.5"/>
      <line x1="350" y1="70" x2="375" y2="70" stroke="#dc2626" stroke-width="1.2" stroke-dasharray="3 3"/>
      <line x1="505" y1="70" x2="580" y2="70" stroke="#0f172a" stroke-width="1.5"/>
    </svg>
    <div class="figure-caption">Figura 3.1: Diagrama de Casos de Uso de la Semana 2 destacando la delegación segura al Firmante Aislado.</div>
  </div>

  <h2>3.3. Especificación Resumida de Casos de Uso Críticos</h2>
  <table>
    <thead>
      <tr>
        <th>ID / Nombre</th>
        <th>Actor Primario</th>
        <th>Precondiciones</th>
        <th>Flujo Principal (Respuesta HTTP)</th>
        <th>Flujos Alternativos / Excepciones</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>UC-S2-01: Publicar Alerta</strong></td>
        <td>Emisor autenticado</td>
        <td>Sesión válida, borrador existente en estado DRAFT propiedad del emisor.</td>
        <td>Emisor envía <code>POST /drafts/:id/publish</code> con <code>X-CSRF-Token</code>. API firma vía socket y confirma inserción en PostgreSQL (HTTP 201 Created).</td>
        <td>- Sin sesión: HTTP 401.<br/>- Borrador ajeno: HTTP 403.<br/>- Cuota superada: HTTP 429.<br/>- Fallo de firmante: Rollback + 503.</td>
      </tr>
      <tr>
        <td><strong>UC-S2-02: Cancelar Alerta</strong></td>
        <td>Emisor autenticado (dueño)</td>
        <td>Alerta en estado VIGENTE y perteneciente al <code>emisor_id</code> de la sesión.</td>
        <td>Emisor envía <code>POST /alerts/:id/cancel</code> con motivo. Se firma <code>EventoAlerta</code> encadenando hash, actualizando estado a CANCELADA (HTTP 201).</td>
        <td>- Emisor no propietario: HTTP 403 (P02c).<br/>- Alerta ya cancelada: HTTP 409.<br/>- Token CSRF inválido: HTTP 403.</td>
      </tr>
      <tr>
        <td><strong>UC-S2-03: Consultar Alerta y Estado</strong></td>
        <td>Ciudadano anónimo</td>
        <td>Ninguna. Acceso público irrestricto.</td>
        <td>Cliente envía <code>GET /alerts/:id</code>. API responde JSON con bytes canónicos (bytea en base64url), hash SHA-256, firma ECDSA y estado vigente (HTTP 200).</td>
        <td>- ID no existe: HTTP 404.<br/>- Alerta cancelada: Devuelve estado CANCELADA e historial de eventos.</td>
      </tr>
    </tbody>
  </table>
  `;
}
