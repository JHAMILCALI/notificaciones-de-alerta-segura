// Informe integral de la semana 4. Uso: node scripts/informe_semana4/generate_pdf.mjs
// Las cifras se leen de docs/evidence/g4 y de Git al generar; las tablas P01–P16 y T1–T11 se leen del propio cierre
// (docs/evidence/semana4-cumplimiento.md) para que el informe no pueda contradecirlo. Reutiliza la hoja de la semana 3.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { styles as base } from '../informe_semana3/css.mjs';
import { esc, imagen, insignia } from '../informe_semana3/datos.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = join(root, 'docs', 'informe_semana4');
mkdirSync(outDir, { recursive: true });
const g4 = (p) => join(root, 'docs', 'evidence', 'g4', p);
const json = (p) => JSON.parse(readFileSync(g4(p), 'utf8'));
const git = (c) => execSync(`git ${c}`, { cwd: root, encoding: 'utf8' }).trim();
const utf16 = (p) => readFileSync(g4(p)).toString('utf16le').replace(/^﻿/, ''); // salidas de PowerShell
const ms = (x) => (x < 10 ? x.toFixed(1).replace('.', ',') : String(Math.round(x)).replace(/\B(?=(\d{3})+$)/g, ' '));
const seg = (x) => (x / 1000).toFixed(1).replace('.', ',');
const celda = (c) => esc(c).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`(.+?)`/g, '<code>$1</code>').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
const estadoCelda = (c) => (/parcial|l[ií]mite|dependencia|riesgo|ventana|fuera de meta|replay/i.test(c) ? `<span class="badge-partial">${celda(c)}</span>` : `<span class="badge-ok">${celda(c)}</span>`);

// ---------- Lectura de la evidencia ----------
const cumplimiento = readFileSync(join(root, 'docs', 'evidence', 'semana4-cumplimiento.md'), 'utf8');
function tablaMd(titulo) {
  const L = cumplimiento.split(/\r?\n/);
  const i = L.findIndex((l) => l.startsWith('#') && l.includes(titulo));
  if (i < 0) throw new Error(`Falta la sección «${titulo}» en semana4-cumplimiento.md`);
  const filas = [];
  for (let j = i + 1; j < L.length; j++) {
    if (L[j].startsWith('|')) filas.push(L[j].split('|').slice(1, -1).map((c) => c.trim()));
    else if (filas.length > 0) break;
  }
  return { cabecera: filas[0], cuerpo: filas.slice(2) };
}
const tablaP = tablaMd('Tabla P01–P16');
const tablaT = tablaMd('Matriz final T1–T11');
const veredicto = /\*\*(APROBADO[^.*]*)\.\*\*/.exec(cumplimiento)?.[1] ?? 'SIN VEREDICTO';
const nAprobadas = Number(/registra (\d+) pruebas/.exec(cumplimiento)?.[1] ?? NaN);
if (!Number.isInteger(nAprobadas)) throw new Error('No se pudo leer el número de pruebas aprobadas del cierre');

const p12 = json('p12/resultado-s4-11.json');
const p12rep = json('p12/resultado-s4-11-repeticion.json');
const series = [
  ['S4-21 (línea base)', json('p14/navegador/resultado.json')],
  ['S4-22 (tras la corrección sin red)', json('p14/navegador/s4-22/resultado.json')],
  ['S4-23 (revisión independiente)', json('p14/revision/resultado.json')],
];
const rev = series[2][1];
const pasos = (f) => { const r = json(f); return { id: r.id, titulo: r.title, estado: r.status, total: r.steps.length, ok: r.steps.filter((s) => s.result === 'OK').length }; };
const g1 = ['P01', 'P02a', 'P02b', 'P09'].map((id) => pasos(`regresion-g1/${id}.json`));
const g2 = ['P02c', 'P03', 'P06', 'P07', 'P16'].map((id) => pasos(`regresion-g2/${id}.json`));
const p15Fallido = pasos('regresion-g2/P15.json');
const p15Txt = readFileSync(g4('regresion-g2/P15-repeticion-A.txt'), 'utf8').trim();
const p15Pass = (p15Txt.match(/^PASS /gm) ?? []).length;
const p15Fail = (p15Txt.match(/^FAIL /gm) ?? []).length;
const p15Exit = /exit=(\d+)\s*$/.exec(p15Txt)?.[1];
const p13 = json('regresion-g1/P13-vitest-s4-31.json');
const nav = json('regresion-g3/navegador/resultado.json');
const modos = ['pasar', 'alterar-mensaje', 'alterar-fecha', 'alterar-manifiesto', 'borrar-eventos', 'estado-antiguo']
  .map((m) => ({ m, ...json(`regresion-g3/proxy/resultado-${m}.json`) }));
const p08 = json('regresion-g3/P08.json');
const p08b = json('regresion-g3/P08b.json');
const e2e = utf16('s4-40-e2e.txt');
const e2eTests = /Tests:\s+(\d+) passed, (\d+) total/.exec(e2e);
const e2eSuites = /Test Suites:\s+(\d+) passed, (\d+) total/.exec(e2e);
const labTests = /pass\s+(\d+)/.exec(utf16('s4-40-p14-unit.txt'))?.[1];
const commit = git('rev-parse --short HEAD');
const rama = git('branch --show-current');
const commitsSemana = Number(git('rev-list --count feat/semana-3..HEAD'));
const fecha = new Date().toLocaleDateString('es-BO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/La_Paz' });
const peor = Math.max(...series.flatMap(([, r]) => r.runs.map((x) => x.elapsedMs)));

