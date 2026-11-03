import { esc } from './datos.mjs';

const chip = (estado) => `<span class="estado estado-${estado}">${esc(estado.replace('_', ' '))}</span>`;

/** Diagrama de la precedencia del verificador (plan-semana3 §3), dibujado en SVG. */
function svgPrecedencia() {
  const filas = [
    ['1 · Manifiesto: firma de la raíz anclada, versión ≥ vista, vigente', 'NO COMPROBABLE', '#ca8a04'],
    ['2 · Firma de la ALERTA, hash, key_id y tipo_doc', 'MANIPULADA', '#dc2626'],
    ['3 · Clave en el manifiesto, no revocada y emisor autorizado (B1)', 'NO CONFIABLE', '#ea580c'],
    ['4 · Eventos verificados (los falsos se rechazan y se muestran)', '— no decide —', '#64748b'],
    ['5 · Evento de cancelación válido o ESTADO firmado CANCELADA', 'CANCELADA', '#4338ca'],
    ['6 · ahora ≥ expira_en', 'VENCIDA', '#475569'],
    ['7 · ESTADO válido, coherente y fresco (≤ 10 min)', 'NO COMPROBABLE', '#ca8a04'],
  ];
  const h = 38, top = 10, w = 680;
  const filasSvg = filas.map(([texto, estado, color], i) => {
    const y = top + i * h;
    return `
      <rect x="10" y="${y}" width="420" height="28" rx="5" fill="#f1f5f9" stroke="#94a3b8"/>
      <text x="20" y="${y + 18}" font-size="10" fill="#0f172a">${esc(texto)}</text>
      <line x1="430" y1="${y + 14}" x2="510" y2="${y + 14}" stroke="${color}" stroke-width="1.6" marker-end="url(#f)"/>
      <text x="440" y="${y + 10}" font-size="8" fill="${color}">falla</text>
      <rect x="512" y="${y + 2}" width="160" height="24" rx="12" fill="#ffffff" stroke="${color}" stroke-width="1.4"/>
      <text x="592" y="${y + 18}" font-size="10" font-weight="700" fill="${color}" text-anchor="middle">${esc(estado)}</text>
      ${i < filas.length - 1 ? `<line x1="220" y1="${y + 28}" x2="220" y2="${y + h}" stroke="#16a34a" stroke-width="1.6" marker-end="url(#g)"/>` : ''}`;
  }).join('');
  const yFin = top + filas.length * h;
  return `<svg viewBox="0 0 ${w} ${yFin + 40}" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, Arial, sans-serif">
    <defs>
      <marker id="f" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#64748b"/></marker>
      <marker id="g" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#16a34a"/></marker>
    </defs>
    ${filasSvg}
    <line x1="220" y1="${yFin - 10}" x2="220" y2="${yFin + 4}" stroke="#16a34a" stroke-width="1.6" marker-end="url(#g)"/>
    <rect x="130" y="${yFin + 6}" width="180" height="26" rx="13" fill="#dcfce7" stroke="#16a34a" stroke-width="1.6"/>
    <text x="220" y="${yFin + 23}" font-size="11" font-weight="700" fill="#166534" text-anchor="middle">8 · VIGENTE (todo pasó)</text>
  </svg>`;
}

