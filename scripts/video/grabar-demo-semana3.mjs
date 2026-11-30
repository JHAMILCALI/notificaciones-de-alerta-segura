#!/usr/bin/env node
/**
 * Graba un video demostrativo de la semana 3 en Chrome real (Playwright), con letreros en pantalla.
 * Recorrido: consulta ciudadana → evidencia → login del emisor → crear, publicar y cancelar → los 6 estados
 * (Vigente, Cancelada, Manipulada vía proxy real, No confiable, No comprobable sin red, Vencida).
 *
 * Requisitos (no arranca nada): firmante, API con TRUST_MANIFEST_FILE y manifiesto vigente, web de producción en
 * :5173 (`vite preview`) y dos proxies: `tamper-proxy.mjs --mode alterar-mensaje --listen 8443` y
 * `tamper-proxy.mjs --mode pasar --listen 8444`, ambos con `--target http://localhost:5173`.
 * Uso: node scripts/video/grabar-demo-semana3.mjs [--out docs/video]
 * Salida: AlertaSegura-demo-semana3.webm (1280×720, sin audio) y una copia en Descargas.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { Client, boliviaDraft, requireEnv, root, uniq } from '../../tests/security/lib/harness.mjs';

const arg = (n, f) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : f; };
const WEB = 'http://localhost:5173';
// Otro origen (proxy en modo `pasar`): su localStorage no afecta a la versión máxima del manifiesto de WEB.
const WEB_AISLADA = 'http://localhost:8444';
const PROXY = 'http://localhost:8443';
const ROOT_DIR = join(homedir(), '.alertasegura-lab', 'root');
const OUT = join(root, arg('--out', join('docs', 'video')));
const VIDEO = 'AlertaSegura-demo-semana3.webm';
mkdirSync(OUT, { recursive: true });

// ---------- Preparación (fuera del video) ----------
const api = new Client('emisor1', `${WEB}/api/v1`);
for (const [url, nombre] of [[`${WEB}/api/v1/health`, 'API'], [`${PROXY}/alertas`, 'proxy de manipulación']]) {
  const ok = await fetch(url).then((r) => r.ok).catch(() => false);
  if (!ok) throw new Error(`No responde ${nombre} (${url}); revisa los requisitos de la cabecera`);
}
if ((await api.login(requireEnv('SEED_ISSUER1_EMAIL'), requireEnv('SEED_ISSUER1_PASSWORD'))).status !== 200) throw new Error('Login del emisor 1 falló');
const manifest = await api.request('GET', '/trust/manifest');
const versionServida = JSON.parse(Buffer.from(manifest.json.manifiesto.payload_canonico, 'base64url').toString()).version;

async function publicar(mensaje, overrides) {
  let r = await api.request('POST', '/drafts', { body: boliviaDraft(mensaje, overrides) });
  r = await api.request('POST', `/drafts/${r.json.draft.id}/publish`);
  if (r.status !== 201) throw new Error(`No se pudo publicar (${r.status}): ¿firmante en marcha?`);
  return r.json.alerta.id;
}
const idHelada = await publicar(`Helada de -12 °C en el altiplano de Oruro esta madrugada (simulacro ${uniq()}).`, { tipo: 'HELADA', zona: { departamento: 'ORURO', municipio: null }, severidad: 'AMARILLA', vigenciaHoras: 12 });
const msgVence = `Lluvias intensas en Cochabamba durante la próxima hora (simulacro ${uniq()}).`;
await publicar(msgVence, { tipo: 'LLUVIAS_INTENSAS', zona: { departamento: 'COCHABAMBA', municipio: 'Quillacollo' }, severidad: 'NARANJA', vigenciaHoras: 1 });

// Manifiesto que revoca la clave activa, emitido por la CLI sobre una COPIA de la raíz (no toca el laboratorio).
const trabajo = mkdtempSync(join(tmpdir(), 'video-revoca-'));
cpSync(ROOT_DIR, join(trabajo, 'root'), { recursive: true });
const rot = spawnSync(process.execPath, [join(root, 'tools', 'trust-cli', 'src', 'main.ts'), 'rotate', '--root-dir', join(trabajo, 'root'), '--version', String(versionServida + 1), '--signer-out', join(trabajo, 'signer'), '--out', join(trabajo, 'manifest.json'), '--revoke-previous'], { encoding: 'utf8' });
if (rot.status !== 0) throw new Error(`trust-cli rotate falló: ${rot.stderr}`);
const manifiestoRevocado = JSON.parse(readFileSync(join(trabajo, 'manifest.json'), 'utf8'));
rmSync(trabajo, { recursive: true, force: true });

// ---------- Grabación ----------
const browser = await chromium.launch({ channel: 'chrome', headless: true, slowMo: 40 });
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  recordVideo: { dir: OUT, size: { width: 1280, height: 720 } },
  locale: 'es-BO',
  serviceWorkers: 'allow',
});
// Letreros: barra inferior y tarjetas de título; se reinstalan en cada navegación.
await context.addInitScript(() => {
  const css = 'position:fixed;left:0;right:0;z-index:2147483647;font-family:Segoe UI,Arial,sans-serif;pointer-events:none;';
  window.__cap = (titulo, texto) => {
    let el = document.getElementById('__cap');
    if (!el) { el = document.createElement('div'); el.id = '__cap'; document.documentElement.appendChild(el); }
    el.style.cssText = `${css}bottom:0;padding:14px 28px 16px;background:rgba(7,25,47,.92);color:#fff;border-top:4px solid #0ea5e9;`;
    el.innerHTML = `<div style="font-size:22px;font-weight:800">${titulo}</div><div style="font-size:16px;color:#cbd5e1;margin-top:4px">${texto}</div>`;
  };
  window.__titulo = (titulo, texto) => {
    let el = document.getElementById('__tit');
    if (!el) { el = document.createElement('div'); el.id = '__tit'; document.documentElement.appendChild(el); }
    el.style.cssText = `${css}top:0;bottom:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;background:linear-gradient(145deg,#07192f,#0d2847);color:#fff;`;
    el.innerHTML = `<div style="font-size:46px;font-weight:900">${titulo}</div><div style="font-size:22px;color:#7dd3fc;margin-top:14px;max-width:900px">${texto}</div>`;
  };
  window.__sinTitulo = () => document.getElementById('__tit')?.remove();
});
await context.clock.install({ time: new Date() });
const page = await context.newPage();

const decir = async (titulo, texto, ms = 3800) => { await page.evaluate(([t, x]) => window.__cap(t, x), [titulo, texto]); await page.waitForTimeout(ms); };
const titulo = async (t, x, ms = 4200) => { await page.evaluate(([a, b]) => window.__titulo(a, b), [t, x]); await page.waitForTimeout(ms); await page.evaluate(() => window.__sinTitulo()); };
const resaltar = async (loc) => { await loc.scrollIntoViewIfNeeded(); await loc.evaluate((el) => { el.style.outline = '4px solid #f59e0b'; el.style.outlineOffset = '2px'; }); await page.waitForTimeout(700); };
const tarjeta = (texto) => page.locator('li.alerta-item', { hasText: texto.slice(0, 40) });
const bajar = async (px, pasos = 6) => { for (let i = 0; i < pasos; i++) { await page.mouse.wheel(0, px / pasos); await page.waitForTimeout(160); } };

await page.goto(`${WEB}/alertas`);
await titulo('AlertaSegura · Semana 3', 'Verificación criptográfica de alertas climáticas de Bolivia, en el navegador del ciudadano');

// 1. Consulta ciudadana y evidencia
await tarjeta('Helada de -12').waitFor({ timeout: 20000 });
await decir('1 · El ciudadano abre /alertas sin iniciar sesión', 'Cada alerta se verifica en SU navegador con Web Crypto, contra la clave raíz que va dentro de la app');
await resaltar(tarjeta('Helada de -12'));
await decir('Insignia «Vigente»', 'Firma ECDSA válida, clave de confianza, sin cancelación, sin vencer y con un estado firmado fresco');
await page.goto(`${WEB}/alertas/${idHelada}`);
await page.getByRole('heading', { name: 'Evidencia de verificación' }).waitFor({ timeout: 20000 });
await decir('Detalle con el panel de evidencia', 'La PWA muestra cada comprobación que hizo, en orden: nunca dice «Vigente» sin probarlo', 3000);
await bajar(420);
await decir('7 comprobaciones ✅', 'Manifiesto · firma · clave · eventos · cancelación · vigencia · estado fresco (≤ 10 min)');

// 2. Emisor: login, crear, publicar
await page.goto(`${WEB}/login`);
await decir('2 · Un emisor inicia sesión', 'Cookie HttpOnly + SameSite=Strict, token CSRF y Argon2id en el servidor', 1800);
await page.locator('#login-email').pressSequentially(requireEnv('SEED_ISSUER1_EMAIL'), { delay: 35 });
await page.locator('#login-password').pressSequentially(requireEnv('SEED_ISSUER1_PASSWORD'), { delay: 25 });
await page.click('button[type=submit]');
await page.waitForURL('**/admin', { timeout: 15000 });
await decir('Panel del emisor', 'Su rol solo le permite crear, publicar y cancelar SUS alertas', 2600);
await page.goto(`${WEB}/admin/borradores`);
await page.locator('#new-draft-title').waitFor();
await decir('3 · Crea un borrador con los campos de Bolivia', 'Fenómeno, departamento, municipio, nivel de alerta, mensaje y vigencia en horas', 2200);
const mensaje = `Granizada intensa prevista en El Alto esta tarde: resguárdese (simulacro ${uniq()}).`;
await page.selectOption('#draft-tipo', 'GRANIZADA');
await page.selectOption('#draft-departamento', 'LA_PAZ');
await page.locator('#draft-municipio').pressSequentially('El Alto', { delay: 40 });
await page.selectOption('#draft-severidad', 'ROJA');
await page.locator('#draft-mensaje').pressSequentially(mensaje, { delay: 18 });
await page.fill('#draft-vigencia', '6');
await page.waitForTimeout(600);
await page.click('form button[type=submit]');
const item = page.locator('.draft-list li', { hasText: mensaje.slice(0, 40) });
await item.waitFor({ timeout: 15000 });
await resaltar(item.getByRole('button', { name: /Publicar borrador/ }));
await decir('4 · Publica', 'Un proceso firmante AISLADO firma la alerta (ECDSA P-256 sobre JSON canónico): la API nunca ve la clave', 2600);
const [publicada] = await Promise.all([
  page.waitForResponse((r) => /\/publish$/.test(r.url()) && r.request().method() === 'POST'),
  item.getByRole('button', { name: /Publicar borrador/ }).click(),
]);
const idNueva = (await publicada.json()).alerta.id;
await page.locator('p.alert.ok code').waitFor({ timeout: 15000 });
await decir('Publicada (201)', 'Alerta, estado firmado y auditoría se guardan en una sola transacción; lo publicado es inmutable');
await page.goto(`${WEB}/alertas/${idNueva}`);
await page.getByRole('heading', { name: 'Evidencia de verificación' }).waitFor({ timeout: 20000 });
await decir('Estado 1 · VIGENTE', 'La alerta recién publicada ya se verifica en el navegador del ciudadano');

