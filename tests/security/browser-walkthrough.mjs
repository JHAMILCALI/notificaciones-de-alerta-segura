#!/usr/bin/env node
/**
 * Recorrido de la PWA en Google Chrome real (headless) contra la API real (S3-43): login y cookies HttpOnly,
 * CSRF desde la UI, crear un borrador con el formulario de Bolivia (D-4), PUBLICAR y CANCELAR desde la UI,
 * verificación en el navegador con capturas de los 6 estados (VIGENTE, VENCIDA, CANCELADA, MANIPULADA,
 * NO CONFIABLE y NO COMPROBABLE), laboratorio criptográfico con Web Crypto nativo y vista móvil.
 *
 * Requisitos (no arranca servicios): Chrome; la pila en marcha (BD, firmante, API con manifiesto) y la web
 * servida en `--web` (por defecto http://localhost:5173; `vite preview` o `pnpm dev:web` con la API como
 * destino del proxy). Credenciales: emisor 1 del seed (.env), que debe figurar en `emisores_autorizados`.
 * Los estados MANIPULADA y NO CONFIABLE se provocan alterando la respuesta de la API en el navegador
 * (`page.route`); VENCIDA y NO COMPROBABLE adelantando el reloj (`page.clock`). Nada se toca en el servidor.
 *
 * Uso: node tests/security/browser-walkthrough.mjs [--web http://localhost:5173] [--out docs/evidence/g3/recorrido]
 * Salida: capturas PNG + resultado.json.
 */
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { Client, boliviaDraft, env, requireEnv, root, uniq } from './lib/harness.mjs';
import { BROWSER_DRAFT } from './test-data.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const WEB = arg('--web', env.G3_WEB ?? 'http://localhost:5173');
const API = `${WEB}/api/v1`;
const out = arg('--out', join(root, 'docs', 'evidence', 'g3', 'recorrido'));
const V = await import(pathToFileURL(join(root, 'packages', 'verification', 'dist', 'index.js')).href);
mkdirSync(out, { recursive: true });

const steps = [];
const consoleErrors = [];
let shot = 0;
function check(step, ok, observed, screenshot) {
  steps.push({ step, result: ok ? 'OK' : 'FALLO', observed, ...(screenshot ? { screenshot } : {}) });
  console.log(`  ${ok ? '✔' : '✘'} ${step} — ${observed}`);
  return ok;
}
async function capture(page, name) {
  const file = `${String(++shot).padStart(2, '0')}-${name}.png`;
  await page.screenshot({ path: join(out, file), fullPage: true });
  return file;
}

// ---------- Utilidades para provocar estados (todo del lado del navegador) ----------
const decode = (envelope) => JSON.parse(Buffer.from(envelope.payload_canonico, 'base64url').toString('utf8'));
const sha256Hex = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** Altera el payload y recalcula el hash, pero conserva la firma original: la firma ya no corresponde. */
function tamper(envelope, mutate) {
  const payload = decode(envelope);
  mutate(payload);
  const bytes = Buffer.from(V.canonicalize(payload), 'utf8');
  return { ...envelope, payload_canonico: bytes.toString('base64url'), hash_payload: sha256Hex(bytes) };
}

