// Cotización económica para el cliente (paquete esencial, 1 persona). Uso: node scripts/informe_costos/generate_cotizacion.mjs
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

import { SLOC, bs, css, ent, hl, kpi, n1, tabla } from './lib.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = join(root, 'docs', 'costos');
mkdirSync(outDir, { recursive: true });

// ---------- Supuestos (editar aquí) ----------
const PM = 7000 * 1.25;                 // Bs por persona-mes cargado (salario 7 000 + 25 %)
const TC = 6.96;
const CONT = 0.10;                      // imprevistos
const REF_COCOMO = 471404;              // COCOMO 81 intermedio, equipo tradicional (informe de costos)
const VALIDEZ_DIAS = 15;

// Paquete esencial: 1 persona, 4 semanas, sin semana de cierre extendida
const items = [
  ['Desarrollo de los módulos M1–M5', 'Autenticación y roles, borradores y alertas, firma digital aislada, jerarquía de confianza, verificador ciudadano y auditoría encadenada', 0.70 * PM],
  ['Pruebas de seguridad P01–P16 con evidencia', 'Pruebas automáticas y reproducibles, con resultados guardados en el repositorio', 0.20 * PM],
  ['Documentación técnica', 'Guía de instalación y operación, modelo de amenazas y API', 0.10 * PM],
  ['Soporte posterior (3 meses)', 'Corrección de errores y atención de consultas tras la entrega', 0.15 * PM],
  ['Despliegue y hosting (3 meses)', 'Servidor, base de datos, dominio y certificado TLS', (25 * 3 + 15) * TC],
  ['Herramientas y equipo de trabajo', 'Herramientas de desarrollo asistido, equipo y conectividad', 100 * 2 * TC + 800],
];
const subtotal = items.reduce((s, i) => s + i[2], 0);
const total = Math.ceil((subtotal * (1 + CONT)) / 100) * 100;     // precio redondeado al siguiente Bs 100
const imprevistos = total - subtotal;

const pagos = [['Anticipo al firmar la aceptación', 0.4], ['Al aprobar el hito G2 (fin de la semana 2)', 0.3], ['Contra entrega final y aprobación del G4', 0.3]];
const opcionales = [
  ['Video demostrativo y defensa técnica', 'Video del sistema funcionando y presentación de defensa', Math.round((0.2 * PM) / 50) * 50],
  ['Soporte adicional, 3 meses más', 'Extiende la corrección de errores y consultas', Math.round((0.15 * PM) / 50) * 50],
  ['Hosting adicional, por mes', 'Después de los 3 meses incluidos', Math.round((25 * TC) / 10) * 10],
  ['Auditoría externa de seguridad (tercero)', 'Pentest puntual; el costo lo define el tercero', '6 000 – 8 000'],
];

const hoy = '24 de noviembre de 2026', vence = '9 de diciembre de 2026';
const logo = `data:image/png;base64,${readFileSync(join(root, 'apps/web/public/logo-alertasegura.png')).toString('base64')}`;

const extra = `
.cab { display: flex; align-items: center; gap: 16px; background: linear-gradient(120deg, #0f172a, #0c4a6e 70%, #0284c7); color: #fff; border-radius: 8px; padding: 14px 18px; }
.cab img { width: 22mm; background: #fff; border-radius: 8px; padding: 3px; }
.cab h1 { color: #fff; border: 0; margin: 0; font-size: 22pt; line-height: 1.1; }
.cab .s { color: #bae6fd; font-size: 10pt; margin-top: 3px; }
.datos { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 18px; margin: 14px 0; }
.dato { border-bottom: 1px solid #cbd5e1; padding: 2px 0 3px; min-height: 26px; }
.dato span { display: block; font-size: 7.4pt; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: .4px; }
.firmas { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; margin-top: 34px; break-inside: avoid; }
.firma { border-top: 1.5px solid #0f172a; padding-top: 4px; font-size: 8.4pt; }
.precio { text-align: center; background: #f0f9ff; border: 2px solid #0284c7; border-radius: 10px; padding: 12px; margin: 12px 0; break-inside: avoid; }
.precio .p { font-size: 28pt; font-weight: 800; color: #0c4a6e; line-height: 1.1; }
.precio .l { font-size: 9pt; color: #334155; }
`;

