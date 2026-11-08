/**
 * S4-11 · Medición formal de P12 (verificación individual y lote de 500), en Node y en Chrome.
 *
 *   node tests/performance/p12-benchmark.ts --out docs/evidence/g4/p12/resultado-s4-11.json
 *
 * Fases: (1) aquí se generan y firman los datos (fuera de toda medición) y se guardan sin claves privadas en un
 * archivo temporal; (2) un proceso Node aparte mide; (3) una página de Chrome (Web Crypto real) mide los mismos datos.
 * Requiere `pnpm build:packages` hecho y Chrome instalado.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const ALLOWED_OUT = path.resolve(root, 'docs/evidence/g4/p12');
const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const OPTS = { warmup: 20, individualN: 200, reps: 10, repsDesglose: 3 };

// ---------- Trabajador Node: proceso aparte, solo mide ----------
if (arg('--worker') === 'node') {
  const { runAll } = await import('./p12-measure-core.js');
  const lib = await import('../../packages/verification/dist/index.js');
  const data = JSON.parse(readFileSync(arg('--data')!, 'utf8'));
  const now = () => Number(process.hrtime.bigint()) / 1e6;
  console.log(JSON.stringify(await runAll(lib, data, now, OPTS)));
  process.exit(0);
}

// ---------- Orquestador ----------
const outRel = arg('--out') ?? 'docs/evidence/g4/p12/resultado-s4-11.json';
const outPath = path.resolve(root, outRel);
if (path.relative(ALLOWED_OUT, outPath).startsWith('..') || path.isAbsolute(path.relative(ALLOWED_OUT, outPath))) {
  console.error(`--out debe quedar bajo docs/evidence/g4/p12/ (recibido: ${outRel})`);
  process.exit(1);
}

const { generateP12Dataset, assertNoSecretsInDataset } = await import('./dataset-generator.ts');
const { chromium } = createRequire(path.join(root, 'package.json'))('playwright-core');

const ps = (cmd: string) =>
  process.platform === 'win32' ? spawnSync('powershell', ['-NoProfile', '-Command', cmd], { encoding: 'utf8' }).stdout.trim() : '';
const git = (...a: string[]) => spawnSync('git', a, { cwd: root, encoding: 'utf8' }).stdout.trim();
const ramLibreMB = () => Math.round(os.freemem() / 1048576);
const ram: Record<string, number> = { inicio: ramLibreMB() };
const inicioUtc = new Date().toISOString();

const dataset = await generateP12Dataset({ count: 500, seed: 42 });
assertNoSecretsInDataset(dataset);
const payload = {
  ahora: dataset.ahora.toISOString(),
  valid: dataset.valid.map(({ id, index, input, expected }) => ({ id, index, input: { ...input, ahora: undefined }, expected })),
  altered: dataset.altered.map(({ id, index, input, expected }) => ({ id, index, input: { ...input, ahora: undefined }, expected })),
};
const tmp = mkdtempSync(path.join(os.tmpdir(), 'p12-'));
const dataFile = path.join(tmp, 'dataset.json'); // solo datos públicos (JWK públicas y sobres firmados)
writeFileSync(dataFile, JSON.stringify(payload));
ram.tras_generar_datos = ramLibreMB();

try {
  // Node en proceso aparte
  const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--worker', 'node', '--data', dataFile], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (child.status !== 0) throw new Error(`Trabajador Node falló:\n${child.stderr}`);
  const nodeResult = JSON.parse(child.stdout);
  ram.tras_node = ramLibreMB();

  // Chrome: página en http://localhost (contexto seguro) servida por page.route, aislada para temporizador fino
  const serve: Record<string, string> = {
    '/shared/': path.join(root, 'packages/shared/dist/esm/'),
    '/verification/': path.join(root, 'packages/verification/dist/'),
    '/zod/': path.dirname(createRequire(path.join(root, 'packages/shared/package.json')).resolve('zod/package.json')) + path.sep,
    '/bench/': here + path.sep,
  };
  const html = `<!doctype html><meta charset=utf-8><script type="importmap">${JSON.stringify({
    imports: { '@alertasegura/shared': '/shared/index.js', zod: '/zod/index.js', '@alertasegura/verification': '/verification/index.js' },
  })}</script>`;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  let chromeResult;
  try {
    const page = await browser.newPage();
    await page.route('http://localhost/**', async (route: any) => {
      const p = new URL(route.request().url()).pathname;
      const headers = { 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' };
      if (p === '/') return route.fulfill({ status: 200, contentType: 'text/html', body: html, headers });
      if (p === '/data.json') return route.fulfill({ status: 200, contentType: 'application/json', path: dataFile, headers });
      const prefix = Object.keys(serve).find((k) => p.startsWith(k));
      if (!prefix) return route.fulfill({ status: 404, body: 'no' });
      const file = path.join(serve[prefix], p.slice(prefix.length));
      if (path.relative(serve[prefix], file).startsWith('..')) return route.fulfill({ status: 403, body: 'no' });
      return route.fulfill({ status: 200, contentType: 'text/javascript', path: file, headers });
    });
    await page.goto('http://localhost/');
    chromeResult = await page.evaluate(async (opts: typeof OPTS) => {
      const { runAll } = await import('/bench/p12-measure-core.js');
      const lib = await import('/verification/index.js');
      const data = await (await fetch('/data.json')).json();
      const res = await runAll(lib, data, () => performance.now(), opts);
      return { ...res, navegador: { userAgent: navigator.userAgent, crossOriginIsolated, secureContext: isSecureContext, hardwareConcurrency: navigator.hardwareConcurrency } };
    }, OPTS);
    chromeResult.version = browser.version();
  } finally {
    await browser.close();
  }
  ram.tras_chrome = ramLibreMB();
  ram.fin = ramLibreMB();

  const META = { individual_ms: 50, lote_ms: 1000 };
  const veredicto = (r: any) => ({
    individual_p95_cumple: r.individual.stats_ms.p95 <= META.individual_ms,
    individual_max_cumple: r.individual.stats_ms.max <= META.individual_ms,
    lote_p50_cumple: r.lote.stats_ms.p50 <= META.lote_ms,
    lote_max_cumple: r.lote.stats_ms.max <= META.lote_ms,
  });
  const plan = ps('(powercfg /getactivescheme)');
  const bateria = ps('(Get-CimInstance Win32_Battery | Select-Object -ExpandProperty BatteryStatus) -join ","'); // 2 = conectado a corriente
  const result = {
    tarea: 'S4-11 · P12',
    comando: `node tests/performance/p12-benchmark.ts --out ${outRel}`,
    parametros: { ...OPTS, seed: 42, alertas: 500, percentiles: 'nearest-rank', reloj_node: 'process.hrtime.bigint()', reloj_chrome: 'performance.now()' },
    entorno: {
      commit: git('rev-parse', 'HEAD'),
      rama: git('rev-parse', '--abbrev-ref', 'HEAD'),
      arbol_limpio_al_empezar: git('status', '--porcelain', '--', '.', ':!docs/evidence/g4/p12').length === 0,
      node: process.version,
      chrome: chromeResult.version,
      so: `${os.type()} ${os.release()} ${os.arch()}`,
      cpu: `${os.cpus()[0].model.trim()} (${os.cpus().length} núcleos lógicos)`,
      ram_total_mb: Math.round(os.totalmem() / 1048576),
      ram_libre_mb: ram,
      plan_energia: plan,
      bateria_estado_wmi: bateria === '2' ? '2 (conectado a corriente)' : bateria || 'sin dato',
      inicio_utc: inicioUtc,
      fin_utc: new Date().toISOString(),
    },
    dataset: { ...dataset.metadata, generado_fuera_del_cronometro: true },
    metas: { ...META, nota: 'Metas locales de la propuesta §10; no son una garantía.' },
    node: { ...nodeResult, veredicto: veredicto(nodeResult) },
    chrome: { ...chromeResult, veredicto: veredicto(chromeResult) },
  };
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(result, null, 2) + '\n');
  const f = (s: any) => `p50 ${s.p50.toFixed(3)} · p95 ${s.p95.toFixed(3)} · max ${s.max.toFixed(3)} ms`;
  console.log(`Node   individual: ${f(nodeResult.individual.stats_ms)}\nNode   lote 500 : ${f(nodeResult.lote.stats_ms)}`);
  console.log(`Chrome individual: ${f(chromeResult.individual.stats_ms)}\nChrome lote 500 : ${f(chromeResult.lote.stats_ms)}`);
  console.log(`Escrito ${path.relative(root, outPath)}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
