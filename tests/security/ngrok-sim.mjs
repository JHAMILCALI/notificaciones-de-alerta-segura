#!/usr/bin/env node
// S4-42: simula la demostración por ngrok SIN abrir ningún túnel. Solo biblioteca estándar de Node (+ pg, ya instalado).
//
// Cadena real:  cliente ──HTTPS──▶ "ngrok" simulado ──HTTP──▶ vite preview ──/api──▶ API real (dist) ──▶ PostgreSQL
// El "ngrok" simulado es un servidor HTTPS local con un certificado autofirmado de laboratorio para demo.ngrok.example,
// que reenvía con Host público y X-Forwarded-For/Proto/Host, como hace ngrok. No usa mkcert ni toca el almacén de Windows.
//
// Requisitos: apps/api/dist y apps/web/dist compilados; PostgreSQL del proyecto en marcha; en el entorno (no en Git)
// DATABASE_MIGRATION_URL, APP_DB_PASSWORD, CSRF_SECRET y AUDIT_HMAC_KEY. Usa su propia base (alertasegura_shiro) y la borra.
//   node tests/security/ngrok-sim.mjs [--api-port 3100] [--web-port 5183] [--front-port 8453] [--keep-db]
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { createServer as createHttpsServer, request as httpsRequest } from 'node:https';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

const root = path.resolve(import.meta.dirname, '../..');
const { values } = parseArgs({
  options: {
    'api-port': { type: 'string', default: '3100' },
    'web-port': { type: 'string', default: '5183' },
    'front-port': { type: 'string', default: '8453' },
    'keep-db': { type: 'boolean', default: false },
  },
});
const apiPort = Number(values['api-port']);
const webPort = Number(values['web-port']);
const frontPort = Number(values['front-port']);
const HOST = 'demo.ngrok.example';
const ORIGIN = `https://${HOST}`;
const DB = 'alertasegura_shiro';
const LOGIN_IP_LIMIT = 3;

for (const name of ['DATABASE_MIGRATION_URL', 'APP_DB_PASSWORD', 'CSRF_SECRET', 'AUDIT_HMAC_KEY']) {
  if (!process.env[name]) throw new Error(`Falta ${name} en el entorno (se toma del .env, nunca se imprime).`);
}
const { Client } = createRequire(path.join(root, 'apps/api/package.json'))('pg');

const withDb = (url, user, password) => {
  const u = new URL(url);
  u.pathname = `/${DB}`;
  if (user) u.username = user;
  if (password) u.password = password;
  return u.toString();
};
const adminUrl = new URL(process.env.DATABASE_MIGRATION_URL);
adminUrl.pathname = '/postgres';
const adminPassword = `Adm-${randomBytes(12).toString('base64url')}`;
const adminEmail = 'admin@alertasegura.local';
const ownerUrl = withDb(process.env.DATABASE_MIGRATION_URL);
const appUrl = withDb(process.env.DATABASE_MIGRATION_URL, 'alertasegura_app', process.env.APP_DB_PASSWORD);

const steps = [];
let failed = false;
function step(name, ok, detail = '') {
  steps.push({ name, ok });
  if (!ok) failed = true;
  console.log(`${ok ? 'OK    ' : 'FALLA '} ${name}${detail ? ` — ${detail}` : ''}`);
}

const children = [];
const tmp = mkdtempSync(path.join(os.tmpdir(), 'ngrok-sim-'));
async function cleanup() {
  for (const c of children) c.kill();
  rmSync(tmp, { recursive: true, force: true });
  if (!values['keep-db']) {
    const admin = new Client({ connectionString: adminUrl.toString() });
    await admin.connect();
    await admin.query(`DROP DATABASE IF EXISTS "${DB}" WITH (FORCE)`).finally(() => admin.end());
  }
}

