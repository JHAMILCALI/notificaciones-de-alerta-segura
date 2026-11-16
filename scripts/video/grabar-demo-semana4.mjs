#!/usr/bin/env node
/**
 * Graba el video demostrativo de la semana 4 en Chrome real (Playwright), con letreros en pantalla.
 * Contenido: P14 EN VIVO (revocación y rotación de clave medida en la PWA, rollback rechazado) y, como tarjetas
 * con las cifras leídas de la evidencia guardada, P12 (rendimiento), P15 (aislamiento de la clave) y el cierre G4.
 *
 * Es autosuficiente: crea el laboratorio P14 (tests/security/g4-trust-lab.mjs, claves en un directorio temporal
 * fuera de Git), compila la PWA con la raíz de ESE laboratorio en un directorio temporal, la sirve en :5174 y lo
 * limpia todo al terminar. No necesita Docker, base de datos ni el firmante.
 *
 * Uso: node scripts/video/grabar-demo-semana4.mjs [--out docs/video]
 * Salida: AlertaSegura-demo-semana4.webm (1280×720, sin audio) y una copia en Descargas.
 */
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const arg = (n, f) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : f; };
const root = resolve(import.meta.dirname, '..', '..');
const OUT = resolve(root, arg('--out', join('docs', 'video')));
const VIDEO = 'AlertaSegura-demo-semana4.webm';
const PORT_WEB = 5174;
const WEB = `http://127.0.0.1:${PORT_WEB}`;
const ID_A = '3f1c9a52-8d3e-4c1b-9f6a-2b7d5e1a0c11';
const ID_B = 'c4d8a1e6-7b52-4f09-a1d3-6e8b9c0f2a77';
const ROOT_WEB = join(root, 'apps', 'web', 'src', 'trust', 'root.public.jwk.json');
const VITE = join(root, 'apps', 'web', 'node_modules', 'vite', 'bin', 'vite.js');
mkdirSync(OUT, { recursive: true });

// ---------- Datos reales de la evidencia (nada escrito a mano) ----------
const p12 = JSON.parse(readFileSync(join(root, 'docs/evidence/g4/p12/resultado-s4-11.json'), 'utf8'));
const p14Rev = JSON.parse(readFileSync(join(root, 'docs/evidence/g4/p14/revision/resultado.json'), 'utf8'));
const p15Txt = readFileSync(join(root, 'docs/evidence/g4/regresion-g2/P15-repeticion-A.txt'), 'utf8');
// Coma decimal bajo 10 ms y espacio como separador de miles ("1 563"): una coma de miles se leería como decimal.
const ms = (x) => (x < 10 ? x.toFixed(1).replace('.', ',') : String(Math.round(x)).replace(/\B(?=(\d{3})+$)/g, ' '));
const ok = (cond) => (cond ? '<b style="color:#4ade80">✔ cumple</b>' : '<b style="color:#f87171">✘ fuera de meta</b>');

// ---------- Preparación (fuera del video) ----------
const procesos = [];
const trabajo = mkdtempSync(join(tmpdir(), 'video-s4-'));
const dist = join(trabajo, 'dist');
let backupRaiz = null;
let labDir = null;
const limpiar = () => {
  for (const p of procesos) { try { p.kill(); } catch { /* ya terminó */ } }
  if (backupRaiz !== null) { copyFileSync(backupRaiz, ROOT_WEB); backupRaiz = null; }
  rmSync(trabajo, { recursive: true, force: true });
  if (labDir) rmSync(labDir, { recursive: true, force: true }); // claves A/B y raíz de laboratorio
};
process.on('exit', limpiar);
process.on('SIGINT', () => process.exit(130));

