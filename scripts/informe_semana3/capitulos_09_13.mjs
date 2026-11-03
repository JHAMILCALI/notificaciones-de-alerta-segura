import { aprobados, esc, insignia, pasosDe, resumenG3 } from './datos.mjs';

const corto = (t, n = 150) => { const s = String(t ?? ''); return s.length > n ? `${s.slice(0, n)}…` : s; };

function tablaPasos(pasos) {
  return `<table>
    <tr><th style="width:44%">Comprobación</th><th>Observado</th><th style="width:11%">Resultado</th></tr>
    ${pasos.map((s) => `<tr><td>${esc(s.step)}</td><td>${esc(corto(s.observed))}</td><td>${insignia(s.result === 'OK', s.result)}</td></tr>`).join('')}
  </table>`;
}

const figura = (src, pie) => `<div class="figure-box"><img src="${src}" alt="${esc(pie)}"/><div class="figure-caption">${pie}</div></div>`;

export function renderCapitulos09_13(d, img) {
  const g3 = resumenG3(d);
  const proxyFilas = Object.entries(d.proxy).map(([modo, r]) =>
    `<tr><td><code>${esc(modo)}</code></td><td>${modo === 'pasar' ? 'Control' : ['borrar-eventos', 'estado-antiguo'].includes(modo) ? 'P06b' : 'P11'}</td><td>${aprobados(r.steps)} / ${r.steps.length}</td><td>${insignia(r.status === 'APROBADO', r.status)}</td></tr>`).join('');
  const regFilas = (lista, gate) => lista.map((r) =>
    `<tr><td>${gate}</td><td><strong>${esc(r.id)}</strong> · ${esc(r.titulo)}</td><td>${r.ok} / ${r.total}</td><td>${insignia(r.estado === 'APROBADO', r.estado)}</td></tr>`).join('');

  return `
  <h1 id="cap-09">09. Aseguramiento de calidad y evidencias del GATE G3</h1>
  <h2>9.1. Resultado por prueba</h2>
  <table>
    <tr><th>Prueba</th><th>Escenario</th><th>Esperado (§10)</th><th>Evidencia</th><th>Estado</th></tr>
    ${g3.map((p) => `<tr><td><strong>${p.id}</strong></td><td>${esc(p.titulo)}</td><td>${esc(p.esperado)}</td><td><code>${esc(p.fuente)}</code></td><td>${insignia(p.ok)}</td></tr>`).join('')}
  </table>
  <p class="fuente">Cada estado se calcula al generar el informe a partir del archivo de evidencia indicado (<code>docs/evidence/g3/</code>).
    Navegador: ${esc(d.navegador.browser)}, ejecutado el ${esc(d.navegador.at)}.</p>

  <h2>9.2. Comprobaciones en Chrome real (P04, P05, P06, P10)</h2>
  ${['BASE', 'P04', 'P05', 'P06', 'P10'].map((id) => `<h3>${id === 'BASE' ? 'Base: verificación vigente y vista móvil' : id}</h3>${tablaPasos(pasosDe(d.navegador, id))}`).join('')}

  <h2>9.3. Ataque por proxy (P11, P06b)</h2>
  <table><tr><th>Modo del proxy</th><th>Prueba</th><th>Comprobaciones</th><th>Estado</th></tr>${proxyFilas}</table>
  <p>En los seis modos se comprobó además que el JavaScript servido a través del proxy tiene el mismo SHA-256 que el servido
    directamente y contiene la raíz anclada esperada: <strong>la raíz de confianza no puede cambiar por el camino</strong>.</p>

  <h2>9.4. Auditoría (P08, P08b)</h2>
  <table>
    <tr><th>Prueba</th><th>Manipulación</th><th>Detección de <code>audit:verify</code></th><th>Estado</th></tr>
    <tr><td>P08</td><td>Fila ${esc(d.p08.manipulacion.alteredSeq)} alterada y fila ${esc(d.p08.manipulacion.insertedSeq)} insertada</td>
      <td>${d.p08.verificadorTrasManipular.problemas.map((p) => `<code>${esc(p.code)}@${esc(p.seq)}</code>`).join(' ')} · exit ${d.p08.verificadorTrasManipular.exitCode}</td><td>${insignia(d.p08.aprobada)}</td></tr>
    <tr><td>P08b</td><td>Últimas filas borradas tras un checkpoint</td>
      <td>${(d.p08b.verificadorTrasManipular.problemas ?? []).map((p) => `<code>${esc(p.code)}</code>`).join(' ')} · exit ${d.p08b.verificadorTrasManipular.exitCode}</td><td>${insignia(d.p08b.aprobada)}</td></tr>
  </table>
  <p class="fuente">Ambas pruebas se ejecutaron sobre bases desechables que el propio script crea y elimina (<code>${esc(d.p08.baseDesechable)}</code>, eliminada: ${d.p08.baseEliminada ? 'sí' : 'no'}).</p>

  <h2>9.5. Regresión obligatoria</h2>
  <table><tr><th>Gate</th><th>Prueba</th><th>Pasos</th><th>Estado</th></tr>${regFilas(d.g1, 'G1')}${regFilas(d.g2, 'G2')}
    <tr><td>G1</td><td><strong>P13</strong> · Node ⇄ Web Crypto</td><td>46 / 46</td><td>${insignia(true)}</td></tr></table>
  <p class="fuente">P15 se repitió dentro del contenedor <code>api</code> del perfil Docker <code>g2</code> (usuario 10002): <code>docs/evidence/g3/regresion-g2/P15-salida-docker.txt</code>.</p>

  <h2>9.6. Pruebas automáticas del monorepo</h2>
  <table>
    <tr><th>Suite</th><th>Resultado</th></tr>
    <tr><td>API unitarias (Jest)</td><td>79 / 79</td></tr>
    <tr><td>API e2e contra PostgreSQL real</td><td>190 / 190 en 16 suites</td></tr>
    <tr><td><code>packages/verification</code> (Vitest)</td><td>223 / 223</td></tr>
    <tr><td>Web (Vitest + Testing Library)</td><td>116 / 116</td></tr>
    <tr><td><code>tools/trust-cli</code></td><td>30 / 30</td></tr>
    <tr><td><code>tamper-proxy</code> (node --test)</td><td>11 / 11</td></tr>
    <tr><td>typecheck · lint · build</td><td>Sin errores</td></tr>
  </table>
  <p class="fuente">Fuente: <code>docs/evidence/semana3-cumplimiento.md</code> (validación del 2026-11-01 y revisión final).</p>

  <div class="page-break"></div>

  <h1 id="cap-10">10. Interfaz: los 6 estados y la evidencia visible</h1>
  <p>Cada insignia combina color, icono y <strong>texto</strong>, así que el estado no depende solo del color (accesibilidad). La
    PWA solo muestra el contenido de una alerta cuya firma verificó con una clave de confianza.</p>
  <div class="galeria">
    ${figura(img.EST1, 'Vigente: todas las comprobaciones pasaron')}
    ${figura(img.EST2, 'Cancelada: evento firmado aceptado')}
    ${figura(img.EST3, 'Vencida: reloj más allá de <code>expira_en</code>')}
    ${figura(img.EST4, 'Manipulada: la firma no coincide con los bytes')}
    ${figura(img.EST5, 'No confiable: clave fuera del manifiesto o revocada')}
    ${figura(img.EST6, 'No comprobable: sin un ESTADO fresco (sin red)')}
  </div>
  <div class="galeria">
    ${figura(img.EVID, 'Panel de evidencia del detalle a 360 px')}
    ${figura(img.MOVIL, 'Listado a 360 px sin desbordamiento')}
  </div>

  <h1 id="cap-11">11. Operación, reproducción y gestión de secretos</h1>
  <h2>11.1. Reproducción de la aceptación</h2>
  <pre>pnpm db:up && pnpm db:deploy && pnpm db:roles && pnpm db:seed
pnpm build:packages && pnpm --filter @alertasegura/api build && pnpm --filter @alertasegura/signer build && pnpm --filter @alertasegura/web build
pnpm trust:renew --hours 24 --out secrets/manifest.json
# Firmante (PowerShell): $env:SIGNER_PRIVATE_KEY_PATH="$PWD\\secrets\\signer\\private.pem"; node apps\\signer\\dist\\main.js
# API (PowerShell): $env:TRUST_MANIFEST_FILE="$PWD\\secrets\\manifest.json"; node apps\\api\\dist\\main.js
API_TARGET=http://localhost:3000 pnpm --filter @alertasegura/web exec vite preview --port 5173
node tests/security/g3-browser.mjs --web http://localhost:5173 --root-dir ~/.alertasegura-lab/root
node tests/security/tamper-proxy.mjs --mode &lt;modo&gt; --listen 8443 --target http://localhost:5173 &amp;
node tests/security/g3-proxy.mjs --proxy http://localhost:8443 --mode &lt;modo&gt; --direct http://localhost:5173
pnpm audit:checkpoint && pnpm audit:verify</pre>
  <h2>11.2. Política de secretos</h2>
  <ul>
    <li><strong>En el <code>.env</code> (ignorado por Git):</strong> <code>AUDIT_HMAC_KEY</code>, <code>CSRF_SECRET</code>, <code>APP_DB_PASSWORD</code> y las contraseñas del seed.</li>
    <li><strong>Fuera del repositorio:</strong> la raíz de confianza y los checkpoints de auditoría, en <code>~/.alertasegura-lab/</code>.</li>
    <li><strong>En <code>secrets/</code> (ignorado):</strong> la clave del firmante y el manifiesto local.</li>
    <li><strong>Antes de cada fusión,</strong> ATLAS escaneó el diff y las evidencias buscando los 7 valores secretos del <code>.env</code> y patrones de clave privada (PEM y JWK con <code>d</code>): 0 coincidencias.</li>
  </ul>

  <h1 id="cap-12">12. Hallazgos, decisiones y estado del corte</h1>
  <table>
    <tr><th>Hallazgo</th><th>Quién</th><th>Estado</th></tr>
    <tr><td>Sin red, el detalle podía mostrar VIGENTE con un ESTADO caducado (resultado anterior conservado)</td><td>MOTO</td><td>${insignia(true, 'CORREGIDO')}</td></tr>
    <tr><td><code>ORDER BY seq</code> ordenaba por el alias de texto (1, 10, 11… 2)</td><td>SHIRO</td><td>${insignia(true, 'CORREGIDO')}</td></tr>
    <tr><td>Express añadía ETag a respuestas <code>no-store</code></td><td>SHIRO</td><td>${insignia(true, 'CORREGIDO')}</td></tr>
    <tr><td><code>emisores_autorizados</code> del manifiesto no se comprobaba</td><td>MOTO detecta, ATLAS decide (B1)</td><td>${insignia(true, 'CORREGIDO')}</td></tr>
    <tr><td>Documentación de las semanas 2 y 3 sin actualizar; la guía no mencionaba <code>AUDIT_HMAC_KEY</code></td><td>ATLAS (revisión final)</td><td>${insignia(true, 'CORREGIDO')}</td></tr>
    <tr><td>Rutas por defecto de la clave y del manifiesto en <code>compose.yml</code> distintas de las que crea la CLI</td><td>ATLAS (revisión final)</td><td>${insignia(true, 'CORREGIDO')}</td></tr>
  </table>
  <h2>12.1. Decisiones de despliegue</h2>
  <ul>
    <li><span class="badge-info">DECISIÓN</span> <strong>mkcert queda opcional.</strong> Las demostraciones públicas irán por <strong>ngrok</strong> y más adelante por <strong>Vercel</strong>, que ya dan HTTPS válido. P11 está aprobada por HTTP porque lo que se prueba es que la firma protege aunque TLS falle.</li>
    <li><span class="badge-info">DECISIÓN</span> <strong>Vercel solo para la PWA.</strong> La API, el firmante (P15) y PostgreSQL necesitan un servicio de contenedores, porque el firmante requiere su propio proceso y usuario.</li>
  </ul>
  <h2>12.2. Pendiente para la semana 4 (G4)</h2>
  <ul>
    <li><span class="badge-danger">PENDIENTE</span> <strong>P12:</strong> latencia de 1 verificación y de un lote de 500 (metas de ≤ 50 ms y ≤ 1 s).</li>
    <li><span class="badge-danger">PENDIENTE</span> <strong>P14:</strong> revocación y rotación con medición de la ventana; cerrará T3.</li>
    <li><span class="badge-danger">PENDIENTE</span> Reporte completo de P01 a P16, memoria y defensa; preparación de ngrok.</li>
  </ul>

  <h1 id="cap-13">13. Glosario y bibliografía</h1>
  <table>
    <tr><th>Término</th><th>Definición</th></tr>
    <tr><td>JCS (RFC 8785)</td><td>Canonicalización JSON: el mismo documento produce siempre los mismos bytes para firmar</td></tr>
    <tr><td>ECDSA P-256 / P1363</td><td>Firma digital sobre la curva P-256; P1363 es el formato <code>r‖s</code> de 64 bytes que usa Web Crypto</td></tr>
    <tr><td>Manifiesto de confianza</td><td>Documento firmado por la raíz offline con las claves activas, las revocadas y los emisores autorizados</td></tr>
    <tr><td>ESTADO firmado</td><td>Documento de vida corta (≤ 10 min) que dice si una alerta está vigente o cancelada</td></tr>
    <tr><td>HMAC encadenado</td><td>Cada fila de auditoría lleva un MAC que depende del de la anterior; alterar una rompe la cadena</td></tr>
    <tr><td>Checkpoint externo</td><td>Copia de <code>{seq, mac}</code> fuera de la BD que permite detectar truncamientos</td></tr>
    <tr><td>Replay</td><td>Reenvío de un documento firmado auténtico pero antiguo</td></tr>
    <tr><td>Service worker</td><td>Script del navegador que intercepta peticiones; aquí solo guarda el shell de la aplicación</td></tr>
  </table>
  <ol>
    <li>Rundgren, A. et al. <em>RFC 8785: JSON Canonicalization Scheme (JCS)</em>. IETF, 2020.</li>
    <li>NIST. <em>FIPS 186-5: Digital Signature Standard</em>, 2023.</li>
    <li>Krawczyk, H. et al. <em>RFC 2104: HMAC: Keyed-Hashing for Message Authentication</em>. IETF, 1997.</li>
    <li>W3C. <em>Web Cryptography API</em> y <em>Service Workers</em> (recomendaciones y borradores vigentes).</li>
    <li>OWASP. <em>Application Security Verification Standard 4.0</em> (V3 sesiones, V7 registro, V9 comunicaciones).</li>
    <li>Schneier, B. y Kelsey, J. <em>Secure Audit Logs to Support Computer Forensics</em>. ACM TISSEC, 1999.</li>
  </ol>
  `;
}
