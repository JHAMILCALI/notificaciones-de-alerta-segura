#!/usr/bin/env node
/** Medición P14 de la PWA real contra una corrida aislada de g4-trust-lab.mjs. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { cpus, freemem, platform, release, totalmem } from 'node:os';
import { resolve, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { chromium } from 'playwright-core';

const value = (flag, fallback) => {
  const index = process.argv.indexOf(flag);
  return index < 0 ? fallback : process.argv[index + 1];
};
const LAB = value('--lab');
const WEB = value('--web');
const ROOT_PUBLIC = value('--root-public');
const OUT = resolve(value('--out', 'docs/evidence/g4/p14/navegador'));
const RUNS = Number(value('--runs', '3'));
if (!LAB || !WEB || !ROOT_PUBLIC || !Number.isInteger(RUNS) || RUNS < 3) {
  throw new Error('Uso: node tests/security/g4-browser-p14.mjs --lab http://127.0.0.1:PUERTO --web http://127.0.0.1:PUERTO --root-public RUTA_JWK_TEMPORAL --out DIRECTORIO [--runs 3]');
}
const publicRoot = JSON.parse(readFileSync(ROOT_PUBLIC, 'utf8'));
const assets = resolve(import.meta.dirname, '../../apps/web/dist/assets');
const bundledJs = readdirSync(assets).filter((name) => name.endsWith('.js')).map((name) => readFileSync(join(assets, name), 'utf8')).join('\n');
if (!publicRoot.x || !publicRoot.y || !bundledJs.includes(publicRoot.x) || !bundledJs.includes(publicRoot.y)) {
  throw new Error('El bundle web no contiene la JWK pública de esta corrida del laboratorio');
}
const ID_A = '3f1c9a52-8d3e-4c1b-9f6a-2b7d5e1a0c11';
const ID_B = 'c4d8a1e6-7b52-4f09-a1d3-6e8b9c0f2a77';
const events = [];
const samples = [];
const failures = [];
mkdirSync(OUT, { recursive: true });
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const labPost = async (path) => {
  const response = await fetch(`${LAB}${path}`, { method: 'POST' });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
};
const stamp = () => ({ utc: new Date().toISOString(), monotonicMs: performance.now() });
const card = (page, id) => page.locator(`li.alerta-item:has(a[href="/alertas/${id}"])`);
async function state(page, id) {
  const badge = card(page, id).locator('.badge.estado');
  return (await badge.getAttribute('class'))?.match(/estado-(vigente|no-confiable|no-comprobable|vencida)/)?.[1] ?? null;
}
async function requireState(page, id, expected, timeout = 45_000) {
  await card(page, id).locator(`.badge.estado-${expected}`).waitFor({ timeout });
  const observed = await state(page, id);
  if (observed !== expected) throw new Error(`${id}: ${observed}, esperado ${expected}`);
  return { browser: await page.evaluate(() => ({ utc: new Date().toISOString(), monotonicMs: performance.now() })), observer: stamp() };
}
async function shot(page, name) {
  const file = `${name}.png`;
  await page.screenshot({ path: join(OUT, file), fullPage: true });
  return file;
}
async function context(browser, label) {
  const profile = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'es-BO', serviceWorkers: 'allow' });
  const page = await profile.newPage();
  const received = [];
  page.on('response', async (response) => {
    if (!response.url().includes('/api/v1/trust/manifest')) return;
    try {
      const body = await response.json();
      const payload = JSON.parse(Buffer.from(body.manifiesto.payload_canonico, 'base64url').toString());
      const at = await page.evaluate(() => ({ utc: new Date().toISOString(), monotonicMs: performance.now() }));
      received.push({ version: payload.version, status: response.status(), browser: at, observer: stamp() });
    } catch (error) { failures.push(`${label}: respuesta del manifiesto: ${error}`); }
  });
  return { profile, page, received };
}
async function open(page) { await page.goto(`${WEB}/alertas`, { waitUntil: 'domcontentloaded' }); }

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const result = {
  task: 'S4-21', outcome: 'incomplete',
  environment: {
    utcStart: new Date().toISOString(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    commit: git('rev-parse', 'HEAD'), branch: git('branch', '--show-current'), node: process.version,
    scriptSha256: createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex'),
    chrome: browser.version(), os: `${platform()} ${release()}`, cpu: cpus()[0]?.model,
    cpuCount: cpus().length, ramBytes: totalmem(), freeRamBytesStart: freemem(),
    powerMode: platform() === 'win32' ? execFileSync('powercfg', ['/getactivescheme'], { encoding: 'utf8' }).trim() : 'no registrado',
    cache: 'contexto nuevo por repetición; API Cache-Control no-store',
    web: WEB, lab: LAB, runCount: RUNS, bundleRootFromSameLab: true,
  },
  runs: samples, checks: events, errors: failures,
};
try {
  for (let i = 1; i <= RUNS; i++) {
    await labPost('/__lab/manifest/v1');
    const { profile, page, received } = await context(browser, `corrida ${i}`);
    try {
      await open(page);
      const initialA = await requireState(page, ID_A, 'vigente');
      await requireState(page, ID_B, 'no-confiable');
      const versionInitial = await page.evaluate(() => localStorage.getItem('as_manifest_version_max'));
      if (versionInitial !== '1') throw new Error(`versión inicial: ${versionInitial}`);
      const before = await shot(page, `corrida-${i}-v1`);
      const activation = await labPost('/__lab/manifest/v2');
      if (activation.version !== 2 || !activation.t0) throw new Error('No se activó v2');
      const visibleA = await requireState(page, ID_A, 'no-confiable', 45_000);
      const finish = await labPost('/__lab/mark');
      const visibleB = await requireState(page, ID_B, 'vigente');
      const versionFinal = await page.evaluate(() => localStorage.getItem('as_manifest_version_max'));
      if (versionFinal !== '2') throw new Error(`versión final: ${versionFinal}`);
      const after = await shot(page, `corrida-${i}-v2`);
      const v2Response = received.find((item) => item.version === 2);
      if (!v2Response) throw new Error('La PWA cambió sin respuesta v2 registrada');
      samples.push({ run: i, initialA, t0: activation.t0, v2Received: v2Response,
        visibleA, visibleB, finish: finish.finish, elapsedMs: finish.elapsedMs,
        versionInitial, versionFinal, before, after,
        note: 'elapsedMs incluye la petición POST /__lab/mark posterior al cambio visible' });
      console.log(`corrida ${i}: ${finish.elapsedMs.toFixed(2)} ms; A NO_CONFIABLE, B VIGENTE`);
    } finally { await profile.close(); }
  }

  // Rollback: el MISMO perfil que vio v2 conserva el máximo de versión.
  await labPost('/__lab/manifest/v2');
  const rollbackClient = await context(browser, 'rollback');
  try {
    await open(rollbackClient.page);
    await requireState(rollbackClient.page, ID_B, 'vigente');
    await labPost('/__lab/manifest/v1');
    await requireState(rollbackClient.page, ID_A, 'no-comprobable', 45_000);
    await requireState(rollbackClient.page, ID_B, 'no-comprobable');
    const max = await rollbackClient.page.evaluate(() => localStorage.getItem('as_manifest_version_max'));
    await rollbackClient.page.goto(`${WEB}/alertas/${ID_A}`);
    await rollbackClient.page.locator('.evidencia-lista .fallo').first().waitFor();
    const evidence = await rollbackClient.page.locator('.evidencia-lista .fallo').first().innerText();
    const screenshot = await shot(rollbackClient.page, 'rollback-v1-mismo-perfil');
    if (max !== '2' || !/versi[oó]n|MANIFEST_VERSION_TOO_LOW/i.test(evidence)) throw new Error(`Rollback sin evidencia de versión mínima: ${max}; ${evidence}`);
    events.push({ check: 'rollback', result: 'OK', max, stateA: 'NO_COMPROBABLE', stateB: 'NO_COMPROBABLE', evidence, screenshot });
  } finally { await rollbackClient.profile.close(); }

  await labPost('/__lab/manifest/v2');
  const fresh = await context(browser, 'perfil nuevo');
  try {
    await open(fresh.page);
    await requireState(fresh.page, ID_A, 'no-confiable');
    await requireState(fresh.page, ID_B, 'vigente');
    const max = await fresh.page.evaluate(() => localStorage.getItem('as_manifest_version_max'));
    const screenshot = await shot(fresh.page, 'perfil-nuevo-v2');
    if (max !== '2') throw new Error(`Perfil nuevo no guardó v2: ${max}`);
    events.push({ check: 'perfil nuevo', result: 'OK', max, stateA: 'NO_CONFIABLE', stateB: 'VIGENTE', screenshot });
  } finally { await fresh.profile.close(); }

  await labPost('/__lab/manifest/v1');
  const offline = await context(browser, 'sin red');
  try {
    await open(offline.page);
    await requireState(offline.page, ID_A, 'vigente');
    await offline.profile.setOffline(true);
    await labPost('/__lab/manifest/v2');
    await offline.page.getByText('Sin conexión con el servidor:', { exact: false }).waitFor({ timeout: 45_000 });
    await requireState(offline.page, ID_A, 'no-comprobable');
    await requireState(offline.page, ID_B, 'no-comprobable');
    const stateA = await state(offline.page, ID_A);
    const stateB = await state(offline.page, ID_B);
    const max = await offline.page.evaluate(() => localStorage.getItem('as_manifest_version_max'));
    const screenshot = await shot(offline.page, 'sin-red-copia-v1');
    if (stateA !== 'no-comprobable' || stateB !== 'no-comprobable' || max !== '1') throw new Error(`Sin red: A ${stateA}, B ${stateB}, máximo ${max}`);
    await card(offline.page, ID_A).getByRole('link', { name: 'Ver evidencia de verificación' }).click();
    await offline.page.locator('.badge.estado-no-comprobable').waitFor();
    await offline.page.getByText('Firma de la alerta', { exact: true }).waitFor();
    await offline.page.getByText('Estas comprobaciones corresponden a la copia guardada;', { exact: false }).waitFor();
    const detailScreenshot = await shot(offline.page, 'sin-red-detalle-evidencia');
    events.push({ check: 'sin red tras v1', result: 'OK', max, stateA: 'NO_COMPROBABLE', stateB: 'NO_COMPROBABLE',
      screenshot, detailScreenshot, note: 'La copia de ESTADO sigue fresca, pero no confirma vigencia actual.' });
  } finally { await offline.profile.close(); }

  result.worstObservedMs = Math.max(...samples.map((sample) => sample.elapsedMs));
  result.outcome = 'measured';
} catch (error) {
  failures.push(String(error?.stack ?? error));
  process.exitCode = 1;
} finally {
  result.environment.utcEnd = new Date().toISOString();
  result.environment.freeRamBytesEnd = freemem();
  writeFileSync(join(OUT, 'resultado.json'), `${JSON.stringify(result, null, 2)}\n`);
  await browser.close();
}