const lab = spawn(process.execPath, [join(root, 'tests', 'security', 'g4-trust-lab.mjs'), '--port', '0'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
procesos.push(lab);
const info = await new Promise((res, rej) => {
  let buf = '';
  lab.stdout.on('data', (d) => { buf += d; const l = buf.split('\n').find((x) => x.startsWith('{')); if (l?.endsWith('}')) res(JSON.parse(l)); });
  lab.once('exit', (c) => rej(new Error(`El laboratorio terminó con ${c}`)));
});
labDir = info.dir;
const LAB = info.api;
const labPost = async (p) => { const r = await fetch(`${LAB}${p}`, { method: 'POST' }); if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`); return r.json(); };

// La PWA lleva la raíz anclada en el bundle: se compila con la raíz de ESTE laboratorio y luego se restaura el archivo.
backupRaiz = join(trabajo, 'root.public.jwk.json.bak');
copyFileSync(ROOT_WEB, backupRaiz);
copyFileSync(info.rootPublic, ROOT_WEB);
const build = spawnSync(process.execPath, [VITE, 'build', '--outDir', dist, '--emptyOutDir'], { cwd: join(root, 'apps', 'web'), encoding: 'utf8' });
copyFileSync(backupRaiz, ROOT_WEB); backupRaiz = null;
if (build.status !== 0) throw new Error(`vite build falló:\n${build.stdout}\n${build.stderr}`);

const preview = spawn(process.execPath, [VITE, 'preview', '--outDir', dist, '--host', '127.0.0.1', '--port', String(PORT_WEB)], { cwd: join(root, 'apps', 'web'), env: { ...process.env, API_TARGET: LAB }, stdio: 'ignore' });
procesos.push(preview);
for (let i = 0; i < 50; i++) {
  if (await fetch(`${WEB}/alertas`).then((r) => r.ok).catch(() => false)) break;
  if (i === 49) throw new Error('La PWA de laboratorio no responde en :5174');
  await new Promise((r) => setTimeout(r, 300));
}
await labPost('/__lab/manifest/v1');

// ---------- Grabación ----------
const browser = await chromium.launch({ channel: 'chrome', headless: true, slowMo: 30 });
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  recordVideo: { dir: OUT, size: { width: 1280, height: 720 } },
  locale: 'es-BO',
  serviceWorkers: 'allow',
});
await context.addInitScript(() => {
  const css = 'position:fixed;left:0;right:0;z-index:2147483647;font-family:Segoe UI,Arial,sans-serif;pointer-events:none;';
  const montar = (id) => { let el = document.getElementById(id); if (!el) { el = document.createElement('div'); el.id = id; document.documentElement.appendChild(el); } return el; };
  window.__cap = (titulo, texto) => {
    const el = montar('__cap');
    el.style.cssText = `${css}bottom:0;padding:14px 28px 16px;background:rgba(7,25,47,.92);color:#fff;border-top:4px solid #0ea5e9;`;
    el.innerHTML = `<div style="font-size:22px;font-weight:800">${titulo}</div><div style="font-size:16px;color:#cbd5e1;margin-top:4px">${texto}</div>`;
  };
  window.__titulo = (titulo, texto) => {
    const el = montar('__tit');
    el.style.cssText = `${css}top:0;bottom:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;background:linear-gradient(145deg,#07192f,#0d2847);color:#fff;`;
    el.innerHTML = `<div style="font-size:46px;font-weight:900">${titulo}</div><div style="font-size:22px;color:#7dd3fc;margin-top:14px;max-width:900px">${texto}</div>`;
  };
  window.__panel = (titulo, html) => {
    const el = montar('__tit');
    el.style.cssText = `${css}top:0;bottom:0;padding:42px 56px;display:flex;flex-direction:column;justify-content:center;background:linear-gradient(145deg,#07192f,#0d2847);color:#e2e8f0;overflow:hidden;`;
    el.innerHTML = `<div style="font-size:34px;font-weight:900;color:#fff">${titulo}</div><div style="margin-top:20px;font-size:19px;line-height:1.55">${html}</div>`;
  };
  window.__sinTitulo = () => document.getElementById('__tit')?.remove();
  // Cronómetro visible para la ventana de P14 (sirve solo para mostrar; la cifra oficial la mide el laboratorio).
  window.__reloj = () => {
    const t0 = performance.now();
    const el = montar('__reloj');
    el.style.cssText = `${css}left:auto;right:18px;top:14px;padding:10px 18px;border-radius:10px;background:rgba(7,25,47,.92);color:#fbbf24;font:700 26px Consolas,monospace;border:2px solid #f59e0b;`;
    window.__relojId = setInterval(() => { el.textContent = `t = ${((performance.now() - t0) / 1000).toFixed(1)} s`; }, 100);
  };
  window.__sinReloj = () => { clearInterval(window.__relojId); };
});
const page = await context.newPage();
const decir = async (t, x, d = 3800) => { await page.evaluate(([a, b]) => window.__cap(a, b), [t, x]); await page.waitForTimeout(d); };
const titulo = async (t, x, d = 4200) => { await page.evaluate(([a, b]) => window.__titulo(a, b), [t, x]); await page.waitForTimeout(d); await page.evaluate(() => window.__sinTitulo()); };
const panel = async (t, h, d = 9000) => { await page.evaluate(([a, b]) => window.__panel(a, b), [t, h]); await page.waitForTimeout(d); await page.evaluate(() => window.__sinTitulo()); };
const tarjeta = (id) => page.locator(`li.alerta-item:has(a[href="/alertas/${id}"])`);
const estado = (id, e, timeout = 60_000) => tarjeta(id).locator(`.badge.estado-${e}`).waitFor({ timeout });
const resaltar = async (loc) => { await loc.scrollIntoViewIfNeeded(); await loc.evaluate((el) => { el.style.outline = '4px solid #f59e0b'; el.style.outlineOffset = '2px'; }); await page.waitForTimeout(700); };
const versionMax = () => page.evaluate(() => localStorage.getItem('as_manifest_version_max'));

