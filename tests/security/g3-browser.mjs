#!/usr/bin/env node
/**
 * Aceptación G3 en Chrome real (headless): P04, P05, P06 y P10 sobre la PWA ciudadana.
 *
 *   P04  clave revocada por el manifiesto (lo emite el laboratorio con `trust-cli rotate --revoke-previous`
 *        sobre una COPIA de la raíz, sin tocar su estado) → NO CONFIABLE
 *   P05  `page.clock` adelantado más allá de `expira_en` → VENCIDA; el panel muestra la firma como válida
 *   P06  alerta cancelada desde la UI → CANCELADA con historial; evento falsificado → rechazado en el detalle
 *   P10  sin red sobre una alerta ya vista → NO COMPROBABLE; el service worker nunca guarda /api
 *
 * Requisitos (el script NO arranca servicios y falla con un mensaje claro si falta alguno):
 *   - Google Chrome instalado.
 *   - PostgreSQL migrado y sembrado, el firmante en marcha y la API sana (`/health`) con `TRUST_MANIFEST_FILE`.
 *   - Web de PRODUCCIÓN servida con `vite preview` (el service worker solo se registra en producción), con
 *     `API_TARGET` apuntando a la API y construida con la raíz ANCLADA igual a la de `--root-dir`.
 *   - Credenciales del emisor 1 del seed (.env); su id debe figurar en `emisores_autorizados` del manifiesto (B1).
 * No toca el estado de versiones del laboratorio: P04 emite el manifiesto de revocación sobre una COPIA de la raíz.
 *
 * Uso: node tests/security/g3-browser.mjs [--web http://localhost:5173] [--root-dir ~/.alertasegura-lab/root]
 *      [--out docs/evidence/g3/navegador]
 * Salida: capturas PNG + resultado.json en la carpeta de evidencias.
 */
import { spawnSync } from 'node:child_process';
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { Client, boliviaDraft, env, requireEnv, root, uniq } from './lib/harness.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const WEB = arg('--web', env.G3_WEB ?? 'http://localhost:5173');
const API = `${WEB}/api/v1`;
const ROOT_DIR = arg('--root-dir', join(homedir(), '.alertasegura-lab', 'root'));
const OUT = arg('--out', join(root, 'docs', 'evidence', 'g3', 'navegador'));
const V = await import(pathToFileURL(join(root, 'packages', 'verification', 'dist', 'index.js')).href);
mkdirSync(OUT, { recursive: true });

const steps = [];
const consoleErrors = [];
let shot = 0;
function check(id, step, ok, observed, screenshot) {
  steps.push({ id, step, result: ok ? 'OK' : 'FALLO', observed, ...(screenshot ? { screenshot } : {}) });
  console.log(`  ${ok ? '✔' : '✘'} [${id}] ${step} — ${observed}`);
  return ok;
}
async function capture(page, name) {
  const file = `${String(++shot).padStart(2, '0')}-${name}.png`;
  await page.screenshot({ path: join(OUT, file), fullPage: true });
  return file;
}

// ---------- Datos: alertas publicadas por el emisor 1 con la API real ----------
const issuer = new Client('emisor1', API);
async function publish(label, overrides = {}) {
  const mensaje = `Alerta G3 ${label} ${uniq()}: simulacro de laboratorio, no es una alerta real.`;
  let r = await issuer.request('POST', '/drafts', { body: boliviaDraft(mensaje, overrides) });
  if (r.status !== 201) throw new Error(`No se pudo crear el borrador (${r.status})`);
  r = await issuer.request('POST', `/drafts/${r.json.draft.id}/publish`);
  if (r.status !== 201) throw new Error(`No se pudo publicar (${r.status} ${r.json?.code}): ¿firmante y manifiesto en marcha?`);
  return { id: r.json.alerta.id, mensaje, publicada: r.json.alerta };
}

