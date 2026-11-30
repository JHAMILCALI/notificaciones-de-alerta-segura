export const styles = `
@page {
  size: A4 portrait;
  margin: 18mm 16mm 18mm 16mm;
}

* {
  box-sizing: border-box;
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  font-size: 8.8pt;
  line-height: 1.45;
  color: #1e293b;
  margin: 0;
  padding: 0;
  background: #ffffff;
}

.page-break {
  break-before: page;
  page-break-before: always;
}

.no-break {
  break-inside: avoid;
  page-break-inside: avoid;
}

/* Portada Principal */
.cover {
  height: 100vh;
  min-height: 250mm;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  background: linear-gradient(145deg, #07192f 0%, #0d2847 60%, #031222 100%);
  color: #ffffff;
  padding: 35mm 20mm 25mm 20mm;
  margin: -18mm -16mm -18mm -16mm;
  position: relative;
}

.cover-decor {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 8px;
  background: linear-gradient(90deg, #0284c7 0%, #0ea5e9 35%, #059669 70%, #10b981 100%);
}

.cover-top {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.cover-badge {
  align-self: flex-start;
  background: rgba(14, 165, 233, 0.15);
  border: 1px solid rgba(56, 189, 248, 0.35);
  color: #38bdf8;
  font-size: 8pt;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 1.5px;
  padding: 6px 14px;
  border-radius: 6px;
}

.cover-brand {
  font-size: 32pt;
  font-weight: 900;
  letter-spacing: -0.5px;
  color: #ffffff;
  margin: 10px 0 0 0;
  display: flex;
  align-items: center;
  gap: 12px;
}

.cover-brand span {
  color: #38bdf8;
}

.cover-middle {
  margin: 36px 0;
}

.cover-title {
  font-size: 20pt;
  font-weight: 800;
  line-height: 1.25;
  color: #f8fafc;
  margin: 0 0 16px 0;
}

.cover-subtitle {
  font-size: 10.5pt;
  color: #94a3b8;
  line-height: 1.5;
  max-width: 92%;
  border-left: 3px solid #0284c7;
  padding-left: 14px;
}

.cover-meta {
  background: rgba(15, 23, 42, 0.65);
  border: 1px solid rgba(51, 65, 85, 0.6);
  border-radius: 10px;
  padding: 16px 20px;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 14px;
}

.meta-group {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.meta-label {
  font-size: 7.5pt;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  color: #64748b;
  font-weight: 600;
}

.meta-value {
  font-size: 9pt;
  color: #e2e8f0;
  font-weight: 600;
}

.cover-footer {
  border-top: 1px solid rgba(51, 65, 85, 0.5);
  padding-top: 14px;
  display: flex;
  justify-content: space-between;
  font-size: 7.5pt;
  color: #64748b;
}

/* Tipografía y encabezados */
h1 {
  font-size: 13.5pt;
  font-weight: 800;
  color: #0f172a;
  margin: 22px 0 10px 0;
  padding-bottom: 5px;
  border-bottom: 2px solid #0284c7;
  display: flex;
  align-items: center;
  gap: 8px;
}

h2 {
  font-size: 10.5pt;
  font-weight: 700;
  color: #1e293b;
  margin: 16px 0 8px 0;
  border-left: 3px solid #0ea5e9;
  padding-left: 8px;
}

h3 {
  font-size: 9.2pt;
  font-weight: 700;
  color: #334155;
  margin: 12px 0 6px 0;
}

p {
  margin: 0 0 8px 0;
  text-align: justify;
}

ul, ol {
  margin: 0 0 10px 0;
  padding-left: 20px;
}

li {
  margin-bottom: 4px;
}

code {
  font-family: 'Consolas', 'Courier New', monospace;
  font-size: 7.8pt;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  padding: 1px 4px;
  color: #0369a1;
}

pre {
  background: #0f172a;
  color: #f8fafc;
  padding: 10px 12px;
  border-radius: 6px;
  font-family: 'Consolas', 'Courier New', monospace;
  font-size: 7.4pt;
  overflow-x: hidden;
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.35;
  margin: 8px 0 12px 0;
  border: 1px solid #1e293b;
}

/* Tablas */
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 7.8pt;
  margin: 10px 0 14px 0;
  background: #ffffff;
}

th, td {
  border: 1px solid #cbd5e1;
  padding: 6px 8px;
  text-align: left;
  vertical-align: top;
}

th {
  background: #0f172a;
  color: #ffffff;
  font-weight: 700;
  text-transform: uppercase;
  font-size: 7.2pt;
  letter-spacing: 0.5px;
}

tr:nth-child(even) td {
  background: #f8fafc;
}

/* Badges de estado */
.badge-ok {
  background: #dcfce7;
  color: #15803d;
  border: 1px solid #86efac;
  padding: 2px 6px;
  border-radius: 4px;
  font-weight: 700;
  font-size: 7pt;
  display: inline-block;
  white-space: nowrap;
}

.badge-partial {
  background: #fef9c3;
  color: #854d0e;
  border: 1px solid #fde047;
  padding: 2px 6px;
  border-radius: 4px;
  font-weight: 700;
  font-size: 7pt;
  display: inline-block;
  white-space: nowrap;
}

.badge-danger {
  background: #fee2e2;
  color: #b91c1c;
  border: 1px solid #fca5a5;
  padding: 2px 6px;
  border-radius: 4px;
  font-weight: 700;
  font-size: 7pt;
  display: inline-block;
  white-space: nowrap;
}

.badge-info {
  background: #e0f2fe;
  color: #0369a1;
  border: 1px solid #7dd3fc;
  padding: 2px 6px;
  border-radius: 4px;
  font-weight: 700;
  font-size: 7pt;
  display: inline-block;
  white-space: nowrap;
}

/* Cajas de llamada (Callouts) */
.callout {
  border-left: 4px solid #0284c7;
  background: #f0f9ff;
  padding: 10px 14px;
  border-radius: 0 6px 6px 0;
  margin: 10px 0;
  font-size: 8.4pt;
}

.callout-security {
  border-left: 4px solid #059669;
  background: #ecfdf5;
  padding: 10px 14px;
  border-radius: 0 6px 6px 0;
  margin: 10px 0;
  font-size: 8.4pt;
}

.callout-warning {
  border-left: 4px solid #d97706;
  background: #fffbeb;
  padding: 10px 14px;
  border-radius: 0 6px 6px 0;
  margin: 10px 0;
  font-size: 8.4pt;
}

.callout-danger {
  border-left: 4px solid #dc2626;
  background: #fef2f2;
  padding: 10px 14px;
  border-radius: 0 6px 6px 0;
  margin: 10px 0;
  font-size: 8.4pt;
}

/* Figuras e imágenes */
.figure-box {
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 8px;
  background: #f8fafc;
  margin: 10px 0;
  text-align: center;
  page-break-inside: avoid;
  break-inside: avoid;
}

.figure-box img {
  max-width: 95%;
  max-height: 95mm;
  height: auto;
  object-fit: contain;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  display: inline-block;
}

.figure-box img.mobile-shot {
  max-width: 220px;
  max-height: 110mm;
}

.figure-caption {
  font-size: 7.5pt;
  color: #64748b;
  font-weight: 600;
  margin-top: 6px;
}

/* Diagramas SVG estilizados */
.svg-diagram-container {
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 12px;
  margin: 12px 0;
  text-align: center;
}

.svg-diagram-container svg {
  max-width: 100%;
  height: auto;
}

/* Grillas de resumen */
.summary-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
  margin: 12px 0;
}

.summary-card {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  padding: 10px;
  text-align: center;
}

.summary-card .number {
  font-size: 16pt;
  font-weight: 900;
  color: #0284c7;
  line-height: 1.1;
}

.summary-card .label {
  font-size: 7pt;
  text-transform: uppercase;
  color: #64748b;
  font-weight: 700;
  margin-top: 4px;
}

/* Índice */
.toc-list {
  list-style: none;
  padding-left: 0;
  margin: 16px 0;
}

.toc-item {
  display: flex;
  justify-content: space-between;
  padding: 5px 0;
  border-bottom: 1px dotted #cbd5e1;
  font-size: 8.5pt;
}

.toc-item-chapter {
  font-weight: 700;
  color: #0f172a;
}

.toc-dots {
  flex-grow: 1;
  border-bottom: 1px dotted #94a3b8;
  margin: 0 8px 4px 8px;
}

.toc-page {
  font-weight: 700;
  color: #0284c7;
}
`;