/** Gráfica de la ventana de replay de P06b con las muestras reales de la evidencia. */
function svgReplay(vr) {
  const W = 680, H = 170, x0 = 50, x1 = W - 20, y0 = 130, maxS = 660;
  const x = (s) => x0 + (s / maxS) * (x1 - x0);
  const barras = vr.muestras.map((m) => {
    const vig = m.estado === 'Vigente';
    return `<rect x="${x(m.transcurridoDesdeCancelacionS) - 6}" y="${vig ? 50 : 80}" width="12" height="${vig ? 80 : 50}" fill="${vig ? '#16a34a' : '#ca8a04'}" opacity="0.85"><title>${m.transcurridoDesdeCancelacionS} s: ${esc(m.estado)}</title></rect>`;
  }).join('');
  const ticks = [0, 120, 240, 360, 480, 600].map((s) => `<line x1="${x(s)}" y1="${y0}" x2="${x(s)}" y2="${y0 + 4}" stroke="#334155"/><text x="${x(s)}" y="${y0 + 16}" font-size="9" text-anchor="middle" fill="#334155">${s}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, Arial, sans-serif">
    <line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y0}" stroke="#334155"/>
    ${ticks}
    <text x="${(x0 + x1) / 2}" y="${y0 + 32}" font-size="9" text-anchor="middle" fill="#334155">segundos desde la cancelación (reloj controlado con page.clock, paso de ${vr.paso_del_reloj_s} s)</text>
    ${barras}
    <line x1="${x(vr.maximo_teorico_s)}" y1="20" x2="${x(vr.maximo_teorico_s)}" y2="${y0}" stroke="#dc2626" stroke-dasharray="4 3" stroke-width="1.4"/>
    <text x="${x(vr.maximo_teorico_s) - 4}" y="16" font-size="9" fill="#dc2626" text-anchor="end">máximo teórico ${vr.maximo_teorico_s} s (frescura del ESTADO)</text>
    <rect x="${x0}" y="22" width="10" height="10" fill="#16a34a"/><text x="${x0 + 14}" y="31" font-size="9" fill="#166534">se mostró VIGENTE (replay)</text>
    <rect x="${x0 + 150}" y="22" width="10" height="10" fill="#ca8a04"/><text x="${x0 + 164}" y="31" font-size="9" fill="#854d0e">NO COMPROBABLE</text>
  </svg>`;
}

export function renderCapitulos04_08(d, img) {
  const vr = d.proxy['estado-antiguo'].ventana_replay;
  const audit = d.auditoria.match(/(\d+) fila\(s\) encadenada\(s\), (\d+) anterior/);
  return `
  <h1 id="cap-04">04. Arquitectura y límites de confianza</h1>
  <div class="figure-box">
    <img src="${img.ARQUITECTURA}" alt="Arquitectura de AlertaSegura tras la semana 3"/>
    <div class="figure-caption">Figura 4.1 · Arquitectura tras la semana 3: la PWA verifica en el navegador; solo el firmante lee la clave privada; solo la API toca PostgreSQL. Fuente editable: <code>docs/diagramas/alertasegura-arquitectura.excalidraw</code>.</div>
  </div>
  <h2>4.1. Límites de confianza</h2>
  <table>
    <tr><th>Límite</th><th>Qué lo protege</th><th>Prueba</th></tr>
    <tr><td>Red ↔ PWA</td><td>Firmas sobre bytes JCS, raíz anclada en el bundle, versión mínima del manifiesto, ESTADO ≤ 10 min</td><td>P11, P06b</td></tr>
    <tr><td>Navegador ↔ caché</td><td>Service worker con lista blanca: nunca guarda <code>/api</code>; la API responde <code>no-store</code> sin ETag</td><td>P10</td></tr>
    <tr><td>API ↔ PostgreSQL</td><td>Rol <code>alertasegura_app</code> sin UPDATE/DELETE/TRUNCATE en lo publicado ni en la auditoría</td><td>P07 (regresión)</td></tr>
    <tr><td>BD ↔ evidencia de auditoría</td><td>Cadena HMAC con clave fuera de la BD y checkpoint fuera de la BD y del repositorio</td><td>P08, P08b</td></tr>
    <tr><td>API ↔ firmante</td><td>Proceso y usuario distintos, socket local; la API no puede leer la clave</td><td>P15 (regresión en Docker)</td></tr>
  </table>
  <h2>4.2. Decisiones de la semana (E-1 a E-6)</h2>
  <table>
    <tr><th>#</th><th>Decisión</th><th>Motivo</th></tr>
    <tr><td>E-1</td><td>Clave pública raíz anclada en <code>apps/web/src/trust/root.public.jwk.json</code></td><td>Si viniera de la API, un proxy podría sustituirla</td></tr>
    <tr><td>E-2</td><td>Precedencia fija de seis estados (capítulo 07)</td><td>Un dato favorable nunca oculta uno desfavorable</td></tr>
    <tr><td>E-3</td><td>Service worker escrito a mano, solo para el shell</td><td>T9 sin datos obsoletos y sin dependencias nuevas</td></tr>
    <tr><td>E-4</td><td><code>AUDIT_HMAC_KEY</code> solo en <code>.env</code>; checkpoints fuera; <code>pg_advisory_xact_lock</code></td><td>§09 T7 y §14: bloqueo de concurrencia en la auditoría</td></tr>
    <tr><td>E-5</td><td>Cadena desde una fila génesis; las filas anteriores se informan aparte</td><td>Más honesto que firmar filas que nadie protegía</td></tr>
    <tr><td>E-6</td><td>Proxy de manipulación propio en Node</td><td>P11 y P06b reproducibles sin herramientas externas</td></tr>
    <tr><td>B1</td><td>La fila 3 exige un <code>emisor_id</code> autorizado en el manifiesto</td><td>§07.2 y corrección B1 de la propuesta</td></tr>
  </table>

  <div class="page-break"></div>

  <h1 id="cap-05">05. Datos: auditoría con cadena HMAC</h1>
  <div class="figure-box">
    <img src="${img.ER}" alt="Modelo de datos"/>
    <div class="figure-caption">Figura 5.1 · Modelo de datos de las semanas 1 a 3 (8 tablas). En violeta, las tablas firmadas e inmutables; en rojo, la auditoría con la cadena HMAC.</div>
  </div>
  <h2>5.1. Campos nuevos de <code>AuditLog</code> (migración <code>20261101120000_audit_hmac_chain</code>)</h2>
  <table>
    <tr><th>Campo</th><th>Tipo</th><th>Regla</th></tr>
    <tr><td><code>seq</code></td><td>bigint UNIQUE</td><td>Posición en la cadena: máximo + 1 bajo <code>pg_advisory_xact_lock</code> (sin huecos aunque se revierta una transacción)</td></tr>
    <tr><td><code>prevMac</code></td><td>text (hex de 64)</td><td>MAC de la fila anterior; la génesis usa 64 ceros</td></tr>
    <tr><td><code>mac</code></td><td>text (hex de 64)</td><td><code>HMAC-SHA256(AUDIT_HMAC_KEY, prevMac ‖ JCS(fila))</code></td></tr>
  </table>
  <p>
    El <code>CHECK</code> obliga a que una fila esté encadenada (los dos campos en hex) o no lo esté (los dos nulos). La fila
    <code>AUDIT_CHAIN_GENESIS</code> ancla el inicio. En la base principal, el verificador encontró
    <strong>${audit ? audit[1] : '?'} filas encadenadas</strong> y <strong>${audit ? audit[2] : '?'} filas anteriores a la génesis</strong>
    (sin cadena por la decisión E-5), con 1 checkpoint verificado: <strong>cadena íntegra</strong> (anexo E).
  </p>

  <h1 id="cap-06">06. Modelo estático: verificador, PWA y herramientas</h1>
  <table>
    <tr><th>Módulo</th><th>Elemento</th><th>Responsabilidad</th></tr>
    <tr><td><code>packages/verification</code></td><td><code>verifyAlerta(input) → ResultadoAlerta</code></td><td>Función pura: recibe los sobres, el manifiesto, la raíz, <code>ahora</code> y la versión mínima. Nunca lanza errores y nunca devuelve VIGENTE con entradas rotas</td></tr>
    <tr><td></td><td><code>verifyManifest</code>, <code>verifyDocument</code>, <code>verifyCancelacion</code></td><td>Firma de la raíz, <code>tipo_doc</code>, <code>key_id</code>, <code>hash_alerta</code> y emisor; H-1: rechazo de <code>issued_at</code> futuro</td></tr>
    <tr><td><code>packages/shared</code></td><td><code>ESTADOS_VERIFICACION</code>, <code>COMPROBACIONES</code>, <code>ResultadoVerificacion</code></td><td>Contrato común del verificador y de la interfaz</td></tr>
    <tr><td><code>apps/web/src/features/alertas</code></td><td><code>AlertasPage</code>, <code>AlertaDetallePage</code>, <code>EstadoBadge</code>, <code>useCarga</code>, <code>verificar.ts</code></td><td>Listado, detalle, insignias, recarga cada 30 s y vuelta a la última copia guardada</td></tr>
    <tr><td><code>apps/web/public/sw.js</code></td><td>Service worker</td><td>Precache del shell con lista blanca; <code>/api</code> siempre a la red</td></tr>
    <tr><td><code>packages/database</code></td><td><code>appendToChain</code>, <code>audit:checkpoint</code>, <code>audit:verify</code></td><td>Cadena HMAC, checkpoint externo y verificador con códigos de salida 0/1/2</td></tr>
    <tr><td><code>tools/trust-cli</code></td><td><code>export-root-public</code>, <code>renew</code></td><td>Anclar la raíz en la PWA y renovar el manifiesto de demostración</td></tr>
    <tr><td><code>tests/security</code></td><td><code>tamper-proxy.mjs</code>, <code>g3-browser.mjs</code>, <code>g3-proxy.mjs</code></td><td>Ataque por proxy (6 modos) y aceptación en Chrome real</td></tr>
  </table>

  <div class="page-break"></div>

  <h1 id="cap-07">07. Modelos dinámicos: precedencia, verificación y offline</h1>
  <h2>7.1. Precedencia del verificador</h2>
  <div class="grafica">${svgPrecedencia()}</div>
  <p class="fuente">Figura 7.1 · La primera comprobación que falla decide el estado. Fuente: <code>docs/plan-semana3.md §3</code> e implementación en <code>packages/verification/src/verify-alerta.ts</code>.</p>
  <h2>7.2. Consulta sin conexión</h2>
  <ol>
    <li>Con red, el service worker guarda solo <code>index.html</code>, JS, CSS e iconos. La PWA guarda en <code>localStorage</code> los sobres firmados (<code>as_last_alerts</code>) y la versión máxima del manifiesto verificado.</li>
    <li>Sin red, el service worker sirve el shell; la PWA lee la última copia y la vuelve a verificar con la hora real.</li>
    <li>Si el ESTADO guardado sigue fresco, sale VIGENTE con el aviso de que es una copia guardada; si caducó, sale ${chip('NO_COMPROBABLE')}.</li>
  </ol>
  <h2>7.3. Inserción encadenada en la auditoría</h2>
  <p>
    <code>BEGIN</code> → <code>pg_advisory_xact_lock</code> → leer el último <code>mac</code> → calcular el MAC de la fila nueva → <code>INSERT</code>
    → <code>COMMIT</code>. El rol de la app solo tiene <code>SELECT, INSERT</code> (más <code>USAGE</code> de la secuencia), y los
    triggers bloquean UPDATE, DELETE y TRUNCATE incluso al propietario.
  </p>

  <h1 id="cap-08">08. Seguridad: amenazas T1–T11 y riesgos residuales</h1>
  <table>
    <tr><th>Amenaza</th><th>Riesgo</th><th>Estado tras S3</th><th>Prueba que lo sostiene</th></tr>
    <tr><td>T1 Publicación anónima / sin rol</td><td>ALTO</td><td><span class="badge-ok">Mitigado</span></td><td>P01, P02a, P02b (regresión)</td></tr>
    <tr><td>T2 Modificación API/BD</td><td>ALTO</td><td><span class="badge-ok">Mitigado</span></td><td>P03, P07, <strong>P11</strong></td></tr>
    <tr><td>T3 Firma con clave robada</td><td>ALTO</td><td><span class="badge-partial">Parcial</span></td><td><strong>P04</strong>; falta P14 (S4)</td></tr>
    <tr><td>T4 Alerta caducada</td><td>MEDIO</td><td><span class="badge-ok">Mitigado</span></td><td><strong>P05</strong></td></tr>
    <tr><td>T5 Cancelación falsa</td><td>ALTO</td><td><span class="badge-ok">Mitigado</span></td><td>P06 (backend y <strong>PWA</strong>)</td></tr>
    <tr><td>T6 Escritura en publicado</td><td>ALTO</td><td><span class="badge-ok">Mitigado</span></td><td>P07</td></tr>
    <tr><td>T7 Auditoría modificada</td><td>MEDIO</td><td><span class="badge-ok">Mitigado</span></td><td><strong>P08, P08b</strong></td></tr>
    <tr><td>T8 Fuerza bruta / abuso</td><td>MEDIO</td><td><span class="badge-ok">Mitigado</span></td><td>P09</td></tr>
    <tr><td>T9 Datos obsoletos en la PWA</td><td>MEDIO</td><td><span class="badge-ok">Mitigado</span></td><td><strong>P10</strong></td></tr>
    <tr><td>T10 Emisor afecta alerta ajena</td><td>ALTO</td><td><span class="badge-ok">Mitigado</span></td><td>P02c</td></tr>
    <tr><td>T11 Supresión de cancelación</td><td>ALTO</td><td><span class="badge-ok">Mitigado</span> con riesgo medido</td><td><strong>P06b</strong></td></tr>
  </table>
  <h2>8.1. Ventana de replay medida en P06b (T11)</h2>
  <div class="grafica">${svgReplay(vr)}</div>
  <p class="fuente">Figura 8.1 · Cada barra es una lectura real de la PWA a través del proxy en modo <code>estado-antiguo</code>, con los eventos borrados.
    La alerta, ya cancelada, se mostró VIGENTE hasta los <strong>${vr.vigente_tras_cancelar_hasta_s} s</strong> y la primera lectura NO COMPROBABLE llegó a los
    <strong>${vr.primera_lectura_no_comprobable_a_los_s} s</strong>. Fuente: <code>docs/evidence/g3/proxy/resultado-estado-antiguo.json</code>.</p>
  <div class="callout-warning">
    <strong>Riesgo residual aceptado (§07.3 y §13):</strong> un atacante que controle la red y borre los eventos puede sostener una
    alerta cancelada como VIGENTE durante, como máximo, la frescura del ESTADO (10 min). El diseño limita la ventana; no la elimina.
    Sin checkpoint, un truncamiento del final de la auditoría tampoco se detecta: por eso <code>audit:checkpoint</code> debe ejecutarse periódicamente.
  </div>
  `;
}