await page.goto(`${WEB}/alertas`);
await titulo('AlertaSegura · Semana 4', 'Rendimiento, revocación de claves y cierre · GATE G4', 4600);

// 1. P14 EN VIVO — manifiesto v1
await page.goto(`${WEB}/alertas`);
await estado(ID_A, 'vigente'); await estado(ID_B, 'no-confiable');
await decir('P14 · ¿Cuánto tarda la PWA en dejar de confiar en una clave revocada?', 'Laboratorio aislado: raíz y claves A y B nuevas, fuera del repositorio. Aquí todo es en vivo.', 4400);
await resaltar(tarjeta(ID_A));
await decir(`Manifiesto v${await versionMax()} · la clave A está activa`, 'La alerta firmada con A se muestra VIGENTE: firma válida, clave en el manifiesto, sin cancelar, sin vencer.');
await resaltar(tarjeta(ID_B));
await decir('La alerta firmada con la clave B es NO CONFIABLE', 'B todavía no figura en el manifiesto: una firma válida no basta, la clave debe estar autorizada.');

// 2. Se sirve v2: revoca A, activa B. Cronómetro visible hasta que la PWA lo acepta.
const activacion = await labPost('/__lab/manifest/v2');
await page.evaluate(() => window.__reloj());
await decir('t0 · el servidor empieza a servir el manifiesto v2', 'v2 está firmado por la raíz, REVOCA la clave A y ACTIVA la clave B. La PWA lo pide sola cada 30 s.', 4200);
await decir('Esperando el refresco automático de la PWA…', 'No recargamos ni tocamos la página: se mide lo que vería el ciudadano con la app abierta.', 1500);
await estado(ID_A, 'no-confiable', 60_000);
const fin = await labPost('/__lab/mark');
await page.evaluate(() => window.__sinReloj());
await decir(`La alerta de la clave A pasó a NO CONFIABLE · ventana medida: ${(fin.elapsedMs / 1000).toFixed(1)} s`, `Medida por el laboratorio con reloj monotónico, de t0 al cambio visible. Peor observación documentada en G4: ${(p14Rev.worstObservedMs / 1000).toFixed(1)} s.`, 5200);
await estado(ID_B, 'vigente');
await resaltar(tarjeta(ID_B));
await decir('La alerta de la clave B ahora es VIGENTE', `La PWA guardó la versión máxima vista del manifiesto: v${await versionMax()} (no admitirá una más baja).`, 4200);
await page.goto(`${WEB}/alertas/${ID_A}`);
await page.getByRole('heading', { name: 'Evidencia de verificación' }).waitFor({ timeout: 20000 });
await decir('Evidencia de la alerta A', 'La PWA no se limita a decir «no confiable»: enseña cada comprobación y por qué la clave ya no vale.', 4200);

// 3. Rollback: se vuelve a servir v1 al MISMO navegador, que ya vio v2.
await labPost('/__lab/manifest/v1');
await decir('Ataque de rollback: la red vuelve a entregar el manifiesto v1', 'Un atacante intenta reactivar la clave A presentando el manifiesto anterior, que sigue firmado por la raíz.', 4200);
await page.goto(`${WEB}/alertas`);
await estado(ID_A, 'no-comprobable'); await estado(ID_B, 'no-comprobable');
await decir('Rechazado · ambas alertas pasan a NO COMPROBABLE', 'La versión del manifiesto no puede bajar de la máxima ya vista: la PWA no vuelve a confiar en A.', 4600);
await page.goto(`${WEB}/alertas/${ID_A}`);
await page.locator('.evidencia-lista .fallo').first().waitFor({ timeout: 20000 });
const detalle = (await page.locator('.evidencia-lista .fallo').first().innerText()).replace(/\s+/g, ' ').trim().slice(0, 150);
await decir('Evidencia del rechazo', detalle.replace(/[<>&]/g, ''), 5200);