/** La misma alerta firmada con una clave ajena (válida, pero que no figura en el manifiesto). */
async function signedByStranger(envelope) {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const { kty, crv, x, y } = publicKey.export({ format: 'jwk' });
  const keyId = await V.computeKid({ kty, crv, x, y });
  const bytes = Buffer.from(V.canonicalize({ ...decode(envelope), key_id: keyId }), 'utf8');
  return {
    payload_canonico: bytes.toString('base64url'),
    hash_payload: sha256Hex(bytes),
    firma: sign('sha256', bytes, { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url'),
    key_id: keyId,
  };
}

/** Responde GET /alerts/:id con la alerta modificada por `edit`. */
async function interceptDetail(page, id, edit) {
  await page.route(`**/api/v1/alerts/${id}`, async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    await edit(json.alerta);
    await route.fulfill({ response, json });
  });
}

const issuer = new Client('emisor1', API);
async function publishViaApi(label, overrides = {}) {
  let r = await issuer.request('POST', '/drafts', { body: boliviaDraft(`Alerta G3 ${label} ${uniq()}: simulacro de laboratorio, no es una alerta real.`, overrides) });
  if (r.status !== 201) throw new Error(`Borrador no creado (${r.status})`);
  r = await issuer.request('POST', `/drafts/${r.json.draft.id}/publish`);
  if (r.status !== 201) throw new Error(`Alerta no publicada (${r.status} ${r.json?.code}): ¿firmante y manifiesto en marcha?`);
  return r.json.alerta;
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const version = browser.version();
const newContext = async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'es-BO' });
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  page.on('pageerror', (e) => consoleErrors.push(String(e)));
  return { context, page };
};
const states = {};
async function showState(page, name, label, id, file) {
  await page.goto(`${WEB}/alertas/${id}`);
  await page.getByRole('heading', { name: 'Evidencia de verificación' }).waitFor({ timeout: 20000 });
  await page.locator('.alerta-estado .badge.estado', { hasText: label }).first().waitFor({ timeout: 20000 });
  states[name] = await capture(page, file);
  return states[name];
}

