export function renderCapitulos08_10(images) {
  return `
  <!-- CAPÍTULO 08 -->
  <h1>08. Seguridad, modelo de amenazas y decisiones transversales</h1>

  <h2>8.1. Evaluación de la matriz de amenazas T1–T11 (Corte Semana 2)</h2>
  <p>
    En cumplimiento de la sección 09 oficial de la propuesta de grado, se actualizó la matriz de amenazas analizando el impacto de los controles implementados en la Semana 2:
  </p>

  <table>
    <thead>
      <tr>
        <th>Amenaza</th>
        <th>Descripción del Riesgo</th>
        <th>Control Implantado en S2</th>
        <th>Prueba de Validación</th>
        <th>Estado S2</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>T1</strong></td>
        <td>Emisión de alerta por entidad o emisor no autorizado.</td>
        <td>Validación de rol <code>alerts:publish</code>, coincidencia de <code>emisor_id</code> y lista blanca en el manifiesto.</td>
        <td>P01, P02a, P02b</td>
        <td><span class="badge-ok">MITIGADO</span></td>
      </tr>
      <tr>
        <td><strong>T2</strong></td>
        <td>Alteración en tránsito o en reposo de la alerta publicada.</td>
        <td>Firma ECDSA P-256 sobre bytes canónicos JCS y rol SQL <code>alertasegura_app</code> sin UPDATE/DELETE.</td>
        <td>P03 (API), P07 (SQL)</td>
        <td><span class="badge-partial">PARCIAL (Falta P11 PWA)</span></td>
      </tr>
      <tr>
        <td><strong>T3</strong></td>
        <td>Compromiso o exfiltración de la clave privada de firma.</td>
        <td>Aislamiento de proceso en contenedor UID 10001 sobre socket Unix (0660); CLI de rotación/revocación.</td>
        <td>P15 (EACCES)</td>
        <td><span class="badge-partial">PARCIAL (Falta P14 S4)</span></td>
      </tr>
      <tr>
        <td><strong>T4</strong></td>
        <td>Falsificación de estado / alerta cancelada mostrada como vigente.</td>
        <td>Documento ESTADO firmado de 10 min que encadena el hash del evento de cancelación.</td>
        <td>P06 (Backend)</td>
        <td><span class="badge-partial">PARCIAL (Falta P05 PWA)</span></td>
      </tr>
      <tr>
        <td><strong>T5</strong></td>
        <td>Cancelación espuria por un emisor no propietario.</td>
        <td>Validación de propiedad estricta en <code>POST /alerts/:id/cancel</code> y auditoría <code>CANCEL_DENIED</code>.</td>
        <td>P02c (6/6)</td>
        <td><span class="badge-partial">PARCIAL (Falta P06 PWA)</span></td>
      </tr>
      <tr>
        <td><strong>T6</strong></td>
        <td>Fuerza bruta contra credenciales de emisores.</td>
        <td>Argon2id con sal criptográfica y rate limiting por IP y cuenta en memoria deslizante.</td>
        <td>P09 (6/6)</td>
        <td><span class="badge-ok">MITIGADO</span></td>
      </tr>
      <tr>
        <td><strong>T7</strong></td>
        <td>Falsificación de petición en sitios cruzados (CSRF).</td>
        <td>Doble token CSRF firmado con HMAC y validación estricta de cabecera <code>Origin</code>.</td>
        <td>P01, P02b, P02c</td>
        <td><span class="badge-partial">PARCIAL (Falta P08 PWA)</span></td>
      </tr>
      <tr>
        <td><strong>T8</strong></td>
        <td>Agotamiento de recursos por emisión masiva no controlada.</td>
        <td>Cuota máxima de publicaciones activas simultáneas por emisor institucional con advisory locks.</td>
        <td>Prueba S2-26</td>
        <td><span class="badge-ok">MITIGADO</span></td>
      </tr>
      <tr>
        <td><strong>T9</strong></td>
        <td>Manipulación maliciosa de registros de auditoría.</td>
        <td>Tablas append-only por rol SQL (<code>AuditLog</code> sin DELETE ni UPDATE).</td>
        <td>P07</td>
        <td><span class="badge-danger">PENDIENTE (S3 HMAC)</span></td>
      </tr>
      <tr>
        <td><strong>T10</strong></td>
        <td>Autoasignación de rol de emisor por el administrador.</td>
        <td>Retiro de endpoint <code>POST /admin/issuers</code> (404). Alta exclusiva vía CLI de laboratorio.</td>
        <td>P01, D-1</td>
        <td><span class="badge-ok">MITIGADO</span></td>
      </tr>
      <tr>
        <td><strong>T11</strong></td>
        <td>Confusión de contexto criptográfico entre documentos.</td>
        <td>Discriminador canónico <code>tipo_doc</code> inmutable (ALERTA, EVENTO, ESTADO) en la carga firmada.</td>
        <td>P16 (6/6)</td>
        <td><span class="badge-partial">PARCIAL (Falta P06b PWA)</span></td>
      </tr>
    </tbody>
  </table>

  <h2>8.2. Clasificación de eventos de auditoría generados en Semana 2</h2>
  <p>
    La tabla inmutable <code>AuditLog</code> registra cuatro eventos fundamentales con garantía de no repudio técnico:
  </p>
  <ul>
    <li><code>ALERT_PUBLISHED</code>: Emitido tras la confirmación de la transacción atómica de publicación. Registra ID de alerta, hash SHA-256 del payload, ID del emisor y dirección IP de origen.</li>
    <li><code>ALERT_CANCELLED</code>: Registra la revocación legítima de una alerta por parte de su titular institucional, guardando el hash del evento firmado.</li>
    <li><code>CANCEL_DENIED</code>: <em>Alerta de seguridad</em> generada cuando un actor autenticado intenta cancelar una alerta que pertenece a otro emisor (prueba P02c). Permite la detección temprana de intentos de abuso IDOR.</li>
    <li><code>ISSUER_PROVISIONED</code>: Registrado exclusivamente por el comando de consola de laboratorio <code>pnpm lab issuer:add</code> con el actor <code>lab-script</code>, auditando la creación de cuentas de emisión autorizadas.</li>
  </ul>

  <!-- CAPÍTULO 09 -->
  <h1>09. Aseguramiento de calidad y evidencias del GATE G2</h1>

  <h2>9.1. Estrategia y volumen integral de pruebas</h2>
  <p>
    El aseguramiento de calidad de la Semana 2 alcanzó una exhaustividad sin precedentes en el proyecto, combinando pruebas unitarias automatizadas, pruebas de integración e2e y una suite de aceptación de caja negra independiente:
  </p>

  <div class="summary-grid">
    <div class="summary-card">
      <div class="number">63</div>
      <div class="label">API NestJS (Jest)</div>
    </div>
    <div class="summary-card">
      <div class="number">162</div>
      <div class="label">Verification (Vitest)</div>
    </div>
    <div class="summary-card">
      <div class="number">20</div>
      <div class="label">Signer Socket (Vitest)</div>
    </div>
    <div class="summary-card">
      <div class="number">97</div>
      <div class="label">Web & Trust-CLI</div>
    </div>
  </div>

  <h2>9.2. Análisis detallado de los escenarios del GATE G2</h2>
  
  <h3>P02c — Propiedad estricta en cancelación (6 de 6 superadas)</h3>
  <p>
    Se aprovisionaron dos emisores independientes (A y B) mediante el comando de laboratorio. El emisor A publicó una alerta válida (HTTP 201). Posteriormente, el emisor B intentó enviar una cancelación sobre dicha alerta:
  </p>
  <ul>
    <li>El servidor respondió inmediatamente con <strong>HTTP 403 FORBIDDEN</strong>.</li>
    <li>El Administrador intentó cancelar y también recibió <strong>HTTP 403 FORBIDDEN</strong> (no posee el permiso <code>alerts:cancel</code>).</li>
    <li>Un cliente anónimo intentó cancelar y recibió <strong>HTTP 401 UNAUTHENTICATED</strong>.</li>
    <li>La bitácora de auditoría registró el evento <code>CANCEL_DENIED</code> asociando el ID del emisor B.</li>
    <li>La consulta pública verificó que el estado firmado permaneció <strong>VIGENTE</strong> con cero eventos asociados.</li>
  </ul>

  <h3>P03 — Detección matemática de manipulación en API (8 de 8 superadas)</h3>
  <p>
    Se tomó la alerta legítima servida por <code>GET /alerts/:id</code> (tipo GRANIZADA, LA_PAZ, severidad NARANJA) y se sometió a vectores de manipulación adversaria:
  </p>
  <table>
    <thead>
      <tr>
        <th>Parámetro Alterado en el JSON</th>
        <th>Acción Criptográfica Realizada</th>
        <th>Resultado Esperado</th>
        <th>Resultado Observado</th>
        <th>Estado</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><code>mensaje</code> → "EVACUACIÓN INMEDIATA"</td>
        <td>Recalculado hash SHA-256; conservada firma original</td>
        <td><code>SIGNATURE_INVALID</code></td>
        <td><code>SIGNATURE_INVALID</code></td>
        <td><span class="badge-ok">PASS</span></td>
      </tr>
      <tr>
        <td><code>expira_en</code> adelantada 3 días</td>
        <td>Recalculado hash SHA-256; conservada firma original</td>
        <td><code>SIGNATURE_INVALID</code></td>
        <td><code>SIGNATURE_INVALID</code></td>
        <td><span class="badge-ok">PASS</span></td>
      </tr>
      <tr>
        <td><code>severidad</code> NARANJA → ROJA</td>
        <td>Recalculado hash SHA-256; conservada firma original</td>
        <td><code>SIGNATURE_INVALID</code></td>
        <td><code>SIGNATURE_INVALID</code></td>
        <td><span class="badge-ok">PASS</span></td>
      </tr>
      <tr>
        <td><code>zona.departamento</code> modificado</td>
        <td>Recalculado hash SHA-256; conservada firma original</td>
        <td><code>SIGNATURE_INVALID</code></td>
        <td><code>SIGNATURE_INVALID</code></td>
        <td><span class="badge-ok">PASS</span></td>
      </tr>
      <tr>
        <td><code>mensaje</code> alterado</td>
        <td>Conservado el <code>hash_payload</code> original</td>
        <td><code>HASH_MISMATCH</code></td>
        <td><code>HASH_MISMATCH</code></td>
        <td><span class="badge-ok">PASS</span></td>
      </tr>
      <tr>
        <td>Verificación de Bytes en BD</td>
        <td>Comparación byte a byte de <code>payloadCanonico</code> con sobre</td>
        <td>Exactamente iguales</td>
        <td>Exactamente iguales</td>
        <td><span class="badge-ok">PASS</span></td>
      </tr>
    </tbody>
  </table>

  <h3>P06 — Cancelación por evento, falsificación e historial (9 de 9 superadas)</h3>
  <ul>
    <li>El propietario canceló exitosamente la alerta (HTTP 201). La función <code>verifyCancelacion</code> validó que el documento EVENTO encadenó el hash SHA-256 exacto de la alerta.</li>
    <li>El documento ESTADO firmado actualizó su valor a <strong>CANCELADA</strong> con secuencia 1, registrando una frescura máxima menor a 600 segundos.</li>
    <li>Un intento de cancelar por segunda vez la misma alerta devolvió <strong>HTTP 409 CONFLICT</strong>.</li>
    <li>Se inyectó un evento legítimo pero perteneciente a <em>otra alerta distinta</em>: el verificador lo rechazó de inmediato con el error <code>CANCELACION_ALERTA_MISMATCH</code>.</li>
    <li>Se inyectó un evento firmado por una clave ajena al manifiesto de confianza: rechazado con <code>KEY_ID_MISMATCH</code>.</li>
  </ul>

  <h3>P07 — Inmutabilidad forzada por el motor SQL (20 de 20 superadas)</h3>
  <p>
    Operando con el rol restringido <code>alertasegura_app</code>, se ejecutaron 15 sentencias SQL adversarias directas:
  </p>
  <ul>
    <li><code>UPDATE "AlertaPublicada"</code>, <code>DELETE FROM "AlertaPublicada"</code>, <code>TRUNCATE "AlertaPublicada"</code> → Todas denegadas con <code>ERROR: permission denied for table AlertaPublicada</code>.</li>
    <li><code>UPDATE / DELETE / TRUNCATE</code> sobre <code>EventoAlerta</code>, <code>EstadoAlerta</code>, <code>AuditLog</code> y <code>ClavePublica</code> → Todas denegadas con <code>permission denied</code>.</li>
    <li>Rutas HTTP <code>PUT</code>, <code>PATCH</code> y <code>DELETE /alerts/:id</code> devolvieron <strong>HTTP 404</strong>.</li>
    <li>El hash criptográfico SHA-256 de la alerta permaneció inalterado tras los 15 ataques consecutivos.</li>
  </ul>

  <h3>P15 — Aislamiento físico de la clave privada (6 de 6 superadas)</h3>
  <ul>
    <li>Se verificó que el contenedor <code>api</code> corre bajo <code>UID 10002</code> y solo monta <code>/run/signer</code> y el manifiesto público.</li>
    <li>Cualquier intento de la API de acceder al archivo de clave privada devuelve <code>ENOENT</code> o <code>EACCES</code>.</li>
    <li>En la prueba de control con permisos Linux reales (<code>10001:10001, modo 0400</code>), el proceso firmante UID 10001 leyó la clave con éxito (<code>LEIDA</code>), mientras que la API recibió <code>EACCES</code>.</li>
    <li>El socket Unix posee permisos <code>0660</code> y pertenece al grupo 10001, impidiendo el acceso a procesos no autorizados.</li>
  </ul>

  <h3>P16 — Separación estricta de tipos de documento (6 de 6 superadas)</h3>
  <p>
    Se probaron ataques de sustitución cruzada de contexto utilizando documentos reales emitidos por la API:
  </p>
  <ul>
    <li>Presentar un documento EVENTO con la estructura esperada de ALERTA → <code>TIPO_DOC_MISMATCH</code>.</li>
    <li>Presentar una ALERTA haciéndose pasar por EVENTO → <code>TIPO_DOC_MISMATCH</code>.</li>
    <li>Presentar un documento ESTADO como EVENTO → <code>TIPO_DOC_MISMATCH</code>.</li>
    <li>Asociar los bytes de una ALERTA con la firma válida de un EVENTO → <code>SIGNATURE_INVALID</code>.</li>
    <li>Reescribir el campo <code>tipo_doc</code> de un EVENTO para que diga ALERTA conservando su firma original → <code>SIGNATURE_INVALID</code>.</li>
  </ul>

  <h2>9.3. Resultados de la regresión obligatoria del GATE G1</h2>
  <p>
    Para asegurar que las nuevas capacidades de la Semana 2 no causaron regresiones en la línea base de seguridad, se ejecutó la suite de regresión <code>g1-acceptance.mjs</code> adaptada al contrato de S2:
  </p>
  <ul>
    <li><strong>P01 (Autenticación y Sesiones):</strong> 18 / 18 comprobaciones aprobadas. Verificación de que <code>POST /admin/issuers</code> devuelve 404 (D-1) y alta auditada como <code>lab-script</code>.</li>
    <li><strong>P02a (Denegación Anónima):</strong> 4 / 4 comprobaciones aprobadas (HTTP 401).</li>
    <li><strong>P02b (Control RBAC y Publicación):</strong> 10 / 10 comprobaciones aprobadas. El control positivo publicó exitosamente (HTTP 201) y auditó <code>ALERT_PUBLISHED</code>.</li>
    <li><strong>P09 (Control de Tasa Rate Limiting):</strong> 6 / 6 comprobaciones aprobadas (HTTP 429).</li>
    <li><strong>P13 (Interoperabilidad Criptográfica P-256):</strong> 46 / 46 comprobaciones aprobadas.</li>
  </ul>

  <div class="callout-security">
    <strong>CONCLUSIÓN DE CALIDAD:</strong> Con 55/55 pruebas de aceptación de caja negra, 38/38 pruebas de regresión G1, 342 pruebas unitarias y 169 pruebas de integración e2e ejecutadas sin errores, el <strong>GATE G2 se declara PLENAMENTE APROBADO</strong>.
  </div>

  <!-- CAPÍTULO 10 -->
  <h1>10. Diseño de interfaz, interacción y experiencia de usuario</h1>

  <h2>10.1. Mapa de navegación actualizado de la PWA</h2>
  <p>
    Con la aplicación de la decisión D-3, el mapa de navegación quedó formalmente consolidado en dos grandes espacios de interacción:
  </p>
  <ul>
    <li><strong>Espacio Público Ciudadano (<code>/alertas</code>):</strong> Vista de libre acceso para la población. Lista las alertas meteorológicas activas con código de colores según severidad boliviana (Amarilla, Naranja, Roja), permite inspeccionar el estado firmado de frescura y da acceso al manifiesto de confianza en <code>/trust/manifest</code>.</li>
    <li><strong>Espacio Administrativo y Emisión (<code>/admin</code>):</strong> Área protegida por sesión HttpOnly y RBAC. Incluye la gestión de borradores en <code>/admin/borradores</code> con el nuevo formulario adaptado a los 9 departamentos y 14 fenómenos climáticos de Bolivia (D-4), y el botón de acción para <strong>Cancelar Alerta</strong> con confirmación interactiva.</li>
    <li><strong>Laboratorio Criptográfico (<code>/lab</code>):</strong> Pantalla técnica interactiva donde el navegador ejecuta <code>crypto.subtle.verify</code> en tiempo real, permitiendo al usuario probar la alteración de bits y verificar la invalidación inmediata de la firma digital.</li>
  </ul>

  <h2>10.2. Evidencias visuales de la interfaz de usuario</h2>
  <p>
    A continuación se presentan las evidencias visuales genuinas capturadas en el navegador Google Chrome mediante Playwright, las cuales documentan el funcionamiento real de los componentes web:
  </p>

  <div class="figure-box">
    <img src="${images.E01}" alt="Inicio Público AlertaSegura"/>
    <div class="figure-caption">Figura 10.1: [E01] Pantalla principal pública de AlertaSegura (ruta /alertas) con consulta ciudadana.</div>
  </div>

  <div class="figure-box">
    <img src="${images.E04}" alt="Panel de Emisor Autenticado"/>
    <div class="figure-caption">Figura 10.2: [E04] Panel de control del Emisor Institucional autenticado con visualización de rol y permisos RBAC.</div>
  </div>

  <div class="figure-box">
    <img src="${images.E06}" alt="Laboratorio Criptográfico Web Crypto"/>
    <div class="figure-caption">Figura 10.3: [E06] Laboratorio criptográfico en navegador verificando vectores ECDSA P-256 nativos (P13).</div>
  </div>

  <div class="figure-box">
    <img src="${images.E10}" class="mobile-shot" alt="Vista Móvil Responsive"/>
    <div class="figure-caption">Figura 10.4: [E10] Interfaz adaptativa responsive para dispositivos móviles (360x740 px).</div>
  </div>
  `;
}
