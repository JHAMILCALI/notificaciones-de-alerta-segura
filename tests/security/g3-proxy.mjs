#!/usr/bin/env node
/**
 * P11 y P06b en Chrome real a través del tamper-proxy (tests/security/tamper-proxy.mjs, contrato en
 * docs/coordination/api-contract-semana3.md). El proxy solo modifica las respuestas JSON de /api/v1; el navegador
 * carga la PWA a través de él (HTTPS con mkcert) y las alertas se publican/cancelan por la ruta DIRECTA.
 *
 *   modo                escenario (qué se espera en la PWA)
 *   pasar               control: VIGENTE con 7 comprobaciones ✅
 *   alterar-mensaje     P11: MANIPULADA y el mensaje alterado no se muestra
 *   alterar-fecha       P11: MANIPULADA (expira_en alterado)
 *   alterar-manifiesto  P11: NO COMPROBABLE (manifiesto sin firma válida) y la versión máxima recordada no sube
 *   borrar-eventos      P06b: alerta cancelada sin eventos → sigue CANCELADA por el ESTADO firmado
 *   estado-antiguo      P06b: el proxy reproduce un ESTADO VIGENTE anterior a la cancelación. Como un atacante
 *                       real también borraría los eventos, el navegador los vacía con page.route. Con page.clock se
 *                       MIDE cuánto sigue VIGENTE la alerta cancelada; al caducar el estado reproducido (≤ 10 min)
 *                       debe pasar a NO COMPROBABLE. La ventana medida queda en la evidencia.
 * En TODOS los modos se comprueba además que el bundle servido por el proxy es idéntico al directo y que contiene
 * la raíz anclada esperada (la raíz de confianza no puede cambiar por el camino).
 *
 * No arranca la pila. Dos formas de uso (sin ninguna, imprime esta ayuda y sale con 2):
 *   A) Un proxy ya en marcha en el modo M:
 *        node tests/security/g3-proxy.mjs --proxy https://localhost:8443 --mode alterar-mensaje --direct http://localhost:4373
 *   B) Que el script arranque un proxy por modo (necesita el certificado de mkcert):
 *        node tests/security/g3-proxy.mjs --spawn --target http://localhost:4373 --cert secrets/tls/localhost.pem --key secrets/tls/localhost-key.pem
 * Opciones: --direct URL (web sin proxy; también la usa la API para publicar; por defecto $G3_WEB o :5173),
 *   --root-dir DIR (raíz del laboratorio; por defecto ~/.alertasegura-lab/root), --out DIR (docs/evidence/g3/proxy),
 *   --modes a,b (con --spawn), --port-base N (8443), --ignore-https-errors (si Chrome no confía en la CA de mkcert).
 * Credenciales: emisor 1 del seed (.env); su id debe figurar en emisores_autorizados del manifiesto (B1).
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { Client, boliviaDraft, env, requireEnv, root, uniq } from './lib/harness.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const flag = (name) => process.argv.includes(name);
const MODES = ['pasar', 'alterar-mensaje', 'alterar-fecha', 'alterar-manifiesto', 'borrar-eventos', 'estado-antiguo'];

const PROXY = arg('--proxy');
const SPAWN = flag('--spawn');
if (!PROXY && !SPAWN) {
  console.log(readFileSync(new URL(import.meta.url), 'utf8').match(/\/\*\*([\s\S]*?)\*\//)[1].replace(/^ ?\* ?/gm, ''));
  process.exit(2);
}
const DIRECT = arg('--direct', env.G3_WEB ?? 'http://localhost:5173');
const API = `${DIRECT}/api/v1`;
const ROOT_DIR = arg('--root-dir', join(homedir(), '.alertasegura-lab', 'root'));
const OUT = arg('--out', join(root, 'docs', 'evidence', 'g3', 'proxy'));
const IGNORE_TLS = flag('--ignore-https-errors');
const STEP_MS = 30_000;
mkdirSync(OUT, { recursive: true });

const rootJwk = JSON.parse(readFileSync(join(ROOT_DIR, 'root.public.jwk.json'), 'utf8'));
const issuer = new Client('emisor1', API);
const decode = (envelope) => JSON.parse(Buffer.from(envelope.payload_canonico, 'base64url').toString('utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function publish(label) {
  let r = await issuer.request('POST', '/drafts', { body: boliviaDraft(`Alerta G3 ${label} ${uniq()}: simulacro de laboratorio, no es una alerta real.`) });
  if (r.status !== 201) throw new Error(`Borrador no creado (${r.status})`);
  r = await issuer.request('POST', `/drafts/${r.json.draft.id}/publish`);
  if (r.status !== 201) throw new Error(`Alerta no publicada (${r.status} ${r.json?.code}): ¿firmante, manifiesto y cuota de publicación?`);
  return r.json.alerta;
}

/** Ejecuta el escenario de un modo contra un proxy ya en marcha. Devuelve el resultado con sus pasos. */
async function runMode(browser, mode, proxyBase, proxyLog) {
  const steps = [];
  const extra = {};
  let shot = 0;
  const check = (step, ok, observed, screenshot) => {
    steps.push({ step, result: ok ? 'OK' : 'FALLO', observed, ...(screenshot ? { screenshot } : {}) });
    console.log(`  ${ok ? '✔' : '✘'} [${mode}] ${step} — ${observed}`);
    return ok;
  };
  const capture = async (page, name) => {
    const file = `${mode}-${String(++shot).padStart(2, '0')}-${name}.png`;
    await page.screenshot({ path: join(OUT, file), fullPage: true });
    return file;
  };
  const consoleErrors = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'es-BO', ignoreHTTPSErrors: IGNORE_TLS });
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  const badge = async () => (await page.locator('.alerta-estado .badge.estado').first().innerText()).replace(/^\S+\s/, '').trim();
  const evidence = () => page.locator('.evidencia-lista').first().innerText();
  const goDetail = async (id) => {
    await page.goto(`${proxyBase}/alertas/${id}`);
    await page.getByRole('heading', { name: 'Evidencia de verificación' }).waitFor({ timeout: 20000 });
  };

  try {
    // ---- P11: la raíz anclada del bundle no cambia por el camino ----
    await page.goto(`${proxyBase}/alertas`);
    const src = await page.locator('script[type=module]').first().getAttribute('src');
    const viaProxy = await page.evaluate(async (u) => {
      const text = await (await fetch(u)).text();
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return { sha: [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join(''), hasRoot: false, text };
    }, src);
    const direct = await (await fetch(`${DIRECT}${src}`)).text();
    const directSha = createHash('sha256').update(direct).digest('hex');
    check('La raíz anclada del bundle no cambia: el JS servido por el proxy es idéntico al directo y contiene la raíz esperada', viaProxy.sha === directSha && viaProxy.text.includes(rootJwk.x) && viaProxy.text.includes(rootJwk.y), `sha256 ${viaProxy.sha.slice(0, 16)}… (${viaProxy.sha === directSha ? 'igual' : 'DISTINTO'} al directo); contiene x/y de la raíz: ${viaProxy.text.includes(rootJwk.x)}`);

    // ---- Escenarios por modo ----
    if (['pasar', 'alterar-mensaje', 'alterar-fecha', 'alterar-manifiesto'].includes(mode)) {
      const alerta = await publish(`P11-${mode}`);
      await goDetail(alerta.id);
      const estado = await badge();
      const evid = await evidence();
      const body = await page.locator('main').innerText();
      const shotName = await capture(page, 'detalle');
      if (mode === 'pasar') {
        check('Control: sin alterar nada la alerta es VIGENTE (7 ✅)', estado === 'Vigente' && (evid.match(/✅/g) ?? []).length === 7, `${estado}; ${(evid.match(/✅/g) ?? []).length}×✅`, shotName);
      } else if (mode === 'alterar-manifiesto') {
        check('P11 alterar-manifiesto → NO COMPROBABLE y no se afirma nada de la alerta', estado === 'No comprobable' && /Manifiesto de confianza[\s\S]*?❌|❌[\s\S]*?Manifiesto de confianza/.test(evid) && !body.includes('Alerta G3'), `${estado}; manifiesto ❌`, shotName);
        const stored = await page.evaluate(() => localStorage.getItem('as_manifest_version_max'));
        check('Un manifiesto alterado no sube la versión máxima recordada', stored === null, `as_manifest_version_max=${stored}`);
      } else {
        check(`P11 ${mode} → MANIPULADA, firma ❌ y el contenido alterado no se muestra`, estado === 'Manipulada' && /Firma de la alerta[\s\S]*?❌|❌[\s\S]*?Firma de la alerta/.test(evid) && !body.includes('Alerta G3'), `${estado}; firma ❌; texto de la alerta oculto`, shotName);
        await page.goto(`${proxyBase}/alertas`);
        await page.locator('.badge.estado', { hasText: 'Manipulada' }).first().waitFor({ timeout: 20000 });
        check('El listado también las marca MANIPULADA y ninguna VIGENTE', !(await page.locator('main').innerText()).includes('Vigente'), 'sin «Vigente» en el listado', await capture(page, 'listado'));
      }
    } else if (mode === 'borrar-eventos') {
      const alerta = await publish('P06b-borrar');
      const cancel = await issuer.request('POST', `/alerts/${alerta.id}/cancel`, { body: {} });
      if (cancel.status !== 201) throw new Error(`No se pudo cancelar (${cancel.status})`);
      await goDetail(alerta.id);
      const estado = await badge();
      const evid = await evidence();
      const body = await page.locator('main').innerText();
      check('P06b borrar-eventos: sin eventos la alerta cancelada sigue CANCELADA por el ESTADO firmado', estado === 'Cancelada' && /ESTADO firmado indica CANCELADA/.test(evid) && /Sin eventos recibidos/.test(body), `${estado}; «ESTADO firmado indica CANCELADA»; «Sin eventos recibidos»`, await capture(page, 'cancelada-sin-eventos'));
    } else if (mode === 'estado-antiguo') {
      const alerta = await publish('P06b-replay');
      await page.clock.install({ time: new Date() });
      await goDetail(alerta.id);
      check('Antes de cancelar la alerta es VIGENTE (el proxy guarda ese ESTADO para reproducirlo)', (await badge()) === 'Vigente', 'Vigente', await capture(page, 'antes-de-cancelar'));
      const cancel = await issuer.request('POST', `/alerts/${alerta.id}/cancel`, { body: {} });
      if (cancel.status !== 201) throw new Error(`No se pudo cancelar (${cancel.status})`);
      const cancelledAt = Date.now();
      // El atacante completa el ataque borrando también los eventos (el proxy solo reproduce el ESTADO).
      await page.route(`**/api/v1/alerts/${alerta.id}`, async (route) => {
        const response = await route.fetch();
        const json = await response.json();
        json.alerta.eventos = [];
        await route.fulfill({ response, json });
      });
      // Lo que quedó guardado es el ESTADO que reproduce el proxy.
      await page.clock.fastForward(STEP_MS);
      await sleep(500);
      const snapshot = JSON.parse(await page.evaluate(() => localStorage.getItem('as_last_alerts')));
      const replayed = decode(snapshot.alertas.find((a) => a.id === alerta.id).estado);
      const issuedAt = Date.parse(replayed.issued_at);
      const expiresAt = Date.parse(replayed.expires_at);
      check('El proxy reproduce un ESTADO anterior a la cancelación (VIGENTE, secuencia 0)', replayed.estado === 'VIGENTE' && replayed.secuencia === 0, `ESTADO ${replayed.estado} secuencia ${replayed.secuencia} emitido ${replayed.issued_at}, caduca ${replayed.expires_at}`);

      const samples = [];
      let lastVigenteAt = null;
      let firstNoComprobableAt = null;
      for (let i = 0; i < 24 && firstNoComprobableAt === null; i++) {
        await page.clock.fastForward(STEP_MS);
        await sleep(600); // deja terminar el refresco (red real) tras el avance del reloj falso
        const now = await page.evaluate(() => Date.now());
        const shown = await badge();
        samples.push({ transcurridoDesdeCancelacionS: Math.round((now - cancelledAt) / 1000), estado: shown });
        if (shown === 'Vigente') lastVigenteAt = now;
        if (shown === 'No comprobable') firstNoComprobableAt = now;
      }
      const cancelAfterIssueS = Math.round((cancelledAt - issuedAt) / 1000);
      const windowS = lastVigenteAt === null ? 0 : Math.round((lastVigenteAt - cancelledAt) / 1000);
      const theoreticalS = Math.round((expiresAt - cancelledAt) / 1000);
      Object.assign(extra, {
        ventana_replay: {
          cancelacion_a_los_s_de_la_emision_del_estado: cancelAfterIssueS,
          vigente_tras_cancelar_hasta_s: windowS,
          maximo_teorico_s: theoreticalS,
          paso_del_reloj_s: STEP_MS / 1000,
          primera_lectura_no_comprobable_a_los_s: firstNoComprobableAt === null ? null : Math.round((firstNoComprobableAt - cancelledAt) / 1000),
          muestras: samples,
        },
      });
      const consistent = samples.every((s) => {
        const at = cancelledAt + s.transcurridoDesdeCancelacionS * 1000;
        // Tolerancia de un paso: el refresco se dispara una vez por avance del reloj.
        return at < expiresAt - STEP_MS ? s.estado === 'Vigente' : at >= expiresAt ? s.estado === 'No comprobable' : true;
      });
      check(
        `P06b estado-antiguo: la alerta ya cancelada sigue VIGENTE durante ${windowS} s tras cancelar (máximo teórico ${theoreticalS} s, ≤ 600 s) y después sale NO COMPROBABLE`,
        firstNoComprobableAt !== null && windowS <= 600 && theoreticalS <= 600 && consistent,
        `ventana medida ${windowS} s; primera lectura «No comprobable» a los ${firstNoComprobableAt === null ? '—' : Math.round((firstNoComprobableAt - cancelledAt) / 1000)} s; ${samples.length} lecturas cada ${STEP_MS / 1000} s`,
        await capture(page, 'no-comprobable-tras-la-ventana'),
      );
      check('Pasada la ventana nunca se muestra VIGENTE con el ESTADO reproducido caducado', samples.filter((s) => s.transcurridoDesdeCancelacionS * 1000 + cancelledAt >= expiresAt).every((s) => s.estado !== 'Vigente'), 'ninguna lectura «Vigente» tras la caducidad');
    }
    const modified = proxyLog.filter((l) => /\/api\/v1/.test(l)).length;
    if (proxyLog.length > 0 || SPAWN) check('El proxy registró sus modificaciones (hora y ruta)', mode === 'pasar' || modified > 0, `${modified} líneas del proxy con /api/v1`);
  } catch (error) {
    check('Escenario completo sin excepciones', false, String(error).slice(0, 400), await capture(page, 'error').catch(() => undefined));
  } finally {
    const unexpected = consoleErrors.filter((e) => !/status of 40[13]|status of 429|net::ERR/.test(e) && !(IGNORE_TLS && /SSL certificate error|fetching the script/.test(e)));
    check('Sin errores inesperados en la consola', unexpected.length === 0, unexpected.length ? unexpected.slice(0, 2).join(' || ') : `${consoleErrors.length} errores esperados`);
    await context.close();
  }
  const ok = steps.every((s) => s.result === 'OK');
  writeFileSync(join(OUT, `resultado-${mode}.json`), JSON.stringify({ at: new Date().toISOString(), mode, proxy: proxyBase, direct: DIRECT, rootDir: ROOT_DIR, ...extra, steps, status: ok ? 'APROBADO' : 'NO APROBADO' }, null, 2) + '\n');
  return ok;
}