const { context, page } = await newContext();
try {
  const health = await fetch(`${API}/health`).then((r) => r.json()).catch((e) => ({ error: String(e) }));
  if (health.status !== 'ok') throw new Error(`La API no responde sana en ${API} (${JSON.stringify(health)}); ¿está en marcha y ${WEB} apunta a ella?`);

  // 1. Inicio público: «/» redirige a la consulta ciudadana
  await page.goto(WEB + '/');
  await page.waitForURL('**/alertas', { timeout: 10000 });
  await page.getByRole('heading', { name: 'Alertas oficiales verificables' }).waitFor();
  check('«/» redirige a /alertas (consulta ciudadana)', page.url().endsWith('/alertas'), await page.locator('h1').first().innerText(), await capture(page, 'inicio-alertas'));

  // 2. Ruta protegida sin sesión (/panel redirige a /admin, que pide iniciar sesión)
  await page.goto(WEB + '/panel');
  await page.waitForURL('**/login**', { timeout: 10000 });
  check('/panel sin sesión termina en /login', page.url().includes('/login'), page.url(), await capture(page, 'panel-sin-sesion-redirige'));

  // 3. Contraseña errónea
  await page.fill('#login-email', requireEnv('SEED_ISSUER1_EMAIL'));
  await page.fill('#login-password', 'contraseña-incorrecta-123');
  await page.click('button[type=submit]');
  const alert = page.locator('form [role=alert]');
  await alert.filter({ hasText: /./ }).waitFor({ timeout: 10000 });
  const alertText = await alert.innerText();
  check('Contraseña errónea: mensaje genérico (401)', alertText.length > 0 && !/no existe/i.test(alertText), alertText, await capture(page, 'login-error-generico'));
  check('El campo contraseña se limpia tras el error', (await page.inputValue('#login-password')) === '', 'vacío');

  // 4. Login correcto
  await page.fill('#login-email', requireEnv('SEED_ISSUER1_EMAIL'));
  await page.fill('#login-password', requireEnv('SEED_ISSUER1_PASSWORD'));
  await page.click('button[type=submit]');
  await page.waitForURL('**/admin', { timeout: 15000 });
  await page.locator('#panel-title').waitFor();
  const panelText = await page.locator('main').innerText();
  check('Login emisor 1 → /admin con rol y permisos', /ISSUER|Emisor/i.test(panelText) && /alerts:publish/.test(panelText) && /alerts:cancel/.test(panelText), panelText.split('\n').slice(0, 8).join(' | '), await capture(page, 'panel-emisor'));

  const cookies = await context.cookies(WEB);
  const session = cookies.find((c) => c.name === 'as_session');
  check('Cookie as_session HttpOnly + SameSite=Strict en el navegador', !!session && session.httpOnly && session.sameSite === 'Strict', session ? `httpOnly=${session.httpOnly} sameSite=${session.sameSite} path=${session.path}` : 'ausente');
  const jsView = await page.evaluate(() => ({ cookie: document.cookie, keys: Object.keys(localStorage), ss: sessionStorage.length }));
  const allowedKeys = new Set(['as_manifest_version_max', 'as_last_alerts']);
  check(
    'JavaScript no ve la sesión ni el CSRF; localStorage solo guarda la versión del manifiesto y las últimas alertas',
    !/as_session|as_csrf/.test(jsView.cookie) && jsView.keys.every((k) => allowedKeys.has(k)) && jsView.ss === 0,
    `document.cookie="${jsView.cookie}" localStorage=[${jsView.keys.join(', ')}] sessionStorage=${jsView.ss}`,
  );

  // 5. Crear un borrador con el formulario de Bolivia (POST con CSRF desde el navegador)
  await page.goto(WEB + '/admin/borradores');
  await page.locator('#new-draft-title').waitFor();
  const mensaje = BROWSER_DRAFT.mensaje(new Date().toISOString().slice(11, 19));
  await page.selectOption('#draft-tipo', 'LLUVIAS_INTENSAS');
  await page.selectOption('#draft-departamento', 'COCHABAMBA');
  await page.fill('#draft-municipio', 'Quillacollo');
  await page.selectOption('#draft-severidad', 'NARANJA');
  await page.fill('#draft-mensaje', mensaje);
  await page.fill('#draft-vigencia', '12');
  const [created] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/v1/drafts') && r.request().method() === 'POST'),
    page.click('form button[type=submit]'),
  ]);
  const sentCsrf = created.request().headers()['x-csrf-token'];
  const item = page.locator('.draft-list li', { hasText: mensaje });
  await item.waitFor({ timeout: 10000 });
  check('Crear borrador desde la UI: 201 con X-CSRF-Token y aparece en la lista', created.status() === 201 && !!sentCsrf, `POST /drafts ${created.status()}, X-CSRF-Token ${sentCsrf ? 'enviado' : 'ausente'}`, await capture(page, 'borrador-creado'));

  // 6. Publicar desde la UI (firma en el firmante aislado; 201 con el id de la alerta)
  const [published] = await Promise.all([
    page.waitForResponse((r) => /\/drafts\/[0-9a-f-]{36}\/publish$/.test(r.url()) && r.request().method() === 'POST'),
    item.getByRole('button', { name: /Publicar borrador/ }).click(),
  ]);
  const alertaId = (await published.json()).alerta?.id;
  await page.locator('p.alert.ok code').waitFor({ timeout: 15000 });
  check('Publicar desde la UI: 201 con X-CSRF-Token y se muestra el identificador de la alerta', published.status() === 201 && !!published.request().headers()['x-csrf-token'] && !!alertaId, `POST /publish ${published.status()}; alerta ${alertaId}`, await capture(page, 'borrador-publicado'));

  // 7. Estado VIGENTE verificado en el navegador (vista pública, otro contexto sin sesión)
  const pub = await newContext();
  await showState(pub.page, 'VIGENTE', 'Vigente', alertaId, 'estado-1-vigente');
  const vigenteBody = await pub.page.locator('main').innerText();
  check('Estado VIGENTE: la alerta publicada se verifica en el navegador (7 comprobaciones ✅)', /Vigente/.test(vigenteBody) && (vigenteBody.match(/✅/g) ?? []).length === 7, `${(vigenteBody.match(/✅/g) ?? []).length}×✅`, states.VIGENTE);

  // 8. Cancelar desde la UI → CANCELADA
  await item.getByRole('button', { name: /Cancelar la alerta/ }).click();
  const [cancelled] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith(`/api/v1/alerts/${alertaId}/cancel`) && r.request().method() === 'POST'),
    item.getByRole('button', { name: 'Sí, cancelar alerta' }).click(),
  ]);
  await item.getByText('Cancelada').waitFor({ timeout: 15000 });
  check('Cancelar desde la UI (con confirmación): 201 con X-CSRF-Token', cancelled.status() === 201 && !!cancelled.request().headers()['x-csrf-token'], `POST /cancel ${cancelled.status()}`, await capture(page, 'alerta-cancelada-en-panel'));
  await showState(pub.page, 'CANCELADA', 'Cancelada', alertaId, 'estado-2-cancelada');
  const cancelBody = await pub.page.locator('main').innerText();
  check('Estado CANCELADA: el detalle público verifica la cancelación y muestra el historial', /Cancelación aceptada/.test(cancelBody), 'insignia «Cancelada» + «Cancelación aceptada»', states.CANCELADA);
  await pub.context.close();

  // 9. Los otros cuatro estados, con alertas publicadas por API y datos alterados solo en el navegador
  const apiLogin = await issuer.login(requireEnv('SEED_ISSUER1_EMAIL'), requireEnv('SEED_ISSUER1_PASSWORD'));
  if (apiLogin.status !== 200) throw new Error(`Login por API del emisor 1 falló (${apiLogin.status})`);
  {
    const vence = await publishViaApi('VENCIDA', { vigenciaHoras: 1 });
    const { context: c, page: p } = await newContext();
    await p.clock.install({ time: new Date() });
    await p.goto(`${WEB}/alertas/${vence.id}`);
    await p.locator('.alerta-estado .badge.estado', { hasText: 'Vigente' }).waitFor({ timeout: 20000 });
    await p.clock.fastForward(60 * 60 * 1000 + 90 * 1000);
    await p.locator('.alerta-estado .badge.estado', { hasText: 'Vencida' }).waitFor({ timeout: 20000 });
    states.VENCIDA = await capture(p, 'estado-3-vencida');
    check('Estado VENCIDA: reloj adelantado más allá de expira_en', true, 'insignia «Vencida»', states.VENCIDA);
    await c.close();
  }
  {
    const original = await publishViaApi('MANIPULADA');
    const { context: c, page: p } = await newContext();
    await interceptDetail(p, original.id, (a) => {
      a.alerta = tamper(a.alerta, (d) => { d.mensaje = 'Evacuen de inmediato hacia el río (mensaje alterado por un intermediario).'; });
    });
    await showState(p, 'MANIPULADA', 'Manipulada', original.id, 'estado-4-manipulada');
    const body = await p.locator('main').innerText();
    check('Estado MANIPULADA: mensaje alterado con un ESTADO válido; no se muestra el texto alterado', !/Evacuen de inmediato/.test(body) && /❌/.test(body), 'insignia «Manipulada», firma ❌', states.MANIPULADA);
    await c.close();
  }
  {
    const original = await publishViaApi('NO-CONFIABLE');
    const { context: c, page: p } = await newContext();
    await interceptDetail(p, original.id, async (a) => { a.alerta = await signedByStranger(a.alerta); });
    await showState(p, 'NO_CONFIABLE', 'No confiable', original.id, 'estado-5-no-confiable');
    check('Estado NO CONFIABLE: firma válida de una clave que no está en el manifiesto', true, 'insignia «No confiable»', states.NO_CONFIABLE);
    await c.close();
  }
  {
    const original = await publishViaApi('NO-COMPROBABLE');
    const { context: c, page: p } = await newContext();
    await p.clock.install({ time: new Date() });
    await p.goto(`${WEB}/alertas/${original.id}`);
    await p.locator('.alerta-estado .badge.estado', { hasText: 'Vigente' }).waitFor({ timeout: 20000 });
    await c.setOffline(true);
    await p.clock.fastForward(11 * 60 * 1000); // el ESTADO firmado dura 10 min y no hay red para renovarlo
    await p.locator('.alerta-estado .badge.estado', { hasText: 'No comprobable' }).waitFor({ timeout: 20000 });
    states.NO_COMPROBABLE = await capture(p, 'estado-6-no-comprobable');
    check('Estado NO COMPROBABLE: sin red y con el ESTADO caducado', true, 'insignia «No comprobable»', states.NO_COMPROBABLE);
    await c.close();
  }
  check('Capturados los 6 estados distintos', ['VIGENTE', 'VENCIDA', 'CANCELADA', 'MANIPULADA', 'NO_CONFIABLE', 'NO_COMPROBABLE'].every((s) => states[s]), Object.keys(states).join(', '));

  // 10. Laboratorio criptográfico (P13 en el navegador)
  await page.goto(WEB + '/laboratorio/criptografia');
  const summary = page.getByTestId('baseline-summary');
  await summary.filter({ hasText: /verificados/ }).waitFor({ timeout: 15000 });
  const summaryText = await summary.innerText();
  const subtle = await page.evaluate(() => typeof crypto?.subtle?.verify === 'function' && window.isSecureContext);
  check('P13 en Chrome: los vectores firmados en Node verifican con Web Crypto', /^(\d+) de \1 /.test(summaryText) && subtle, `${summaryText}; crypto.subtle nativo=${subtle}`, await capture(page, 'lab-vectores-validos'));
  const result = page.getByTestId('lab-result');
  const readResult = async () => (await result.innerText()).trim();
  const baselineResult = await readResult();
  await page.getByRole('button', { name: 'Alterar un campo' }).click();
  await page.waitForTimeout(400);
  const tampered = await readResult();
  check('Campo alterado → firma rechazada', tampered !== baselineResult, `antes: "${baselineResult}" · después: "${tampered}"`, await capture(page, 'lab-campo-alterado'));
  await page.getByRole('button', { name: 'Restaurar original' }).click();
  await page.waitForTimeout(400);
  const restored = await readResult();
  check('Restaurar original → vuelve a verificar', restored === baselineResult, `"${restored}"`);

  // 11. Vista móvil (360 px)
  await page.setViewportSize({ width: 360, height: 780 });
  for (const [name, path, ready] of [
    ['Listado de alertas', '/alertas', 'h1'],
    ['Panel', '/admin', '#panel-title'],
    ['Borradores', '/admin/borradores', '#new-draft-title'],
  ]) {
    await page.goto(WEB + path);
    await page.locator(ready).first().waitFor();
    await page.waitForTimeout(300);
    const o = await overflow(page);
    check(`${name} a 360 px sin desbordamiento horizontal`, o <= 0, `${o}px`, await capture(page, `movil-360-${path.replace(/\W+/g, '-').replace(/^-|-$/g, '')}`));
  }
  await page.setViewportSize({ width: 1280, height: 860 });

  // 12. Logout
  await page.goto(WEB + '/admin');
  await page.getByRole('button', { name: /cerrar sesión|salir/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/admin'), { timeout: 10000 });
  await page.goto(WEB + '/admin');
  await page.waitForURL('**/login**', { timeout: 10000 });
  const after = (await context.cookies(WEB)).some((c) => c.name === 'as_session');
  check('Logout: cookie eliminada y /admin vuelve a pedir login', !after && page.url().includes('/login'), `as_session presente=${after}; url=${page.url()}`, await capture(page, 'logout'));
} catch (error) {
  check('Recorrido completo sin excepciones', false, String(error).slice(0, 400), await capture(page, 'error').catch(() => undefined));
} finally {
  const unexpected = consoleErrors.filter((e) => !/status of 40[13]|status of 429|ERR_INTERNET_DISCONNECTED|Failed to fetch|net::ERR/.test(e));
  check('Sin errores inesperados en la consola', unexpected.length === 0, unexpected.length ? unexpected.slice(0, 3).join(' || ') : `${consoleErrors.length} errores esperados (401 del login erróneo / red cortada)`);
  const ok = steps.every((s) => s.result === 'OK');
  writeFileSync(
    join(out, 'resultado.json'),
    JSON.stringify({ at: new Date().toISOString(), browser: `Google Chrome ${version} (headless)`, web: WEB, estados: states, steps, status: ok ? 'APROBADO' : 'NO APROBADO' }, null, 2) + '\n',
  );
  console.log(`\nChrome ${version}: ${ok ? 'APROBADO' : 'NO APROBADO'} (${steps.filter((s) => s.result === 'OK').length}/${steps.length})`);
  await browser.close();
  process.exitCode = ok ? 0 : 1;
}