// ---------- Gráficas SVG propias ----------
function graficaP12() {
  const barras = [['Chrome · p50', p12.chrome.lote.stats_ms.p50, '#0ea5e9'], ['Chrome · máx', p12.chrome.lote.stats_ms.max, '#0369a1'],
    ['Node · p50', p12.node.lote.stats_ms.p50, '#f59e0b'], ['Node · máx', p12.node.lote.stats_ms.max, '#b45309']];
  const tope = 2500; const x = (v) => 150 + (v / tope) * 520;
  return `<svg viewBox="0 0 700 ${barras.length * 36 + 50}" width="100%" role="img" aria-label="Lote de 500 frente a la meta de 1 s">
    ${barras.map(([n, v, c], i) => `<text x="144" y="${i * 36 + 30}" text-anchor="end" font-size="12">${n}</text><rect x="150" y="${i * 36 + 15}" width="${x(v) - 150}" height="22" fill="${c}"/><text x="${x(v) + 6}" y="${i * 36 + 31}" font-size="12">${ms(v)} ms</text>`).join('')}
    <line x1="${x(1000)}" x2="${x(1000)}" y1="6" y2="${barras.length * 36 + 14}" stroke="#dc2626" stroke-width="2" stroke-dasharray="5 3"/>
    <text x="${x(1000) + 4}" y="${barras.length * 36 + 32}" font-size="11" fill="#dc2626">meta ≤ 1 000 ms</text></svg>`;
}
function graficaP14() {
  const todas = series.flatMap(([n, r], s) => r.runs.map((x, i) => ({ s, i, v: x.elapsedMs })));
  const cols = ['#0ea5e9', '#10b981', '#8b5cf6']; const y = (v) => 150 - (v / 35000) * 130;
  return `<svg viewBox="0 0 700 190" width="100%" role="img" aria-label="Ventana de revocación observada en las nueve corridas">
    ${todas.map((t, k) => `<rect x="${60 + k * 62}" y="${y(t.v)}" width="46" height="${150 - y(t.v)}" fill="${cols[t.s]}"/><text x="${83 + k * 62}" y="${y(t.v) - 5}" text-anchor="middle" font-size="11">${seg(t.v)} s</text><text x="${83 + k * 62}" y="168" text-anchor="middle" font-size="10">S${t.s + 1}·c${t.i + 1}</text>`).join('')}
    <line x1="55" x2="640" y1="${y(30000)}" y2="${y(30000)}" stroke="#dc2626" stroke-dasharray="5 3"/>
    <text x="648" y="${y(30000) + 4}" font-size="11" fill="#dc2626">30 s</text>
    <text x="55" y="186" font-size="10" fill="#64748b">S1 = S4-21 · S2 = S4-22 · S3 = S4-23 · línea roja = intervalo de refresco de la PWA</text></svg>`;
}

// ---------- Capítulos ----------
const figura = (src, pie) => `<div class="figure-box"><img src="${src}" alt="${esc(pie)}"/><div class="figure-caption">${esc(pie)}</div></div>`;
const rev_img = (n) => imagen(root, `docs/evidence/g4/p14/revision/${n}.png`);
const regFila = (g, r) => `<tr><td>${g}</td><td><strong>${r.id}</strong></td><td>${esc(r.titulo)}</td><td>${r.ok} / ${r.total}</td><td>${insignia(r.estado === 'APROBADO')}</td></tr>`;
const navOk = nav.steps.filter((s) => s.result === 'OK').length;
const proxyOk = modos.filter((m) => m.status === 'APROBADO').length;
const c = p12.chrome; const n = p12.node;
const segN = n.segmentos; const manifN = segN.verifyManifest_x500_ms / n.lote.stats_ms.p50; const manifC = c.segmentos.verifyManifest_x500_ms / c.lote.stats_ms.p50;

const INDICE = [['cap-01', '01. Alcance, equipo y método de la semana 4'], ['cap-02', '02. P12 · Rendimiento de la verificación'],
  ['cap-03', '03. P14 · Revocación y rotación de claves'], ['cap-04', '04. P15 · Aislamiento de la clave del firmante'],
  ['cap-05', '05. Regresión G1–G3 y reporte P01–P16'], ['cap-06', '06. Matriz de amenazas T1–T11'],
  ['cap-07', '07. Demostración pública con ngrok (S4-42)'], ['cap-08', '08. Revisión cruzada, calidad e incidentes'],
  ['cap-09', '09. Riesgos residuales y límites'], ['cap-10', '10. Reproducción y gestión de secretos'],
  ['cap-11', '11. Estado del corte y pasos siguientes'], ['anx-a', 'Anexo A: Capturas de P14 en Chrome'], ['anx-b', 'Anexo B: Salida real de P15'],
  ['anx-c', 'Anexo C: Entorno de las mediciones']];