// 3. Cancelar
await page.goto(`${WEB}/admin/borradores`);
const itemNuevo = page.locator('.draft-list li', { hasText: mensaje.slice(0, 40) });
await resaltar(itemNuevo.getByRole('button', { name: /Cancelar la alerta/ }));
await decir('5 · El emisor cancela su alerta', 'La cancelación es un EVENTO firmado que incluye el hash de la alerta que anula', 2400);
await itemNuevo.getByRole('button', { name: /Cancelar la alerta/ }).click();
await itemNuevo.getByRole('button', { name: 'Sí, cancelar alerta' }).click();
await itemNuevo.getByText('Cancelada').waitFor({ timeout: 15000 });
await page.goto(`${WEB}/alertas/${idNueva}`);
await page.getByText('Cancelación aceptada').waitFor({ timeout: 20000 });
await decir('Estado 2 · CANCELADA', 'El historial muestra la cancelación verificada', 2600);
await bajar(500);
await decir('Historial de eventos', 'Un evento falso (otra clave o hash distinto) se rechaza y se muestra como rechazado');
await page.getByRole('button', { name: /cerrar sesión|salir/i }).click().catch(() => {});

// 4. Ataque por proxy → MANIPULADA (proxy real, otro origen)
await page.goto(`${PROXY}/alertas`);
await page.getByText(/Manipulada/).first().waitFor({ timeout: 20000 });
await decir('Estado 3 · MANIPULADA (prueba P11)', 'Un proxy en medio altera el mensaje de las alertas: la firma ya no coincide y el contenido NO se muestra', 4600);
await page.goto(`${PROXY}/alertas/${idHelada}`);
await page.getByRole('heading', { name: 'Evidencia de verificación' }).waitFor({ timeout: 20000 });
await decir('La evidencia lo explica', 'Manifiesto ✅ · firma de la alerta ❌: los bytes recibidos no son los firmados');