const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Cotización — AlertaSegura</title><style>${css}${extra}</style></head><body>

<div class="cab"><img src="${logo}" alt="AlertaSegura"/><div><h1>Cotización de servicios</h1><div class="s">AlertaSegura — verificación criptográfica de alertas climáticas</div></div></div>

<div class="datos">
  <div class="dato"><span>Cliente</span>&nbsp;</div>
  <div class="dato"><span>Fecha de emisión</span>${hoy}</div>
  <div class="dato"><span>Contacto del cliente</span>&nbsp;</div>
  <div class="dato"><span>Válida hasta</span>${vence} (${VALIDEZ_DIAS} días)</div>
  <div class="dato"><span>Prestador</span>Jhamil Calixto Mamani Quea — Seguridad de la Información</div>
  <div class="dato"><span>Plazo de ejecución</span>4 semanas desde el anticipo</div>
</div>

<div class="precio"><div class="l">PRECIO TOTAL DEL PAQUETE ESENCIAL</div><div class="p">${bs(total)}</div><div class="l">≈ USD ${ent(total / TC)} · pago en 3 hitos · todo incluido</div></div>

<h1>1. Qué se entrega</h1>
<p>Un prototipo funcional y verificable de <b>publicación, firma y verificación local de alertas climáticas</b> para Bolivia. Las alertas se firman con ECDSA P-256 en un servicio aislado y el ciudadano las verifica en su propio navegador, sin confiar en la red ni en el servidor.</p>
<ul>
<li><b>Aplicación web instalable (PWA)</b> con verificación en el navegador, funcionamiento sin conexión y los seis estados de una alerta (vigente, cancelada, vencida, manipulada, no confiable y no comprobable).</li>
<li><b>Servidor y base de datos</b> con roles (emisor, administrador, auditor), sesiones protegidas y registro de auditoría con detección de alteraciones.</li>
<li><b>Servicio de firma aislado</b> y herramienta para renovar y revocar claves sin reinstalar la aplicación.</li>
<li><b>16 pruebas de seguridad</b> automáticas con sus evidencias, y documentación para instalar y operar el sistema.</li>
</ul>

<h1>2. Detalle del precio</h1>
${tabla(['Concepto', 'Incluye', { t: 'Bs', r: 1 }], [
  ...items.map((i) => [`<b>${i[0]}</b>`, i[1], ent(i[2])]),
  ['Reserva para imprevistos (≈ 10 %)', 'Absorbe retrabajo y ajustes menores sin costo adicional para el cliente', ent(imprevistos)],
  ['<b>TOTAL</b>', `≈ USD ${ent(total / TC)} al tipo de cambio oficial (Bs ${TC.toFixed(2).replace('.', ',')})`, `<b>${ent(total)}</b>`, hl],
])}
<div class="callout ok"><b>¿Por qué este precio?</b> Una estimación de la industria (modelo COCOMO, sobre ≈ ${n1(SLOC / 1000)} mil líneas de código) calcula ≈ ${bs(REF_COCOMO)} para un equipo tradicional de 5 personas durante 10 meses. Esta cotización equivale al <b>${n1((total / REF_COCOMO) * 100)} %</b> de ese valor porque la ejecuta una sola persona con desarrollo asistido por herramientas de IA y con componentes de código abierto ya probados.</div>

<h1 class="pb">3. Forma de pago</h1>
${tabla(['Hito de pago', { t: '%', r: 1 }, { t: 'Monto (Bs)', r: 1 }], [
  ...pagos.map(([n, p]) => [n, `${p * 100} %`, ent(total * p)]),
  ['<b>Total</b>', '<b>100 %</b>', `<b>${ent(total)}</b>`, hl],
])}
<p>Los pagos son por transferencia o depósito. La entrega de cada hito queda condicionada al pago correspondiente; el código fuente completo se entrega con el pago final.</p>

