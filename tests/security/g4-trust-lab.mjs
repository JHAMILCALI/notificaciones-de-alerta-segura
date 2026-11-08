#!/usr/bin/env node
/** Laboratorio P14 aislado. Los secretos y todos los artefactos de cada corrida viven fuera de Git. */
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { initRoot, issueManifest, keygenSigner, rotate } from '../../tools/trust-cli/src/commands.ts';
import { assertOutsideRepo } from '../../tools/trust-cli/src/paths.ts';
import { loadSigningKey } from '../../apps/signer/src/key.ts';
import { parseSignRequest, signDocument } from '../../apps/signer/src/sign.ts';
import { verifyAlerta, verifyManifest } from '../../packages/verification/src/index.ts';

const ISSUER_ID = '9b2e7f10-4a6d-4d58-8c33-5e0f1a7b2d44';
const ALERT_IDS = {
  A: '3f1c9a52-8d3e-4c1b-9f6a-2b7d5e1a0c11',
  B: 'c4d8a1e6-7b52-4f09-a1d3-6e8b9c0f2a77',
};
const filenames = {
  root: 'root/root.public.jwk.json',
  v1: 'public/manifest-v1.json',
  v2: 'public/manifest-v2.json',
  alerts: 'public/alerts.json',
};
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
const isoSeconds = (date) => date.toISOString().replace(/\.\d{3}Z$/, 'Z');
const artifact = (dir, name) => join(dir, filenames[name]);

function saveJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx' });
}

function alertRequest(label, now) {
  return parseSignRequest({
    tipo_doc: 'ALERTA', version: 1, alerta_id: ALERT_IDS[label], emisor_id: ISSUER_ID,
    tipo: 'INUNDACION', zona: { departamento: 'SANTA_CRUZ', municipio: 'Warnes' },
    severidad: 'NARANJA', mensaje: `Simulacro P14: alerta sintética firmada por clave ${label}.`,
    emitida_en: isoSeconds(new Date(now.getTime() - 60_000)),
    expira_en: isoSeconds(new Date(now.getTime() + 24 * 3_600_000)),
  });
}

/** Genera raíz, A, B y manifiestos v1/v2. Solo se admite un directorio nuevo fuera del repositorio. */
export async function createScenario(dir, now = new Date()) {
  const base = resolve(dir ?? mkdtempSync(join(tmpdir(), 'alertasegura-p14-')));
  const rootDir = join(base, 'root');
  // Comprobar la ruta futura de la raíz también detecta un --dir igual a la raíz de otro worktree.
  assertOutsideRepo(rootDir, 'El escenario P14');
  if (dir !== undefined && existsSync(base)) {
    throw new Error(`El directorio del escenario ya existe: ${base}`);
  }
  const signerA = join(base, 'private', 'A');
  const signerB = join(base, 'private', 'B');
  const { keyId: rootKeyId } = await initRoot({ rootDir });
  const { keyId: keyA } = await keygenSigner({ out: signerA });
  const manifestA = await issueManifest({
    rootDir, version: 1, hours: 24, signerJwkPath: join(signerA, 'public.jwk.json'),
    issuers: [ISSUER_ID], out: artifact(base, 'v1'), now,
  });
  const manifestB = await rotate({
    rootDir, version: 2, signerOut: signerB, out: artifact(base, 'v2'),
    revokePrevious: true, now,
  });
  const loadedA = await loadSigningKey(join(signerA, 'private.pem'));
  const loadedB = await loadSigningKey(join(signerB, 'private.pem'));
  if (!loadedA || !loadedB) throw new Error('No se pudieron cargar las claves sintéticas');
  const requestA = alertRequest('A', now);
  const requestB = alertRequest('B', now);
  const alerts = {
    A: { request: requestA, envelope: signDocument(requestA, loadedA) },
    B: { request: requestB, envelope: signDocument(requestB, loadedB) },
  };
  saveJson(artifact(base, 'alerts'), alerts);
  const rootJwk = json(artifact(base, 'root'));
  const v1 = json(artifact(base, 'v1'));
  const v2 = json(artifact(base, 'v2'));
  const verified1 = await verifyManifest({ envelope: v1, rootJwk, ahora: now, versionMinima: 1 });
  const verified2 = await verifyManifest({ envelope: v2, rootJwk, ahora: now, versionMinima: 2 });
  if (verified1.key_id_activo !== keyA || verified2.key_id_activo !== manifestB.signerKeyId ||
      !verified2.revocadas.includes(keyA) || verified1.root_key_id !== rootKeyId ||
      verified2.root_key_id !== rootKeyId || verified2.version !== verified1.version + 1) {
    throw new Error('La cadena de confianza generada no cumple P14');
  }
  return {
    dir: base, rootJwk, v1, v2, alerts, keyA, keyB: manifestB.signerKeyId, rootKeyId,
    versions: [manifestA.version, manifestB.version], signerA: loadedA, signerB: loadedB,
  };
}

