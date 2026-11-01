#!/usr/bin/env node
// S3-44: demostración de TLS con el certificado de mkcert, junto con P11. Solo biblioteca estándar de Node.
//
// Levanta la API REAL (apps/api/dist, debe estar compilada) con COOKIE_SECURE=true y el origen de la PWA en https, y
// delante el tamper-proxy sirviendo HTTPS con el certificado de laboratorio. Comprueba y registra como evidencia:
//   1. el certificado (SAN, emisor, protocolo) y que SOLO se acepta con la CA de mkcert;
//   2. cookies __Host-… con Secure/HttpOnly/SameSite=Strict, HSTS y CSP por HTTPS;
//   3. el login por HTTPS funciona y el mismo login con el origen http antiguo se rechaza (CSRF_INVALID);
//   4. P11: con una CA de laboratorio el proxy altera el manifiesto y el cliente lo rechaza (MANIPULADA), sin que
//      cambie la clave raíz ni el resto.
//
//   node tests/security/tls-demo.mjs [--out docs/evidence/g3/S3-44-tls.json] [--ca <rootCA.pem>] [--cert <pem> --key <pem>]
import { spawn } from 'node:child_process';
import { createHash, generateKeyPairSync, sign as ecdsaSign } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { connect as tlsConnect } from 'node:tls';
import { parseArgs } from 'node:util';
import { startProxy } from './tamper-proxy.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const { values } = parseArgs({
  options: {
    out: { type: 'string' },
    ca: { type: 'string' },
    cert: { type: 'string', default: path.join(root, 'secrets/tls/localhost.pem') },
    key: { type: 'string', default: path.join(root, 'secrets/tls/localhost-key.pem') },
    'api-port': { type: 'string', default: '3197' },
    'proxy-port': { type: 'string', default: '8447' },
    'tamper-port': { type: 'string', default: '8448' },
  },
});
const defaultCa =
  process.platform === 'win32'
    ? path.join(process.env.LOCALAPPDATA ?? '', 'mkcert', 'rootCA.pem')
    : path.join(os.homedir(), '.local/share/mkcert/rootCA.pem');
const caPath = values.ca ?? process.env.LAB_TLS_CA ?? defaultCa;
const apiPort = Number(values['api-port']);
const proxyPort = Number(values['proxy-port']);
const tamperPort = Number(values['tamper-port']);
const ORIGIN = `https://localhost:${proxyPort}`;

process.loadEnvFile(path.join(root, '.env'));
const ca = readFileSync(caPath);

const steps = [];
let failed = false;
function step(name, ok, detail = {}) {
  steps.push({ paso: name, ok, ...detail });
  if (!ok) failed = true;
  console.error(`${ok ? 'OK    ' : 'FALLA '} ${name}`);
}

/** Petición por HTTPS al puerto del proxy (127.0.0.1) validando el certificado para «localhost». */
function https(port, urlPath, { method = 'GET', headers = {}, body, trust = ca } = {}) {
  return new Promise((resolve, reject) => {
    const req = httpsRequest(
      { host: '127.0.0.1', port, servername: 'localhost', path: urlPath, method, headers, ca: trust || undefined },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') }));
      },
    );
    req.on('error', reject);
    req.end(body);
  });
}
const json = (res) => JSON.parse(res.text);
const cookieNamed = (res, name) => (res.headers['set-cookie'] ?? []).find((c) => c.startsWith(`${name}=`));

function peerCertificate(port) {
  return new Promise((resolve, reject) => {
    const socket = tlsConnect({ host: '127.0.0.1', port, servername: 'localhost', ca }, () => {
      const cert = socket.getPeerCertificate();
      resolve({ authorized: socket.authorized, protocolo: socket.getProtocol(), subject: cert.subject?.CN, emisor: cert.issuer?.O ?? cert.issuer?.CN, san: cert.subjectaltname, validoHasta: cert.valid_to });
      socket.end();
    });
    socket.on('error', reject);
  });
}

async function waitFor(url, ms = 30_000) {
  const until = Date.now() + ms;
  for (;;) {
    try {
      const ok = await new Promise((resolve) => {
        httpRequest(url, (res) => { res.resume(); resolve(res.statusCode === 200); }).on('error', () => resolve(false)).end();
      });
      if (ok) return;
    } catch { /* reintento */ }
    if (Date.now() > until) throw new Error(`La API no respondió en ${url}`);
    await new Promise((r) => setTimeout(r, 300));
  }
}