function pnpm(args, env) {
  const r = spawnSync('pnpm', args, { cwd: root, env: { ...process.env, ...env }, shell: true, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`pnpm ${args.join(' ')} falló:\n${r.stdout}\n${r.stderr}`);
}

function launch(args, { cwd = root, env }) {
  const child = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  let log = '';
  child.stdout.on('data', (d) => (log += d));
  child.stderr.on('data', (d) => (log += d));
  child.log = () => log;
  return child;
}

async function waitFor(fn, what, tries = 60) {
  for (let i = 0; i < tries; i++) {
    if (await fn().catch(() => false)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Tiempo agotado esperando ${what}`);
}

// ---- certificado de laboratorio y "ngrok" simulado ------------------------------------------------------------------
const certPath = path.join(tmp, 'cert.pem');
const keyPath = path.join(tmp, 'key.pem');
const gen = spawnSync(
  'openssl',
  ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '1', '-subj', `/CN=${HOST}`, '-addext', `subjectAltName=DNS:${HOST}`, '-keyout', keyPath, '-out', certPath],
  { encoding: 'utf8' },
);
if (gen.status !== 0) throw new Error(`openssl falló: ${gen.stderr}`);
const cert = readFileSync(certPath);

/** Como ngrok: termina TLS, reenvía por HTTP con Host público y X-Forwarded-*. La IP "del cliente" sale de X-Sim-Client-Ip. */
function startFront() {
  const server = createHttpsServer({ cert, key: readFileSync(keyPath) }, (req, res) => {
    const headers = { ...req.headers };
    const clientIp = headers['x-sim-client-ip'] ?? req.socket.remoteAddress;
    delete headers['x-sim-client-ip'];
    Object.assign(headers, { host: headers['x-sim-host'] ?? HOST, 'x-forwarded-for': clientIp, 'x-forwarded-proto': 'https', 'x-forwarded-host': HOST });
    delete headers['x-sim-host'];
    const up = httpRequest({ host: '127.0.0.1', port: webPort, path: req.url, method: req.method, headers }, (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers);
      r.pipe(res);
    });
    up.on('error', () => res.writeHead(502).end());
    req.pipe(up);
  });
  return new Promise((resolve) => server.listen(frontPort, '127.0.0.1', () => resolve(server)));
}

/** Petición HTTPS al "ngrok" simulado, confiando solo en el certificado de laboratorio. */
function call(method, urlPath, { headers = {}, body, ip = '203.0.113.10' } = {}) {
  return new Promise((resolve, reject) => {
    const req = httpsRequest(
      { host: '127.0.0.1', port: frontPort, servername: HOST, ca: cert, path: urlPath, method, headers: { host: HOST, 'x-sim-client-ip': ip, ...headers } },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {
            /* no es JSON */
          }
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      },
    );
    req.on('error', reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}
const cookieNamed = (res, name) => (res.headers['set-cookie'] ?? []).find((c) => c.startsWith(`${name}=`));
const pair = (setCookie) => setCookie.split(';')[0];

// ---- ejecución --------------------------------------------------------------------------------------------------------
let front;
try {
  // Base propia: crear, migrar, rol de la app y administrador.
  const admin = new Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS "${DB}" WITH (FORCE)`);
  await admin.query(`CREATE DATABASE "${DB}"`);
  await admin.end();
  const dbEnv = { DATABASE_URL: ownerUrl, DATABASE_MIGRATION_URL: ownerUrl, APP_DB_PASSWORD: process.env.APP_DB_PASSWORD };
  pnpm(['--filter', '@alertasegura/database', 'db:deploy'], dbEnv);
  pnpm(['--filter', '@alertasegura/database', 'db:roles'], dbEnv);
  pnpm(['--filter', '@alertasegura/database', 'db:seed'], { ...dbEnv, SEED_ADMIN_EMAIL: adminEmail, SEED_ADMIN_PASSWORD: adminPassword });
  step(`base ${DB} creada, migrada y con un administrador`, true);

  // API real con la configuración de la demo (puerto propio).
  const api = launch([path.join(root, 'apps/api/dist/main.js')], {
    env: {
      NODE_ENV: 'production',
      PORT: String(apiPort),
      DATABASE_URL: appUrl,
      WEB_ORIGIN: ORIGIN,
      COOKIE_SECURE: 'true',
      TRUST_PROXY: '1',
      RATE_LOGIN_IP_LIMIT: String(LOGIN_IP_LIMIT),
      RATE_LOGIN_IP_WINDOW_SECONDS: '60',
    },
  });
  await waitFor(async () => (await fetch(`http://127.0.0.1:${apiPort}/api/v1/health`)).ok, `la API en el ${apiPort}`);
  step(`API real en el puerto ${apiPort} con WEB_ORIGIN=${ORIGIN}, COOKIE_SECURE=true, TRUST_PROXY=1`, true);

  const preview = (allowed) =>
    launch([path.join(root, 'apps/web/node_modules/vite/bin/vite.js'), 'preview', '--port', String(webPort), '--host', '127.0.0.1'], {
      cwd: path.join(root, 'apps/web'),
      env: { API_TARGET: `http://127.0.0.1:${apiPort}`, WEB_ALLOWED_HOSTS: allowed ? HOST : '' },
    });
  front = await startFront();
  const up = () => fetch(`http://127.0.0.1:${webPort}/`).then((r) => r.status > 0);

  // A) Sin WEB_ALLOWED_HOSTS Vite bloquea el host público.
  let web = preview(false);
  await waitFor(up, 'vite preview');
  const blocked = await call('GET', '/');
  step('sin WEB_ALLOWED_HOSTS Vite bloquea el host público', blocked.status === 403 && /not allowed/i.test(blocked.text), `HTTP ${blocked.status}`);
  web.kill();
  await new Promise((r) => setTimeout(r, 1000));

  // B) Con WEB_ALLOWED_HOSTS=<dominio> la PWA se sirve, y solo ese host.
  web = preview(true);
  await waitFor(up, 'vite preview');
  const page = await call('GET', '/');
  step('con WEB_ALLOWED_HOSTS la PWA se sirve por el dominio público', page.status === 200 && /<div id="root">/.test(page.text), `HTTP ${page.status}`);
  const other = await call('GET', '/', { headers: { 'x-sim-host': 'otro.example.com' } });
  step('otro host sigue bloqueado', other.status === 403, `HTTP ${other.status}`);
  const health = await call('GET', '/api/v1/health');
  step('HSTS presente en la API detrás del túnel', health.status === 200 && Boolean(health.headers['strict-transport-security']));

  // C) Login por el origen público.
  const pre = await call('GET', '/api/v1/auth/csrf');
  const csrfCookie = cookieNamed(pre, '__Host-as_csrf');
  step(
    'cookie __Host-as_csrf con Secure, HttpOnly, SameSite=Strict, Path=/ y sin Domain',
    Boolean(csrfCookie) && /;\s*Secure/i.test(csrfCookie) && /;\s*HttpOnly/i.test(csrfCookie) && /SameSite=Strict/i.test(csrfCookie) && /Path=\//i.test(csrfCookie) && !/Domain=/i.test(csrfCookie),
  );
  const csrf = pre.json.csrfToken;
  const login = (password, { ip, origin = ORIGIN } = {}) =>
    call('POST', '/api/v1/auth/login', {
      ip,
      headers: { origin, 'content-type': 'application/json', cookie: pair(csrfCookie), 'x-csrf-token': csrf },
      body: { email: adminEmail, password },
    });
  const ok = await login(adminPassword, { ip: '198.51.100.1' });
  const sessionCookie = cookieNamed(ok, '__Host-as_session');
  step('login por https://<dominio> con COOKIE_SECURE=true', ok.status === 200 && Boolean(sessionCookie) && /;\s*Secure/i.test(sessionCookie) && /HttpOnly/i.test(sessionCookie), `HTTP ${ok.status}`);
  const me = await call('GET', '/api/v1/auth/me', { headers: { cookie: `${pair(sessionCookie)}; ${pair(csrfCookie)}` } });
  step('la sesión viaja en la cookie __Host- (auth/me)', me.status === 200, `HTTP ${me.status}`);
  const wrong = await login(adminPassword, { origin: 'http://localhost:5173', ip: '198.51.100.1' });
  step('el origen http antiguo se rechaza (CSRF_INVALID)', wrong.status === 403 && wrong.json?.code === 'CSRF_INVALID', `HTTP ${wrong.status}`);

  // D) Límite por IP con X-Forwarded-For: cada IP reenviada tiene su cupo.
  const a = [];
  for (let i = 0; i < LOGIN_IP_LIMIT + 1; i++) a.push((await login('contraseña-incorrecta-1', { ip: '198.51.100.2' })).status);
  step(`la IP A agota su cupo de ${LOGIN_IP_LIMIT}`, a.slice(0, LOGIN_IP_LIMIT).every((s) => s === 401) && a[LOGIN_IP_LIMIT] === 429, a.join(','));
  const b = await login('contraseña-incorrecta-2', { ip: '198.51.100.3' });
  step('otra IP reenviada (B) conserva su cupo: no se cuenta todo como 127.0.0.1', b.status === 401, `HTTP ${b.status}`);
} catch (error) {
  failed = true;
  console.error(String(error?.stack ?? error));
} finally {
  front?.close();
  await cleanup().catch((e) => console.error('limpieza:', e.message));
}
console.log(failed ? '\nRESULTADO: FALLA' : `\nRESULTADO: OK (${steps.length} comprobaciones)`);
process.exit(failed ? 1 : 0);
