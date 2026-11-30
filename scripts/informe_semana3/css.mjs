import { styles as base } from '../informe_semana2/css.js';

// Se reutiliza la hoja de la semana 2 y solo se añade lo nuevo de la semana 3.
export const styles = `${base}

/* Índice con enlaces internos (clicables en el PDF) */
.toc-item a { color: inherit; text-decoration: none; display: flex; width: 100%; gap: 6px; }
.toc-item a:hover .toc-item-chapter { color: #0284c7; }

/* Los 6 estados del verificador */
.estado { display: inline-block; padding: 1px 7px; border-radius: 10px; font-size: 7.2pt; font-weight: 700; white-space: nowrap; }
.estado-VIGENTE { background: #dcfce7; color: #166534; border: 1px solid #86efac; }
.estado-VENCIDA { background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; }
.estado-CANCELADA { background: #e0e7ff; color: #3730a3; border: 1px solid #a5b4fc; }
.estado-MANIPULADA { background: #fee2e2; color: #991b1b; border: 1px solid #fca5a5; }
.estado-NO_CONFIABLE { background: #ffedd5; color: #9a3412; border: 1px solid #fdba74; }
.estado-NO_COMPROBABLE { background: #fef9c3; color: #854d0e; border: 1px solid #fde047; }

/* Galería de dos columnas */
.galeria { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 10px 0 14px 0; }
.galeria .figure-box { margin: 0; break-inside: avoid; }
.galeria .figure-box img { max-height: 70mm; }

/* Gráfica y diagramas SVG propios */
.grafica { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; margin: 10px 0 6px 0; background: #ffffff; break-inside: avoid; }
.fuente { font-size: 7pt; color: #64748b; margin: -4px 0 10px 0; }
.fuente code { font-size: 6.8pt; }
`;