function published(scenario, label, now = new Date()) {
  const { request, envelope } = scenario.alerts[label];
  const key = label === 'A' ? scenario.signerA : scenario.signerB;
  const state = signDocument(parseSignRequest({
    tipo_doc: 'ESTADO', version: 1, alerta_id: request.alerta_id,
    secuencia: 0, ultimo_evento_hash: null, estado: 'VIGENTE',
    issued_at: isoSeconds(new Date(now.getTime() - 1000)),
    expires_at: isoSeconds(new Date(now.getTime() + 9 * 60_000)),
  }), key);
  return {
    id: request.alerta_id, emisorId: ISSUER_ID, publishedAt: request.emitida_en,
    resumen: {
      tipo: request.tipo, zona: request.zona, severidad: request.severidad,
      mensaje: request.mensaje, emitida_en: request.emitida_en, expira_en: request.expira_en,
    },
    alerta: envelope, eventos: [], estado: state,
  };
}

/** API local compatible con las tres lecturas de la PWA. El control solo escucha en loopback. */
export async function startLabApi(scenario, port = 0) {
  let version = 1;
  let t0 = null;
  const reply = (res, status, value) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(value));
  };
  const server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
    if (req.method === 'POST' && path === '/__lab/manifest/v1') {
      version = 1;
      t0 = null;
      return reply(res, 200, { version });
    }
    if (req.method === 'POST' && path === '/__lab/manifest/v2') {
      version = 2;
      t0 = { utc: new Date().toISOString(), monotonicNs: process.hrtime.bigint().toString() };
      return reply(res, 200, { version, t0 });
    }
    if (req.method === 'POST' && path === '/__lab/mark') {
      const finish = { utc: new Date().toISOString(), monotonicNs: process.hrtime.bigint().toString() };
      return reply(res, 200, {
        version, t0, finish,
        elapsedMs: t0 === null ? null : Number(BigInt(finish.monotonicNs) - BigInt(t0.monotonicNs)) / 1e6,
      });
    }
    if (req.method === 'GET' && path === '/__lab/status') return reply(res, 200, { version, t0 });
    if (req.method === 'GET' && path === '/api/v1/trust/manifest') {
      return reply(res, 200, { manifiesto: version === 1 ? scenario.v1 : scenario.v2 });
    }
    if (req.method === 'GET' && path === '/api/v1/alerts') {
      return reply(res, 200, { alertas: [published(scenario, 'A'), published(scenario, 'B')] });
    }
    if (req.method === 'GET' && path.startsWith('/api/v1/alerts/')) {
      const label = Object.keys(ALERT_IDS).find((k) => ALERT_IDS[k] === path.slice('/api/v1/alerts/'.length));
      return label ? reply(res, 200, { alerta: published(scenario, label) }) : reply(res, 404, { code: 'NOT_FOUND' });
    }
    if (req.method === 'GET' && path === '/api/v1/health') return reply(res, 200, { status: 'ok' });
    return reply(res, 404, { code: 'NOT_FOUND' });
  });
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(port, '127.0.0.1', ok); });
  const address = server.address();
  return { server, url: `http://127.0.0.1:${address.port}`, close: () => new Promise((ok) => server.close(ok)) };
}

export async function checkScenario(scenario) {
  const input = (label, manifest, versionMinimaVista) => ({
    alerta: scenario.alerts[label].envelope, eventos: [], estado: published(scenario, label).estado,
    manifiesto: manifest, rootJwk: scenario.rootJwk, ahora: new Date(), versionMinimaVista,
  });
  const beforeA = await verifyAlerta(input('A', scenario.v1, 1));
  const beforeB = await verifyAlerta(input('B', scenario.v1, 1));
  const afterA = await verifyAlerta(input('A', scenario.v2, 2));
  const afterB = await verifyAlerta(input('B', scenario.v2, 2));
  const rollback = await verifyAlerta(input('A', scenario.v1, 2));
  if (beforeA.estado !== 'VIGENTE' || beforeB.estado !== 'NO_CONFIABLE' || afterA.estado !== 'NO_CONFIABLE' ||
      afterB.estado !== 'VIGENTE' || rollback.estado !== 'NO_COMPROBABLE') {
    throw new Error(`Resultados P14 inesperados: ${[beforeA, afterA, afterB, rollback].map((x) => x.estado)}`);
  }
  return { beforeA: beforeA.estado, beforeB: beforeB.estado, afterA: afterA.estado, afterB: afterB.estado,
    rollback: rollback.estado, rollbackDetail: rollback.evidencia[0]?.detalle };
}

async function main(args) {
  if (args.includes('--help')) {
    console.log('Uso: node tests/security/g4-trust-lab.mjs [--dir DIRECTORIO_NUEVO_FUERA_DE_GIT] [--port PUERTO]');
    return;
  }
  const option = (name) => {
    const i = args.indexOf(name);
    if (i < 0) return undefined;
    if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error(`Falta valor de ${name}`);
    return args[i + 1];
  };
  const dir = option('--dir');
  const port = option('--port') === undefined ? 0 : Number(option('--port'));
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Puerto inválido');
  const scenario = await createScenario(dir);
  const results = await checkScenario(scenario);
  const api = await startLabApi(scenario, port);
  console.log(JSON.stringify({ dir: scenario.dir, api: api.url, rootPublic: artifact(scenario.dir, 'root'),
    manifestV1: artifact(scenario.dir, 'v1'), manifestV2: artifact(scenario.dir, 'v2'),
    alerts: artifact(scenario.dir, 'alerts'), rootKeyId: scenario.rootKeyId,
    keyA: scenario.keyA, keyB: scenario.keyB, results }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error) => { console.error(error); process.exitCode = 1; });
}
