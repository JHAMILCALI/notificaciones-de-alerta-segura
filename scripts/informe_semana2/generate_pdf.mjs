import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

import { styles } from './css.js';
import { renderCapitulos00_03 } from './capitulos_00_03.js';
import { renderCapitulos04_07 } from './capitulos_04_07.js';
import { renderCapitulos08_10 } from './capitulos_08_10.js';
import { renderCapitulos11_13 } from './capitulos_11_13.js';
import { renderAnexos } from './anexos.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const root = join(__dirname, '..', '..');

const outDir = join(root, 'docs', 'informe_semana2');
mkdirSync(outDir, { recursive: true });

function getBase64Image(relPath) {
  const fullPath = join(root, relPath);
  if (!existsSync(fullPath)) {
    console.warn(`[WARN] No se encontró imagen: ${fullPath}`);
    return '';
  }
  const buffer = readFileSync(fullPath);
  const ext = relPath.endsWith('.svg') ? 'svg+xml' : 'png';
  return `data:image/${ext};base64,${buffer.toString('base64')}`;
}

async function buildPdf() {
  console.log('Compilando informe integral académico AlertaSegura Semana 2...');

  const images = {
    E01: getBase64Image('docs/evidence/g1/navegador/01-inicio.png'),
    E02: getBase64Image('docs/evidence/g1/navegador/02-panel-sin-sesion-redirige.png'),
    E03: getBase64Image('docs/evidence/g1/navegador/03-login-error-generico.png'),
    E04: getBase64Image('docs/evidence/g1/navegador/04-panel-emisor.png'),
    E05: getBase64Image('docs/evidence/g1/navegador/05-borrador-creado.png'),
    E06: getBase64Image('docs/evidence/g1/navegador/06-lab-vectores-validos.png'),
    E07: getBase64Image('docs/evidence/g1/navegador/07-lab-campo-alterado.png'),
    E08: getBase64Image('docs/evidence/g1/navegador/08-lab-clave-anadida.png'),
    E09: getBase64Image('docs/evidence/g1/navegador/09-lab-bit-firma.png'),
    E10: getBase64Image('docs/evidence/g1/navegador/10-lab-movil-360.png'),
    E11: getBase64Image('docs/evidence/g1/navegador/11-panel-movil-360.png'),
    E12: getBase64Image('docs/evidence/g1/navegador/12-logout.png'),
    ARQUITECTURA_PNG: getBase64Image('docs/diagramas/alertasegura-arquitectura.png'),
    ER_BASE_DATOS: getBase64Image('docs/diagramas/alertasegura-base-de-datos.png'),
  };

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Informe Integral AlertaSegura - Semana 2</title>
  <style>
    ${styles}
  </style>
</head>
<body>
  ${renderCapitulos00_03(images)}
  <div class="page-break"></div>
  ${renderCapitulos04_07(images)}
  <div class="page-break"></div>
  ${renderCapitulos08_10(images)}
  <div class="page-break"></div>
  ${renderCapitulos11_13(images)}
  ${renderAnexos(images)}
</body>
</html>
  `;

  const htmlPath = join(outDir, 'informe_semana2_completo.html');
  writeFileSync(htmlPath, html, 'utf8');
  console.log(`[OK] HTML intermedio generado en: ${htmlPath} (${statSync(htmlPath).size} bytes)`);

  console.log('Iniciando renderizado PDF en Playwright Chromium (Chrome)...');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage();
  
  await page.setContent(html, { waitUntil: 'networkidle' });

  const targetPdf = join(outDir, 'INFORME_INTEGRAL_ALERTASEGURA_SEMANA_2.pdf');
  await page.pdf({
    path: targetPdf,
    format: 'A4',
    printBackground: true,
    margin: {
      top: '18mm',
      bottom: '18mm',
      left: '16mm',
      right: '16mm',
    },
    displayHeaderFooter: true,
    headerTemplate: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 7.2pt; width: 100%; padding: 0 16mm; display: flex; justify-content: space-between; color: #64748b; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px;">
        <span style="font-weight: 700; color: #0f172a; letter-spacing: 0.5px;">ALERTASEGURA · SISTEMA DE EMISIÓN Y VERIFICACIÓN CRIPTOGRÁFICA</span>
        <span style="font-weight: 700; color: #0284c7;">INFORME SEMANA 2 · GATE G2</span>
      </div>
    `,
    footerTemplate: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 7.2pt; width: 100%; padding: 0 16mm; display: flex; justify-content: space-between; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 3px;">
        <span>Autor: Jhamil Calixto Mamani Quea · Mención: Seguridad de la Información · Corte: 26/10/2026</span>
        <span style="font-weight: bold; color: #0f172a;"><span class="pageNumber"></span> / <span class="totalPages"></span></span>
      </div>
    `,
  });

  await browser.close();

  const pdfStats = statSync(targetPdf);
  console.log(`\n¡PDF FINAL GENERADO CON ÉXITO!`);
  console.log(`Ruta principal: ${targetPdf}`);
  console.log(`Tamaño: ${(pdfStats.size / (1024 * 1024)).toFixed(2)} MB (${pdfStats.size} bytes)`);

  // Copia a descargas para fácil acceso
  const downloadsPath = 'C:\\Users\\ASUS_TUF\\Downloads\\INFORME_INTEGRAL_ALERTASEGURA_SEMANA_2.pdf';
  try {
    copyFileSync(targetPdf, downloadsPath);
    console.log(`[OK] Copia adicional guardada en: ${downloadsPath}`);
  } catch (err) {
    console.warn(`[WARN] No se pudo copiar a Downloads: ${err.message}`);
  }
}

buildPdf().catch((err) => {
  console.error('[ERROR] Falló la generación del PDF:', err);
  process.exit(1);
});
