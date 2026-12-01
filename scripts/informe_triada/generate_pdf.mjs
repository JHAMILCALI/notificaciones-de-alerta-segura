// Genera docs/informe-triada-seguridad.pdf desde docs/informe-triada-seguridad.md.
// Uso: node scripts/informe_triada/generate_pdf.mjs   (necesita Chrome instalado; usa playwright-core)
import { readFileSync, writeFileSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const md = readFileSync(join(root, 'docs', 'informe-triada-seguridad.md'), 'utf8').replace(/\r\n/g, '\n');
const outPdf = join(root, 'docs', 'informe-triada-seguridad.pdf');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Los enlaces relativos no sirven dentro de un PDF: se conserva solo el texto.
const inline = (s) =>
  esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\s][^*]*)\*/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, t) => `<span class="ref">${t}</span>`);

const badge = (html) => {
  if (/^<strong>Mitigado con (ventana medida|riesgo residual medido|dependencia de checkpoint)/.test(html)) return 'b-warn';
  if (/^<strong>Mitigado<\/strong>/.test(html) || /<strong>Mitigado<\/strong>/.test(html)) return 'b-ok';
  if (/^<strong>Cumple<\/strong>/.test(html)) return 'b-ok';
  if (/^<strong>No cumple<\/strong>/.test(html)) return 'b-bad';
  if (/^<strong>Cumple con poco margen/.test(html)) return 'b-warn';
  return '';
};

function cells(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}

