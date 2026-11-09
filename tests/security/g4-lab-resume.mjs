#!/usr/bin/env node
/** Reabre una corrida P14 guardada fuera de Git para una revisión independiente. */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadSigningKey } from '../../apps/signer/src/key.ts';
import { assertOutsideRepo } from '../../tools/trust-cli/src/paths.ts';
import { checkScenario, startLabApi } from './g4-trust-lab.mjs';

const value = (flag) => {
  const index = process.argv.indexOf(flag);
  return index < 0 ? undefined : process.argv[index + 1];
};
const dir = value('--dir');
const port = Number(value('--port') ?? '0');
if (!dir || !Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error('Uso: node tests/security/g4-lab-resume.mjs --dir DIRECTORIO_P14_FUERA_DE_GIT [--port PUERTO]');
}
const base = resolve(dir);
assertOutsideRepo(join(base, 'root'), 'La corrida P14');
const json = (path) => JSON.parse(readFileSync(join(base, path), 'utf8'));
const scenario = {
  dir: base,
  rootJwk: json('root/root.public.jwk.json'),
  v1: json('public/manifest-v1.json'),
  v2: json('public/manifest-v2.json'),
  alerts: json('public/alerts.json'),
  signerA: await loadSigningKey(join(base, 'private/A/private.pem')),
  signerB: await loadSigningKey(join(base, 'private/B/private.pem')),
};
if (!scenario.signerA || !scenario.signerB) throw new Error('Faltan claves de la corrida P14');
const results = await checkScenario(scenario);
const api = await startLabApi(scenario, port);
console.log(JSON.stringify({ api: api.url, rootPublic: join(base, 'root/root.public.jwk.json'), results }));