function waitForPort(port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const socket = createConnection({ port, host: '127.0.0.1' }, () => (socket.destroy(), resolve()));
      socket.on('error', () => (Date.now() > deadline ? reject(new Error(`El proxy no abrió el puerto ${port}`)) : setTimeout(attempt, 250)));
    };
    attempt();
  });
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
let allOk = true;
try {
  const health = await fetch(`${API}/health`).then((r) => r.json()).catch((e) => ({ error: String(e) }));
  if (health.status !== 'ok') throw new Error(`La API no responde sana en ${API} (${JSON.stringify(health)})`);
  const login = await issuer.login(requireEnv('SEED_ISSUER1_EMAIL'), requireEnv('SEED_ISSUER1_PASSWORD'));
  if (login.status !== 200) throw new Error(`Login del emisor 1 falló (${login.status})`);

  if (SPAWN) {
    const modes = (arg('--modes') ?? MODES.join(',')).split(',');
    const base = Number(arg('--port-base', '8443'));
    for (const [i, mode] of modes.entries()) {
      if (!MODES.includes(mode)) throw new Error(`Modo desconocido: ${mode}`);
      const port = base + i;
      const logFile = join(OUT, `proxy-${mode}.log`);
      const logStream = createWriteStream(logFile);
      const child = spawn(process.execPath, [join(root, 'tests', 'security', 'tamper-proxy.mjs'), '--mode', mode, '--listen', String(port), '--target', arg('--target', DIRECT), '--cert', arg('--cert', ''), '--key', arg('--key', '')], { stdio: ['ignore', 'pipe', 'pipe'] });
      const lines = [];
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (d) => { logStream.write(d); lines.push(...String(d).split(/\r?\n/).filter(Boolean)); });
      try {
        await waitForPort(port);
        allOk = (await runMode(browser, mode, `https://localhost:${port}`, lines)) && allOk;
      } finally {
        child.kill();
        logStream.end();
      }
    }
  } else {
    const mode = arg('--mode');
    if (!MODES.includes(mode)) throw new Error(`Indica el modo en que corre el proxy con --mode (${MODES.join(', ')})`);
    allOk = await runMode(browser, mode, PROXY.replace(/\/$/, ''), []);
  }
} catch (error) {
  console.error(`✘ ${error.message}`);
  allOk = false;
} finally {
  await browser.close();
  console.log(`\nG3 proxy (P11 / P06b): ${allOk ? 'APROBADO' : 'NO APROBADO'}`);
  process.exitCode = allOk ? 0 : 1;
}
