// Pruebas de tamper-proxy.mjs: una por modo, contra una API FALSA que firma de verdad (ECDSA P-256 + JCS).
// Cada alteración se comprueba con el paquete REAL de verificación de la PWA: lo alterado debe dejar de verificar.
//   node --test tests/security/tamper-proxy.test.mjs
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign as ecdsaSign } from 'node:crypto';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { MODES, startProxy } from './tamper-proxy.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const pkg = await import(pathToFileURL(path.join(root, 'packages/verification/dist/index.js')).href);

// --- una "API" mínima con documentos firmados de verdad ------------------------------------------------------------
const jcs = (v) =>
  v === null || typeof v !== 'object'
    ? JSON.stringify(v)
    : Array.isArray(v)
      ? `[${v.map(jcs).join(',')}]`
      : `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${jcs(v[k])}`).join(',')}}`;

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const jwk = publicKey.export({ format: 'jwk' });
const keyId = createHash('sha256').update(publicKey.export({ type: 'spki', format: 'der' })).digest('base64url');

function envelope(doc) {
  const bytes = Buffer.from(jcs({ ...doc, key_id: keyId }), 'utf8');
  return {
    payload_canonico: bytes.toString('base64url'),
    hash_payload: createHash('sha256').update(bytes).digest('hex'),
    firma: ecdsaSign('sha256', bytes, { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url'),
    key_id: keyId,
  };
}

const ALERTA_ID = '11111111-1111-4111-8111-111111111111';
const alertaDoc = {
  tipo_doc: 'ALERTA', version: 1, alerta_id: ALERTA_ID, emisor_id: '22222222-2222-4222-8222-222222222222',
  tipo: 'GRANIZADA', zona: { departamento: 'LA_PAZ', municipio: null }, severidad: 'NARANJA',
  mensaje: 'Granizada fuerte esta tarde en el altiplano.', emitida_en: '2026-11-01T10:00:00Z', expira_en: '2026-11-02T10:00:00Z',
};
const estadoDoc = (estado, secuencia, issued) => ({
  tipo_doc: 'ESTADO', version: 1, alerta_id: ALERTA_ID, secuencia, ultimo_evento_hash: null, estado,
  issued_at: issued, expires_at: new Date(Date.parse(issued) + 600_000).toISOString().replace(/\.\d{3}Z$/, 'Z'),
});
const manifestDoc = {
  tipo_doc: 'MANIFIESTO', version: 3, root_key_id: keyId, issued_at: '2026-11-01T09:00:00Z', expires_at: '2026-11-02T09:00:00Z',
  key_id_activo: keyId, claves: [{ key_id: keyId, jwk: { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y } }], revocadas: [], emisores_autorizados: [],
};

let upstreamEstado = envelope(estadoDoc('VIGENTE', 0, '2026-11-01T10:00:00Z'));
const upstreamEvento = envelope({ tipo_doc: 'EVENTO', version: 1, evento_id: '33333333-3333-4333-8333-333333333333', alerta_id: ALERTA_ID, accion: 'CANCELACION' });
const alertaEnv = envelope(alertaDoc);
const record = () => ({
  id: ALERTA_ID, emisorId: alertaDoc.emisor_id, publishedAt: '2026-11-01T10:00:00.000Z',
  resumen: { tipo: 'GRANIZADA', mensaje: alertaDoc.mensaje }, alerta: alertaEnv, eventos: [upstreamEvento], estado: upstreamEstado,
});

let upstream;
let upstreamUrl;
before(async () => {
  upstream = createServer((req, res) => {
    const json = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(body));
    };
    if (req.url === '/api/v1/alerts') return json(200, { alertas: [record()] });
    if (req.url === `/api/v1/alerts/${ALERTA_ID}`) return json(200, { alerta: record() });
    if (req.url === '/api/v1/trust/manifest') return json(200, { manifiesto: envelope(manifestDoc) });
    if (req.url === '/api/v1/missing') return json(404, { statusCode: 404, code: 'NOT_FOUND', message: 'no' });
    if (req.url === '/api/v1/texto') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('texto plano'); }
    if (req.url === '/health') return json(200, { alerta: record(), nota: 'fuera de /api/v1: no se toca' });
    if (req.method === 'POST' && req.url === '/api/v1/eco') {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      return req.on('end', () => json(201, { recibido: Buffer.concat(chunks).toString('utf8') }));
    }
    return json(404, {});
  });
  await new Promise((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  upstreamUrl = `http://127.0.0.1:${upstream.address().port}`;
});
after(() => upstream.close());