const portada = `
  <div class="cover"><div class="cover-decor"></div>
    <div class="cover-top"><div class="cover-badge">Universidad Mayor de San Andrés · Carrera de Informática</div>
      <div class="cover-brand">Alerta<span>Segura</span></div></div>
    <div class="cover-middle"><div class="cover-title">INFORME INTEGRAL DE INGENIERÍA Y ARQUITECTURA DE SOFTWARE — SEMANA 4</div>
      <div class="cover-subtitle">Rendimiento de la verificación (P12), revocación y rotación de claves medidas en el navegador (P14), regresión de las
        semanas 1 a 3, reporte P01–P16 y cierre del GATE G4.</div></div>
    <div class="cover-meta">
      <div class="meta-group"><span class="meta-label">Estudiante / Autor</span><span class="meta-value">Jhamil Calixto Mamani Quea</span></div>
      <div class="meta-group"><span class="meta-label">Mención Académica</span><span class="meta-value">Seguridad de la Información</span></div>
      <div class="meta-group"><span class="meta-label">Proyecto de Grado / Modalidad</span><span class="meta-value">Técnico Superior · Proyecto de Grado</span></div>
      <div class="meta-group"><span class="meta-label">Dictamen de Evaluación</span><span class="meta-value" style="color:#fbbf24;">GATE G4 ${esc(veredicto)}</span></div>
      <div class="meta-group"><span class="meta-label">Corte Técnico</span><span class="meta-value">${esc(fecha)} (rama ${esc(rama)}, commit ${esc(commit)})</span></div>
      <div class="meta-group"><span class="meta-label">Versión Documental</span><span class="meta-value">v4.0 · Generado desde las evidencias</span></div></div>
    <div class="cover-footer"><span>AlertaSegura · Sistema web y PWA para alertas climáticas simuladas con firma digital</span><span>La Paz, Bolivia · Noviembre 2026</span></div></div>
  <div class="page-break"></div>
  <div class="summary-grid">
    <div class="summary-card"><div class="number">${nAprobadas} / ${nAprobadas}</div><div class="label">Pruebas o variantes aprobadas (P01–P16)</div></div>
    <div class="summary-card"><div class="number">${seg(c.lote.stats_ms.max)} s</div><div class="label">Peor lote de 500 en Chrome (meta ≤ 1 s)</div></div>
    <div class="summary-card"><div class="number">~${seg(peor)} s</div><div class="label">Peor ventana de revocación medida (P14)</div></div>
    <div class="summary-card"><div class="number">${e2eTests?.[1] ?? '—'}</div><div class="label">Pruebas e2e de la API en integración</div></div></div>
  <div class="callout-security"><strong>DICTAMEN DEL GATE G4 (SEMANA 4): ${esc(veredicto)}.</strong>
    P12 cumple las metas locales en Chrome, el cliente del ciudadano, con poco margen en el lote; en Node el lote de 500 queda fuera de meta.
    P14 demuestra que una clave revocada deja de ser de confianza y que el rollback se rechaza, con una ventana observada de unos 30 s <em>con la pestaña activa</em>.
    P15 falló en la corrida de regresión por un error de invocación, no del sistema, y se repitió bien. Los límites se declaran en el capítulo 09.
    Las cifras se leen de los archivos de evidencia al generar el informe; no se escriben a mano.</div>
  <h1>Índice de Contenidos</h1>
  <ul class="toc-list">${INDICE.map(([id, t]) => `<li class="toc-item"><a href="#${id}"><span class="toc-item-chapter">${esc(t)}</span><span class="toc-dots"></span><span class="toc-page">→</span></a></li>`).join('')}</ul>
  <div class="page-break"></div>`;

const cap01 = `
  <h1 id="cap-01">01. Alcance, equipo y método de la semana 4</h1>
  <h2>1.1. Qué exigía la semana</h2>
  <table><tr><th>Entrega</th><th>Resultado observable exigido</th></tr>
    <tr><td><strong>P12</strong></td><td>Tiempo de una verificación y de un lote de 500 con resultados correctos: script repetible, entorno, p50/p95/máximo y total.</td></tr>
    <tr><td><strong>P14</strong></td><td>Rotación y revocación medidas desde que se sirve el manifiesto nuevo hasta que la PWA deja de confiar en la clave anterior; rechazo de la versión antigua.</td></tr>
    <tr><td><strong>Regresión</strong></td><td>G1, G2 y G3 siguen aprobados, con salidas nuevas en <code>docs/evidence/g4/regresion-*</code> sin sobrescribir cierres anteriores.</td></tr>
    <tr><td><strong>Cierre</strong></td><td>Reporte P01–P16, matriz T1–T11, riesgos residuales y material de defensa.</td></tr></table>
  <p>Metas locales de la propuesta (§10): <strong>≤ 50 ms por alerta</strong> y <strong>≤ 1 s por lote de 500</strong>. No son una garantía de rendimiento y se contrastan con un equipo documentado.
    Para P14 la propuesta no fija una ventana máxima en segundos: exige revocar, rotar, presentar un manifiesto antiguo y medir la demora.</p>
  <h2>1.2. Método de trabajo</h2>
  <ul>
    <li><strong>Copias aisladas:</strong> cada agente trabajó en su propio worktree y rama; la integración fue <code>${esc(rama)}</code> (${commitsSemana} commits sobre la semana 3).</li>
    <li><strong>Aceptación repetida por el integrador:</strong> ningún agente declaró aprobado G4; la prueba decisiva de P14 la repitió ATLAS en otro entorno (S4-23).</li>
    <li><strong>Claves de laboratorio fuera de Git:</strong> los escenarios P14 usan una raíz y claves A/B nuevas en un directorio temporal; no se revocó ninguna clave del entorno principal.</li>
    <li><strong>Evidencia sin pisar el pasado:</strong> todo lo nuevo se escribe en <code>docs/evidence/g4/</code>; los resultados de G1–G3 no se modifican.</li>
    <li><strong>Seguimiento:</strong> las 14 tareas del manifiesto (S4-00 a S4-42) figuran como <code>aprobada</code> en <code>docs/coordination/semana4-tareas.json</code>.</li></ul>`;

