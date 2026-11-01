#!/usr/bin/env node
// Proxy de manipulación para las pruebas P06b y P11 (E-6). Solo biblioteca estándar de Node, sin dependencias.
//
// Se interpone entre la PWA (o un cliente) y la API y ALTERA las respuestas JSON de /api/v1/… sin volver a firmar,
// para comprobar que el verificador de la PWA lo detecta. Todo lo que no es JSON de /api/v1/ pasa intacto.
// Reemplazar la propia PWA queda fuera de alcance (§02): este proxy no sirve ni modifica código de la web.
import { createServer as createHttpServer, request as httpRequest } from 'node:http';
import { createServer as createHttpsServer, request as httpsRequest } from 'node:https';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

export const MODES = {
  pasar: 'No modifica nada (control)',
  'alterar-mensaje': 'Cambia `mensaje` dentro de `payload_canonico` de las alertas, sin volver a firmar',
  'alterar-fecha': 'Cambia `expira_en` dentro de `payload_canonico` de las alertas (la alarga 30 días), sin volver a firmar',
  'borrar-eventos': 'Vacía `eventos` de las alertas (oculta una cancelación)',
  'estado-antiguo': 'Guarda el primer ESTADO de cada alerta y lo devuelve en las respuestas siguientes (replay)',
  'alterar-manifiesto': 'Añade una clave ajena a `claves` del manifiesto de /trust/manifest, sin volver a firmar',
};

const API_PREFIX = '/api/v1/';

const b64uDecode = (text) => Buffer.from(text, 'base64url').toString('utf8');
const b64uEncode = (text) => Buffer.from(text, 'utf8').toString('base64url');

/** Reescribe el documento JSON que va dentro de un sobre firmado, dejando intactos hash y firma. */
function rewritePayload(envelope, mutate) {
  const doc = JSON.parse(b64uDecode(envelope.payload_canonico));
  const before = JSON.stringify(doc);
  mutate(doc);
  if (JSON.stringify(doc) === before) return null;
  envelope.payload_canonico = b64uEncode(JSON.stringify(doc));
  return doc;
}

const isEnvelope = (v) => v && typeof v === 'object' && typeof v.payload_canonico === 'string';
/** Una AlertaPublicada del contrato: sobre `alerta` + `eventos` + `estado`. */
const isAlertaRecord = (v) => v && typeof v === 'object' && isEnvelope(v.alerta) && Array.isArray(v.eventos) && isEnvelope(v.estado);

function* alertaRecords(node) {
  if (Array.isArray(node)) {
    for (const item of node) yield* alertaRecords(item);
  } else if (node && typeof node === 'object') {
    if (isAlertaRecord(node)) yield node;
    else for (const value of Object.values(node)) yield* alertaRecords(value);
  }
}

