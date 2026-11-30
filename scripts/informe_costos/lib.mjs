// Piezas comunes del informe de costos realista (formato, tablas, gráficas, COCOMO).
export const COMPONENTES = [
  ['API NestJS (auth, alertas, borradores, auditoría, confianza, usuarios)', 'apps/api/src', 58, 3605],
  ['PWA React/Vite (TS/TSX)', 'apps/web/src', 50, 3603],
  ['PWA — hoja de estilos', 'apps/web/src/*.css', 1, 793],
  ['Paquetes compartidos (shared, verification, database/lab)', 'packages/*', 43, 3530],
  ['Esquema Prisma, semillas y migraciones SQL', 'packages/database/prisma', 14, 1044],
  ['Servicio firmante aislado', 'apps/signer', 7, 351],
  ['CLI de confianza (manifiestos)', 'tools/trust-cli', 8, 641],
  ['Infraestructura (Compose, Docker) y otros', 'infra/, raíz', 12, 474],
];
export const SLOC = COMPONENTES.reduce((s, c) => s + c[3], 0);
export const ARCHIVOS = COMPONENTES.reduce((s, c) => s + c[2], 0);
export const TESTS = 14120;
export const SCRIPTS = 4605;
export const K = SLOC / 1000;

export const n1 = (x) => x.toFixed(1).replace('.', ',');
export const n2 = (x) => x.toFixed(2).replace('.', ',');
export const ent = (x) => Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
export const bs = (x) => `Bs ${ent(x)}`;

export const kpi = (v, l, s = '') => `<div class="kpi"><div class="kv">${v}</div><div class="kl">${l}</div>${s ? `<div class="ks">${s}</div>` : ''}</div>`;
export const hl = { hl: true };
// Las columnas numéricas se declaran en la cabecera con {t, r:1}; una fila resaltada termina con `hl`.
export const tabla = (cab, filas) => `<table><thead><tr>${cab.map((c) => typeof c === 'object' ? `<th class="${c.r ? 'r' : ''}">${c.t}</th>` : `<th>${c}</th>`).join('')}</tr></thead><tbody>${filas.map((f) => `<tr class="${f.at(-1)?.hl ? 'hl' : ''}">${f.filter((c) => !c?.hl).map((c, i) => `<td${typeof cab[i] === 'object' && cab[i].r ? ' class="r"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

/** Barras horizontales; `marca` dibuja una línea vertical de referencia (p. ej. el techo presupuestario). */
export function barras(titulo, filas, fmt, { marca, ancho = 640 } = {}) {
  const max = Math.max(...filas.map((f) => f.v), marca?.v ?? 0) * 1.18, h = 28, lab = 200, W = ancho - lab - 90;
  const cuerpo = filas.map((f, i) => {
    const w = Math.max(2, (f.v / max) * W), y = 10 + i * (h + 8);
    return `<text x="0" y="${y + 18}" class="gl">${f.n}</text><rect x="${lab}" y="${y}" width="${w}" height="${h}" rx="3" fill="${f.c}"/><text x="${lab + w + 6}" y="${y + 18}" class="gv">${fmt(f.v)}</text>`;
  }).join('');
  const H = 24 + filas.length * (h + 8);
  const m = marca ? (() => { const x = lab + (marca.v / max) * W; return `<line x1="${x}" y1="2" x2="${x}" y2="${H - 14}" stroke="#dc2626" stroke-width="1.6" stroke-dasharray="5 3"/><text x="${x}" y="${H - 2}" text-anchor="middle" class="gm">${marca.n}</text>`; })() : '';
  return `<div class="grafica"><div class="gt">${titulo}</div><svg viewBox="0 0 ${ancho} ${H}" width="100%">${cuerpo}${m}</svg></div>`;
}

// COCOMO 81 (Boehm): E = a·K^b·EAF ; D = 2,5·E^c
export const MODOS = { 'Orgánico': [2.4, 1.05, 0.38], 'Semi-acoplado': [3.0, 1.12, 0.35], 'Embebido': [3.6, 1.2, 0.32] };
export const cocomo81 = (k, [a, b, c], eaf = 1) => { const E = a * k ** b * eaf, D = 2.5 * E ** c; return { E, D, P: E / D }; };

// COCOMO II Post-Architecture: PM = 2,94·EM·K^E ; E = 0,91 + 0,01·ΣSF ; TDEV = 3,67·PM^(0,28 + 0,2·(E − 0,91))
export const cocomo2 = (k, sf, em) => {
  const E = 0.91 + 0.01 * sf.reduce((s, x) => s + x[2], 0);
  const EM = em.reduce((p, x) => p * x[2], 1);
  const PM = 2.94 * EM * k ** E, TDEV = 3.67 * PM ** (0.28 + 0.2 * (E - 0.91));
  return { E, EM, PM, TDEV, P: PM / TDEV };
};

export const css = `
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
.portada h1 { font-size: 28pt; line-height: 1.12; color: #fff; border: 0; margin: 6px 0 8px; }
.portada .sub { font-size: 13pt; color: #bae6fd; max-width: 150mm; }
.portada .techo { display: inline-block; margin-top: 14mm; padding: 8px 16px; border: 1.5px solid #7dd3fc; border-radius: 8px; font-size: 11pt; color: #e0f2fe; }
.portada .techo b { font-size: 17pt; color: #fff; }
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
.gl { font-size: 11px; fill: #334155; } .gv { font-size: 11px; fill: #0f172a; font-weight: 700; paint-order: stroke; stroke: #fff; stroke-width: 3px; } .gm { font-size: 10px; fill: #dc2626; font-weight: 700; }
.leyenda { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 14px; margin-top: 8px; font-size: 7.8pt; }
.lg i { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 5px; }
.nota { font-size: 7.8pt; color: #64748b; }
ul { margin: 4px 0 4px 18px; padding: 0; } li { margin: 2px 0; }
.eq { text-align: center; font-family: Cambria, 'Times New Roman', serif; font-size: 11pt; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 7px; margin: 8px 0; }
`;