// 4. P12 — tarjeta con las cifras de la medición formal
const c = p12.chrome; const n = p12.node;
await panel('P12 · Rendimiento de la verificación (medición formal S4-11)', `
  <div style="color:#7dd3fc;margin-bottom:10px">500 alertas válidas firmadas · ${c.alterados_rechazados} alteradas rechazadas · ${p12.entorno.cpu.split(' w/')[0]} · Node ${p12.entorno.node} · Chrome ${p12.entorno.chrome.split('.')[0]}</div>
  <table style="border-collapse:collapse;width:100%">
   <tr style="color:#94a3b8;text-align:left"><th>Cliente</th><th>Una alerta (p50 · p95 · máx)</th><th>Meta ≤ 50 ms</th><th>Lote de 500 (p50 · máx)</th><th>Meta ≤ 1 s</th></tr>
   <tr><td><b>Chrome</b> (ciudadano)</td><td>${ms(c.individual.stats_ms.p50)} · ${ms(c.individual.stats_ms.p95)} · ${ms(c.individual.stats_ms.max)} ms</td><td>${ok(c.individual.stats_ms.p95 <= 50)}</td><td>${ms(c.lote.stats_ms.p50)} · ${ms(c.lote.stats_ms.max)} ms</td><td>${ok(c.lote.stats_ms.max <= 1000)}</td></tr>
   <tr><td><b>Node</b></td><td>${ms(n.individual.stats_ms.p50)} · ${ms(n.individual.stats_ms.p95)} · ${ms(n.individual.stats_ms.max)} ms</td><td>${ok(n.individual.stats_ms.p95 <= 50)}</td><td>${ms(n.lote.stats_ms.p50)} · ${ms(n.lote.stats_ms.max)} ms</td><td>${ok(n.lote.stats_ms.p50 <= 1000)}</td></tr>
  </table>
  <div style="margin-top:22px;color:#cbd5e1">En el navegador, que es el cliente real, se cumplen las dos metas, aunque el margen del lote es pequeño (en otra corrida llegó a 947 ms).<br>En Node el lote queda fuera de meta; se declara así en el reporte. Son metas locales de la propuesta, no una garantía.</div>
  <div style="margin-top:14px;color:#94a3b8;font-size:15px">Cifras leídas de docs/evidence/g4/p12/resultado-s4-11.json (corrida del ${p12.entorno.inicio_utc.slice(0, 10)}); no se re-midieron en este video.</div>`, 12000);

// 5. P15 — salida real del script
const lineas = p15Txt.trim().split('\n').map((l) => l.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/^PASS/, '<b style="color:#4ade80">PASS</b>').replace(/^FAIL/, '<b style="color:#f87171">FAIL</b>')).join('<br>');
await panel('P15 · La API no puede leer la clave privada del firmante', `
  <div style="font:14px/1.5 Consolas,monospace;background:#020617;border:1px solid #334155;border-radius:8px;padding:18px 22px;color:#cbd5e1">${lineas}</div>
  <div style="margin-top:16px;color:#94a3b8;font-size:15px">Salida real de infra/scripts/p15-api-isolation.sh sobre el contenedor de la API (docs/evidence/g4/regresion-g2/P15-repeticion-A.txt).</div>`, 12000);

// 6. Cierre
await titulo('GATE G4 · aprobado con límites', `21 de 21 pruebas o variantes aprobadas · P12 cumple en Chrome (Node fuera de meta) · P14 con ventana medida de ~${(p14Rev.worstObservedMs / 1000).toFixed(0)} s con la pestaña activa · Riesgos residuales: replay de ESTADO, checkpoint de auditoría, revocación no instantánea para clientes sin red`, 9000);

const video = page.video();
await context.close();
await browser.close();
const destino = join(OUT, VIDEO);
renameSync(await video.path(), destino);
console.log(`[OK] Video: ${destino}  (t0 ${activacion.t0.utc}; ventana en vivo ${(fin.elapsedMs / 1000).toFixed(2)} s)`);
try {
  copyFileSync(destino, join(homedir(), 'Downloads', VIDEO));
  console.log(`[OK] Copia en Descargas: ${join(homedir(), 'Downloads', VIDEO)}`);
} catch (e) {
  console.warn(`[AVISO] Sin copia en Descargas: ${e.message}`);
}
process.exit(0);