/** Crea el transformador de un modo. `log(campo, detalle)` deja constancia de cada modificación. */
export function createTransformer(mode) {
  const firstEstado = new Map(); // estado-antiguo: alerta → primer ESTADO visto

  return function transform(pathname, json, log) {
    switch (mode) {
      case 'pasar':
        return false;

      case 'alterar-mensaje':
      case 'alterar-fecha': {
        let changed = false;
        for (const rec of alertaRecords(json)) {
          const doc = rewritePayload(rec.alerta, (d) => {
            if (mode === 'alterar-mensaje') d.mensaje = `${d.mensaje} [MENSAJE ALTERADO POR EL PROXY]`;
            else d.expira_en = new Date(Date.parse(d.expira_en) + 30 * 86_400_000).toISOString().replace(/\.\d{3}Z$/, 'Z');
          });
          if (doc) {
            changed = true;
            log(mode === 'alterar-mensaje' ? 'payload.mensaje' : 'payload.expira_en', { alerta: doc.alerta_id });
          }
        }
        return changed;
      }

      case 'borrar-eventos': {
        let changed = false;
        for (const rec of alertaRecords(json)) {
          if (rec.eventos.length > 0) {
            log('eventos', { alerta: rec.id, eliminados: rec.eventos.length });
            rec.eventos = [];
            changed = true;
          }
        }
        return changed;
      }

      case 'estado-antiguo': {
        let changed = false;
        for (const rec of alertaRecords(json)) {
          const first = firstEstado.get(rec.id);
          if (first === undefined) {
            firstEstado.set(rec.id, structuredClone(rec.estado)); // la primera respuesta pasa tal cual
          } else if (JSON.stringify(first) !== JSON.stringify(rec.estado)) {
            rec.estado = structuredClone(first);
            log('estado', { alerta: rec.id, reemplazado: 'primer ESTADO guardado' });
            changed = true;
          }
        }
        return changed;
      }

      case 'alterar-manifiesto': {
        if (!pathname.endsWith('/trust/manifest') || !isEnvelope(json?.manifiesto)) return false;
        const { publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
        const jwk = publicKey.export({ format: 'jwk' });
        const keyId = createHash('sha256').update(publicKey.export({ type: 'spki', format: 'der' })).digest('base64url');
        const doc = rewritePayload(json.manifiesto, (d) => {
          d.claves.push({ key_id: keyId, jwk: { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y } });
        });
        if (!doc) return false;
        log('payload.claves', { añadida: keyId });
        return true;
      }

      default:
        throw new Error(`Modo desconocido: ${mode}`);
    }
  };
}

export async function startProxy({ mode, port, target, cert, key, host = '127.0.0.1', out = (line) => console.log(line) }) {
  if (!Object.hasOwn(MODES, mode)) throw new Error(`Modo desconocido: ${mode}. Modos: ${Object.keys(MODES).join(', ')}`);
  const upstream = new URL(target);
  const upstreamRequest = upstream.protocol === 'https:' ? httpsRequest : httpRequest;
  const transform = createTransformer(mode);

  const handler = (req, res) => {
    const headers = { ...req.headers, host: upstream.host, 'accept-encoding': 'identity' };
    const proxied = upstreamRequest(
      { protocol: upstream.protocol, hostname: upstream.hostname, port: upstream.port, method: req.method, path: req.url, headers },
      (upRes) => {
        const pathname = new URL(req.url, 'http://x').pathname;
        const isJson = /json/i.test(String(upRes.headers['content-type'] ?? ''));
        if (!pathname.startsWith(API_PREFIX) || !isJson) {
          res.writeHead(upRes.statusCode ?? 502, upRes.headers);
          upRes.pipe(res);
          return;
        }
        const chunks = [];
        upRes.on('data', (c) => chunks.push(c));
        upRes.on('end', () => {
          let body = Buffer.concat(chunks);
          try {
            const json = JSON.parse(body.toString('utf8'));
            const stamp = () => new Date().toISOString();
            const changed = transform(pathname, json, (field, detail) =>
              out(`[${stamp()}] modo=${mode} ruta=${req.method} ${pathname} campo=${field} ${JSON.stringify(detail)}`),
            );
            if (changed) body = Buffer.from(JSON.stringify(json));
          } catch {
            /* cuerpo que no es JSON válido: pasa intacto */
          }
          const outHeaders = { ...upRes.headers, 'content-length': String(body.length) };
          delete outHeaders['transfer-encoding'];
          res.writeHead(upRes.statusCode ?? 502, outHeaders);
          res.end(body);
        });
      },
    );
    proxied.on('error', (error) => {
      out(`[${new Date().toISOString()}] error de destino: ${error.code ?? error.message}`);
      if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ statusCode: 502, code: 'INTERNAL_ERROR', message: 'proxy: destino no disponible' }));
    });
    req.pipe(proxied);
  };

  const server = cert && key ? createHttpsServer({ cert: readFileSync(cert), key: readFileSync(key) }, handler) : createHttpServer(handler);
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve({ server, tls: Boolean(cert && key), port: server.address().port }));
  });
}

const HELP = `tamper-proxy: proxy de manipulación para P06b y P11 (solo biblioteca estándar de Node).

Uso:
  node tests/security/tamper-proxy.mjs --mode <modo> --listen <puerto> --target <url> [--cert <pem> --key <pem>]

Opciones:
  --mode     uno de los modos de abajo (obligatorio)
  --listen   puerto de escucha (por defecto 8443)
  --target   URL de la API (por defecto http://localhost:3000)
  --cert/--key  certificado y clave PEM (mkcert) para servir HTTPS; sin ellos sirve HTTP
  --host     interfaz de escucha (por defecto 127.0.0.1: el proxy no debe quedar expuesto)
  --help     esta ayuda

Modos:
${Object.entries(MODES).map(([name, text]) => `  ${name.padEnd(20)} ${text}`).join('\n')}

Solo se modifican las respuestas JSON de ${API_PREFIX}…; el resto pasa intacto. Cada modificación se escribe en
stdout con hora, ruta y campo (evidencia). Nada se vuelve a firmar: el verificador debe rechazarlo.
Certificado de laboratorio: mkcert -cert-file secrets/tls/localhost.pem -key-file secrets/tls/localhost-key.pem localhost 127.0.0.1 ::1`;

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { values } = parseArgs({
    options: {
      mode: { type: 'string' },
      listen: { type: 'string', default: '8443' },
      target: { type: 'string', default: 'http://localhost:3000' },
      cert: { type: 'string' },
      key: { type: 'string' },
      host: { type: 'string', default: '127.0.0.1' },
      help: { type: 'boolean', default: false },
    },
  });
  if (values.help || !values.mode) {
    console.log(HELP);
    process.exit(values.help ? 0 : 2);
  }
  if (Boolean(values.cert) !== Boolean(values.key)) {
    console.error('--cert y --key van juntos.');
    process.exit(2);
  }
  startProxy({ mode: values.mode, port: Number(values.listen), target: values.target, cert: values.cert, key: values.key, host: values.host }).then(
    ({ port, tls }) => console.log(`tamper-proxy modo=${values.mode} escuchando en ${tls ? 'https' : 'http'}://${values.host}:${port} → ${values.target}`),
    (error) => {
      console.error(error.message);
      process.exit(2);
    },
  );
}