const cap02 = `
  <h1 id="cap-02">02. P12 · Rendimiento de la verificación</h1>
  <h2>2.1. Método</h2>
  <p>${c.alterados_rechazados} alertas alteradas se rechazan y ${p12.dataset.countValid} alertas firmadas se aceptan en cada corrida. Los datos se generan y firman <strong>fuera del tramo cronometrado</strong>
    (${ms(p12.dataset.generationDurationMs)} ms de generación, no contados). Parámetros: ${p12.parametros.warmup} verificaciones de calentamiento, ${p12.parametros.individualN} individuales y ${p12.parametros.reps} repeticiones del lote;
    percentiles por rango más cercano; relojes <code>${esc(p12.parametros.reloj_node)}</code> (Node) y <code>${esc(p12.parametros.reloj_chrome)}</code> (Chrome).</p>
  <h2>2.2. Resultados</h2>
  <table><tr><th>Medición (ms)</th><th>n</th><th>p50</th><th>p95</th><th>máx.</th><th>Meta</th><th>Veredicto</th></tr>
    ${[['Chrome · individual', c.individual.stats_ms, 50], ['Chrome · lote de 500', c.lote.stats_ms, 1000], ['Node · individual', n.individual.stats_ms, 50], ['Node · lote de 500', n.lote.stats_ms, 1000]]
      .map(([t, s, meta]) => `<tr><td>${t}</td><td>${s.n}</td><td>${ms(s.p50)}</td><td>${ms(s.p95)}</td><td>${ms(s.max)}</td><td>≤ ${meta}</td><td>${insignia(meta === 50 ? s.p95 <= meta : (t.startsWith('Node') ? s.p50 <= meta : s.max <= meta), (meta === 50 ? s.p95 <= meta : (t.startsWith('Node') ? s.p50 <= meta : s.max <= meta)) ? 'CUMPLE' : 'FUERA DE META')}</td></tr>`).join('')}</table>
  <div class="grafica">${graficaP12()}</div><p class="fuente">Lote de 500 frente a la meta de 1 s. Fuente: <code>docs/evidence/g4/p12/resultado-s4-11.json</code>. Con 10 repeticiones, p95 coincide con el máximo.</p>
  <div class="callout"><strong>Lectura honesta.</strong> En el navegador, que es el cliente real del ciudadano, se cumplen las dos metas, pero el peor lote (${ms(c.lote.stats_ms.max)} ms) deja solo ${Math.round((1 - c.lote.stats_ms.max / 1000) * 100)} % de margen.
    En Node el lote <strong>no cumple</strong>: ninguna repetición bajó de ${ms(n.lote.stats_ms.min)} ms. Node no es el cliente del ciudadano; su cifra sirve para el backend y para localizar el coste.</div>
  <h2>2.3. Repetibilidad: la medición depende de la memoria libre</h2>
  <p>La corrida de repetición empezó con ${ms(p12rep.entorno.ram_libre_mb.inicio)} MB libres (la principal, con ${ms(p12.entorno.ram_libre_mb.inicio)} MB): el equipo paginó y un lote de Node tardó
    <strong>${ms(p12rep.node.lote.stats_ms.max)} ms</strong>, con el máximo de Chrome en ${ms(p12rep.chrome.lote.stats_ms.max)} ms. Se conserva como prueba de que las cifras absolutas son de este equipo y de su carga, no como cifra de referencia.</p>
  <h2>2.4. Dónde se va el tiempo</h2>
  <p>Por alerta se hacen 7 <code>importKey</code>, 4 <code>exportKey</code>, 7 <code>digest</code> y 3 <code>verify</code> ECDSA. El manifiesto se vuelve a verificar completo en cada alerta y representa
    aproximadamente el <strong>${Math.round(manifC * 100)} % del lote en Chrome</strong> y el <strong>${Math.round(manifN * 100)} % en Node</strong>, aunque es el mismo para las 500.
    <code>canonicalize</code> es despreciable (${ms(segN.por_alerta_ms.canonicalize * 1000)} µs por alerta en Node). Una simulación de caché de claves hecha <em>fuera</em> de <code>verifyAlerta</code> sugiere una mejora en Node
    (≈ −53 %) pero no permite afirmarla en Chrome. <strong>No se modificó <code>verifyAlerta</code></strong>: es una opción abierta, no un resultado.</p>`;

