#!/usr/bin/env node
/**
 * Graba el video demostrativo de la semana 4: SOLO la aplicación funcionando, en Chrome real (Playwright), con un
 * letrero breve abajo. Sin tarjetas de explicación ni pantalla final.
 *
 * Recorrido: consulta ciudadana y evidencia → laboratorio criptográfico → emisor (crear, publicar, cancelar) →
 * administrador (suspender y reactivar cuentas con su efecto, borradores de todos, auditoría) → auditor (usuarios,
 * borradores de todos, verificar la cadena) → ataque por proxy (Manipulada) → revocación y rotación de clave EN VIVO
 * (laboratorio P14: No confiable, rollback rechazado) → sin conexión (No comprobable) → alerta vencida.
 *
 * Requisitos (no los arranca): PostgreSQL, firmante y API (perfil g2 de Docker), manifiesto de confianza vigente que
 * autorice a los emisores, y la web en :5173 (`pnpm dev:web`). El laboratorio P14 y el proxy de manipulación sí los crea
 * y los limpia el propio script (claves temporales fuera de Git, bundle con la raíz del laboratorio en :5174).
 * Publica 3 alertas de simulacro con el emisor 2 y suspende/reactiva la cuenta del emisor 1 (siempre la reactiva).
 *
 * Uso: node scripts/video/grabar-demo-semana4.mjs [--out docs/video]
 * Salida: AlertaSegura-demo-semana4.webm (1280×720, sin audio) y una copia en Descargas.
 */
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const arg = (n, f) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : f; };
const root = resolve(import.meta.dirname, '..', '..');
const OUT = resolve(root, arg('--out', join('docs', 'video')));
const VIDEO = 'AlertaSegura-demo-semana4.webm';
const WEB = 'http://localhost:5173';
const PROXY = 'http://127.0.0.1:8443';
const PORT_LAB = 5174;
const WEB_LAB = `http://127.0.0.1:${PORT_LAB}`;
const ID_A = '3f1c9a52-8d3e-4c1b-9f6a-2b7d5e1a0c11';
const ID_B = 'c4d8a1e6-7b52-4f09-a1d3-6e8b9c0f2a77';
const ROOT_WEB = join(root, 'apps', 'web', 'src', 'trust', 'root.public.jwk.json');
const VITE = join(root, 'apps', 'web', 'node_modules', 'vite', 'bin', 'vite.js');
mkdirSync(OUT, { recursive: true });

