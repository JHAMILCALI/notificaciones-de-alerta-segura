// Informe de costos y COCOMO. Uso: node scripts/informe_costos/generate_pdf.mjs
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = join(root, 'docs', 'costos');
mkdirSync(outDir, { recursive: true });

// ---------- Datos medidos (ver §2 del informe) ----------
const COMPONENTES = [
  ['API NestJS (auth, alertas, borradores, auditoría, confianza, usuarios)', 'apps/api/src', 58, 3605],
  ['PWA React/Vite (TS/TSX)', 'apps/web/src', 50, 3603],
  ['PWA — hoja de estilos', 'apps/web/src/*.css', 1, 793],
  ['Paquetes compartidos (shared, verification, database/lab)', 'packages/*', 43, 3530],
  ['Esquema Prisma, semillas y migraciones SQL', 'packages/database/prisma', 14, 1044],
  ['Servicio firmante aislado', 'apps/signer', 7, 351],
  ['CLI de confianza (manifiestos)', 'tools/trust-cli', 8, 641],
  ['Infraestructura (Compose, Docker) y otros', 'infra/, raíz', 12, 474],
];
const SLOC = COMPONENTES.reduce((s, c) => s + c[3], 0);
const ARCHIVOS = COMPONENTES.reduce((s, c) => s + c[2], 0);
const TESTS = 14120, SCRIPTS = 4605;
const K = SLOC / 1000;

// ---------- Supuestos económicos ----------
const SAL = 7000, CARGAS = 0.25, PM_COSTO = SAL * (1 + CARGAS), TC = 6.96;

// ---------- COCOMO ----------
const MODOS = { 'Orgánico': [2.4, 1.05, 0.38], 'Semi-acoplado': [3.0, 1.12, 0.35], 'Embebido': [3.6, 1.2, 0.32] };
const cocomo = (k, [a, b, c], eaf = 1) => { const E = a * k ** b * eaf, D = 2.5 * E ** c; return { E, D, P: E / D, costo: E * PM_COSTO }; };
const DRIVERS = [
  ['RELY — fiabilidad requerida', 'Alto', 1.15, 'Una verificación errónea implica una alerta falsa creída por ciudadanos'],
  ['CPLX — complejidad', 'Alto', 1.15, 'Criptografía, máquina de estados de verificación, cadena HMAC'],
  ['ACAP — capacidad de analistas', 'Alto', 0.86, 'Modelo de amenazas formal (T1–T11) y 16 pruebas definidas de antemano'],
  ['MODP — prácticas modernas', 'Alto', 0.91, 'TypeScript estricto, monorepo, pruebas automáticas'],
  ['TOOL — herramientas', 'Alto', 0.90, 'pnpm, Prisma, Vitest, Docker, agentes de IA'],
  ['Resto (DATA, TIME, STOR, VIRT, TURN, AEXP, PCAP, VEXP, LEXP, SCED)', 'Nominal', 1.0, 'Sin evidencia para apartarse del nominal'],
];
const EAF = DRIVERS.reduce((p, d) => p * d[2], 1);
const basico = Object.fromEntries(Object.entries(MODOS).map(([n, m]) => [n, cocomo(K, m)]));
const semi = basico['Semi-acoplado'];
const inter = cocomo(K, MODOS['Semi-acoplado'], EAF);
const sens = [
  ['Solo núcleo TS/Prisma (sin CSS, infra, otros)', 12.774],
  ['Producción (base del informe)', K],
  ['Producción + pruebas', K + TESTS / 1000],
].map(([n, k]) => [n, k, cocomo(k, MODOS['Semi-acoplado'])]);

// ---------- Presupuesto ----------
const meses = Math.round(inter.D);
const A = {
  personal: inter.costo, contingencia: inter.costo * 0.1,
  hosting: 40 * meses * TC, dominio: 15 * TC, herramientas: 100 * meses * TC,
};
const totalA = Object.values(A).reduce((a, b) => a + b, 0);

// ---------- Formato ----------
const n1 = (x) => x.toFixed(1).replace('.', ',');
const n2 = (x) => x.toFixed(2).replace('.', ',');
const ent = (x) => Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const bs = (x) => `Bs ${ent(x)}`;
const usd = (x) => `USD ${ent(x / TC)}`;
const redondeo = (x, p = 100) => Math.round(x / p) * p;