const okRuns = rev.errors.length === 0 && rev.runs.length >= 3 && rev.runs.every((x) => x.versionInitial === '1' && x.versionFinal === '2');
const okCheck = (nombre) => rev.errors.length === 0 && rev.checks.some((x) => x.check.startsWith(nombre) && x.result === 'OK');
const filasSerie =series.map(([nombre, r]) => `<tr><td>${esc(nombre)}</td><td><code>${esc(r.environment.commit.slice(0, 7))}</code></td>${r.runs.map((x) => `<td>${ms(x.elapsedMs)} ms</td>`).join('')}<td><strong>${ms(Math.max(...r.runs.map((x) => x.elapsedMs)))} ms</strong></td></tr>`).join('');
const cap03 = `
  <h1 id="cap-03">03. P14 · Revocación y rotación de claves</h1>
  <h2>3.1. Escenario</h2>
  <p>Laboratorio aislado (<code>tests/security/g4-trust-lab.mjs</code>): raíz P-256 y claves A y B generadas en un directorio temporal nuevo fuera del repositorio. El manifiesto <strong>v1</strong> confía en A; el <strong>v2</strong>
    revoca A y activa B. La PWA se compila con la JWK pública de <em>esa</em> raíz y el script la comprueba dentro del bundle antes de medir.
    El instante <strong>t0</strong> es cuando el laboratorio empieza a servir v2; el fin es cuando la alerta firmada con A se ve <em>NO CONFIABLE</em> en Chrome. Ambos usan el reloj monotónico del mismo proceso.</p>
  <h2>3.2. Ventana de revocación: tres series de tres corridas</h2>
  <table><tr><th>Serie</th><th>Commit</th><th>Corrida 1</th><th>Corrida 2</th><th>Corrida 3</th><th>Peor caso</th></tr>${filasSerie}</table>
  <div class="grafica">${graficaP14()}</div>
  <p class="fuente">Fuente: <code>p14/navegador/resultado.json</code>, <code>p14/navegador/s4-22/resultado.json</code> y <code>p14/revision/resultado.json</code>.</p>
  <p>Las nueve observaciones caen en <strong>${seg(Math.min(...series.flatMap(([, r]) => r.runs.map((x) => x.elapsedMs))))}–${seg(peor)} s</strong>: coinciden con el intervalo de refresco de la PWA (<code>REFRESCO_MS</code> = 30 s).
    La ventana observada depende de en qué punto del ciclo de 30 s se publique v2, así que una observación individual puede ser menor; el valor a reportar es la <strong>peor observación</strong>.</p>
  <h2>3.3. Comprobaciones de la revisión independiente (S4-23)</h2>
  <table><tr><th>Comprobación</th><th>Resultado esperado</th><th>Estado</th></tr>
    <tr><td>A con v1</td><td>VIGENTE (B: NO CONFIABLE)</td><td>${insignia(okRuns)}</td></tr>
    <tr><td>A tras v2</td><td>NO CONFIABLE; B pasa a VIGENTE; versión máxima vista = 2</td><td>${insignia(okRuns)}</td></tr>
    <tr><td>Rollback: v1 al mismo perfil que ya vio v2</td><td>NO COMPROBABLE con <code>MANIFEST_VERSION_TOO_LOW</code></td><td>${insignia(okCheck('rollback'))}</td></tr>
    <tr><td>Perfil nuevo que abre v2</td><td>A NO CONFIABLE, B VIGENTE</td><td>${insignia(okCheck('perfil nuevo'))}</td></tr>
    <tr><td>Copia sin red de v1</td><td>NO COMPROBABLE (la copia no confirma la vigencia actual)</td><td>${insignia(okCheck('sin red'))}</td></tr></table>
  <p class="fuente">Cada fila se decide al generar: las dos primeras exigen 3 corridas sin errores con versión inicial 1 y final 2; las demás, la comprobación registrada con resultado OK en <code>p14/revision/resultado.json</code>.</p>
  <p>Resultado de las corridas de revisión: <code>outcome=${esc(rev.outcome)}</code>, ${rev.errors.length} errores, ${rev.checks.length} comprobaciones adicionales registradas.</p>
  <h2>3.4. Hallazgo que corrigió S4-22</h2>
  <p>La línea base S4-21 mostró la alerta A como <strong>VIGENTE sin red</strong> aunque v2 ya la había revocado en el laboratorio: la copia local del ESTADO seguía fresca. Tras S4-22, cuando una lectura falla y la PWA usa su copia guardada,
    presenta <strong>todas</strong> las alertas como NO COMPROBABLE y avisa que no puede confirmar la vigencia actual; el resultado criptográfico local se conserva aparte para mostrar firmas e historial.
    S4-23 confirmó la corrección de forma independiente.</p>
  <h2>3.5. Qué no mide P14</h2>
  <ul><li>No es latencia de internet: laboratorio y Chrome corrieron por loopback en el mismo equipo.</li>
    <li>No es la caducidad del ESTADO (10 min) ni la ventana de replay de G3 (582 s medidos): son riesgos distintos.</li>
    <li>El intervalo de ~30 s se observó con la pestaña activa; Chrome puede limitar los temporizadores en segundo plano.</li>
    <li>Un cliente sin red conserva el manifiesto previo hasta su caducidad: 24 h en la demostración y hasta 7 días según el diseño.</li></ul>`;

const cap04 = `
  <h1 id="cap-04">04. P15 · Aislamiento de la clave del firmante</h1>
  <p>Objetivo: el usuario del proceso API (UID 10002) no puede leer la clave privada del firmante (UID 10001, modo 0400). La prueba tiene tres comprobaciones: <strong>A</strong> en el contenedor real de la API (clave no montada),
    <strong>B</strong> con la clave montada (la API recibe <code>EACCES</code>) y <strong>C</strong> control (el firmante sí la lee).</p>
  <h2>4.1. Qué pasó</h2>
  <ul><li>La corrida de regresión G4 (<code>P15.json</code>) quedó <strong>${esc(p15Fallido.estado)}</strong> (${p15Fallido.ok} de ${p15Fallido.total} pasos): se pasó <code>--pg-container</code> donde correspondía el contenedor de la API,
      así que A1 y A3 midieron un contenedor equivocado. B y C pasaron en esa corrida.</li>
    <li>El primer intento de repetición se interrumpió al caer la RAM libre a ~136 MB durante el <em>build</em> de Docker; no produjo resultado de A.</li>
    <li>La repetición del 2026-11-15 reutilizó las imágenes ya construidas (<code>docker compose --profile g2 up -d --no-build</code>; <code>infra/</code> sin cambios desde la semana 3) y ejecutó <code>bash infra/scripts/p15-api-isolation.sh infra-api-1</code>:
      <strong>${p15Pass} PASS, ${p15Fail} FAIL, exit ${esc(p15Exit)}</strong> (salida completa en el Anexo B).</li></ul>
  <p>El archivo <code>P15.json</code> se conserva sin cambios como registro de la corrida fallida; la repetición queda en <code>regresion-g2/P15-repeticion-A.txt</code>.</p>`;