<h1>4. Cronograma de entregables</h1>
${tabla(['Semana · Hito', 'Se entrega', 'Cómo se aprueba'], [
  ['Semana 1 · G1', 'Modelo de amenazas, base de datos, autenticación y roles', 'Pruebas de acceso aprobadas'],
  ['Semana 2 · G2', 'Alertas, borradores, firma aislada y registro inmutable', 'Demostración y pago del segundo hito'],
  ['Semana 3 · G3', 'Jerarquía de confianza, revocación y verificación en la app', 'Demostración con alertas reales y falsificadas'],
  ['Semana 4 · G4', 'Auditoría encadenada, 16 pruebas P01–P16 y documentación', 'Informe de evidencias y aprobación final'],
])}

<h1>5. Servicios opcionales (no incluidos en el precio)</h1>
${tabla(['Servicio', 'Descripción', { t: 'Precio (Bs)', r: 1 }], opcionales.map((o) => [`<b>${o[0]}</b>`, o[1], typeof o[2] === 'number' ? ent(o[2]) : o[2]]))}

<h1>6. Condiciones</h1>
<ul>
<li><b>No incluye:</b> integración con sistemas oficiales de protección civil, alta disponibilidad, envío masivo de notificaciones o SMS, capacitación de usuarios ni impuestos o facturación (se emite según el régimen del cliente).</li>
<li><b>Cambios de alcance:</b> cualquier funcionalidad nueva se cotiza aparte antes de ejecutarse.</li>
<li><b>Garantía:</b> corrección gratuita de defectos de lo entregado durante los 3 meses de soporte.</li>
<li><b>Responsabilidades del cliente:</b> designar un contacto, responder consultas en 2 días hábiles y aprobar los hitos en el plazo. Los retrasos del cliente mueven el cronograma.</li>
<li><b>Propiedad:</b> el cliente recibe el código fuente y la documentación al completar el pago final.</li>
<li><b>Confidencialidad:</b> las claves y secretos del sistema quedan bajo control del cliente; no se conservan copias.</li>
<li><b>Validez:</b> ${VALIDEZ_DIAS} días desde la emisión; pasado ese plazo, el precio puede cambiar.</li>
</ul>

<h1>7. Aceptación</h1>
<p>Con su firma, el cliente acepta esta cotización por <b>${bs(total)}</b>, el alcance, el cronograma y las condiciones indicadas.</p>
<div class="firmas">
  <div class="firma"><b>Prestador</b><br>Jhamil Calixto Mamani Quea<br>Fecha: ______________</div>
  <div class="firma"><b>Cliente</b><br>Nombre y cargo: ______________________<br>Fecha: ______________</div>
</div>
</body></html>`;

const htmlPath = join(outDir, 'cotizacion_alertasegura.html');
writeFileSync(htmlPath, html, 'utf8');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
await page.setContent(html, { waitUntil: 'load' });
const pdfPath = join(outDir, 'COTIZACION_ALERTASEGURA.pdf');
const pie = 'font-family: Segoe UI, Arial, sans-serif; font-size: 7.2pt; width: 100%; padding: 0 16mm; display: flex; justify-content: space-between; color: #64748b;';
await page.pdf({
  path: pdfPath, format: 'A4', printBackground: true,
  margin: { top: '16mm', bottom: '18mm', left: '16mm', right: '16mm' },
  displayHeaderFooter: true,
  headerTemplate: '<div></div>',
  footerTemplate: `<div style="${pie} border-top: 1px solid #e2e8f0; padding-top: 3px;"><span>Cotización AlertaSegura · Jhamil Calixto Mamani Quea · Válida hasta ${vence}</span><span style="font-weight:bold;color:#0f172a;"><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
});
await browser.close();
console.log(`[OK] PDF: ${pdfPath} (${(statSync(pdfPath).size / 1024).toFixed(0)} KB)`);
console.log(`subtotal=${ent(subtotal)} total=${ent(total)} imprevistos=${ent(imprevistos)} pagos=${pagos.map((p) => ent(total * p[1])).join('/')} opc=${opcionales.map((o) => o[2]).join('/')}`);
try { copyFileSync(pdfPath, join(homedir(), 'Downloads', 'COTIZACION_ALERTASEGURA.pdf')); console.log('[OK] Copia en Descargas'); } catch (e) { console.warn('[AVISO]', e.message); }