// ---------- Gráficas SVG ----------
function barras(titulo, filas, unidad, ancho = 640) {
  const max = Math.max(...filas.map((f) => f.v)) * 1.12, h = 30, lab = 190, W = ancho - lab - 70;
  const svg = filas.map((f, i) => {
    const w = (f.v / max) * W, y = 10 + i * (h + 8);
    return `<text x="0" y="${y + 19}" class="gl">${f.n}</text>
      <rect x="${lab}" y="${y}" width="${w}" height="${h}" rx="3" fill="${f.c}"/>
      <text x="${lab + w + 6}" y="${y + 19}" class="gv">${n1(f.v)} ${unidad}</text>`;
  }).join('');
  const H = 20 + filas.length * (h + 8);
  return `<div class="grafica"><div class="gt">${titulo}</div><svg viewBox="0 0 ${ancho} ${H}" width="100%">${svg}</svg></div>`;
}
const chartEsfuerzo = barras('Esfuerzo estimado (personas-mes)', [
  { n: 'COCOMO orgánico', v: basico['Orgánico'].E, c: '#94a3b8' },
  { n: 'COCOMO intermedio', v: inter.E, c: '#0284c7' },
  { n: 'COCOMO semi-acoplado', v: semi.E, c: '#0369a1' },
  { n: 'COCOMO embebido', v: basico['Embebido'].E, c: '#94a3b8' },
  { n: 'Real (≈ 1–3)', v: 3, c: '#16a34a' },
], 'PM');
const chartDuracion = barras('Duración (meses)', [
  { n: 'COCOMO intermedio', v: inter.D, c: '#0284c7' },
  { n: 'Real (propuesta de 4 semanas)', v: 1, c: '#16a34a' },
], 'meses');
const chartSloc = (() => {
  const cols = ['#0369a1', '#0284c7', '#38bdf8', '#16a34a', '#84cc16', '#f59e0b', '#f97316', '#94a3b8'];
  let x = 0;
  const seg = COMPONENTES.map((c, i) => { const w = (c[3] / SLOC) * 600; const r = `<rect x="${x}" y="0" width="${w}" height="26" fill="${cols[i]}"/>`; x += w; return r; }).join('');
  const lg = COMPONENTES.map((c, i) => `<div class="lg"><i style="background:${cols[i]}"></i>${c[0].split(' (')[0]} · ${ent(c[3])} (${n1(c[3] / SLOC * 100)} %)</div>`).join('');
  return `<div class="grafica"><div class="gt">Composición del código de producción (${ent(SLOC)} SLOC)</div>
    <svg viewBox="0 0 600 26" width="100%">${seg}</svg><div class="leyenda">${lg}</div></div>`;
})();