// --- utilidades -----------------------------------------------------------------------------------------------------
function get(url, { method = 'GET', body, ca } = {}) {
  const requester = url.startsWith('https') ? httpsRequest : httpRequest;
  return new Promise((resolve, reject) => {
    const req = requester(url, { method, ca }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

async function withProxy(mode, fn, extra = {}) {
  const lines = [];
  const proxy = await startProxy({ mode, port: 0, target: upstreamUrl, out: (l) => lines.push(l), ...extra });
  try {
    return await fn({ base: `${proxy.tls ? 'https' : 'http'}://127.0.0.1:${proxy.port}`, lines });
  } finally {
    proxy.server.close();
  }
}

async function check(env) {
  const text = Buffer.from(env.payload_canonico, 'base64url').toString('utf8');
  const doc = JSON.parse(text);
  return {
    doc,
    hashOk: (await pkg.sha256Hex(text)) === env.hash_payload,
    signatureOk: await pkg.verifyCanonicalSignature({ payload: doc, signatureB64u: env.firma, publicKeyJwk: jwk }),
  };
}

const detail = `/api/v1/alerts/${ALERTA_ID}`;

// --- una prueba por modo ------------------------------------------------------------------------------------------------
describe('tamper-proxy', () => {
  it('declara los 6 modos del contrato', () => {
    assert.deepEqual(Object.keys(MODES).sort(), ['alterar-fecha', 'alterar-manifiesto', 'alterar-mensaje', 'borrar-eventos', 'estado-antiguo', 'pasar']);
  });

  it('pasar: no modifica nada y todo sigue verificando (control)', () =>
    withProxy('pasar', async ({ base, lines }) => {
      const res = await get(base + detail);
      const body = JSON.parse(res.text);
      assert.deepEqual(body, { alerta: record() });
      for (const env of [body.alerta.alerta, body.alerta.estado, body.alerta.eventos[0]]) {
        const { hashOk, signatureOk } = await check(env);
        assert.ok(hashOk && signatureOk);
      }
      assert.deepEqual(lines, []);
    }));

  it('alterar-mensaje: cambia el mensaje del payload sin re-firmar → el hash y la firma dejan de verificar', () =>
    withProxy('alterar-mensaje', async ({ base, lines }) => {
      const body = JSON.parse((await get(base + detail)).text);
      const { doc, hashOk, signatureOk } = await check(body.alerta.alerta);
      assert.match(doc.mensaje, /MENSAJE ALTERADO POR EL PROXY/);
      assert.equal(hashOk, false);
      assert.equal(signatureOk, false);
      assert.equal(body.alerta.alerta.hash_payload, alertaEnv.hash_payload, 'el hash original se conserva (no se re-firma)');
      assert.equal(body.alerta.resumen.mensaje, alertaDoc.mensaje, 'solo se toca el payload firmado');
      assert.match(lines[0], /modo=alterar-mensaje ruta=GET \/api\/v1\/alerts\/.* campo=payload\.mensaje/);
    }));

  it('alterar-fecha: alarga expira_en dentro del payload → deja de verificar', () =>
    withProxy('alterar-fecha', async ({ base, lines }) => {
      const body = JSON.parse((await get(base + detail)).text);
      const { doc, hashOk, signatureOk } = await check(body.alerta.alerta);
      assert.equal(doc.expira_en, '2026-12-02T10:00:00Z');
      assert.equal(hashOk, false);
      assert.equal(signatureOk, false);
      assert.match(lines[0], /campo=payload\.expira_en/);
    }));

  it('borrar-eventos: vacía eventos (oculta la cancelación) y deja el resto intacto', () =>
    withProxy('borrar-eventos', async ({ base, lines }) => {
      const body = JSON.parse((await get(base + '/api/v1/alerts')).text);
      assert.deepEqual(body.alertas[0].eventos, []);
      assert.deepEqual({ ...body.alertas[0], eventos: record().eventos }, record());
      assert.match(lines[0], /modo=borrar-eventos ruta=GET \/api\/v1\/alerts campo=eventos .*"eliminados":1/);
    }));

  it('estado-antiguo: la 1.ª respuesta pasa; cuando el estado cambia, devuelve el primero guardado (replay)', () =>
    withProxy('estado-antiguo', async ({ base, lines }) => {
      const first = JSON.parse((await get(base + detail)).text);
      assert.deepEqual(first.alerta.estado, upstreamEstado);
      assert.deepEqual(lines, [], 'la primera respuesta no se modifica');

      upstreamEstado = envelope(estadoDoc('CANCELADA', 1, '2026-11-01T10:30:00Z')); // el estado real cambia
      const second = JSON.parse((await get(base + detail)).text);
      assert.notDeepEqual(second.alerta.estado, upstreamEstado, 'no entrega el estado actual');
      assert.equal((await check(second.alerta.estado)).doc.estado, 'VIGENTE');
      const { hashOk, signatureOk } = await check(second.alerta.estado);
      assert.ok(hashOk && signatureOk, 'el estado repetido es auténtico: lo delata su frescura, no su firma');
      assert.match(lines[0], /modo=estado-antiguo .* campo=estado/);
      // en el listado también
      const list = JSON.parse((await get(base + '/api/v1/alerts')).text);
      assert.equal((await check(list.alertas[0].estado)).doc.estado, 'VIGENTE');
    }));

  it('alterar-manifiesto: añade una clave ajena a claves sin re-firmar → el manifiesto deja de verificar', () =>
    withProxy('alterar-manifiesto', async ({ base, lines }) => {
      const body = JSON.parse((await get(base + '/api/v1/trust/manifest')).text);
      const { doc, hashOk, signatureOk } = await check(body.manifiesto);
      assert.equal(doc.claves.length, 2);
      assert.notEqual(doc.claves[1].key_id, keyId);
      assert.equal(hashOk, false);
      assert.equal(signatureOk, false);
      assert.match(lines[0], /campo=payload\.claves/);
      // las alertas no se tocan en este modo
      const alerta = JSON.parse((await get(base + detail)).text);
      assert.ok((await check(alerta.alerta.alerta)).signatureOk);
    }));

  it('solo modifica JSON de /api/v1/: lo demás, los códigos de estado y los cuerpos POST pasan intactos', () =>
    withProxy('alterar-mensaje', async ({ base }) => {
      const health = JSON.parse((await get(base + '/health')).text);
      assert.equal(health.alerta.alerta.payload_canonico, alertaEnv.payload_canonico, '/health no es /api/v1/');
      const text = await get(base + '/api/v1/texto');
      assert.equal(text.text, 'texto plano');
      const missing = await get(base + '/api/v1/missing');
      assert.equal(missing.status, 404);
      assert.equal(JSON.parse(missing.text).code, 'NOT_FOUND');
      const echo = await get(base + '/api/v1/eco', { method: 'POST', body: '{"x":1}' });
      assert.equal(echo.status, 201);
      assert.equal(JSON.parse(echo.text).recibido, '{"x":1}');
      assert.equal(Number(echo.headers['content-length']), Buffer.byteLength(echo.text));
    }));

  it('destino caído → 502 sin romper el proxy', async () => {
    const proxy = await startProxy({ mode: 'pasar', port: 0, target: 'http://127.0.0.1:1', out: () => {} });
    try {
      const res = await get(`http://127.0.0.1:${proxy.port}/api/v1/alerts`);
      assert.equal(res.status, 502);
    } finally {
      proxy.server.close();
    }
  });

  it('modo desconocido → error; --help lista los modos; sin --mode sale con 2', async () => {
    await assert.rejects(() => startProxy({ mode: 'inventado', port: 0, target: upstreamUrl }), /Modo desconocido/);
    const cli = (...args) => spawnSync(process.execPath, [path.join(import.meta.dirname, 'tamper-proxy.mjs'), ...args], { encoding: 'utf8' });
    const help = cli('--help');
    assert.equal(help.status, 0);
    for (const mode of Object.keys(MODES)) assert.ok(help.stdout.includes(mode), `--help no menciona ${mode}`);
    assert.equal(cli().status, 2);
    assert.equal(cli('--mode', 'pasar', '--cert', 'x.pem').status, 2);
  });

  it('sirve HTTPS con --cert/--key y altera igual (certificado autofirmado de openssl; mkcert se usa en S3-44)', async (t) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'tamper-tls-'));
    try {
      const cert = path.join(dir, 'c.pem');
      const key = path.join(dir, 'k.pem');
      try {
        execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-keyout', key, '-out', cert,
          '-subj', '/CN=localhost', '-days', '1', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1'], { stdio: 'pipe' });
      } catch {
        t.skip('openssl no está disponible para generar el certificado de la prueba');
        return;
      }
      await withProxy('borrar-eventos', async ({ base }) => {
        assert.ok(base.startsWith('https://'));
        const res = await get(base + '/api/v1/alerts', { ca: readFileSync(cert) });
        assert.deepEqual(JSON.parse(res.text).alertas[0].eventos, []);
      }, { cert, key });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
