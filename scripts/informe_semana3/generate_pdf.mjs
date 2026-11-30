// Informe integral de la semana 3. Uso: node scripts/informe_semana3/generate_pdf.mjs
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

import { renderAnexos } from './anexos.mjs';
import { renderCapitulos00_03 } from './capitulos_00_03.mjs';
import { renderCapitulos04_08 } from './capitulos_04_08.mjs';
import { renderCapitulos09_13 } from './capitulos_09_13.mjs';
import { styles } from './css.mjs';
import { cargarDatos, imagen } from './datos.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = join(root, 'docs', 'informe_semana3');
mkdirSync(outDir, { recursive: true });

const g3 = (p) => `docs/evidence/g3/${p}`;
const IMAGENES = {
  ARQUITECTURA: 'docs/diagramas/alertasegura-arquitectura.png',
  ER: 'docs/diagramas/alertasegura-base-de-datos.png',
  EST1: g3('recorrido/07-estado-1-vigente.png'),
  EST2: g3('recorrido/09-estado-2-cancelada.png'),
  EST3: g3('recorrido/10-estado-3-vencida.png'),
  EST4: g3('recorrido/11-estado-4-manipulada.png'),
  EST5: g3('recorrido/12-estado-5-no-confiable.png'),
  EST6: g3('recorrido/13-estado-6-no-comprobable.png'),
  EVID: g3('navegador/03-detalle-evidencia-movil.png'),
  MOVIL: g3('navegador/02-listado-movil-360.png'),
  N04: g3('navegador/04-p04-no-confiable.png'),
  N05: g3('navegador/05-p04-evidencia.png'),
  N06: g3('navegador/06-p05-vencida.png'),
  N07: g3('navegador/07-p05-evidencia.png'),
  N09: g3('navegador/09-p06-cancelada-detalle.png'),
  N10: g3('navegador/10-p06-evento-falsificado.png'),
  N11: g3('navegador/11-p10-sin-red-no-comprobable.png'),
  N12: g3('navegador/12-p10-recarga-sin-red.png'),
  X1: g3('proxy/pasar-01-detalle.png'),
  X2: g3('proxy/alterar-mensaje-01-detalle.png'),
  X3: g3('proxy/alterar-fecha-01-detalle.png'),
  X4: g3('proxy/alterar-manifiesto-01-detalle.png'),
  X5: g3('proxy/borrar-eventos-01-cancelada-sin-eventos.png'),
  X6: g3('proxy/estado-antiguo-02-no-comprobable-tras-la-ventana.png'),
};

/** Aborta si el HTML contiene algún valor secreto del .env local (contraseñas, CSRF, HMAC). */
function comprobarSinSecretos(html) {
  const envFile = join(root, '.env');
  if (!existsSync(envFile)) return;
  const secretos = readFileSync(envFile, 'utf8').split(/\r?\n/)
    .filter((l) => /^(POSTGRES_PASSWORD|APP_DB_PASSWORD|CSRF_SECRET|AUDIT_HMAC_KEY|SEED_\w*PASSWORD)=/.test(l))
    .map((l) => l.slice(l.indexOf('=') + 1).trim())
    .filter((v) => v.length >= 8);
  const fugas = secretos.filter((v) => html.includes(v));
  if (fugas.length > 0) throw new Error(`El informe contiene ${fugas.length} valor(es) secreto(s) del .env: no se genera`);
  if (/BEGIN (EC )?PRIVATE KEY|"d"\s*:\s*"/.test(html)) throw new Error('El informe contiene material de clave privada: no se genera');
}

async function main() {
  const datos = cargarDatos(root);
  const img = Object.fromEntries(Object.entries(IMAGENES).map(([k, p]) => [k, imagen(root, p)]));

  const html = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8"><title>Informe Integral AlertaSegura - Semana 3</title><style>${styles}</style></head>
<body>
  ${renderCapitulos00_03(datos)}
  <div class="page-break"></div>
  ${renderCapitulos04_08(datos, img)}
  <div class="page-break"></div>
  ${renderCapitulos09_13(datos, img)}
  ${renderAnexos(datos, img)}
</body>
</html>`;

  comprobarSinSecretos(html);
  const htmlPath = join(outDir, 'informe_semana3_completo.html');
  writeFileSync(htmlPath, html, 'utf8');
  console.log(`[OK] HTML: ${htmlPath} (${(statSync(htmlPath).size / 1024).toFixed(0)} KB)`);

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  const pdfPath = join(outDir, 'INFORME_INTEGRAL_ALERTASEGURA_SEMANA_3.pdf');
  const pie = 'font-family: Segoe UI, Arial, sans-serif; font-size: 7.2pt; width: 100%; padding: 0 16mm; display: flex; justify-content: space-between; color: #64748b;';
  await page.pdf({
    path: pdfPath,
    format: 'A4',
    printBackground: true,
    margin: { top: '18mm', bottom: '18mm', left: '16mm', right: '16mm' },
    displayHeaderFooter: true,
    headerTemplate: `<div style="${pie} border-bottom: 1px solid #e2e8f0; padding-bottom: 3px;">
      <span style="font-weight: 700; color: #0f172a;">ALERTASEGURA · SISTEMA DE EMISIÓN Y VERIFICACIÓN CRIPTOGRÁFICA</span>
      <span style="font-weight: 700; color: #0284c7;">INFORME SEMANA 3 · GATE G3</span></div>`,
    footerTemplate: `<div style="${pie} border-top: 1px solid #e2e8f0; padding-top: 3px;">
      <span>Autor: Jhamil Calixto Mamani Quea · Seguridad de la Información · Commit ${datos.commit}</span>
      <span style="font-weight: bold; color: #0f172a;"><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
  });
  await browser.close();
  console.log(`[OK] PDF: ${pdfPath} (${(statSync(pdfPath).size / 1048576).toFixed(2)} MB)`);

  const descargas = join(homedir(), 'Downloads', 'INFORME_INTEGRAL_ALERTASEGURA_SEMANA_3.pdf');
  try {
    copyFileSync(pdfPath, descargas);
    console.log(`[OK] Copia en: ${descargas}`);
  } catch (err) {
    console.warn(`[AVISO] No se pudo copiar a Descargas: ${err.message}`);
  }
}

main().catch((err) => {
  console.error('[ERROR]', err.message);
  process.exit(1);
});