const tmp = mkdtempSync(path.join(os.tmpdir(), 'tls-demo-'));
let api;
const proxies = [];
try {
  // Manifiesto firmado por una raíz de prueba de usar y tirar (la API solo lo sirve; la firma la verifica el cliente).
  const rootKey = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const rootJwk = rootKey.publicKey.export({ format: 'jwk' });
  const rootKid = createHash('sha256').update(rootKey.publicKey.export({ type: 'spki', format: 'der' })).digest('base64url');
  const manifest = {
    tipo_doc: 'MANIFIESTO', version: 1, root_key_id: rootKid, issued_at: '2026-11-01T09:00:00Z', expires_at: '2026-11-02T09:00:00Z',
    key_id_activo: rootKid, claves: [{ key_id: rootKid, jwk: { kty: 'EC', crv: 'P-256', x: rootJwk.x, y: rootJwk.y } }], revocadas: [], emisores_autorizados: [],
  };
  const bytes = Buffer.from(JSON.stringify(manifest));
  const envelope = {
    payload_canonico: bytes.toString('base64url'),
    hash_payload: createHash('sha256').update(bytes).digest('hex'),
    firma: ecdsaSign('sha256', bytes, { key: rootKey.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url'),
    key_id: rootKid,
  };
  const manifestFile = path.join(tmp, 'manifest.json');
  writeFileSync(manifestFile, JSON.stringify(envelope));

  api = spawn(process.execPath, [path.join(root, 'apps/api/dist/main.js')], {
    cwd: path.join(root, 'apps/api'),
    env: { ...process.env, PORT: String(apiPort), COOKIE_SECURE: 'true', WEB_ORIGIN: ORIGIN, TRUST_MANIFEST_FILE: manifestFile, NODE_ENV: 'production' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  await waitFor(`http://127.0.0.1:${apiPort}/api/v1/health`);
  const target = `http://127.0.0.1:${apiPort}`;

  const front = await startProxy({ mode: 'pasar', port: proxyPort, target, cert: values.cert, key: values.key, out: () => {} });
  proxies.push(front);

  // 1) El certificado y la confianza en la CA de mkcert
  const cert = await peerCertificate(proxyPort);
  step('el certificado es válido para localhost/127.0.0.1/::1 y lo emite la CA de mkcert', cert.authorized && /localhost/.test(cert.san) && /127\.0\.0\.1/.test(cert.san), cert);
  const untrusted = await https(proxyPort, '/api/v1/health', { trust: false }).then(() => null, (e) => e.code);
  step('sin la CA de mkcert el cliente RECHAZA el certificado', untrusted !== null, { error: untrusted });
  const plain = await new Promise((resolve) => {
    httpRequest({ host: '127.0.0.1', port: proxyPort, path: '/api/v1/health', timeout: 3000 }, (res) => { res.resume(); resolve(`respondió ${res.statusCode}`); })
      .on('error', (e) => resolve(`error ${e.code}`)).on('timeout', function () { this.destroy(); }).end();
  });
  step('hablar HTTP en claro al puerto TLS no devuelve datos', !/respondió 200/.test(plain), { resultado: plain });

  // 2) Cookies __Host-, HSTS y CSP por HTTPS
  const pre = await https(proxyPort, '/api/v1/auth/csrf');
  const csrfCookie = cookieNamed(pre, '__Host-as_csrf');
  step('la cookie CSRF es __Host-as_csrf con Secure, HttpOnly, SameSite=Strict, Path=/ y sin Domain',
    Boolean(csrfCookie) && /;\s*Secure/i.test(csrfCookie) && /;\s*HttpOnly/i.test(csrfCookie) && /;\s*SameSite=Strict/i.test(csrfCookie) && /;\s*Path=\//i.test(csrfCookie) && !/Domain=/i.test(csrfCookie),
    { cookie: (csrfCookie ?? '').replace(/=[^;]+/, '=<valor>') });
  step('la respuesta lleva HSTS, CSP estricta y no-store', Boolean(pre.headers['strict-transport-security']) && pre.headers['content-security-policy']?.startsWith("default-src 'none'") && pre.headers['cache-control'] === 'no-store',
    { hsts: pre.headers['strict-transport-security'], csp: pre.headers['content-security-policy'], cacheControl: pre.headers['cache-control'] });

  // 3) Login por HTTPS y rechazo del origen http antiguo
  const csrf = json(pre).csrfToken;
  const credentials = JSON.stringify({ email: process.env.SEED_ISSUER1_EMAIL, password: process.env.SEED_ISSUER1_PASSWORD });
  const loginHeaders = (origin) => ({ 'content-type': 'application/json', origin, 'x-csrf-token': csrf, cookie: `__Host-as_csrf=${csrf}` });
  const login = await https(proxyPort, '/api/v1/auth/login', { method: 'POST', headers: loginHeaders(ORIGIN), body: credentials });
  const sessionCookie = cookieNamed(login, '__Host-as_session');
  step('el login por HTTPS (origen https) funciona y crea __Host-as_session con Secure', login.status === 200 && Boolean(sessionCookie) && /;\s*Secure/i.test(sessionCookie) && /;\s*HttpOnly/i.test(sessionCookie), { status: login.status });
  const wrongOrigin = await https(proxyPort, '/api/v1/auth/login', { method: 'POST', headers: loginHeaders('http://localhost:5173'), body: credentials });
  step('el mismo login con el origen http://localhost:5173 se rechaza (403 CSRF_INVALID)', wrongOrigin.status === 403 && json(wrongOrigin).code === 'CSRF_INVALID', { status: wrongOrigin.status, code: json(wrongOrigin).code });

  // 4) P11: un proxy con la CA de laboratorio altera el manifiesto y se detecta
  const tamper = await startProxy({ mode: 'alterar-manifiesto', port: tamperPort, target, cert: values.cert, key: values.key, out: (l) => steps.push({ proxy: l }) });
  proxies.push(tamper);
  const direct = json(await https(proxyPort, '/api/v1/trust/manifest')).manifiesto;
  const altered = json(await https(tamperPort, '/api/v1/trust/manifest')).manifiesto;
  const directDoc = JSON.parse(Buffer.from(direct.payload_canonico, 'base64url').toString());
  const alteredDoc = JSON.parse(Buffer.from(altered.payload_canonico, 'base64url').toString());
  const hashOf = (env) => createHash('sha256').update(Buffer.from(env.payload_canonico, 'base64url')).digest('hex');
  step('P11: sin proxy el manifiesto verifica (hash coincide)', hashOf(direct) === direct.hash_payload, { claves: directDoc.claves.length });
  step('P11: a través del proxy con TLS válido el manifiesto llega ALTERADO (claves +1)', alteredDoc.claves.length === directDoc.claves.length + 1, { claves: alteredDoc.claves.length });
  step('P11: el cliente lo rechaza como MANIPULADA (el hash ya no corresponde) y la firma no se rehízo', hashOf(altered) !== altered.hash_payload && altered.firma === direct.firma, { hashCalculado: hashOf(altered).slice(0, 16), hashDeclarado: altered.hash_payload.slice(0, 16) });
  step('P11: la clave raíz y la clave activa del manifiesto no cambian', alteredDoc.root_key_id === directDoc.root_key_id && alteredDoc.key_id_activo === directDoc.key_id_activo, { root_key_id: alteredDoc.root_key_id });
} finally {
  for (const p of proxies) p.server.close();
  api?.kill();
  rmSync(tmp, { recursive: true, force: true });
}

const evidence = {
  prueba: 'S3-44 (TLS con mkcert) + P11',
  fecha: new Date().toISOString(),
  ca: 'CA local de mkcert (rootCA.pem); el cliente confía en ella mediante la opción `ca`',
  limite: 'Si `mkcert -install` no se completó (Windows pide confirmar la CA en pantalla), la CA no está en el almacén del sistema: un navegador mostraría el aviso de certificado; Node y esta demostración confían explícitamente en la CA.',
  api: { dist: 'apps/api/dist', COOKIE_SECURE: true, WEB_ORIGIN: ORIGIN },
  pasos: steps,
  aprobada: !failed,
};
const text = `${JSON.stringify(evidence, null, 2)}\n`;
if (JSON.stringify(evidence).includes(process.env.AUDIT_HMAC_KEY ?? '\u0000') || JSON.stringify(evidence).includes(process.env.SEED_ISSUER1_PASSWORD ?? '\u0000')) {
  console.error('La evidencia contiene un secreto: abortado');
  process.exit(2);
}
if (values.out) {
  mkdirSync(path.dirname(path.resolve(values.out)), { recursive: true });
  writeFileSync(values.out, text);
}
process.stdout.write(text);
process.exit(failed ? 1 : 0);