const lines = md.split('\n');
let html = '';
let i = 0;
let h2n = 0;
const CLS = { Confidencialidad: 'c', Integridad: 'i', Disponibilidad: 'd' };
while (i < lines.length) {
  const line = lines[i];
  if (!line.trim()) { i++; continue; }
  if (line.startsWith('# ')) { i++; continue; } // el título va en la portada
  if (line.startsWith('---')) { i++; continue; }
  let m;
  if ((m = line.match(/^(#{2,4}) (.*)$/))) {
    const lvl = m[1].length;
    let text = m[2];
    let cls = '';
    if (lvl === 2) {
      h2n++;
      const key = Object.keys(CLS).find((k) => text.includes(k) && /^\d+\. /.test(text));
      if (key) cls = ` class="sec-${CLS[key]}"`;
    }
    html += `<h${lvl}${cls}>${inline(text)}</h${lvl}>\n`;
    i++;
    continue;
  }
  if (line.startsWith('|')) {
    const rows = [];
    while (i < lines.length && lines[i].startsWith('|')) { rows.push(lines[i]); i++; }
    const head = cells(rows[0]);
    const body = rows.slice(2).map(cells);
    html += '<table><thead><tr>' + head.map((c) => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>';
    for (const r of body) {
      html += '<tr>' + r.map((c) => { const h = inline(c); const b = badge(h); return `<td${b ? ` class="${b}"` : ''}>${h}</td>`; }).join('') + '</tr>';
    }
    html += '</tbody></table>\n';
    continue;
  }
  if (/^(- |\d+\. )/.test(line)) {
    const ordered = /^\d+\. /.test(line);
    const items = [];
    while (i < lines.length && /^(- |\d+\. )/.test(lines[i])) {
      items.push(lines[i].replace(/^(- |\d+\. )/, ''));
      i++;
    }
    const tag = ordered ? 'ol' : 'ul';
    html += `<${tag}>` + items.map((t) => `<li>${inline(t)}</li>`).join('') + `</${tag}>\n`;
    continue;
  }
  // párrafo (junta líneas consecutivas)
  const para = [];
  while (i < lines.length && lines[i].trim() && !/^(#|\||- |\d+\. |---)/.test(lines[i])) { para.push(lines[i]); i++; }
  html += `<p>${inline(para.join(' '))}</p>\n`;
}

const CSS = `
@page { size: A4; margin: 18mm 20mm 20mm; }
@page cover { size: A4; margin: 0; }
:root { --c:#1d4ed8; --i:#047857; --d:#b45309; --ink:#111827; --mut:#4b5563; --line:#d1d5db; --bg:#f3f4f6; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin:0; font-family: "Segoe UI", system-ui, -apple-system, Arial, sans-serif; color: var(--ink); font-size: 10pt; line-height: 1.5; }
.cover { page: cover; height: 297mm; padding: 28mm 22mm; display:flex; flex-direction:column; justify-content:space-between; background:#0f172a; color:#f8fafc; page-break-after: always; }
.cover .kicker { letter-spacing:.18em; text-transform:uppercase; font-size:10pt; color:#93c5fd; }
.cover h1 { font-size: 38pt; line-height:1.1; margin: 6mm 0 4mm; font-weight:700; }
.cover .sub { font-size: 14pt; color:#cbd5e1; max-width: 140mm; }
.cover svg { align-self:center; }
.cover .meta { display:grid; grid-template-columns: 1fr 1fr; gap: 3mm 10mm; font-size: 9.5pt; color:#cbd5e1; border-top:1px solid #334155; padding-top:6mm; }
.cover .meta b { color:#f8fafc; display:block; font-weight:600; }
.doc { }
h2 { font-size: 16pt; margin: 9mm 0 3mm; padding: 0 0 2mm 3mm; border-left: 4px solid #0f172a; border-bottom: 1px solid var(--line); break-after: avoid; }
h2.sec-c { border-left-color: var(--c); color: var(--c); }
h2.sec-i { border-left-color: var(--i); color: var(--i); }
h2.sec-d { border-left-color: var(--d); color: var(--d); }
h3 { font-size: 12pt; margin: 6mm 0 2mm; color:#0f172a; break-after: avoid; }
h4 { font-size: 10.5pt; margin: 4mm 0 1mm; break-after: avoid; }
p { margin: 0 0 3mm; text-align: left; }
ul, ol { margin: 0 0 3mm; padding-left: 6mm; }
li { margin-bottom: 1.2mm; }
code { font-family: Consolas, "Cascadia Mono", monospace; font-size: 8.6pt; background: var(--bg); padding: 0 1.2mm; border-radius: 1mm; border:1px solid #e5e7eb; word-break: break-word; }
.ref { color:#1e40af; }
table { width:100%; border-collapse: collapse; margin: 2mm 0 5mm; font-size: 8.6pt; line-height:1.4; }
thead { display: table-header-group; }
th { background:#0f172a; color:#fff; text-align:left; padding: 1.8mm 2mm; font-weight:600; }
td { padding: 1.6mm 2mm; border-bottom: 1px solid var(--line); vertical-align: top; }
tr { break-inside: avoid; }
tbody tr:nth-child(even) td { background:#f9fafb; }
td.b-ok { background:#ecfdf5 !important; }
td.b-warn { background:#fffbeb !important; }
td.b-bad { background:#fef2f2 !important; }
strong { font-weight: 650; }
`;

const triangle = `
<svg width="360" height="330" viewBox="-50 -20 400 350" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, Arial, sans-serif">
  <polygon points="150,30 280,255 20,255" fill="#111c36" stroke="#475569" stroke-width="2"/>
  <circle cx="150" cy="30" r="30" fill="#1d4ed8"/><text x="150" y="40" text-anchor="middle" font-size="28" font-weight="700" fill="#fff">C</text>
  <circle cx="280" cy="255" r="30" fill="#047857"/><text x="280" y="265" text-anchor="middle" font-size="28" font-weight="700" fill="#fff">I</text>
  <circle cx="20" cy="255" r="30" fill="#b45309"/><text x="20" y="265" text-anchor="middle" font-size="28" font-weight="700" fill="#fff">D</text>
  <text x="150" y="-2" text-anchor="middle" font-size="15" font-weight="600" fill="#93c5fd">Confidencialidad</text>
  <text x="290" y="308" text-anchor="middle" font-size="15" font-weight="600" fill="#6ee7b7">Integridad</text>
  <text x="10" y="308" text-anchor="middle" font-size="15" font-weight="600" fill="#fcd34d">Disponibilidad</text>
  <text x="150" y="175" text-anchor="middle" font-size="16" font-weight="600" fill="#e2e8f0">AlertaSegura</text>
  <text x="150" y="196" text-anchor="middle" font-size="11" fill="#94a3b8">tríada CIA</text>
</svg>`;

const page = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>La Tríada de la Seguridad — AlertaSegura</title><style>${CSS}</style></head><body>
<section class="cover">
  <div><div class="kicker">AlertaSegura · Informe de seguridad</div>
  <h1>La Tríada de la Seguridad</h1>
  <div class="sub">Confidencialidad, Integridad y Disponibilidad en un sistema de alertas oficiales con verificación local de firmas digitales.</div></div>
  ${triangle}
  <div class="meta">
    <div><b>Proyecto</b>AlertaSegura</div>
    <div><b>Fecha</b>30 de noviembre de 2026</div>
    <div><b>Alcance</b>Semanas 1 a 4 (GATE G4, aprobado con límites) y cambios posteriores en main</div>
    <div><b>Fuentes</b>Modelo de amenazas, evidencia G4 P01–P16, código del repositorio</div>
  </div>
</section>
<main class="doc">${html}</main>
</body></html>`;

const tmp = mkdtempSync(join(tmpdir(), 'triada-'));
if (process.env.TRIADA_HTML) writeFileSync(process.env.TRIADA_HTML, page); // solo para revisión visual
try {
  const htmlFile = join(tmp, 'informe.html');
  writeFileSync(htmlFile, page);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const p = await browser.newPage();
    await p.goto(pathToFileURL(htmlFile).href);
    await p.pdf({
      path: outPdf,
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate:
        '<div style="width:100%;font-size:8px;color:#6b7280;padding:0 20mm;display:flex;justify-content:space-between;font-family:Segoe UI,Arial,sans-serif"><span>AlertaSegura · La Tríada de la Seguridad</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
      
    });
  } finally {
    await browser.close();
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log(`Escrito ${outPdf} (${Math.round(statSync(outPdf).size / 1024)} KB)`);