const env = Object.fromEntries(readFileSync(join(root, '.env'), 'utf8').split(/\r?\n/)
  .filter((l) => /^[A-Z_0-9]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const cred = (rol, porDefecto) => [env[`SEED_${rol}_EMAIL`] ?? porDefecto, env[`SEED_${rol}_PASSWORD`]];
const ADMIN = cred('ADMIN', 'admin@alertasegura.local');
const AUDITOR = cred('AUDITOR', 'auditor@alertasegura.local');
// La cuota de publicación es por emisor (10 por hora): publica uno y se suspende al otro, que no necesita cupo.
const PUBLICADOR = cred('ISSUER2', 'emisor2@alertasegura.local');
const SUSPENDIDO = cred('ISSUER1', 'emisor1@alertasegura.local');
for (const [r, [, p]] of Object.entries({ ADMIN, AUDITOR, PUBLICADOR, SUSPENDIDO })) if (!p) throw new Error(`Falta la contraseña de ${r} en .env`);

// ---------- Preparación (fuera del video) ----------
const sinEnlace = await fetch(`${WEB}/api/v1/health`).then((r) => r.ok).catch(() => false);
if (!sinEnlace) throw new Error(`No responde la web/API en ${WEB}: arranca Docker (perfil g2) y pnpm dev:web`);

const procesos = [];
const trabajo = mkdtempSync(join(tmpdir(), 'video-s4-'));
const dist = join(trabajo, 'dist');
let backupRaiz = null;
let labDir = null;
const limpiar = () => {
  for (const p of procesos) { try { p.kill(); } catch { /* ya terminó */ } }
  if (backupRaiz !== null) { copyFileSync(backupRaiz, ROOT_WEB); backupRaiz = null; }
  rmSync(trabajo, { recursive: true, force: true });
  if (labDir) rmSync(labDir, { recursive: true, force: true }); // claves A/B y raíz del laboratorio
};
process.on('exit', limpiar);
process.on('SIGINT', () => process.exit(130));

// Laboratorio P14: raíz y claves A/B nuevas, manifiestos v1 y v2, API mínima con los endpoints de prueba.
const lab = spawn(process.execPath, [join(root, 'tests', 'security', 'g4-trust-lab.mjs'), '--port', '0'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
procesos.push(lab);
const info = await new Promise((res, rej) => {
  let buf = '';
  lab.stdout.on('data', (d) => { buf += d; const l = buf.split('\n').find((x) => x.startsWith('{')); if (l?.endsWith('}')) res(JSON.parse(l)); });
  lab.once('exit', (c) => rej(new Error(`El laboratorio terminó con ${c}`)));
});
labDir = info.dir;
const LAB = info.api;
const labPost = async (p) => { const r = await fetch(`${LAB}${p}`, { method: 'POST' }); if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`); return r.json(); };

// La PWA lleva la raíz anclada en el bundle: se compila la del laboratorio en un directorio temporal y se restaura el archivo.
backupRaiz = join(trabajo, 'root.public.jwk.json.bak');
copyFileSync(ROOT_WEB, backupRaiz);
copyFileSync(info.rootPublic, ROOT_WEB);
const build = spawnSync(process.execPath, [VITE, 'build', '--outDir', dist, '--emptyOutDir'], { cwd: join(root, 'apps', 'web'), encoding: 'utf8' });
copyFileSync(backupRaiz, ROOT_WEB); backupRaiz = null;
if (build.status !== 0) throw new Error(`vite build falló:\n${build.stdout}\n${build.stderr}`);
procesos.push(spawn(process.execPath, [VITE, 'preview', '--outDir', dist, '--host', '127.0.0.1', '--port', String(PORT_LAB)],
  { cwd: join(root, 'apps', 'web'), env: { ...process.env, API_TARGET: LAB }, stdio: 'ignore' }));

// Proxy de manipulación entre el navegador y la web real (altera el mensaje de las alertas sin volver a firmar).
procesos.push(spawn(process.execPath, [join(root, 'tests', 'security', 'tamper-proxy.mjs'), '--mode', 'alterar-mensaje', '--listen', '8443', '--target', WEB],
  { cwd: root, stdio: 'ignore' }));

const esperar = async (url, nombre) => {
  for (let i = 0; i < 60; i++) {
    if (await fetch(url).then((r) => r.ok).catch(() => false)) return;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`${nombre} no responde en ${url}`);
};
await esperar(`${WEB_LAB}/alertas`, 'PWA de laboratorio');
await esperar(`${PROXY}/alertas`, 'proxy de manipulación');
await labPost('/__lab/manifest/v1');

const browser = await chromium.launch({ channel: 'chrome', headless: true, slowMo: 30 });
const uniq = () => Math.random().toString(36).slice(2, 8);

// Alertas de simulacro creadas con la propia aplicación en un contexto SIN grabar: una de 12 h y otra de 1 h (para «Vencida»).
const MSG_HELADA = `Helada de -12 °C en el altiplano de Oruro esta madrugada (simulacro ${uniq()}).`;
const MSG_VENCE = `Lluvias intensas en Cochabamba durante la próxima hora (simulacro ${uniq()}).`;
let idHelada;
{
  const ctx = await browser.newContext({ locale: 'es-BO' });
  const p = await ctx.newPage(); p.setDefaultTimeout(15000);
  await p.goto(`${WEB}/login`);
  await p.locator('#login-email').fill(PUBLICADOR[0]); await p.locator('#login-password').fill(PUBLICADOR[1]);
  await p.click('button[type=submit]'); await p.waitForURL('**/admin');
  const publicar = (cuerpo) => p.evaluate(async (b) => {
    const h = async () => ({ 'Content-Type': 'application/json', 'X-CSRF-Token': (await (await fetch('/api/v1/auth/csrf')).json()).csrfToken });
    const d = await fetch('/api/v1/drafts', { method: 'POST', headers: await h(), body: JSON.stringify(b) });
    if (d.status !== 201) throw new Error(`borrador ${d.status}`);
    const id = (await d.json()).draft.id;
    const r = await fetch(`/api/v1/drafts/${id}/publish`, { method: 'POST', headers: await h() });
    if (r.status !== 201) throw new Error(`publicar ${r.status}: ¿firmante en marcha?`);
    return (await r.json()).alerta.id;
  }, cuerpo);
  idHelada = await publicar({ tipo: 'HELADA', zona: { departamento: 'ORURO', municipio: null }, severidad: 'AMARILLA', mensaje: MSG_HELADA, vigenciaHoras: 12 });
  await publicar({ tipo: 'LLUVIAS_INTENSAS', zona: { departamento: 'COCHABAMBA', municipio: 'Quillacollo' }, severidad: 'NARANJA', mensaje: MSG_VENCE, vigenciaHoras: 1 });
  await ctx.close();
}

// ---------- Grabación ----------
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  recordVideo: { dir: OUT, size: { width: 1280, height: 720 } },
  locale: 'es-BO',
  serviceWorkers: 'allow',
});
await context.addInitScript(() => {
  // Cada recarga completa mostraba ~1 s de blanco del navegador antes de pintar: se adelanta el fondo de la app.
  const fondo = () => {
    if (!document.documentElement) return false;
    const s = document.createElement('style');
    s.textContent = 'html{background:#f5f6f8}';
    document.documentElement.appendChild(s);
    return true;
  };
  if (!fondo()) { const o = new MutationObserver(() => { if (fondo()) o.disconnect(); }); o.observe(document, { childList: true }); }
  const css = 'position:fixed;left:0;right:0;z-index:2147483647;font-family:Segoe UI,Arial,sans-serif;pointer-events:none;';
  const montar = (id) => { let el = document.getElementById(id); if (!el) { el = document.createElement('div'); el.id = id; document.documentElement.appendChild(el); } return el; };
  window.__cap = (titulo, texto) => {
    const el = montar('__cap');
    el.style.cssText = `${css}bottom:0;padding:12px 28px 14px;background:rgba(7,25,47,.92);color:#fff;border-top:4px solid #0ea5e9;`;
    el.innerHTML = `<div style="font-size:21px;font-weight:800">${titulo}</div>${texto ? `<div style="font-size:15px;color:#cbd5e1;margin-top:3px">${texto}</div>` : ''}`;
  };
  // Cronómetro visible para la ventana de P14 (la cifra oficial la mide el laboratorio).
  window.__reloj = () => {
    const t0 = performance.now(); const el = montar('__reloj');
    el.style.cssText = `${css}left:auto;right:18px;top:14px;padding:10px 18px;border-radius:10px;background:rgba(7,25,47,.92);color:#fbbf24;font:700 26px Consolas,monospace;border:2px solid #f59e0b;`;
    window.__relojId = setInterval(() => { el.textContent = `t = ${((performance.now() - t0) / 1000).toFixed(1)} s`; }, 100);
  };
  window.__sinReloj = () => { clearInterval(window.__relojId); document.getElementById('__reloj')?.remove(); };
});
await context.clock.install({ time: new Date() });
const page = await context.newPage();
page.setDefaultTimeout(30000);

const decir = async (t, x = '', d = 3000) => { await page.evaluate(([a, b]) => window.__cap(a, b), [t, x]); await page.waitForTimeout(d); };
const sinCap = () => page.evaluate(() => document.getElementById('__cap')?.remove());
const resaltar = async (loc) => { await loc.scrollIntoViewIfNeeded(); await loc.evaluate((el) => { el.style.outline = '4px solid #f59e0b'; el.style.outlineOffset = '2px'; }); await page.waitForTimeout(600); };
const bajar = async (px, pasos = 6) => { for (let i = 0; i < pasos; i++) { await page.mouse.wheel(0, px / pasos); await page.waitForTimeout(150); } };
// Mensaje completo: lleva un código único; con un prefijo coincidiría con alertas de simulacro de días anteriores.
const tarjeta = (texto) => page.locator('li.alerta-item', { hasText: texto });
const porId = (id) => page.locator(`li.alerta-item:has(a[href="/alertas/${id}"])`);
const estado = (loc, e, timeout = 60_000) => loc.locator(`.badge.estado-${e}`).waitFor({ timeout });
const evidencia = () => page.getByRole('heading', { name: 'Evidencia de verificación' }).waitFor({ timeout: 20000 });

async function entrar([email, pass]) {
  await page.goto(`${WEB}/login`);
  await page.locator('#login-email').pressSequentially(email, { delay: 30 });
  await page.locator('#login-password').pressSequentially(pass, { delay: 20 });
  await page.waitForTimeout(300);
  await page.click('button[type=submit]');
}
// «Ingresar» aparece en el menú solo cuando la sesión ya está cerrada.
async function salir() { await page.getByRole('button', { name: 'Salir' }).click(); await page.getByRole('link', { name: 'Ingresar' }).waitFor(); await page.waitForTimeout(500); }
// Tras iniciar sesión la app puede volver a la última página visitada: vale cualquier ruta bajo /admin.
const enPanel = () => page.waitForURL(/\/admin(\/|$)/);

// 1. Consulta ciudadana: sin iniciar sesión
await page.goto(`${WEB}/alertas`);
await tarjeta(MSG_HELADA).waitFor({ timeout: 20000 });
await decir('Consulta ciudadana · sin iniciar sesión', 'Cada alerta se verifica en el navegador del ciudadano con Web Crypto', 3500);
await resaltar(tarjeta(MSG_HELADA));
await decir('Alerta VIGENTE', 'Firma válida, clave autorizada, sin cancelar, sin vencer y con estado firmado fresco', 3800);
await page.getByLabel('Departamento').selectOption({ label: 'Oruro' }).catch(() => undefined);
await decir('Filtros por departamento y nivel', '', 2200);
await page.getByLabel('Departamento').selectOption({ index: 0 }).catch(() => undefined);
await page.goto(`${WEB}/alertas/${idHelada}`);
await evidencia();
await decir('Detalle con el panel de evidencia', 'Cada comprobación que hizo el navegador, en orden', 3000);
await bajar(450);
await decir('Manifiesto · firma · clave · eventos · cancelación · vigencia · estado fresco', '', 3000);
await page.goto(`${WEB}/laboratorio/criptografia`);
await decir('Laboratorio criptográfico', 'ECDSA P-256, SHA-256 y JSON canónico (RFC 8785) con Web Crypto', 3500);

// 2. Emisor: crear, publicar y cancelar
await entrar(PUBLICADOR);
await enPanel();
await decir('Emisor · inicia sesión', 'Su rol solo le permite crear, publicar y cancelar SUS alertas', 3000);
await page.goto(`${WEB}/admin/borradores`);
await page.locator('#new-draft-title').waitFor();
await decir('Crea un borrador con los campos oficiales de Bolivia', '', 1800);
const mensaje = `Granizada intensa prevista en El Alto esta tarde: resguárdese (simulacro ${uniq()}).`;
await page.selectOption('#draft-tipo', 'GRANIZADA');
await page.selectOption('#draft-departamento', 'LA_PAZ');
await page.locator('#draft-municipio').pressSequentially('El Alto', { delay: 40 });
await page.selectOption('#draft-severidad', 'ROJA');
await page.locator('#draft-mensaje').pressSequentially(mensaje, { delay: 16 });
await page.fill('#draft-vigencia', '6');
await page.waitForTimeout(500);
await page.click('form button[type=submit]');
const item = page.locator('.draft-list li', { hasText: mensaje });
await item.waitFor({ timeout: 15000 });
await resaltar(item.getByRole('button', { name: /Publicar borrador/ }));
await decir('Publica', 'Un proceso firmante aislado firma la alerta: la API nunca ve la clave privada', 2800);
const [publicada] = await Promise.all([
  page.waitForResponse((r) => /\/publish$/.test(r.url()) && r.request().method() === 'POST'),
  item.getByRole('button', { name: /Publicar borrador/ }).click(),
]);
const idNueva = (await publicada.json()).alerta.id;
await page.locator('p.alert.ok code').waitFor({ timeout: 15000 });
await decir('Publicada · queda inmutable', '', 2200);
await page.goto(`${WEB}/alertas/${idNueva}`);
await evidencia();
await decir('La alerta recién publicada se verifica VIGENTE', '', 2600);
await page.goto(`${WEB}/admin/borradores`);
const itemNuevo = page.locator('.draft-list li', { hasText: mensaje });
await resaltar(itemNuevo.getByRole('button', { name: /Cancelar la alerta/ }));
await decir('Cancela su alerta', 'La cancelación es un evento firmado que incluye el hash de la alerta', 2600);
await itemNuevo.getByRole('button', { name: /Cancelar la alerta/ }).click();
await itemNuevo.getByRole('button', { name: 'Sí, cancelar alerta' }).click();
await itemNuevo.getByText('Cancelada').waitFor({ timeout: 15000 });
await page.goto(`${WEB}/alertas/${idNueva}`);
await page.getByText('Cancelación aceptada').waitFor({ timeout: 20000 });
await decir('Alerta CANCELADA', 'El historial muestra la cancelación verificada', 3000);
await salir();

// 3. Administrador
await entrar(ADMIN);
await enPanel();
await decir('Administrador · panel', 'Puede suspender cuentas y leer usuarios, borradores y auditoría; no publica alertas', 3600);
await page.goto(`${WEB}/admin/usuarios`);
const fila2 = page.locator('tr', { hasText: SUSPENDIDO[0] });
await fila2.waitFor();
await resaltar(fila2);
await decir('Usuarios · suspender una cuenta', 'En su propia fila no hay botón: nadie puede suspenderse a sí mismo', 3000);
// La cuenta suspendida se reactiva SIEMPRE, aunque el recorrido falle a mitad.
async function reactivarSuspendido() {
  await entrar(ADMIN);
  await enPanel();
  await page.goto(`${WEB}/admin/usuarios`);
  const f = page.locator('tr', { hasText: SUSPENDIDO[0] });
  await resaltar(f);
  await f.getByRole('button', { name: /Reactivar/ }).click();
  await f.getByText('ACTIVE').waitFor();
}
let suspendida = false;
try {
  await fila2.getByRole('button', { name: /Suspender/ }).click();
  suspendida = true;
  await fila2.getByText('DISABLED').waitFor();
  await decir('Cuenta del emisor suspendida', 'Pierde sus sesiones abiertas y no puede iniciar sesión', 2800);
  await salir();
  await entrar(SUSPENDIDO);
  await page.waitForTimeout(2500);
  await decir('El emisor suspendido intenta entrar y no puede', '', 3000);
  await reactivarSuspendido();
  suspendida = false;
  await decir('Cuenta reactivada', 'Vuelve a poder iniciar sesión', 2600);
} finally {
  if (suspendida) {
    try { await reactivarSuspendido(); } catch (e) { console.error(`[AVISO] La cuenta del emisor suspendido puede seguir suspendida: reactívala en /admin/usuarios (${e.message})`); }
  }
}
await page.goto(`${WEB}/admin/borradores-todos`);
await page.getByRole('heading', { name: 'Borradores de todos los emisores' }).waitFor();
await page.waitForTimeout(1200);
await decir('Borradores de todos los emisores · solo lectura', 'Con el correo de cada emisor; sin publicar, cancelar ni editar', 3600);
await bajar(300, 4);
await page.goto(`${WEB}/admin/auditoria`);
await page.getByRole('heading', { name: 'Auditoría' }).waitFor();
await page.waitForTimeout(1200);
await decir('Auditoría · registro de todas las acciones', 'Incluye el cambio de estado de la cuenta que acaba de ocurrir', 3600);
await salir();

// 4. Auditor
await entrar(AUDITOR);
await enPanel();
await decir('Auditor · panel', 'Lee usuarios, borradores y auditoría, y verifica la cadena; no modifica nada', 3600);
await page.goto(`${WEB}/admin/usuarios`);
await page.getByRole('heading', { name: 'Usuarios' }).waitFor();
await page.waitForTimeout(1000);
await decir('Usuarios · solo lectura', 'No tiene botones para suspender cuentas', 2800);
await page.goto(`${WEB}/admin/borradores-todos`);
await page.getByRole('heading', { name: 'Borradores de todos los emisores' }).waitFor();
await page.waitForTimeout(1000);
await decir('Borradores de todos los emisores · solo lectura', '', 2600);
await page.goto(`${WEB}/admin/auditoria`);
const verificar = page.getByRole('button', { name: 'Verificar cadena de auditoría' });
await resaltar(verificar);
await decir('Verifica la cadena de auditoría', 'Recalcula el HMAC de cada fila en el servidor', 2400);
await verificar.click();
await page.locator('.alert.ok, .alert.error').first().waitFor({ timeout: 30000 });
await page.evaluate(() => window.scrollTo(0, 0));
await decir('Resultado de la verificación', 'Filas encadenadas, última fila y aviso sobre los checkpoints externos', 4200);
await salir();

// 5. Ataque por proxy: el contenido alterado no se muestra
await page.goto(`${PROXY}/alertas`);
await page.getByText(/Manipulada/).first().waitFor({ timeout: 25000 });
await decir('Un proxy en medio altera las alertas → MANIPULADA', 'La firma ya no coincide y el contenido no se muestra', 4000);
await page.goto(`${PROXY}/alertas/${idHelada}`);
await evidencia();
await decir('La evidencia lo explica', 'Manifiesto correcto; firma de la alerta inválida: los bytes recibidos no son los firmados', 3800);

// 6. Revocación y rotación de clave EN VIVO (laboratorio P14, clave A revocada y clave B activa)
await page.goto(`${WEB_LAB}/alertas`);
await estado(porId(ID_A), 'vigente'); await estado(porId(ID_B), 'no-confiable');
await decir('Manifiesto v1 · la clave A está activa', 'Alerta firmada con A: VIGENTE · alerta firmada con B: NO CONFIABLE', 3600);
await labPost('/__lab/manifest/v2');
await page.evaluate(() => window.__reloj());
await decir('El servidor empieza a servir el manifiesto v2', 'Revoca la clave A y activa la B; la PWA lo pide sola cada 30 s', 3500);
await sinCap();
await estado(porId(ID_A), 'no-confiable', 60_000);
const fin = await labPost('/__lab/mark');
await page.evaluate(() => window.__sinReloj());
await resaltar(porId(ID_A));
await decir(`Clave A revocada → NO CONFIABLE · ${(fin.elapsedMs / 1000).toFixed(1)} s después`, 'La alerta firmada con B pasa a VIGENTE', 4200);
await labPost('/__lab/manifest/v1');
await page.goto(`${WEB_LAB}/alertas`);
await estado(porId(ID_A), 'no-comprobable'); await estado(porId(ID_B), 'no-comprobable');
await decir('Rollback: la red entrega otra vez el manifiesto v1', 'La versión no puede bajar de la ya vista: ambas pasan a NO COMPROBABLE', 4200);

// 7. Sin conexión y alerta vencida (la aplicación real)
await page.goto(`${WEB}/alertas`);
await estado(tarjeta(MSG_HELADA), 'vigente', 20000);
await decir('Sin conexión', 'Cortamos la red…', 2200);
await context.setOffline(true);
await context.clock.fastForward(11 * 60 * 1000);
await estado(tarjeta(MSG_HELADA), 'no-comprobable', 20000);
await resaltar(tarjeta(MSG_HELADA));
await decir('NO COMPROBABLE', 'Pasaron más de 10 minutos sin un estado firmado fresco: la PWA no afirma que siga vigente', 4200);
await context.setOffline(false);
await context.clock.fastForward(60 * 60 * 1000);
await page.goto(`${WEB}/alertas`);
await estado(tarjeta(MSG_VENCE), 'vencida', 20000);
await resaltar(tarjeta(MSG_VENCE));
await decir('Alerta VENCIDA', 'La firma sigue siendo válida, pero la alerta ya no está vigente', 4200);
await sinCap();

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
process.exit(0);
