#!/usr/bin/env node
/**
 * Recorrido de la semana 2 con subtítulos incrustados y archivo SRT.
 * Usa la web y API locales en marcha. Las láminas de pruebas citan la evidencia
 * histórica de docs/evidence/g2; no vuelven a ejecutar G2.
 *
 * node scripts/video/grabar-demo-semana2.mjs [--out docs/video]
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { Client, requireEnv, root, uniq } from '../../tests/security/lib/harness.mjs';

const argument = (name, fallback) => {
  const index = process.argv.indexOf(name);
  return index < 0 ? fallback : process.argv[index + 1];
};
const WEB = 'http://localhost:5173';
const API = `${WEB}/api/v1`;
const OUT = join(root, argument('--out', 'docs/video'));
mkdirSync(OUT, { recursive: true });

const evidence = Object.fromEntries(['P02c', 'P03', 'P06', 'P07', 'P15', 'P16'].map((id) => {
  const data = JSON.parse(readFileSync(join(root, 'docs/evidence/g2', `${id}.json`), 'utf8'));
  return [id, { ok: data.steps.filter((step) => step.result === 'OK').length, total: data.steps.length, status: data.status }];
}));
for (const [id, result] of Object.entries(evidence)) {
  if (result.status !== 'APROBADO') throw new Error(`La evidencia histórica ${id} no está aprobada`);
}

const health = await fetch(`${API}/health`).then((response) => response.json());
if (health.status !== 'ok') throw new Error('La API local no está sana');
const issuer2 = new Client('emisor2', API);
const login2 = await issuer2.login(requireEnv('SEED_ISSUER2_EMAIL'), requireEnv('SEED_ISSUER2_PASSWORD'));
if (login2.status !== 200) throw new Error(`No se pudo iniciar sesión con emisor 2 (${login2.status})`);

const browser = await chromium.launch({ channel: 'chrome', headless: true, slowMo: 25 });
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  recordVideo: { dir: OUT, size: { width: 1280, height: 720 } },
  locale: 'es-BO',
});
await context.addInitScript(() => {
  window.__videoCaption = (title, description) => {
    let bar = document.getElementById('__video-caption');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = '__video-caption';
      document.documentElement.appendChild(bar);
    }
    bar.style.cssText = 'position:fixed;bottom:0;left:0;right:0;z-index:2147483647;padding:13px 28px 16px;color:white;background:rgba(5,22,41,.94);border-top:4px solid #38bdf8;font-family:Segoe UI,Arial,sans-serif;pointer-events:none';
    bar.textContent = '';
    const heading = document.createElement('div');
    heading.style.cssText = 'font-size:22px;font-weight:800;line-height:1.15';
    heading.textContent = title;
    const detail = document.createElement('div');
    detail.style.cssText = 'font-size:16px;line-height:1.25;color:#dbeafe;margin-top:4px';
    detail.textContent = description;
    bar.append(heading, detail);
  };
  window.__videoPointer = (rect, label) => {
    document.getElementById('__video-pointer')?.remove();
    const pointer = document.createElement('div');
    pointer.id = '__video-pointer';
    pointer.textContent = `← ${label}`;
    pointer.style.cssText = `position:fixed;left:${Math.max(20, Math.min(rect.right + 8, innerWidth - 240))}px;top:${Math.max(20, Math.min(rect.top, innerHeight - 150))}px;z-index:2147483646;background:#f59e0b;color:#231600;padding:8px 12px;border-radius:8px;font:800 16px Segoe UI,Arial,sans-serif;box-shadow:0 3px 14px #0005;pointer-events:none`;
    document.documentElement.appendChild(pointer);
  };
});
const page = await context.newPage();
const began = Date.now();
const cues = [];
let activeCue = null;
const now = () => (Date.now() - began) / 1000;
function startCue(title, description) {
  if (activeCue) activeCue.end = now();
  activeCue = { start: now(), end: 0, text: `${title}\n${description}` };
  cues.push(activeCue);
}
const pause = (ms) => page.waitForTimeout(ms);
const esc = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const card = (number, title, description) => `<div class="card"><span class="number">${esc(number)}</span><div><strong>${esc(title)}</strong><p>${esc(description)}</p></div></div>`;
const metric = (id) => `${evidence[id].ok}/${evidence[id].total}`;

async function slide(eyebrow, title, subtitle, body, caption, ms = 7000) {
  startCue(title, caption);
  await page.setContent(`<!doctype html><html lang="es"><meta charset="utf-8"><style>
    *{box-sizing:border-box}body{margin:0;width:1280px;height:720px;overflow:hidden;background:radial-gradient(circle at 90% 0%,#17446a,#07192f 55%);color:#fff;font-family:Segoe UI,Arial,sans-serif}
    main{padding:48px 64px 118px}.eyebrow{font-size:16px;letter-spacing:.16em;color:#7dd3fc;font-weight:800;text-transform:uppercase}
    h1{font-size:46px;line-height:1.08;margin:12px 0 9px;max-width:1120px}.sub{font-size:21px;line-height:1.3;color:#cbd5e1;margin:0 0 24px;max-width:1100px}
    .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.grid.three{grid-template-columns:repeat(3,minmax(0,1fr))}
    .card{display:flex;gap:16px;padding:18px 20px;border:1px solid #3d6588;border-radius:14px;background:#102d4ba8;min-height:99px;align-items:flex-start}
    .number{display:inline-flex;align-items:center;justify-content:center;flex:0 0 56px;height:56px;border-radius:50%;background:#38bdf8;color:#08223e;font-weight:900;font-size:14px;white-space:nowrap}
    strong{font-size:20px;display:block}.card p{font-size:16px;line-height:1.32;color:#d7e8f7;margin:6px 0 0}
    .flow{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:35px 0 26px}.node{border:2px solid #38bdf8;background:#102f50;border-radius:16px;padding:23px 18px;text-align:center;min-width:195px;font-size:22px;font-weight:800}.node small{display:block;font-size:15px;font-weight:500;color:#cbd5e1;margin-top:7px}.arrow{font-size:35px;color:#fbbf24}
    .callout{padding:18px 22px;border-radius:12px;background:#134e4a;border-left:6px solid #34d399;font-size:20px;line-height:1.3}.pill{display:inline-block;border-radius:99px;padding:9px 16px;background:#144a68;color:#d5f3ff;font-size:19px;font-weight:800;margin:6px 10px 0 0}
    footer{position:absolute;bottom:0;left:0;right:0;min-height:89px;padding:14px 28px 17px;background:#06192ff2;border-top:4px solid #38bdf8;font-size:17px;color:#dbeafe;line-height:1.25}footer b{font-size:21px;color:#fff;display:block;margin-bottom:4px}
  </style><main><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1><p class="sub">${esc(subtitle)}</p>${body}</main><footer><b>${esc(title)}</b>${esc(caption)}</footer></html>`);
  await pause(ms);
}
async function say(title, description, ms = 3500) {
  startCue(title, description);
  await page.evaluate(([a, b]) => window.__videoCaption(a, b), [title, description]);
  await pause(ms);
}
async function point(locator, label, ms = 1200) {
  await locator.scrollIntoViewIfNeeded();
  await locator.evaluate((element) => {
    element.style.outline = '4px solid #f59e0b';
    element.style.outlineOffset = '3px';
  });
  const box = await locator.boundingBox();
  if (box) await page.evaluate(([r, text]) => window.__videoPointer(r, text), [
    { top: box.y, right: box.x + box.width }, label,
  ]);
  await pause(ms);
  await locator.evaluate((element) => { element.style.outline = ''; element.style.outlineOffset = ''; });
  await page.evaluate(() => document.getElementById('__video-pointer')?.remove());
}
function srtTime(seconds) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  return `${String(Math.floor(ms / 3600000)).padStart(2, '0')}:${String(Math.floor(ms / 60000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
}

let completed = false;
try {
  await slide('AlertaSegura · demostración', 'Semana 2: firma, publicación y confianza',
    'Recorrido de la aplicación y evidencia del GATE G2',
    `<div class="grid">${card('D6', 'Firmante aislado', 'La API no accede a la clave privada.')}${card('D7', 'Publicación atómica', 'Alerta, estado y auditoría juntos.')}${card('D8', 'Cancelación firmada', 'Evento ligado al hash de la alerta.')}${card('D9–10', 'Manifiesto y estado', 'Confianza y frescura de 10 minutos.')}</div>`,
    'La semana 2 convirtió los borradores en alertas firmadas e inmutables, con cancelación y controles comprobados.', 7000);

  await slide('Arquitectura · D6 y D7', 'La firma está fuera de la API',
    'El firmante usa una clave privada separada. PostgreSQL guarda los bytes exactos firmados.',
    `<div class="flow"><div class="node">Emisor<small>formulario</small></div><span class="arrow">→</span><div class="node">API<small>permiso y transacción</small></div><span class="arrow">→</span><div class="node">Firmante<small>ECDSA P-256 · JCS</small></div><span class="arrow">→</span><div class="node">PostgreSQL<small>sin UPDATE / DELETE</small></div></div><div class="callout">🔒 La API pide la firma por un socket; el proceso firmante conserva la clave privada.</div>`,
    'Se señalan las cuatro piezas: emisor, API, firmante aislado y base de datos con permisos limitados.', 7500);

  await page.goto(`${WEB}/login`);
  await say('Ingreso del emisor', 'Solo un emisor autorizado puede crear y publicar alertas. La contraseña queda oculta.', 2900);
  await point(page.locator('#login-email'), 'Correo del emisor', 600);
  await page.locator('#login-email').fill(requireEnv('SEED_ISSUER1_EMAIL'));
  await page.locator('#login-password').fill(requireEnv('SEED_ISSUER1_PASSWORD'));
  await page.locator('button[type=submit]').click();
  await page.waitForURL('**/admin', { timeout: 15000 });
  await say('Panel del emisor', 'Sus permisos permiten administrar sus borradores y alertas propias.', 3000);

  await page.goto(`${WEB}/admin/borradores`);
  await page.locator('#new-draft-title').waitFor();
  await say('D4 · Formulario adaptado a Bolivia', 'Fenómeno, departamento, municipio, nivel, mensaje y vigencia de 1 a 72 horas.', 3800);
  await point(page.locator('#draft-tipo'), 'Tipo de alerta', 600);
  await page.selectOption('#draft-tipo', 'GRANIZADA');
  await page.selectOption('#draft-departamento', 'LA_PAZ');
  await page.locator('#draft-municipio').fill('El Alto');
  await page.selectOption('#draft-severidad', 'NARANJA');
  const message = `Granizada prevista en El Alto. Refúgiese y siga las indicaciones oficiales (simulacro ${uniq()}).`;
  await page.locator('#draft-mensaje').fill(message);
  await page.locator('#draft-vigencia').fill('6');
  await point(page.locator('form button[type=submit]'), 'Crear borrador', 1200);
  await page.locator('form button[type=submit]').click();
  const item = page.locator('.draft-list li', { hasText: message });
  await item.waitFor({ timeout: 15000 });
  await say('Borrador creado', 'Todavía no es público. La semana 2 añadió su publicación firmada.', 2600);
  const publish = item.getByRole('button', { name: /Publicar borrador/ });
  await point(publish, 'Publicar', 1400);
  await say('D7 · Publicación firmada', 'El firmante crea la firma; la API guarda alerta, estado inicial y auditoría en una transacción.', 4200);
  const [published] = await Promise.all([
    page.waitForResponse((response) => /\/publish$/.test(response.url()) && response.request().method() === 'POST'),
    publish.click(),
  ]);
  const publishResult = await published.json();
  if (published.status() !== 201) throw new Error(`Publicación falló (${published.status()}): ${JSON.stringify(publishResult).slice(0, 300)}`);
  const alertId = publishResult.alerta.id;
  await page.locator('p.alert.ok code').waitFor({ timeout: 15000 });
  await say('201 · Alerta publicada', 'La respuesta devuelve el identificador de una alerta ya firmada e inmutable.', 3800);

  const publicResponse = await fetch(`${API}/alerts/${alertId}`);
  const publicJson = await publicResponse.json();
  const publicAlert = publicJson.alerta;
  if (publicResponse.status !== 200 || !publicAlert?.alerta?.firma) throw new Error('La alerta pública no contiene la firma esperada');
  await slide('API pública · D7 y D10', 'Alerta y estado firmados',
    'La consulta pública entrega los documentos firmados. La semana 3 añadió su verificación visual en la PWA.',
    `<div class="grid">${card('1', 'ALERTA', `Tipo: ${publicAlert.resumen.tipo} · Nivel: ${publicAlert.resumen.severidad}`)}${card('2', 'Sobre criptográfico', `Firma: ${publicAlert.alerta.firma.slice(0, 17)}… · Hash SHA-256`)}${card('3', 'ESTADO inicial', 'VIGENTE · secuencia 0 · frescura máxima de 10 min')}${card('4', 'Auditoría', 'ALERT_PUBLISHED se registra con la publicación.')}</div>`,
    'El documento ALERTA conserva firma, hash y bytes canónicos; el ESTADO inicial también está firmado.', 7600);

  const denied = await issuer2.request('POST', `/alerts/${alertId}/cancel`, { body: {} });
  if (denied.status !== 403) throw new Error(`P02c esperaba 403; recibió ${denied.status}`);
  await slide('Control de propiedad · P02c', 'Otro emisor recibe 403',
    'Intento real durante esta grabación: emisor 2 trata de cancelar la alerta del emisor 1.',
    `<div class="flow"><div class="node">Emisor 2<small>no es el dueño</small></div><span class="arrow">→</span><div class="node">POST /cancel<small>control de propiedad</small></div><span class="arrow">→</span><div class="node" style="border-color:#fbbf24">403<small>FORBIDDEN</small></div></div><div class="callout">✓ La alerta sigue publicada; el intento se registra en la auditoría.</div>`,
    'La API rechazó en vivo la cancelación ajena con HTTP 403. Evidencia de cierre: P02c, 6 de 6.', 7000);

  await page.goto(`${WEB}/admin/borradores`);
  const ownItem = page.locator('.draft-list li', { hasText: message });
  await ownItem.waitFor({ timeout: 15000 });
  const cancel = ownItem.getByRole('button', { name: /Cancelar la alerta/ });
  await point(cancel, 'Solo el dueño puede cancelar', 1300);
  await say('D8 · Cancelación por evento firmado', 'La alerta original permanece. Se añade un EVENTO que contiene el hash de esa alerta.', 4400);
  await cancel.click();
  await ownItem.getByRole('button', { name: 'Sí, cancelar alerta' }).click();
  await ownItem.getByText('Cancelada').waitFor({ timeout: 15000 });
  await say('201 · Cancelación aceptada', 'Un nuevo ESTADO firmado marca CANCELADA y enlaza el último evento.', 4100);

  const cancelledResponse = await fetch(`${API}/alerts/${alertId}`);
  const cancelled = (await cancelledResponse.json()).alerta;
  if (cancelledResponse.status !== 200 || cancelled.eventos.length !== 1) throw new Error('No apareció el evento de cancelación');
  await slide('API pública · P06', 'Historial verificable de cancelación',
    'La alerta original no se modifica; la cancelación se representa con un documento EVENTO.',
    `<div class="grid">${card('1', 'ALERTA', 'Los bytes firmados de la publicación se conservan.')}${card('2', 'EVENTO', 'Incluye hash_alerta y firma propia.')}${card('3', 'ESTADO', 'CANCELADA · secuencia 1 · enlazado al evento.')}${card('4', 'Rechazo', 'Un evento falso o de otra alerta no verifica.')}</div>`,
    'La consulta actual devuelve un EVENTO de cancelación. La evidencia P06 documenta 9 de 9 comprobaciones.', 7300);

  await slide('Confianza · D9', 'Raíz y manifiesto firmados',
    'La CLI del laboratorio genera la raíz, la clave del firmante y el manifiesto con emisores autorizados.',
    `<div class="grid">${card('1', 'init-root', 'La raíz de confianza permanece fuera del repositorio.')}${card('2', 'keygen-signer', 'Crea la clave privada del proceso firmante y su JWK público.')}${card('3', 'issue-manifest', 'Firma la clave activa, vigencia y lista de emisores.')}${card('4', 'revoke / rotate', 'Permite revocar y reemplazar la clave del firmante.')}</div>`,
    'Estos comandos se entregaron en la semana 2. La raíz privada se conserva separada del servicio API.', 8200);

  await slide('Operación · semana 2', 'Acceso y administración',
    'Mejoras complementarias documentadas junto con los entregables D6–D10.',
    `<div class="grid">${card('D1', 'Alta de emisores', 'Comando local auditado: issuer:add; endpoint público retirado.')}${card('D2', 'Rol AUDITOR', 'Consulta la auditoría, sin publicar ni cancelar.')}${card('S2', 'Cuota de publicación', 'Límite por emisor para contener el abuso.')}${card('S2', 'Inventario de claves', 'Registro de claves públicas y su uso.')}</div>`,
    'La semana 2 también reforzó los permisos, el alta auditada de emisores y el control de publicaciones.', 7600);

  await slide('Web y configuración · semana 2', 'Rutas, sesiones y TLS de laboratorio',
    'Cambios complementarios reflejados en el informe de cumplimiento.',
    `<div class="grid">${card('D3', 'Rutas', '/admin para el panel y /alertas para consulta pública.')}${card('D4', 'Formulario Bolivia', 'Departamentos, fenómenos, niveles y hora de La Paz.')}${card('S2', 'Sesiones y CSP', 'Purga de sesiones y política de contenido.')}${card('D5', 'TLS con mkcert', 'Implementado en código; demostración con certificado pendiente al cierre S2.')}</div>`,
    'El TLS de laboratorio estaba implementado en código, con la demostración del certificado aún pendiente al cierre de la semana 2.', 7700);

  await slide('Seguridad · GATE G2', 'Firmas y tipos: P03, P06, P16',
    'Resultados históricos del cierre de la semana 2, guardados en docs/evidence/g2.',
    `<div class="grid three">${card('P03', `Alteración · ${metric('P03')}`, 'Cambiar mensaje, fecha o severidad invalida la firma.')}${card('P06', `Cancelación · ${metric('P06')}`, 'Evento válido aceptado; falsificaciones rechazadas.')}${card('P16', `Tipo de documento · ${metric('P16')}`, 'La firma de ALERTA no sirve para EVENTO o ESTADO.')}</div><div class="callout" style="margin-top:24px">✓ Verificación sobre bytes canónicos y ECDSA P-256.</div>`,
    'P03, P06 y P16 están aprobadas en la evidencia de la semana 2.', 7700);

  await slide('Aislamiento · GATE G2', 'Base de datos y clave privada: P07, P15',
    'Pruebas históricas realizadas en la pila Docker de la semana 2.',
    `<div class="grid">${card('P07', `Rol SQL mínimo · ${metric('P07')}`, 'UPDATE, DELETE y TRUNCATE sobre lo publicado fueron denegados.')}${card('P15', `Clave inaccesible · ${metric('P15')}`, 'El contenedor API no monta la clave; el usuario API recibe EACCES.')}</div><div class="callout" style="margin-top:24px">✓ El firmante corre con otro usuario y controla el acceso por socket.</div>`,
    'P07 probó los permisos de PostgreSQL y P15 el aislamiento del firmante en Linux.', 7900);

  await slide('Cierre · 26 de octubre de 2026', 'GATE G2 aprobado',
    'Los resultados siguientes corresponden al cierre documentado de la semana 2.',
    `<div style="margin:27px 0 25px"><span class="pill">G2 · 55/55</span><span class="pill">Regresión G1 · 38/38</span><span class="pill">P13 · 46/46</span><span class="pill">Unitarias · 342/342</span><span class="pill">e2e · 169/169</span></div><div class="grid">${card('D6–10', 'Entregables completos', 'Firmante · publicación · cancelación · manifiesto · estado.')}${card('→', 'Siguiente etapa', 'La semana 3 añadió la verificación en el navegador ciudadano.')}</div>`,
    'La grabación mostró la interfaz actual y las evidencias históricas del GATE G2, aprobadas 55 de 55.', 8200);
  completed = true;
} finally {
  if (activeCue) activeCue.end = now();
  const video = page.video();
  await context.close();
  await browser.close();
  if (completed) {
    const destination = join(OUT, 'AlertaSegura-demo-semana2.webm');
    renameSync(await video.path(), destination);
    const srt = cues.map((cue, index) => `${index + 1}\n${srtTime(cue.start)} --> ${srtTime(cue.end)}\n${cue.text}\n`).join('\n');
    const subtitles = join(OUT, 'AlertaSegura-demo-semana2.srt');
    writeFileSync(subtitles, srt, 'utf8');
    console.log(`[OK] Video: ${destination}`);
    console.log(`[OK] Subtítulos: ${subtitles}`);
  }
}