// ---------- HTML ----------
const logo = `data:image/png;base64,${readFileSync(join(root, 'apps/web/public/logo-alertasegura.png')).toString('base64')}`;
const kpi = (v, l, s = '') => `<div class="kpi"><div class="kv">${v}</div><div class="kl">${l}</div>${s ? `<div class="ks">${s}</div>` : ''}</div>`;
const tabla = (cab, filas) => `<table><thead><tr>${cab.map((c) => typeof c === 'object' ? `<th class="${c.r ? 'r' : ''}">${c.t}</th>` : `<th>${c}</th>`).join('')}</tr></thead><tbody>${filas.map((f) => `<tr class="${f.at(-1)?.hl ? 'hl' : ''}">${f.filter((c) => !c?.hl).map((c, i) => `<td${typeof cab[i] === 'object' && cab[i].r ? ' class="r"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const hl = { hl: true };

const css = `
@page { size: A4; margin: 18mm 16mm; }

* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: 'Segoe UI', Roboto, Arial, sans-serif; font-size: 9.4pt; line-height: 1.5; color: #1e293b; margin: 0; }
h1 { font-size: 15pt; color: #0f172a; border-bottom: 2.5px solid #0284c7; padding-bottom: 4px; margin: 22px 0 10px; break-after: avoid; }
h2 { font-size: 11pt; color: #0369a1; margin: 16px 0 6px; break-after: avoid; }
p { margin: 5px 0; text-align: justify; }
code { font-family: Consolas, monospace; font-size: 8.4pt; background: #f1f5f9; padding: 0 3px; border-radius: 3px; }
pre { background: #0f172a; color: #e2e8f0; padding: 9px 11px; border-radius: 6px; font-size: 7.8pt; line-height: 1.45; white-space: pre-wrap; break-inside: avoid; }
.pb { break-before: page; }
.portada { height: 258mm; border-radius: 8px; background: linear-gradient(160deg, #0f172a 0%, #0c4a6e 62%, #0284c7 100%); color: #fff; padding: 18mm 16mm 14mm; position: relative; break-after: page; }
.portada img { width: 34mm; border-radius: 10px; background: #fff; padding: 4px; }
.portada .sup { margin-top: 24mm; font-size: 10pt; letter-spacing: 3px; color: #7dd3fc; font-weight: 700; }
.portada h1 { font-size: 30pt; line-height: 1.12; color: #fff; border: 0; margin: 6px 0 8px; }
.portada .sub { font-size: 13pt; color: #bae6fd; max-width: 150mm; }
.portada .meta { position: absolute; left: 16mm; right: 16mm; bottom: 12mm; border-top: 1px solid rgba(255,255,255,.35); padding-top: 8px; font-size: 9pt; color: #e0f2fe; display: grid; grid-template-columns: 1fr 1fr; gap: 3px 16px; }
.kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 12px 0; }
.kpi { background: #f0f9ff; border: 1px solid #bae6fd; border-left: 4px solid #0284c7; border-radius: 6px; padding: 8px 10px; break-inside: avoid; }
.kv { font-size: 16pt; font-weight: 800; color: #0c4a6e; line-height: 1.15; }
.kl { font-size: 8.2pt; font-weight: 700; color: #334155; text-transform: uppercase; letter-spacing: .4px; }
.ks { font-size: 7.8pt; color: #64748b; }
.callout { background: #fffbeb; border: 1px solid #fde68a; border-left: 4px solid #f59e0b; border-radius: 6px; padding: 8px 11px; margin: 10px 0; break-inside: avoid; }
.callout.ok { background: #f0fdf4; border-color: #bbf7d0; border-left-color: #16a34a; }
table { width: 100%; border-collapse: collapse; margin: 8px 0 12px; font-size: 8.4pt; break-inside: avoid; }
th { background: #0f172a; color: #fff; text-align: left; padding: 5px 7px; font-weight: 600; }
td { padding: 4px 7px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
tr:nth-child(even) td { background: #f8fafc; }
tr.hl td { background: #e0f2fe !important; font-weight: 700; color: #0c4a6e; }
td.r, th.r { text-align: right; white-space: nowrap; }
.grafica { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; margin: 10px 0; background: #fff; break-inside: avoid; }
.gt { font-weight: 700; font-size: 9pt; color: #0f172a; margin-bottom: 4px; }
.gl { font-size: 11px; fill: #334155; } .gv { font-size: 11px; fill: #0f172a; font-weight: 700; }
.leyenda { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 14px; margin-top: 8px; font-size: 7.8pt; }
.lg i { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 5px; }
.nota { font-size: 7.8pt; color: #64748b; }
ul { margin: 4px 0 4px 18px; padding: 0; } li { margin: 2px 0; }
.eq { text-align: center; font-family: Cambria, 'Times New Roman', serif; font-size: 11pt; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 7px; margin: 8px 0; }
`;

const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Informe de costos y COCOMO — AlertaSegura</title><style>${css}</style></head><body>

<section class="portada">
  <img src="${logo}" alt="AlertaSegura"/>
  <div class="sup">INFORME TÉCNICO-ECONÓMICO</div>
  <h1>Informe de costos de la propuesta y estimación COCOMO</h1>
  <div class="sub">AlertaSegura — verificación criptográfica de alertas climáticas en el navegador del ciudadano (Bolivia)</div>
  <div class="meta">
    <div><b>Autor:</b> Jhamil Calixto Mamani Quea</div><div><b>Área:</b> Seguridad de la Información</div>
    <div><b>Propuesta:</b> Seguridad en 4 semanas (G1–G4)</div><div><b>Fecha:</b> 24 de noviembre de 2026</div>
    <div><b>Periodo de desarrollo:</b> 19-oct → 17-nov-2026</div><div><b>Modelo:</b> COCOMO 81 (Boehm) básico e intermedio</div>
  </div>
</section>

<h1 style="margin-top:0">1. Resumen ejecutivo</h1>
<div class="kpis">
  ${kpi(`≈ ${n1(K)} KSLOC`, 'Tamaño del producto', `${ARCHIVOS} archivos de producción`)}
  ${kpi(`${n1(inter.E)} PM`, 'Esfuerzo COCOMO', `básico: ${n1(semi.E)} PM`)}
  ${kpi(`${n1(inter.D)} meses`, 'Duración COCOMO', `con ≈ ${n1(inter.P)} personas`)}
  ${kpi(bs(redondeo(inter.costo, 1000)), 'Personal según COCOMO', `≈ ${usd(redondeo(inter.costo, 1000))}`)}
  ${kpi(bs(redondeo(totalA, 1000)), 'Presupuesto total (esc. A)', 'personal + contingencia + operación')}
  ${kpi('≈ 1 mes', 'Duración real', '1 persona + agentes de IA')}
</div>
<div class="callout ok"><b>Lectura corta.</b> Si un equipo humano tradicional construyera este sistema, COCOMO estima ≈ ${meses} meses y ≈ ${bs(redondeo(inter.costo, 1000))} solo en personal.
El proyecto se entregó en 4 semanas porque el trabajo lo realizaron agentes de IA bajo supervisión humana (§7). El valor de COCOMO aquí es <b>dimensionar</b> la propuesta y justificar su alcance, no predecir lo que costó realmente.</div>
<p>El informe mide el tamaño real del código del repositorio, aplica COCOMO básico e intermedio, construye el presupuesto de la propuesta en dos escenarios (equipo tradicional frente a ejecución real) y declara con honestidad lo que no se pudo medir.</p>
${chartEsfuerzo}

<h1>2. Medición del tamaño</h1>
<p><b>Método.</b> Se contaron las líneas <b>no vacías</b> de los archivos versionados y también de los aún sin versionar (<code>git ls-files -c -o --exclude-standard</code>), excluyendo <code>node_modules</code>, <code>dist</code>, <code>docs/</code>, evidencias, lockfiles, imágenes y JSON.</p>
${tabla(['Componente', 'Ruta', { t: 'Archivos', r: 1 }, { t: 'SLOC', r: 1 }], [
  ...COMPONENTES.map((c) => [c[0], `<code>${c[1]}</code>`, String(c[2]), ent(c[3])]),
  ['<b>Código de producción</b>', '', String(ARCHIVOS), ent(SLOC), hl],
  ['Pruebas (unitarias, e2e, seguridad P01–P16, rendimiento)', '<code>*.test.*</code>, <code>tests/</code>', '86', ent(TESTS)],
  ['Scripts de informes, evidencias y video', '<code>scripts/</code>', '21', ent(SCRIPTS)],
])}
${chartSloc}
<p><b>Criterio.</b> COCOMO estima el <i>producto entregable</i>; por eso la base es <b>K = ${n2(K)}</b> KSLOC. Las pruebas y los scripts de evidencia se tratan como sensibilidad (§4.3), no como base.</p>

<h1 class="pb">3. Modelo y parámetros</h1>
<h2>3.1 Modo del proyecto: semi-acoplado</h2>
<p>El sistema mezcla requisitos rígidos (ECDSA P-256, JCS RFC 8785, cadena HMAC de auditoría, almacenamiento WORM en la base) con un equipo pequeño y entorno conocido. No es <i>orgánico</i> porque hay seguridad crítica, ni <i>embebido</i> porque no hay hardware ni tiempo real. Los tres modos se muestran como cota.</p>
<h2>3.2 Ecuaciones (Boehm, 1981)</h2>
<div class="eq">E = a · K<sup>b</sup> &nbsp;(personas-mes) &nbsp;·&nbsp; D = 2,5 · E<sup>c</sup> &nbsp;(meses) &nbsp;·&nbsp; P = E / D &nbsp;·&nbsp; Costo = E · Bs ${ent(PM_COSTO)}</div>
${tabla(['Modo', { t: 'a', r: 1 }, { t: 'b', r: 1 }, { t: 'c', r: 1 }], Object.entries(MODOS).map(([n, [a, b, c]]) => [n, n2(a), n2(b), n2(c)]))}

<h1>4. Resultados</h1>
<h2>4.1 COCOMO básico (K = ${n2(K)})</h2>
${tabla(['Modo', { t: 'Esfuerzo (PM)', r: 1 }, { t: 'Duración (meses)', r: 1 }, { t: 'Personas', r: 1 }, { t: 'Costo de personal', r: 1 }],
  Object.entries(basico).map(([n, r]) => n === 'Semi-acoplado'
    ? [`<b>${n}</b>`, n1(r.E), n1(r.D), n1(r.P), bs(r.costo), hl]
    : [n, n1(r.E), n1(r.D), n1(r.P), bs(r.costo)]))}
<h2>4.2 COCOMO intermedio (semi-acoplado, a = 3,0 · b = 1,12)</h2>
${tabla(['Atributo', 'Nivel', { t: 'Multiplicador', r: 1 }, 'Justificación'], DRIVERS.map((d) => [d[0], d[1], n2(d[2]), d[3]]))}
<div class="eq">EAF = 1,15 × 1,15 × 0,86 × 0,91 × 0,90 = <b>${EAF.toFixed(3).replace('.', ',')}</b></div>
${tabla([{ t: 'Esfuerzo (PM)', r: 1 }, { t: 'Duración (meses)', r: 1 }, { t: 'Personas', r: 1 }, { t: 'Costo de personal', r: 1 }],
  [[`<b>${n1(inter.E)}</b>`, `<b>${n1(inter.D)}</b>`, `<b>${n1(inter.P)}</b>`, `<b>${bs(inter.costo)}</b>`, hl]])}
<h2>4.3 Sensibilidad al tamaño</h2>
${tabla(['Base de tamaño', { t: 'KSLOC', r: 1 }, { t: 'Esfuerzo (PM)', r: 1 }, { t: 'Duración (meses)', r: 1 }],
  sens.map(([n, k, r], i) => i === 1 ? [`<b>${n}</b>`, n1(k), n1(r.E), n1(r.D), hl] : [n, n1(k), n1(r.E), n1(r.D)]))}
<p>Las pruebas pesan tanto como el producto (${n1(TESTS / 1000)} KSLOC): la propuesta exige 16 pruebas de seguridad con evidencia, y eso es parte del costo real aunque COCOMO clásico no lo cuente.</p>

<h1 class="pb">5. Supuestos económicos</h1>
<div class="callout"><b>Estos valores no salen del repositorio.</b> Cámbialos en un solo lugar (constantes al inicio de <code>scripts/informe_costos/generate_pdf.mjs</code>) y se recalcula todo el documento.</div>
${tabla(['Supuesto', 'Valor', 'Nota'], [
  ['Salario base mensual del desarrollador', bs(SAL), 'Supuesto. Perfil medio en Bolivia'],
  ['Cargas sociales y beneficios', `+${CARGAS * 100} % → <b>${bs(PM_COSTO)} / persona-mes</b>`, 'Supuesto. Costo cargado para el empleador'],
  ['Horas por persona-mes', '152 h', 'Estándar del modelo COCOMO'],
  ['Tipo de cambio', `Bs ${n2(TC)} por USD`, 'Oficial; solo afecta las cifras en USD'],
  ['Hosting en producción (VPS + base gestionada)', 'USD 40 / mes', 'Supuesto. El prototipo corre en local con Docker'],
  ['Dominio y certificado TLS', 'USD 15 / año', 'Supuesto. Let’s Encrypt = 0'],
  ['Herramientas de IA y desarrollo', 'USD 100 / mes', 'Supuesto. Completar con el gasto real'],
  ['Contingencia', '10 % del personal', ''],
])}

<h1>6. Presupuesto de la propuesta</h1>
<h2>6.1 Escenario A — COCOMO (equipo humano tradicional)</h2>
${tabla(['Rubro', 'Cálculo', { t: 'Bs', r: 1 }], [
  ['Personal (COCOMO intermedio)', `${n1(inter.E)} PM × ${ent(PM_COSTO)}`, ent(A.personal)],
  ['Contingencia 10 %', '', ent(A.contingencia)],
  [`Hosting ${meses} meses`, `USD 40 × ${meses} × ${n2(TC)}`, ent(A.hosting)],
  ['Dominio y TLS', `USD 15 × ${n2(TC)}`, ent(A.dominio)],
  [`Herramientas ${meses} meses`, `USD 100 × ${meses} × ${n2(TC)}`, ent(A.herramientas)],
  ['<b>Total</b>', `≈ ${usd(totalA)}`, `<b>${ent(totalA)}</b>`, hl],
])}
<h2>6.2 Escenario B — ejecución real (1 persona + agentes, ≈ 1 mes)</h2>
${tabla(['Rubro', 'Cálculo', { t: 'Bs', r: 1 }], [
  ['Personal: 1 persona dirigiendo, dedicación completa 1 mes', `1 × ${ent(PM_COSTO)}`, ent(PM_COSTO)],
  ['Herramientas de IA (completar con gasto real)', `USD 100–400 × ${n2(TC)}`, `${ent(100 * TC)} – ${ent(400 * TC)}`],
  ['Hosting y dominio (prototipo local)', '', '0'],
  ['<b>Total</b>', '', `<b>≈ ${ent(redondeo(PM_COSTO + 100 * TC, 500))} – ${ent(redondeo(PM_COSTO + 400 * TC, 500))}</b>`, hl],
])}
<p>Si se valora el trabajo con tarifa de consultor (≈ 3 personas-mes equivalentes de supervisión, integración y revisión), el total sube a <b>Bs 30 000 – 60 000</b>. El rango es amplio porque <b>no se registraron horas reales</b> (§9).</p>

<h1 class="pb">7. COCOMO frente a la realidad</h1>
${chartDuracion}
${tabla(['Métrica', { t: 'COCOMO', r: 1 }, { t: 'Real', r: 1 }, { t: 'Razón', r: 1 }], [
  ['Duración', `${n1(inter.D)} meses`, '≈ 1 mes', '≈ 10× más rápido'],
  ['Esfuerzo humano', `${n1(inter.E)} PM`, '≈ 1 – 3 PM', '≈ 18 – 54× menos'],
  ['Productividad', `${ent(SLOC / inter.E)} SLOC/PM`, `≈ ${ent(SLOC / 3)} – ${ent(SLOC)} SLOC/PM`, '—'],
])}
<h2>Por qué la diferencia (no es un error de COCOMO)</h2>
<ul>
<li><b>Agentes de IA como mano de obra.</b> FORGE y CIPHER (subagentes) y shiro y moto (sesiones peer) escribieron la mayor parte del código; el humano diseña, revisa y aprueba los gates. COCOMO asume programadores humanos a ≈ ${ent(SLOC / inter.E)} SLOC/PM.</li>
<li><b>Frameworks que generan estructura:</b> NestJS, Prisma, React/Vite y Web Crypto aportan la plomería ya hecha.</li>
<li><b>Alcance de prototipo académico:</b> un país, sin integración con sistemas de protección civil ni carga real de producción.</li>
<li><b>COCOMO 81 pertenece a otra era</b> (calibrado con proyectos de los años 70–80) y sobreestima proyectos modernos con bibliotecas.</li>
</ul>
<p>La comparación sí sirve para argumentar valor: lo que un equipo de ≈ 5 personas tardaría ≈ 10 meses se entregó en un mes.</p>

<h1>8. Cronograma: COCOMO frente a la propuesta</h1>
<p>COCOMO reparte el esfuerzo en fases típicas: planeación y requisitos 6 %, diseño 16 %, codificación 56 %, integración y pruebas 22 %. La propuesta las comprimió en 4 semanas:</p>
${tabla(['Semana · Gate', 'Contenido', 'Equivale en COCOMO a'], [
  ['S1 · G1', 'Modelo de amenazas, base de datos, autenticación, RBAC', 'Requisitos + diseño + parte de codificación'],
  ['S2 · G2', 'Alertas, borradores, firma aislada, WORM', 'Codificación'],
  ['S3 · G3', 'Jerarquía de confianza, revocación, verificación en la PWA', 'Codificación + integración'],
  ['S4 · G4', 'Auditoría HMAC, pruebas P01–P16, rendimiento, memoria', 'Integración y pruebas'],
])}

<h1>9. Limitaciones y riesgos de la estimación</h1>
<ul>
<li><b>No hay registro de horas reales.</b> El «esfuerzo real» de §6.2 y §7 es una estimación; si existe una bitácora, debe reemplazarla.</li>
<li><b>SLOC no vacías ≠ SLOC lógicas.</b> No se descontaron comentarios ni código generado (migraciones SQL, <code>schema.prisma</code>); la lógica propia es algo menor, por lo que COCOMO tiende a sobreestimar levemente.</li>
<li><b>El árbol de trabajo tiene cambios sin confirmar</b> (registro, recuperación, compartir alerta). Se midieron igualmente; en <code>main</code> el tamaño será menor hasta fusionarlos.</li>
<li><b>El PDF original de la propuesta no está en el repositorio.</b> Alcance y objetivos se tomaron de <code>docs/memoria/memoria-borrador.md</code>, que lo cita. Si la propuesta trae un presupuesto propio, debe cotejarse con §6.</li>
<li><b>Salario, tipo de cambio y hosting son supuestos</b> (§5). El tipo de cambio paralelo puede diferir del oficial.</li>
<li>COCOMO 81 tiene un error típico de ±25–30 % incluso con datos buenos.</li>
</ul>

<h1>10. Reproducibilidad</h1>
<pre>git ls-files -c -o --exclude-standard 'apps/api/src/*.ts' | grep -v -E '\\.(test|spec)\\.ts$' | xargs cat | grep -c -v '^\\s*$'
node -e "const K=${n2(K).replace(',', '.')},E=3.0*K**1.12,D=2.5*E**0.35;console.log(E.toFixed(1),D.toFixed(1),(E/D).toFixed(1))"
node scripts/informe_costos/generate_pdf.mjs     # regenera este PDF</pre>
<p class="nota"><b>Referencia:</b> B. Boehm, <i>Software Engineering Economics</i>, Prentice-Hall, 1981 (COCOMO básico e intermedio).</p>
</body></html>`;

const htmlPath = join(outDir, 'informe_costos_cocomo.html');
writeFileSync(htmlPath, html, 'utf8');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
await page.setContent(html, { waitUntil: 'load' });
const pdfPath = join(outDir, 'INFORME_COSTOS_COCOMO_ALERTASEGURA.pdf');
const pie = 'font-family: Segoe UI, Arial, sans-serif; font-size: 7.2pt; width: 100%; padding: 0 16mm; display: flex; justify-content: space-between; color: #64748b;';
await page.pdf({
  path: pdfPath, format: 'A4', printBackground: true,
  margin: { top: '18mm', bottom: '18mm', left: '16mm', right: '16mm' },
  displayHeaderFooter: true,
  headerTemplate: `<div style="${pie} border-bottom: 1px solid #e2e8f0; padding-bottom: 3px;"><span style="font-weight:700;color:#0f172a;">ALERTASEGURA · INFORME DE COSTOS Y COCOMO</span><span style="font-weight:700;color:#0284c7;">PROPUESTA DE 4 SEMANAS</span></div>`,
  footerTemplate: `<div style="${pie} border-top: 1px solid #e2e8f0; padding-top: 3px;"><span>Autor: Jhamil Calixto Mamani Quea · Seguridad de la Información</span><span style="font-weight:bold;color:#0f172a;"><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
});
await browser.close();
console.log(`[OK] PDF: ${pdfPath} (${(statSync(pdfPath).size / 1024).toFixed(0)} KB)`);
try { copyFileSync(pdfPath, join(homedir(), 'Downloads', 'INFORME_COSTOS_COCOMO_ALERTASEGURA.pdf')); console.log('[OK] Copia en Descargas'); } catch (e) { console.warn('[AVISO]', e.message); }