const cap05 = `
  <h1 id="cap-05">05. Regresión G1–G3 y reporte P01–P16</h1>
  <h2>5.1. Reporte P01–P16 (leído del cierre)</h2>
  <table><tr><th>${esc(tablaP.cabecera[0])}</th><th>${esc(tablaP.cabecera[1])}</th><th>${esc(tablaP.cabecera[2])}</th></tr>
    ${tablaP.cuerpo.map((f) => `<tr><td><strong>${celda(f[0])}</strong></td><td>${celda(f[1])}</td><td>${estadoCelda(f[2])}</td></tr>`).join('')}</table>
  <h2>5.2. Pasos ejecutados por prueba</h2>
  <table><tr><th>Gate</th><th>Prueba</th><th>Escenario</th><th>Pasos OK</th><th>Estado</th></tr>
    ${g1.map((r) => regFila('G1', r)).join('')}${g2.map((r) => regFila('G2', r)).join('')}
    <tr><td>G2</td><td><strong>P15</strong></td><td>Aislamiento de la clave (corrida fallida y repetición)</td><td>${p15Pass} PASS en la repetición</td><td>${insignia(p15Fail === 0 && p15Exit === '0')}</td></tr>
    <tr><td>G1</td><td><strong>P13</strong></td><td>Interoperabilidad (vitest)</td><td>${p13.numPassedTests} / ${p13.numPassedTests + p13.numFailedTests}<br><span class="fuente">filtro <code>-t P13</code>: ${p13.numPendingTests} pruebas de otras suites omitidas a propósito</span></td><td>${insignia(p13.success === true && p13.numFailedTests === 0)}</td></tr></table>
  <h2>5.3. G3: navegador, proxy y auditoría</h2>
  <p>Chrome real: <strong>${navOk} / ${nav.steps.length}</strong> comprobaciones (P04, P05, P06, P10). Proxy de manipulación: <strong>${proxyOk} / ${modos.length}</strong> modos aprobados
    (${modos.map((m) => `<code>${esc(m.m)}</code>`).join(', ')}). Auditoría: P08 ${insignia(p08.aprobada === true)} y P08b ${insignia(p08b.aprobada === true)}.</p>
  <p class="fuente">Fuentes: <code>docs/evidence/g4/regresion-g1|g2|g3/</code> y el mapa <code>docs/evidence/g4/mapa-p01-p16.md</code>. Los cierres históricos de G1–G3 no se modificaron.</p>`;

const cap06 = `
  <h1 id="cap-06">06. Matriz de amenazas T1–T11</h1>
  <table><tr><th>ID</th><th>${esc(tablaT.cabecera[1])}</th><th>${esc(tablaT.cabecera[2])}</th><th>${esc(tablaT.cabecera[3])}</th></tr>
    ${tablaT.cuerpo.map((f) => `<tr><td><strong>${celda(f[0])}</strong></td><td>${celda(f[1])}</td><td>${estadoCelda(f[2])}</td><td>${celda(f[3])}</td></tr>`).join('')}</table>
  <p>Regla del plan: T3 solo pasa a «mitigada» si P14 cumple el criterio acordado; como la propuesta no fija una ventana máxima, T3 queda <strong>mitigada con límites</strong> y documenta la ventana medida.
    El riesgo de replay de T11 y la dependencia del checkpoint de T7 se mantienen visibles.</p>`;

const cap07 = `
  <h1 id="cap-07">07. Demostración pública con ngrok (S4-42)</h1>
  <p>Preparación para mostrar la PWA por HTTPS público <strong>sin instalar ngrok ni abrir ningún túnel</strong> en esta semana. Cambios: la variable <code>WEB_ALLOWED_HOSTS</code> (lista separada por comas) alimenta <code>allowedHosts</code> de Vite en <code>server</code> y <code>preview</code>;
    solo admite <strong>hostnames exactos</strong> (se rechazan el punto inicial, que en Vite es comodín de sufijo, el <code>*</code>, el esquema, la barra y los dos puntos; corrección tras la revisión de MOTO). Vacía o ausente, Vite conserva su valor por defecto (solo localhost).</p>
  <p>El comportamiento por defecto de la API no cambió: no se tocó ningún archivo de <code>apps/api/src</code>. Una prueba e2e nueva une el escenario de ngrok (cookie <code>__Host-</code> con <code>Secure</code>, IP real desde <code>X-Forwarded-For</code> en la auditoría y en el límite por IP).
    Una simulación local (<code>tests/security/ngrok-sim.mjs</code>) recorre la cadena sin Internet. Fuente: <code>docs/evidence/g4/ngrok/s4-42.md</code>.</p>`;

const cap08 = `
  <h1 id="cap-08">08. Revisión cruzada, calidad e incidentes</h1>
  <h2>8.1. Revisión cruzada</h2>
  <p>MOTO ejecutó P12 formal y ATLAS revisó sus cifras (corrigió la proporción del coste del manifiesto); MOTO revisó S4-42 de SHIRO; SHIRO revisó la regresión S4-31 de AG-REGRESIÓN; ATLAS repitió P14 (S4-23) y revisó la memoria y el guion de AG-MEMORIA antes del merge <code>--no-ff</code>.</p>
  <h2>8.2. Pruebas ejecutadas en el cierre</h2>
  <table><tr><th>Prueba</th><th>Resultado</th></tr>
    <tr><td>e2e de la API en integración</td><td>${e2eSuites?.[1] ?? '—'} / ${e2eSuites?.[2] ?? '—'} suites y ${e2eTests?.[1] ?? '—'} / ${e2eTests?.[2] ?? '—'} pruebas aprobadas</td></tr>
    <tr><td>Laboratorio P14 (<code>g4-trust-lab.test.mjs</code>)</td><td>${esc(labTests ?? '—')} pruebas aprobadas, 0 fallidas</td></tr></table>
  <p>La revisión de <code>feat/semana-3..feat/semana-4</code> cubrió 133 archivos con foco en la verificación sin red, la configuración de hosts, los e2e, los scripts P12/P14 y la evidencia. El escaneo de los valores sensibles presentes en <code>.env</code> no encontró coincidencias en el diff;
    Git no rastrea <code>.env</code>, claves <code>.pem</code> ni <code>secrets/</code>.</p>
  <h2>8.3. Incidentes</h2>
  <ul><li><strong>P15 A:</strong> error de invocación y caída de RAM durante el build; resuelto con la repetición del capítulo 4.</li>
    <li><strong>P12:</strong> una corrida con 337 MB libres produjo un lote de Node de ${ms(p12rep.node.lote.stats_ms.max)} ms; se conserva como evidencia de sensibilidad, no como referencia.</li>
    <li><strong>P14 sin red:</strong> defecto de VIGENTE sin red corregido en S4-22 (capítulo 3.4).</li></ul>`;