/** Manifiesto N+1 que revoca la clave activa, emitido por la CLI sobre una copia de la raíz del laboratorio. */
function revocationManifest(servedVersion) {
  const work = mkdtempSync(join(tmpdir(), 'g3-revoke-'));
  try {
    const copy = join(work, 'root');
    cpSync(ROOT_DIR, copy, { recursive: true });
    const version = servedVersion + 1;
    const r = spawnSync(
      process.execPath,
      [join(root, 'tools', 'trust-cli', 'src', 'main.ts'), 'rotate', '--root-dir', copy, '--version', String(version), '--signer-out', join(work, 'signer'), '--out', join(work, 'manifest.json'), '--revoke-previous'],
      { encoding: 'utf8' },
    );
    if (r.status !== 0) throw new Error(`trust-cli rotate falló: ${r.stderr || r.stdout}`);
    return { version, envelope: JSON.parse(readFileSync(join(work, 'manifest.json'), 'utf8')) };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

/** EVENTO de cancelación bien formado pero firmado por una clave del atacante (no está en el manifiesto). */
function forgedCancelEvent(publicada) {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const { kty, crv, x, y } = publicKey.export({ format: 'jwk' });
  const doc = JSON.parse(Buffer.from(publicada.alerta.payload_canonico, 'base64url').toString('utf8'));
  return (async () => {
    const keyId = await V.computeKid({ kty, crv, x, y });
    const bytes = Buffer.from(
      V.canonicalize({
        tipo_doc: 'EVENTO',
        version: 1,
        key_id: keyId,
        evento_id: randomUUID(),
        alerta_id: doc.alerta_id,
        hash_alerta: publicada.alerta.hash_payload,
        emisor_id: doc.emisor_id,
        accion: 'CANCELACION',
        emitida_en: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
      }),
      'utf8',
    );
    return {
      payload_canonico: bytes.toString('base64url'),
      hash_payload: createHash('sha256').update(bytes).digest('hex'),
      firma: sign('sha256', bytes, { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url'),
      key_id: keyId,
    };
  })();
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const text = (page) => page.locator('main').innerText();
const card = (page, mensaje) => page.locator('li.alerta-item', { hasText: mensaje.slice(0, 40) });

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const version = browser.version();
const newContext = async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'es-BO', serviceWorkers: 'allow' });
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  page.on('pageerror', (e) => consoleErrors.push(String(e)));
  return { context, page };
};

try {
  const health = await fetch(`${API}/health`).then((r) => r.json()).catch((e) => ({ error: String(e) }));
  if (health.status !== 'ok') throw new Error(`La API no responde sana en ${API} (${JSON.stringify(health)}): ¿arrancó con DB, firmante y ${WEB} apunta a ella?`);
  const login = await issuer.login(requireEnv('SEED_ISSUER1_EMAIL'), requireEnv('SEED_ISSUER1_PASSWORD'));
  if (login.status !== 200) throw new Error(`Login del emisor 1 falló (${login.status})`);
  const manifestRes = await new Client('anonimo', API).request('GET', '/trust/manifest');
  if (manifestRes.status !== 200) throw new Error(`GET /trust/manifest respondió ${manifestRes.status}: falta TRUST_MANIFEST_FILE o el manifiesto`);
  const rootJwk = JSON.parse(readFileSync(join(ROOT_DIR, 'root.public.jwk.json'), 'utf8'));
  const served = await V.verifyManifest({ envelope: manifestRes.json?.manifiesto, rootJwk, ahora: new Date(), versionMinima: 1 }).catch((e) => {
    throw new Error(`El manifiesto servido no verifica con la raíz de ${ROOT_DIR} (${e.code ?? e.message}): ¿es la misma raíz anclada en la web?`);
  });
  console.log(`Manifiesto v${served.version} verificado con la raíz del laboratorio; clave activa ${served.key_id_activo}`);

  const alertaVigente = await publish('P10');
  const alertaVence = await publish('P05', { vigenciaHoras: 1 });
  const alertaCancelar = await publish('P06-cancelar');
  const alertaFalsa = await publish('P06-falsificado');

  // ---------------- Estado base: VIGENTE verificado en el navegador ----------------
  {
    const { context, page } = await newContext();
    await page.goto(`${WEB}/alertas`);
    await card(page, alertaVigente.mensaje).waitFor({ timeout: 20000 });
    const body = await card(page, alertaVigente.mensaje).innerText();
    check('BASE', 'La alerta publicada se verifica en el navegador y se ve VIGENTE con su texto', /Vigente/.test(body), body.replace(/\s+/g, ' ').slice(0, 160), await capture(page, 'base-vigente'));
    await page.setViewportSize({ width: 360, height: 780 });
    await page.waitForTimeout(300);
    const o1 = await overflow(page);
    check('BASE', 'Listado a 360 px sin desbordamiento horizontal', o1 <= 0, `${o1}px`, await capture(page, 'listado-movil-360'));
    await page.goto(`${WEB}/alertas/${alertaVigente.id}`);
    await page.getByRole('heading', { name: 'Evidencia de verificación' }).waitFor({ timeout: 20000 });
    const o2 = await overflow(page);
    const evid = await page.locator('.evidencia-lista').first().innerText();
    check('BASE', 'Detalle con evidencia: 7 comprobaciones con ✅ y sin desbordamiento a 360 px', (evid.match(/✅/g) ?? []).length === 7 && o2 <= 0, `${(evid.match(/✅/g) ?? []).length}×✅; ${o2}px`, await capture(page, 'detalle-evidencia-movil'));
    await context.close();
  }

  // ---------------- P04: clave revocada → NO CONFIABLE ----------------
  {
    const rev = revocationManifest(served.version);
    const { context, page } = await newContext();
    await page.route('**/api/v1/trust/manifest', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ manifiesto: rev.envelope }) }));
    await page.goto(`${WEB}/alertas`);
    await page.getByText(/No confiable/).first().waitFor({ timeout: 20000 });
    const c = card(page, alertaVigente.mensaje);
    const hidden = (await c.count()) === 0; // el contenido de una alerta no confiable no se muestra
    const body = await text(page);
    check('P04', `Manifiesto v${rev.version} que revoca la clave del firmante → las alertas pasan a NO CONFIABLE`, /No confiable/.test(body) && !/Vigente/.test(body), 'insignia «No confiable», ninguna «Vigente»', await capture(page, 'p04-no-confiable'));
    check('P04', 'No se muestra el contenido de una alerta no confiable', hidden && !body.includes(alertaVigente.mensaje.slice(0, 40)), hidden ? 'sin texto de la alerta' : 'el texto sigue visible');
    await page.goto(`${WEB}/alertas/${alertaVigente.id}`);
    await page.getByRole('heading', { name: 'Evidencia de verificación' }).waitFor({ timeout: 20000 });
    const evid = await page.locator('.evidencia-lista').first().innerText();
    check('P04', 'Evidencia: la firma era válida pero la clave de confianza falla (❌ «revocada»)', /Firma de la alerta[\s\S]*?✅|✅[\s\S]*?Firma de la alerta/.test(evid) && /revocada/i.test(evid), evid.replace(/\s+/g, ' ').slice(0, 200), await capture(page, 'p04-evidencia'));
    const stored = await page.evaluate(() => localStorage.getItem('as_manifest_version_max'));
    check('P04', 'La versión máxima recordada es la del manifiesto verificado', stored === String(rev.version), `as_manifest_version_max=${stored}`);
    await context.close();
  }

  // ---------------- P05: reloj adelantado → VENCIDA ----------------
  {
    const { context, page } = await newContext();
    await page.clock.install({ time: new Date() });
    await page.goto(`${WEB}/alertas`);
    await card(page, alertaVence.mensaje).waitFor({ timeout: 20000 });
    const antes = await card(page, alertaVence.mensaje).innerText();
    check('P05', 'Antes de adelantar el reloj la alerta de 1 h está VIGENTE', /Vigente/.test(antes), antes.replace(/\s+/g, ' ').slice(0, 80));
    await page.clock.fastForward(60 * 60 * 1000 + 90 * 1000); // 1 h + 90 s: dispara el refresco de 30 s
    await card(page, alertaVence.mensaje).getByText(/Vencida/).waitFor({ timeout: 20000 });
    check('P05', 'Reloj adelantado más allá de expira_en → VENCIDA', true, 'insignia «Vencida»', await capture(page, 'p05-vencida'));
    await page.goto(`${WEB}/alertas/${alertaVence.id}`);
    await page.clock.fastForward(60 * 60 * 1000 + 90 * 1000);
    await page.getByRole('heading', { name: 'Evidencia de verificación' }).waitFor({ timeout: 20000 });
    await page.locator('.evidencia-lista li.fallo', { hasText: 'Vigencia' }).waitFor({ timeout: 20000 });
    const evid = await page.locator('.evidencia-lista').first().innerText();
    check('P05', 'El panel de evidencia muestra la firma como válida (✅) y la vigencia como fallida (❌)', /Firma de la alerta[\s\S]*?✅|✅[\s\S]*?Firma de la alerta/.test(evid) && /venció/i.test(evid), evid.replace(/\s+/g, ' ').slice(0, 220), await capture(page, 'p05-evidencia'));
    await context.close();
  }

  // ---------------- P06: cancelar desde la UI y evento falsificado ----------------
  {
    const { context, page } = await newContext();
    await page.goto(`${WEB}/login`);
    await page.fill('#login-email', requireEnv('SEED_ISSUER1_EMAIL'));
    await page.fill('#login-password', requireEnv('SEED_ISSUER1_PASSWORD'));
    await page.click('button[type=submit]');
    await page.waitForURL('**/admin', { timeout: 15000 });
    await page.goto(`${WEB}/admin/borradores`);
    const item = page.locator('.draft-list li', { hasText: alertaCancelar.mensaje.slice(0, 40) });
    await item.getByRole('button', { name: /Cancelar la alerta/ }).click();
    await item.getByRole('button', { name: 'Sí, cancelar alerta' }).click();
    await item.getByText('Cancelada').waitFor({ timeout: 15000 });
    check('P06', 'Cancelar desde la UI (con confirmación) → el borrador publicado queda «Cancelada»', true, 'POST /alerts/:id/cancel aceptado', await capture(page, 'p06-cancelada-en-panel'));

    const pub = await context.newPage();
    pub.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
    await pub.goto(`${WEB}/alertas/${alertaCancelar.id}`);
    await pub.getByRole('heading', { name: 'Historial de eventos' }).waitFor({ timeout: 20000 });
    await pub.getByText('Cancelación aceptada').waitFor({ timeout: 20000 });
    const body = await text(pub);
    check('P06', 'El detalle público verifica la cancelación: CANCELADA con historial', /Cancelada/.test(body) && /Cancelación aceptada/.test(body), 'insignia «Cancelada» + «Cancelación aceptada»', await capture(pub, 'p06-cancelada-detalle'));

    // Evento falsificado inyectado en la respuesta del detalle (otra clave, hash_alerta correcto).
    const forged = await forgedCancelEvent(alertaFalsa.publicada);
    const trap = await context.newPage();
    trap.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
    await trap.route(`**/api/v1/alerts/${alertaFalsa.id}`, async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      json.alerta.eventos = [...json.alerta.eventos, forged];
      await route.fulfill({ response, json });
    });
    await trap.goto(`${WEB}/alertas/${alertaFalsa.id}`);
    await trap.getByText('Evento rechazado').waitFor({ timeout: 20000 });
    const fbody = await text(trap);
    check('P06', 'Evento falsificado (otra clave) → rechazado en el detalle con su motivo y la alerta sigue VIGENTE', /clave no es de confianza/.test(fbody) && /Vigente/.test(fbody) && !/Cancelación aceptada/.test(fbody), 'motivo «su clave no es de confianza»; estado «Vigente»', await capture(trap, 'p06-evento-falsificado'));
    await context.close();
  }

  // ---------------- P10: sin red → NO COMPROBABLE; el SW no guarda /api ----------------
  {
    const { context, page } = await newContext();
    await page.clock.install({ time: new Date() });
    await page.goto(`${WEB}/alertas`);
    await card(page, alertaVigente.mensaje).getByText(/Vigente/).waitFor({ timeout: 20000 });
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(async () => (await caches.keys()).length > 0 && (await (await caches.open((await caches.keys())[0])).keys()).length > 2, null, { timeout: 20000 });
    const cached = await page.evaluate(async () => {
      const urls = [];
      for (const name of await caches.keys()) for (const request of await (await caches.open(name)).keys()) urls.push(new URL(request.url).pathname);
      return urls;
    });
    check('P10', 'El service worker guardó el shell y ninguna URL /api', cached.length > 0 && !cached.some((u) => u.startsWith('/api')), `${cached.length} URLs en caché: ${cached.slice(0, 5).join(', ')}…`);
    const ls = await page.evaluate(() => localStorage.getItem('as_last_alerts'));
    check('P10', 'La última respuesta vista se guardó en as_last_alerts (solo sobres firmados)', !!ls && !/csrf|session|password/i.test(ls), `${ls?.length ?? 0} caracteres`);

    await context.setOffline(true);
    await page.clock.fastForward(11 * 60 * 1000); // el ESTADO firmado dura 10 min: caduca y salta el refresco
    await card(page, alertaVigente.mensaje).getByText(/No comprobable/).waitFor({ timeout: 20000 });
    check('P10', 'Sin red y con el ESTADO caducado la alerta ya vista pasa a NO COMPROBABLE', true, 'insignia «No comprobable»', await capture(page, 'p10-sin-red-no-comprobable'));
    const banner = await text(page);
    check('P10', 'La PWA avisa de que usa la última copia guardada', /Sin conexión con el servidor/.test(banner), 'banner de conexión visible');

    await page.reload();
    await page.getByRole('heading', { name: 'Alertas oficiales verificables' }).waitFor({ timeout: 20000 });
    check('P10', 'Recargada sin red, la PWA carga desde el service worker', true, 'shell servido sin conexión', await capture(page, 'p10-recarga-sin-red'));
    await page.clock.fastForward(11 * 60 * 1000);
    await card(page, alertaVigente.mensaje).getByText(/No comprobable/).waitFor({ timeout: 20000 });
    check('P10', 'Tras recargar sin red sigue siendo NO COMPROBABLE (nunca VIGENTE sin ESTADO fresco)', !/Vigente/.test(await card(page, alertaVigente.mensaje).innerText()), 'insignia «No comprobable»');
    await context.close();
  }
} catch (error) {
  check('G3', 'Recorrido completo sin excepciones', false, String(error).slice(0, 400));
} finally {
  const unexpected = consoleErrors.filter((e) => !/status of 40[13]|status of 429|ERR_INTERNET_DISCONNECTED|Failed to fetch|net::ERR/.test(e));
  check('G3', 'Sin errores inesperados en la consola', unexpected.length === 0, unexpected.length ? unexpected.slice(0, 3).join(' || ') : `${consoleErrors.length} errores esperados (red cortada / 401)`);
  const ok = steps.length > 0 && steps.every((s) => s.result === 'OK');
  writeFileSync(
    join(OUT, 'resultado.json'),
    JSON.stringify({ at: new Date().toISOString(), browser: `Google Chrome ${version} (headless)`, web: WEB, rootDir: ROOT_DIR, steps, status: ok ? 'APROBADO' : 'NO APROBADO' }, null, 2) + '\n',
  );
  console.log(`\nChrome ${version}: ${ok ? 'APROBADO' : 'NO APROBADO'} (${steps.filter((s) => s.result === 'OK').length}/${steps.length})`);
  await browser.close();
  process.exitCode = ok ? 0 : 1;
}
