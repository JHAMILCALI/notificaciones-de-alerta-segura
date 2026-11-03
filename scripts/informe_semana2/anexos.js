export function renderAnexos(images) {
  return `
  <!-- ANEXO A -->
  <div class="page-break"></div>
  <h1>Anexo A: Matriz integral de trazabilidad ampliada</h1>
  <p>
    Trazabilidad multidimensional de ingeniería que vincula los objetivos específicos del proyecto de grado con las especificaciones técnicas, componentes de software, amenazas y evidencias empíricas verificadas al corte de la Semana 2:
  </p>

  <table>
    <thead>
      <tr>
        <th>Obj.</th>
        <th>Requisito</th>
        <th>Módulo</th>
        <th>Amenaza</th>
        <th>Prueba</th>
        <th>Evidencia Local</th>
        <th>Estado</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>OE1</td>
        <td>RF-S2-01: Publicación atómica firmada</td>
        <td><code>AlertasModule</code></td>
        <td>T1, T2</td>
        <td>P02b, P03</td>
        <td><code>docs/evidence/g2/P03.json</code></td>
        <td><span class="badge-ok">VERIFICADO</span></td>
      </tr>
      <tr>
        <td>OE1</td>
        <td>RF-S2-02: Cancelación por evento firmado</td>
        <td><code>AlertasModule</code></td>
        <td>T4, T5</td>
        <td>P06, P02c</td>
        <td><code>docs/evidence/g2/P06.json</code></td>
        <td><span class="badge-ok">VERIFICADO</span></td>
      </tr>
      <tr>
        <td>OE2</td>
        <td>RNF-S2-01: Aislamiento físico de la clave</td>
        <td><code>apps/signer</code></td>
        <td>T3</td>
        <td>P15</td>
        <td><code>docs/evidence/g2/P15.json</code></td>
        <td><span class="badge-ok">VERIFICADO</span></td>
      </tr>
      <tr>
        <td>OE2</td>
        <td>RNF-S2-02: Inmutabilidad en almacenamiento</td>
        <td><code>packages/database</code></td>
        <td>T2, T9</td>
        <td>P07</td>
        <td><code>docs/evidence/g2/P07.json</code></td>
        <td><span class="badge-ok">VERIFICADO</span></td>
      </tr>
      <tr>
        <td>OE2</td>
        <td>RNF-S2-03: Separación de tipos <code>tipo_doc</code></td>
        <td><code>packages/verification</code></td>
        <td>T11</td>
        <td>P16</td>
        <td><code>docs/evidence/g2/P16.json</code></td>
        <td><span class="badge-ok">VERIFICADO</span></td>
      </tr>
      <tr>
        <td>OE3</td>
        <td>RF-S2-04: Manifiesto de confianza y raíz</td>
        <td><code>tools/trust-cli</code></td>
        <td>T1, T3</td>
        <td>23 unitarias</td>
        <td><code>tools/trust-cli/test/</code></td>
        <td><span class="badge-ok">VERIFICADO</span></td>
      </tr>
      <tr>
        <td>OE3</td>
        <td>RF-S2-05: Adaptación territorial Bolivia</td>
        <td><code>packages/shared</code></td>
        <td>D-4</td>
        <td>Esquemas Zod</td>
        <td><code>packages/shared/src/</code></td>
        <td><span class="badge-ok">VERIFICADO</span></td>
      </tr>
      <tr>
        <td>OE4</td>
        <td>RNF-S2-05: Control anti-IDOR en cancelación</td>
        <td><code>AlertasService</code></td>
        <td>T5</td>
        <td>P02c</td>
        <td><code>docs/evidence/g2/P02c.json</code></td>
        <td><span class="badge-ok">VERIFICADO</span></td>
      </tr>
      <tr>
        <td>OE4</td>
        <td>RF-S2-06: Cuota de publicación activa</td>
        <td><code>AlertasService</code></td>
        <td>T8</td>
        <td>S2-26</td>
        <td>e2e <code>s2-26</code></td>
        <td><span class="badge-ok">VERIFICADO</span></td>
      </tr>
      <tr>
        <td>OE5</td>
        <td>RNF-S2-06: Auditoría append-only</td>
        <td><code>AuditService</code></td>
        <td>T9</td>
        <td>P07, P02c</td>
        <td><code>AuditLog</code> en Postgres</td>
        <td><span class="badge-ok">VERIFICADO</span></td>
      </tr>
    </tbody>
  </table>

  <!-- ANEXO B -->
  <div class="page-break"></div>
  <h1>Anexo B: Galería técnica de capturas de interfaz y evidencia</h1>
  <p>
    Registro visual de las evidencias obtenidas en el navegador Google Chrome mediante Playwright Core en el laboratorio de desarrollo:
  </p>

  <div class="figure-box">
    <img src="${images.E02}" alt="[E02] Redirección sin Sesión"/>
    <div class="figure-caption">Ficha E02: Redirección automática de ruta privada /panel hacia /login al no detectar cookie as_session válida.</div>
  </div>

  <div class="figure-box">
    <img src="${images.E03}" alt="[E03] Error Genérico en Login"/>
    <div class="figure-caption">Ficha E03: Manejo seguro de credenciales erróneas mediante mensaje genérico neutral anti-enumeración de usuarios.</div>
  </div>

  <div class="figure-box">
    <img src="${images.E05}" alt="[E05] Creación de Borrador"/>
    <div class="figure-caption">Ficha E05: Formulario de emisión de borradores meteorológicos con validación de campos institucionales.</div>
  </div>

  <div class="figure-box">
    <img src="${images.E07}" alt="[E07] Rechazo de Campo Alterado"/>
    <div class="figure-caption">Ficha E07: Detección visual en el navegador de alteración en el cuerpo del mensaje, invalidando la firma digital P-256.</div>
  </div>

  <div class="figure-box">
    <img src="${images.E09}" alt="[E09] Rechazo por Bit Volteado"/>
    <div class="figure-caption">Ficha E09: Rechazo matemático inmediato ante la inversión de un único bit en la cadena base64url de la firma.</div>
  </div>

  <div class="figure-box">
    <img src="${images.E11}" class="mobile-shot" alt="[E11] Vista Móvil del Panel"/>
    <div class="figure-caption">Ficha E11: Interfaz del panel de emisor adaptada a resoluciones de dispositivos móviles (360x740 px).</div>
  </div>

  <div class="figure-box">
    <img src="${images.E12}" alt="[E12] Cierre de Sesión Seguro"/>
    <div class="figure-caption">Ficha E12: Revocación de sesión segura con limpieza de cookies HttpOnly y redirección a la pantalla pública.</div>
  </div>

  <!-- ANEXO C -->
  <div class="page-break"></div>
  <h1>Anexo C: Diagramas de ingeniería en página completa</h1>

  <h2>C.1. Arquitectura Integral de AlertaSegura</h2>
  <div class="figure-box">
    <img src="${images.ARQUITECTURA_PNG}" alt="Arquitectura Integral AlertaSegura"/>
    <div class="figure-caption">Figura C.1: Diagrama de Arquitectura por Capas y Componentes de AlertaSegura.</div>
  </div>

  <h2>C.2. Topología de Despliegue Multicontenedor Docker (Perfil G2)</h2>
  <div class="svg-diagram-container">
    <svg width="680" height="230" viewBox="0 0 680 230" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="680" height="230" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
      <!-- Docker Host Box -->
      <rect x="20" y="20" width="640" height="190" rx="6" fill="#ffffff" stroke="#0ea5e9" stroke-width="1.5"/>
      <text x="35" y="40" font-family="sans-serif" font-size="10" font-weight="bold" fill="#0284c7">Docker Engine Host (Linux / WSL2)</text>
      
      <!-- Contenedor API -->
      <g transform="translate(40, 55)">
        <rect width="180" height="135" rx="5" fill="#f0fdf4" stroke="#16a34a" stroke-width="1.5"/>
        <text x="90" y="22" font-family="sans-serif" font-size="9" font-weight="bold" fill="#15803d" text-anchor="middle">alertasegura-api</text>
        <text x="10" y="44" font-family="sans-serif" font-size="7.5" fill="#1e293b">• User: 10002</text>
        <text x="10" y="60" font-family="sans-serif" font-size="7.5" fill="#1e293b">• group_add: ["10001"]</text>
        <text x="10" y="76" font-family="sans-serif" font-size="7.5" fill="#1e293b">• Puerto :3000</text>
        <text x="10" y="92" font-family="sans-serif" font-size="7.5" fill="#1e293b">• Rol SQL: alertasegura_app</text>
        <text x="10" y="112" font-family="sans-serif" font-size="7.5" font-weight="bold" fill="#dc2626">• SIN CLAVE PRIVADA</text>
      </g>

      <!-- Volumen Compartido Socket -->
      <g transform="translate(250, 75)">
        <rect width="160" height="90" rx="6" fill="#fffbeb" stroke="#d97706" stroke-width="1.5" stroke-dasharray="3 3"/>
        <text x="80" y="22" font-family="sans-serif" font-size="8.5" font-weight="bold" fill="#b45309" text-anchor="middle">Volumen /run/signer</text>
        <text x="10" y="46" font-family="sans-serif" font-size="7.5" fill="#1e293b">• Archivo: signer.sock</text>
        <text x="10" y="62" font-family="sans-serif" font-size="7.5" fill="#1e293b">• Permisos: 0660</text>
        <text x="10" y="78" font-family="sans-serif" font-size="7.5" fill="#1e293b">• Propietario: 10001:10001</text>
      </g>

      <!-- Contenedor Firmante -->
      <g transform="translate(440, 55)">
        <rect width="200" height="135" rx="5" fill="#f8fafc" stroke="#0f172a" stroke-width="1.5"/>
        <text x="100" y="22" font-family="sans-serif" font-size="9" font-weight="bold" fill="#0f172a" text-anchor="middle">alertasegura-signer</text>
        <text x="10" y="44" font-family="sans-serif" font-size="7.5" fill="#1e293b">• User: 10001 (exclusivo)</text>
        <text x="10" y="60" font-family="sans-serif" font-size="7.5" fill="#1e293b">• SIN PUERTOS TCP EXPUESTOS</text>
        <text x="10" y="76" font-family="sans-serif" font-size="7.5" fill="#1e293b">• Monta: /secrets/signer (ro)</text>
        <text x="10" y="92" font-family="sans-serif" font-size="7.5" fill="#1e293b">• Clave: private.pem (0400)</text>
        <text x="10" y="112" font-family="sans-serif" font-size="7.5" font-weight="bold" fill="#16a34a">• PROCESO AISLADO</text>
      </g>

      <!-- Flechas -->
      <line x1="220" y1="120" x2="250" y2="120" stroke="#16a34a" stroke-width="2"/>
      <line x1="410" y1="120" x2="440" y2="120" stroke="#0f172a" stroke-width="2"/>
    </svg>
    <div class="figure-caption">Figura C.2: Modelo de Aislamiento de Procesos en Docker Compose (GATE G2).</div>
  </div>

  <!-- ANEXO D -->
  <div class="page-break"></div>
  <h1>Anexo D: Fichas técnicas de escenarios GATE G2</h1>

  <h2>Ficha Técnica P02c: Prevención de Cancelación Cruzada (IDOR)</h2>
  <ul>
    <li><strong>Objetivo:</strong> Demostrar que un emisor autenticado legítimo no puede revocar ni cancelar las alertas emitidas por otro emisor institucional.</li>
    <li><strong>Procedimiento:</strong> Emisor A publica alerta (HTTP 201). Emisor B envía <code>POST /alerts/:id/cancel</code> adjuntando su propia cookie de sesión y token CSRF válido.</li>
    <li><strong>Resultado Esperado:</strong> Respuesta HTTP 403 Forbidden. Registro del intento en auditoría con <code>action = 'CANCEL_DENIED'</code>. Estado de la alerta inalterado en VIGENTE.</li>
    <li><strong>Resultado Observado:</strong> HTTP 403 FORBIDDEN. Evento <code>CANCEL_DENIED</code> persistido asociando el <code>actorId</code> del emisor B. Alerta verificada continúa en VIGENTE.</li>
    <li><strong>Dictamen:</strong> <span class="badge-ok">APROBADO (6/6 comprobaciones)</span>. Archivo: <code>docs/evidence/g2/P02c.json</code>.</li>
  </ul>

  <h2>Ficha Técnica P07: Inmutabilidad Forzada por el Motor SQL</h2>
  <ul>
    <li><strong>Objetivo:</strong> Demostrar que el rol de base de datos utilizado por la API carece de privilegios destructivos o de modificación sobre las tablas críticas.</li>
    <li><strong>Procedimiento:</strong> Ejecución de 15 sentencias SQL directas (<code>UPDATE</code>, <code>DELETE</code>, <code>TRUNCATE</code>) contra las tablas <code>AlertaPublicada</code>, <code>EventoAlerta</code>, <code>EstadoAlerta</code>, <code>AuditLog</code> y <code>ClavePublica</code> operando con el usuario <code>alertasegura_app</code>.</li>
    <li><strong>Resultado Esperado:</strong> Fallo inmediato de las 15 sentencias con error de PostgreSQL <code>42501 (permission denied for table)</code>. Respuestas 404 en endpoints mutables de la API. Hash inalterado.</li>
    <li><strong>Resultado Observado:</strong> 15 sentencias rechazadas con <code>permission denied</code>. Hash SHA-256 idéntico antes y después de los ataques. Endpoints PUT/PATCH/DELETE responden 404.</li>
    <li><strong>Dictamen:</strong> <span class="badge-ok">APROBADO (20/20 comprobaciones)</span>. Archivo: <code>docs/evidence/g2/P07.json</code>.</li>
  </ul>

  <h2>Ficha Técnica P15: Aislamiento del Material Privado del Firmante</h2>
  <ul>
    <li><strong>Objetivo:</strong> Comprobar que el usuario del proceso API no puede acceder físicamente a la clave privada de firma asimétrica en el sistema operativo host o de contenedores.</li>
    <li><strong>Procedimiento:</strong> Ejecución de lecturas directas del sistema de archivos desde el contenedor <code>api</code> (UID 10002) sobre la ruta de la clave privada montada con permisos Linux reales (<code>10001:10001, modo 0400</code>).</li>
    <li><strong>Resultado Esperado:</strong> Excepción <code>ENOENT</code> en montajes normales y <code>EACCES</code> ante presencia de archivo restringido. Éxito de lectura exclusivo por el usuario 10001 (firmante).</li>
    <li><strong>Resultado Observado:</strong> <code>api</code> recibe <code>ENOENT</code> y <code>EACCES</code>. Usuario 10001 reporta <code>LEIDA</code>. Socket Unix protegido con permisos 0660 y grupo 10001.</li>
    <li><strong>Dictamen:</strong> <span class="badge-ok">APROBADO (6/6 comprobaciones)</span>. Archivo: <code>docs/evidence/g2/P15.json</code>.</li>
  </ul>

  <!-- ANEXO E -->
  <div class="page-break"></div>
  <h1>Anexo E: Salidas de terminal y registros reales saneados</h1>

  <h2>E.1. Registro de Aceptación de Caja Negra del GATE G2</h2>
  <pre>API http://localhost:3000/api/v1 → health {"status":"ok","database":"up"}
Manifiesto v1 verificado con la raíz; clave activa llVcSpHkfKfuUn1u84xuiuas6VPUPn2dIrU9KTob75c
  ✔ [P02c] Preparación: emisor A publica una alerta — esperado: 201; observado: 201
  ✔ [P02c] Emisor B cancela la alerta de A — esperado: 403 FORBIDDEN; observado: 403 FORBIDDEN
  ✔ [P02c] ADMIN cancela (no tiene alerts:cancel) — esperado: 403 FORBIDDEN; observado: 403 FORBIDDEN
  ✔ [P02c] Anónimo cancela — esperado: 401 UNAUTHENTICATED; observado: 401 UNAUTHENTICATED
  ✔ [P02c] Auditoría registra CANCEL_DENIED del emisor B — esperado: presente; observado: presente (1)
  ✔ [P02c] La alerta sigue VIGENTE y sin eventos — esperado: VIGENTE, 0 eventos; observado: VIGENTE, 0 eventos
  ✔ [P03] Control: la alerta original verifica con la clave del manifiesto — esperado: válida; observado: válida
  ✔ [P03] mensaje alterado (hash recalculado) — esperado: SIGNATURE_INVALID; observado: SIGNATURE_INVALID
  ✔ [P03] expira_en adelantada 3 días — esperado: SIGNATURE_INVALID; observado: SIGNATURE_INVALID
  ✔ [P03] severidad NARANJA → ROJA — esperado: SIGNATURE_INVALID; observado: SIGNATURE_INVALID
  ✔ [P03] departamento cambiado — esperado: SIGNATURE_INVALID; observado: SIGNATURE_INVALID
  ✔ [P03] mensaje alterado conservando hash_payload — esperado: HASH_MISMATCH; observado: HASH_MISMATCH
  ✔ [P03] PostgreSQL guarda exactamente los bytes firmados (bytea) — esperado: bytes iguales; observado: bytes iguales
  ✔ [P06] El dueño cancela su alerta — esperado: 201; observado: 201
  ✔ [P06] El EVENTO verifica y su hash_alerta es el SHA-256 de los bytes — esperado: válido; observado: válido
  ✔ [P06] ESTADO firmado: CANCELADA, secuencia 1, frescura ≤ 600 s — esperado: CANCELADA; observado: CANCELADA
  ✔ [P06] Cancelar dos veces — esperado: 409 CONFLICT; observado: 409 CONFLICT
  ✔ [P06] Evento legítimo de OTRA alerta — esperado: CANCELACION_ALERTA_MISMATCH; observado: CANCELACION_ALERTA_MISMATCH
  ✔ [P06] Evento con clave ajena — esperado: KEY_ID_MISMATCH; observado: KEY_ID_MISMATCH
  ✔ [P16] EVENTO real presentado como ALERTA — esperado: TIPO_DOC_MISMATCH; observado: TIPO_DOC_MISMATCH
  ✔ [P16] ALERTA real presentada como EVENTO — esperado: TIPO_DOC_MISMATCH; observado: TIPO_DOC_MISMATCH
  ✔ [P16] Bytes de ALERTA con firma de EVENTO — esperado: SIGNATURE_INVALID; observado: SIGNATURE_INVALID
  ✔ [P07] UPDATE "AlertaPublicada" — observado: ERROR: permission denied for table AlertaPublicada
  ✔ [P07] DELETE FROM "AlertaPublicada" — observado: ERROR: permission denied for table AlertaPublicada
  ✔ [P07] TRUNCATE "AlertaPublicada" — observado: ERROR: permission denied for table AlertaPublicada
  ✔ [P07] La API no expone PUT / PATCH / DELETE /alerts/:id — esperado: 404; observado: 404
  ✔ [P15] A1. el contenedor api corre como usuario 10002 — PASS
  ✔ [P15] A2. contenedor api no monta secretos — PASS
  ✔ [P15] A3. fs.readFileSync('/run/secrets/signer-private-key.pem') → ENOENT — PASS
  ✔ [P15] B. clave montada (10001:10001, 0400) → EACCES desde api — PASS
  ✔ [P15] C. firmante (10001) lee la clave → LEIDA — PASS

Resumen G2: P02c (6/6) · P03 (8/8) · P06 (9/9) · P16 (6/6) · P07 (20/20) · P15 (6/6) — APROBADO</pre>

  <h2>E.2. Muestra real de registros de la tabla inmutable AuditLog</h2>
  <table>
    <thead>
      <tr>
        <th>Marca de Tiempo (UTC)</th>
        <th>Acción Auditada</th>
        <th>ID de Actor</th>
        <th>Resultado</th>
        <th>Detalle Técnico del Evento</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><code>2026-10-26T18:42:10Z</code></td>
        <td><code>ISSUER_PROVISIONED</code></td>
        <td><code>lab-script</code></td>
        <td><span class="badge-ok">SUCCESS</span></td>
        <td>Alta de emisor A (<code>emisor_la_paz@alertasegura.gob.bo</code>) vía CLI D-1</td>
      </tr>
      <tr>
        <td><code>2026-10-26T18:45:22Z</code></td>
        <td><code>ALERT_PUBLISHED</code></td>
        <td><code>emisor-a-uuid</code></td>
        <td><span class="badge-ok">SUCCESS</span></td>
        <td>Publicación atómica Alerta GRANIZADA LA_PAZ (Hash: <code>5a4539c2...</code>)</td>
      </tr>
      <tr>
        <td><code>2026-10-26T18:46:05Z</code></td>
        <td><code>CANCEL_DENIED</code></td>
        <td><code>emisor-b-uuid</code></td>
        <td><span class="badge-danger">DENIED</span></td>
        <td>Intento de cancelación cruzada IDOR sobre alerta ajena (P02c) → HTTP 403</td>
      </tr>
      <tr>
        <td><code>2026-10-26T18:48:15Z</code></td>
        <td><code>ALERT_CANCELLED</code></td>
        <td><code>emisor-a-uuid</code></td>
        <td><span class="badge-ok">SUCCESS</span></td>
        <td>Cancelación legítima por el titular con EventoAlerta firmado (P06)</td>
      </tr>
    </tbody>
  </table>
  `;
}