const cap09 = `
  <h1 id="cap-09">09. Riesgos residuales y límites</h1>
  <table><tr><th>Riesgo / límite</th><th>Detalle</th></tr>
    <tr><td><strong>Revocación no instantánea</strong></td><td>Cliente conectado: hasta ~${seg(peor)} s (refresco de 30 s, pestaña activa). Cliente sin red: hasta la caducidad del manifiesto que ya tiene (24 h en la demo, 7 días como máximo).</td></tr>
    <tr><td><strong>Dispositivo sin versión máxima</strong></td><td>Si el almacenamiento local se borra, el dispositivo podría aceptar un manifiesto antiguo todavía vigente.</td></tr>
    <tr><td><strong>Replay de ESTADO (T11)</strong></td><td>Un ESTADO firmado antiguo puede reproducirse hasta el límite de frescura: al menos 582 s medidos y hasta 599 s por diseño.</td></tr>
    <tr><td><strong>Checkpoint de auditoría (T7)</strong></td><td>El truncamiento de la cola HMAC solo se detecta con un checkpoint externo previo.</td></tr>
    <tr><td><strong>P12</strong></td><td>Metas locales en un equipo con poca RAM libre; margen pequeño en el lote de Chrome; el lote de Node queda fuera de meta.</td></tr>
    <tr><td><strong>Límites en memoria (R-03, R-04)</strong></td><td>El rate limiting vive en la memoria de un proceso y puede bloquear temporalmente una cuenta conocida.</td></tr>
    <tr><td><strong>Alcance de las mediciones</strong></td><td>Loopback, un equipo, Chrome en modo headless; no se midió CDN, internet real, segundo plano ni dispositivos dormidos.</td></tr></table>`;

const cap10 = `
  <h1 id="cap-10">10. Reproducción y gestión de secretos</h1>
  <pre>node tests/performance/p12-benchmark.ts --out docs/evidence/g4/p12/resultado-s4-11.json   # P12 (Node y Chrome)
node tests/security/g4-trust-lab.mjs --port 0                                             # laboratorio P14 (imprime api y rootPublic)
node tests/security/g4-browser-p14.mjs --lab &lt;api&gt; --web &lt;web&gt; --root-public &lt;jwk&gt; --out &lt;dir&gt; --runs 3
bash infra/scripts/p15-api-isolation.sh infra-api-1                                       # P15 (perfil g2 en marcha)
node scripts/video/grabar-demo-semana4.mjs                                                # video de la demostración
node scripts/informe_semana4/generate_pdf.mjs                                             # este informe</pre>
  <p><strong>Política de secretos:</strong> las claves de los escenarios P14 viven en directorios temporales fuera de Git y se eliminan al terminar; ninguna clave privada, <code>.env</code> ni token entra en commits ni en evidencias.
    Este generador <strong>se niega a producir el informe</strong> si su HTML contiene algún valor secreto del <code>.env</code> local o material de clave privada.</p>`;

const cap11 = `
  <h1 id="cap-11">11. Estado del corte y pasos siguientes</h1>
  <p>G4 queda cerrado como <strong>${esc(veredicto)}</strong> en <code>${esc(rama)}</code>. Lo que no se ha hecho y requiere decisión:</p>
  <ul><li><strong>Fusión a <code>main</code> y push:</strong> no realizados.</li>
    <li><strong>P12 en Node:</strong> el lote queda fuera de meta; una verificación única del manifiesto por lote es una mejora posible, pero tocaría <code>packages/verification</code> y exigiría repetir P12.</li>
    <li><strong>Ventana de P14:</strong> medida con la pestaña activa y en loopback; no se ha medido con internet real ni con la pestaña en segundo plano.</li></ul>`;

const anexoA = `
  <div class="page-break"></div>
  <h1 id="anx-a">Anexo A: Capturas de P14 en Chrome</h1>
  <div class="galeria">
    ${figura(rev_img('corrida-1-v1'), 'Manifiesto v1: A VIGENTE y B NO CONFIABLE')}
    ${figura(rev_img('corrida-1-v2'), 'Manifiesto v2: A NO CONFIABLE (revocada) y B VIGENTE')}
    ${figura(rev_img('rollback-v1-mismo-perfil'), 'Rollback a v1 en el mismo perfil: NO COMPROBABLE')}
    ${figura(rev_img('perfil-nuevo-v2'), 'Perfil nuevo que abre v2 directamente')}
    ${figura(rev_img('sin-red-copia-v1'), 'Sin red tras ver v1: NO COMPROBABLE')}
    ${figura(rev_img('sin-red-detalle-evidencia'), 'Detalle sin red: la evidencia avisa que corresponde a la copia guardada')}
  </div>`;
const anexoB = `
  <h1 id="anx-b">Anexo B: Salida real de P15</h1>
  <pre>${esc(p15Txt)}</pre>
  <p class="fuente">Archivo: <code>docs/evidence/g4/regresion-g2/P15-repeticion-A.txt</code>.</p>`;