// 5. Clave revocada → NO CONFIABLE (origen aislado para no tocar la versión máxima del manifiesto de WEB)
await page.route('**/api/v1/trust/manifest', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ manifiesto: manifiestoRevocado }) }));
await page.goto(`${WEB_AISLADA}/alertas`);
await page.getByText(/No confiable/).first().waitFor({ timeout: 20000 });
await decir('Estado 4 · NO CONFIABLE (prueba P04)', 'El laboratorio revocó la clave del firmante: aunque la firma sea válida matemáticamente, ya no es de confianza', 4600);
await page.unroute('**/api/v1/trust/manifest');

// 6. Sin conexión → NO COMPROBABLE
await page.goto(`${WEB}/alertas`);
await tarjeta('Helada de -12').getByText(/Vigente/).waitFor({ timeout: 20000 });
await decir('6 · Sin conexión', 'El service worker guarda solo la aplicación, nunca los datos. Cortamos la red…', 2600);
await context.setOffline(true);
await context.clock.fastForward(11 * 60 * 1000);
await tarjeta('Helada de -12').getByText(/No comprobable/).waitFor({ timeout: 20000 });
await resaltar(tarjeta('Helada de -12'));
await decir('Estado 5 · NO COMPROBABLE (prueba P10)', 'Pasaron más de 10 minutos sin un estado firmado fresco: la PWA no afirma que siga vigente', 4600);
await context.setOffline(false);

// 7. Reloj adelantado → VENCIDA
await context.clock.fastForward(60 * 60 * 1000);
await page.goto(`${WEB}/alertas`);
await tarjeta(msgVence).getByText(/Vencida/).waitFor({ timeout: 20000 });
await resaltar(tarjeta(msgVence));
await decir('Estado 6 · VENCIDA (prueba P05)', 'Adelantamos el reloj más allá de «expira_en»: la firma sigue siendo válida, pero la alerta ya no está vigente', 4800);

await page.goto(`${WEB}/alertas`);
await titulo('GATE G3 aprobado', 'P04 · P05 · P06 · P06b · P08 · P08b · P10 · P11 — sin creer a la red ni a la API: el navegador comprueba todo', 5000);

const video = page.video();
await context.close();
await browser.close();
const destino = join(OUT, VIDEO);
renameSync(await video.path(), destino);
console.log(`[OK] Video: ${destino}`);
try {
  copyFileSync(destino, join(homedir(), 'Downloads', VIDEO));
  console.log(`[OK] Copia en Descargas: ${join(homedir(), 'Downloads', VIDEO)}`);
} catch (e) {
  console.warn(`[AVISO] Sin copia en Descargas: ${e.message}`);
}
