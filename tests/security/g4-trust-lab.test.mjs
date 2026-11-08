import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { verifyAlerta, verifyManifest, VerificationError } from '../../packages/verification/src/index.ts';
import { AlertaListResponseSchema, AlertaResponseSchema, TrustManifestResponseSchema } from '../../packages/shared/dist/esm/index.js';
import { checkScenario, createScenario, startLabApi } from './g4-trust-lab.mjs';

test('P14: raíz temporal, cadena v1→v2, revocación, API y rollback', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'p14-test-'));
  const dir = join(parent, 'scenario');
  let api;
  try {
    const scenario = await createScenario(dir);
    const now = new Date();
    const v1 = await verifyManifest({ envelope: scenario.v1, rootJwk: scenario.rootJwk, ahora: now, versionMinima: 1 });
    const v2 = await verifyManifest({ envelope: scenario.v2, rootJwk: scenario.rootJwk, ahora: now, versionMinima: 2 });
    assert.equal(v2.version, v1.version + 1);
    assert.equal(v2.root_key_id, v1.root_key_id);
    assert.equal(v1.key_id_activo, scenario.keyA);
    assert.equal(v2.key_id_activo, scenario.keyB);
    assert.ok(v2.revocadas.includes(scenario.keyA));
    await assert.rejects(
      verifyManifest({ envelope: scenario.v1, rootJwk: scenario.rootJwk, ahora: now, versionMinima: 2 }),
      (error) => error instanceof VerificationError && error.code === 'MANIFEST_VERSION_TOO_LOW',
    );
    assert.deepEqual(await checkScenario(scenario), {
      beforeA: 'VIGENTE', beforeB: 'NO_CONFIABLE', afterA: 'NO_CONFIABLE', afterB: 'VIGENTE',
      rollback: 'NO_COMPROBABLE',
      rollbackDetail: 'MANIFEST_VERSION_TOO_LOW: Versión 1 inferior a la mínima aceptable (2)',
    });

    api = await startLabApi(scenario);
    const get = async (path) => {
      const response = await fetch(`${api.url}${path}`);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      return response.json();
    };
    const post = async (path) => {
      const response = await fetch(`${api.url}${path}`, { method: 'POST' });
      assert.equal(response.status, 200);
      return response.json();
    };
    const before = await get('/api/v1/trust/manifest');
    TrustManifestResponseSchema.parse(before);
    assert.deepEqual(before.manifiesto, scenario.v1);
    const list = await get('/api/v1/alerts');
    AlertaListResponseSchema.parse(list);
    assert.equal(list.alertas.length, 2);
    const detail = await get(`/api/v1/alerts/${list.alertas[0].id}`);
    AlertaResponseSchema.parse(detail);
    assert.deepEqual(detail.alerta.alerta, scenario.alerts.A.envelope);

    const activated = await post('/__lab/manifest/v2');
    assert.equal(activated.version, 2);
    assert.deepEqual((await get('/api/v1/trust/manifest')).manifiesto, scenario.v2);
    const marked = await post('/__lab/mark');
    assert.deepEqual(marked.t0, activated.t0);
    assert.ok(marked.elapsedMs >= 0);
    const publishedA = list.alertas[0];
    const revoked = await verifyAlerta({
      alerta: publishedA.alerta, eventos: publishedA.eventos, estado: publishedA.estado,
      manifiesto: scenario.v2, rootJwk: scenario.rootJwk, ahora: new Date(), versionMinimaVista: 2,
    });
    assert.equal(revoked.estado, 'NO_CONFIABLE');

    await post('/__lab/manifest/v1');
    assert.deepEqual((await get('/api/v1/trust/manifest')).manifiesto, scenario.v1);
    assert.equal((await get('/__lab/status')).t0, null);
  } finally {
    if (api) await api.close();
    rmSync(parent, { recursive: true, force: true });
  }
});

test('P14: createScenario y CLI rechazan --dir dentro de Git antes de crear claves', async () => {
  const script = fileURLToPath(new URL('./g4-trust-lab.mjs', import.meta.url));
  const repoCandidate = join(dirname(script), 'g4-trust-rejected-scenario');
  assert.equal(existsSync(repoCandidate), false);
  await assert.rejects(createScenario(repoCandidate), (error) => error.code === 'PATH_INSIDE_REPO');
  const cli = spawnSync(process.execPath, [script, '--dir', repoCandidate], { encoding: 'utf8' });
  assert.notEqual(cli.status, 0);
  assert.match(cli.stderr, /repositorio Git/);
  assert.equal(existsSync(repoCandidate), false);

  const worktree = mkdtempSync(join(tmpdir(), 'p14-worktree-'));
  try {
    writeFileSync(join(worktree, '.git'), 'gitdir: C:/tmp/otro-worktree\n');
    const candidate = join(worktree, 'scenario');
    await assert.rejects(createScenario(candidate), (error) => error.code === 'PATH_INSIDE_REPO');
    assert.equal(existsSync(candidate), false);
  } finally {
    rmSync(worktree, { recursive: true, force: true });
  }
});

test('P14: createScenario y CLI rechazan un directorio externo preexistente sin escribir claves', async () => {
  const script = fileURLToPath(new URL('./g4-trust-lab.mjs', import.meta.url));
  const dir = mkdtempSync(join(tmpdir(), 'p14-existing-'));
  try {
    await assert.rejects(createScenario(dir), /ya existe/);
    const cli = spawnSync(process.execPath, [script, '--dir', dir], { encoding: 'utf8' });
    assert.notEqual(cli.status, 0);
    assert.match(cli.stderr, /ya existe/);
    assert.deepEqual(readdirSync(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