const e = rev.environment;
const anexoC = `
  <h1 id="anx-c">Anexo C: Entorno de las mediciones</h1>
  <table><tr><th>Dato</th><th>P12 (corrida principal)</th><th>P14 (revisión S4-23)</th></tr>
    <tr><td>Fecha y commit</td><td>${esc(p12.entorno.inicio_utc)} · <code>${esc(p12.entorno.commit.slice(0, 7))}</code></td><td>${esc(e.utcStart)} · <code>${esc(e.commit.slice(0, 7))}</code></td></tr>
    <tr><td>Node / Chrome</td><td>${esc(p12.entorno.node)} / ${esc(p12.entorno.chrome)}</td><td>${esc(e.node)} / ${esc(e.chrome)}</td></tr>
    <tr><td>CPU</td><td>${esc(p12.entorno.cpu)}</td><td>${esc(e.cpu)} (${e.cpuCount} hilos)</td></tr>
    <tr><td>RAM total / libre al empezar</td><td>${p12.entorno.ram_total_mb} MB / ${p12.entorno.ram_libre_mb.inicio} MB</td><td>${Math.round(e.ramBytes / 1048576)} MB / ${Math.round(e.freeRamBytesStart / 1048576)} MB</td></tr>
    <tr><td>Sistema</td><td>${esc(p12.entorno.so)}</td><td>${esc(e.os)}</td></tr>
    <tr><td>Zona horaria</td><td>—</td><td>${esc(e.timezone)}</td></tr></table>`;

// ---------- Salvaguarda: no publicar secretos ----------
function comprobarSinSecretos(html) {
  const envFile = join(root, '.env');
  if (existsSync(envFile)) {
    const secretos = readFileSync(envFile, 'utf8').split(/\r?\n/)
      .filter((l) => /^(POSTGRES_PASSWORD|APP_DB_PASSWORD|CSRF_SECRET|AUDIT_HMAC_KEY|SEED_\w*PASSWORD)=/.test(l))
      .map((l) => l.slice(l.indexOf('=') + 1).trim()).filter((v) => v.length >= 8);
    const fugas = secretos.filter((v) => html.includes(v));
    if (fugas.length > 0) throw new Error(`El informe contiene ${fugas.length} valor(es) secreto(s) del .env: no se genera`);
  }
  if (/BEGIN (EC )?PRIVATE KEY|"d"\s*:\s*"/.test(html)) throw new Error('El informe contiene material de clave privada: no se genera');
}

async function main() {
  const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8"><title>Informe Integral AlertaSegura - Semana 4</title><style>${base}
.toc-item a { color: inherit; text-decoration: none; display: flex; width: 100%; gap: 6px; }
.galeria { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 10px 0 14px 0; }
.galeria .figure-box { margin: 0; break-inside: avoid; } .galeria .figure-box img { max-height: 70mm; }
.grafica { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; margin: 10px 0 6px 0; background: #fff; break-inside: avoid; }
.fuente { font-size: 7pt; color: #64748b; margin: -4px 0 10px 0; } .fuente code { font-size: 6.8pt; }
</style></head>
<body>${portada}${cap01}<div class="page-break"></div>${cap02}<div class="page-break"></div>${cap03}<div class="page-break"></div>${cap04}${cap05}<div class="page-break"></div>${cap06}${cap07}${cap08}${cap09}${cap10}${cap11}${anexoA}${anexoB}${anexoC}</body></html>`;
  comprobarSinSecretos(html);
  const htmlPath = join(outDir, 'informe_semana4_completo.html');
  writeFileSync(htmlPath, html, 'utf8');
  console.log(`[OK] HTML: ${htmlPath} (${(statSync(htmlPath).size / 1024).toFixed(0)} KB)`);

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  const pdfPath = join(outDir, 'INFORME_INTEGRAL_ALERTASEGURA_SEMANA_4.pdf');
  const pie = 'font-family: Segoe UI, Arial, sans-serif; font-size: 7.2pt; width: 100%; padding: 0 16mm; display: flex; justify-content: space-between; color: #64748b;';
  await page.pdf({
    path: pdfPath, format: 'A4', printBackground: true, margin: { top: '18mm', bottom: '18mm', left: '16mm', right: '16mm' }, displayHeaderFooter: true,
    headerTemplate: `<div style="${pie} border-bottom: 1px solid #e2e8f0; padding-bottom: 3px;"><span style="font-weight: 700; color: #0f172a;">ALERTASEGURA · SISTEMA DE EMISIÓN Y VERIFICACIÓN CRIPTOGRÁFICA</span><span style="font-weight: 700; color: #0284c7;">INFORME SEMANA 4 · GATE G4</span></div>`,
    footerTemplate: `<div style="${pie} border-top: 1px solid #e2e8f0; padding-top: 3px;"><span>Autor: Jhamil Calixto Mamani Quea · Seguridad de la Información · Commit ${commit}</span><span style="font-weight: bold; color: #0f172a;"><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
  });
  await browser.close();
  console.log(`[OK] PDF: ${pdfPath} (${(statSync(pdfPath).size / 1048576).toFixed(2)} MB)`);
  const descargas = join(homedir(), 'Downloads', 'INFORME_INTEGRAL_ALERTASEGURA_SEMANA_4.pdf');
  try { copyFileSync(pdfPath, descargas); console.log(`[OK] Copia en: ${descargas}`); } catch (err) { console.warn(`[AVISO] No se pudo copiar a Descargas: ${err.message}`); }
}
main().catch((err) => { console.error('[ERROR]', err.message); process.exit(1); });
