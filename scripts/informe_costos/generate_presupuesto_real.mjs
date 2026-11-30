// Informe de costos REALISTA (techo Bs 55 000) + COCOMO. Uso: node scripts/informe_costos/generate_presupuesto_real.mjs
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

import { ARCHIVOS, COMPONENTES, K, MODOS, SCRIPTS, SLOC, TESTS, barras, bs, cocomo2, cocomo81, css, ent, hl, kpi, n1, n2, tabla } from './lib.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = join(root, 'docs', 'costos');
mkdirSync(outDir, { recursive: true });

// ---------- Restricción y supuestos (editar aquí) ----------
const TECHO = 55000;                       // presupuesto máximo disponible (dato del usuario)
const SAL = 7000, CARGAS = 0.25, TC = 6.96;
const PM_COSTO = SAL * (1 + CARGAS);       // Bs por persona-mes cargado
const MESES_INFRA = 6, VPS_USD = 40, DOMINIO_USD = 15, EQUIPO = 1500, CONT = 0.15;

// Una sola persona. Esfuerzo humano real en personas-mes (supuesto: no hay bitácora de horas)
const BASE = { pmDev: 1.5, pmMant: 0.25, iaUsd: 200 };
const OPT = { pmDev: 1.25, pmMant: 0.15, iaUsd: 100 };
const PES = { pmDev: 1.95, pmMant: 0.4, iaUsd: 300 };

function presupuesto(s) {
  const dev = s.pmDev * PM_COSTO;
  const r = {
    dev, mant: s.pmMant * PM_COSTO, ia: s.iaUsd * 2 * TC,
    infra: VPS_USD * MESES_INFRA * TC + DOMINIO_USD * TC, equipo: EQUIPO,
  };
  r.subtotal = Object.values(r).reduce((a, b) => a + b, 0);
  r.reserva = r.subtotal * CONT;
  r.total = r.subtotal + r.reserva;
  r.pmReal = s.pmDev;
  return r;
}
const base = presupuesto(BASE), opt = presupuesto(OPT), pes = presupuesto(PES);

// ---------- COCOMO 81 ----------
const DRIVERS = [
  ['RELY — fiabilidad requerida', 'Alto', 1.15, 'Una verificación errónea implica una alerta falsa creída por ciudadanos'],
  ['CPLX — complejidad', 'Alto', 1.15, 'Criptografía, máquina de estados de verificación, cadena HMAC'],
  ['ACAP — capacidad de analistas', 'Alto', 0.86, 'Modelo de amenazas formal (T1–T11) y 16 pruebas definidas de antemano'],
  ['MODP — prácticas modernas', 'Alto', 0.91, 'TypeScript estricto, monorepo, pruebas automáticas'],
  ['TOOL — herramientas', 'Alto', 0.90, 'pnpm, Prisma, Vitest, Docker, agentes de IA'],
  ['Resto (DATA, TIME, STOR, VIRT, TURN, AEXP, PCAP, VEXP, LEXP, SCED)', 'Nominal', 1.0, 'Sin evidencia para apartarse del nominal'],
];
const EAF = DRIVERS.reduce((p, d) => p * d[2], 1);
const basico = Object.fromEntries(Object.entries(MODOS).map(([n, m]) => [n, cocomo81(K, m)]));
const semi = basico['Semi-acoplado'];
const inter = cocomo81(K, MODOS['Semi-acoplado'], EAF);

// ---------- COCOMO II (Post-Architecture) ----------
const SF = [['PREC — precedentes', 'Alto', 2.48], ['FLEX — flexibilidad', 'Nominal', 3.04], ['RESL — arquitectura y riesgos', 'Alto', 2.83], ['TEAM — cohesión del equipo', 'Alto', 2.19], ['PMAT — madurez del proceso', 'Nominal', 4.68]];
const EM = [['RELY — fiabilidad', 'Alto', 1.10], ['CPLX — complejidad', 'Alto', 1.17], ['ACAP — analistas', 'Alto', 0.85], ['PCAP — programadores', 'Alto', 0.88], ['TOOL — herramientas', 'Alto', 0.90]];
const c2 = cocomo2(K, SF, EM);

// ---------- Calibración local ----------
const FACTOR = base.pmReal / inter.E;           // esfuerzo real / esfuerzo COCOMO
const PROD_COCOMO = SLOC / inter.E, PROD_REAL = SLOC / base.pmReal;
const costoCocomo = inter.E * PM_COSTO;

// ---------- Gráficas ----------
const miles = (v) => bs(v);
const chartTecho = barras('Costo total frente al techo de Bs 55 000', [
  { n: 'Escenario optimista', v: opt.total, c: '#38bdf8' },
  { n: 'Escenario base (propuesto)', v: base.total, c: '#0284c7' },
  { n: 'Escenario pesimista (con reserva)', v: pes.total, c: '#f97316' },
], miles, { marca: { v: TECHO, n: 'Techo Bs 55 000' } });
const chartRubros = barras('Composición del presupuesto base', [
  { n: 'Personal de desarrollo', v: base.dev, c: '#0369a1' },
  { n: 'Mantenimiento 6 meses', v: base.mant, c: '#0284c7' },
  { n: 'Herramientas de IA', v: base.ia, c: '#84cc16' },
  { n: 'Infraestructura y dominio', v: base.infra, c: '#f59e0b' },
  { n: 'Equipo y conectividad', v: base.equipo, c: '#94a3b8' },
  { n: 'Reserva de contingencia 15 %', v: base.reserva, c: '#f97316' },
], miles);
const chartCocomoVsReal = barras('Costo de personal: COCOMO frente al presupuesto realista', [
  { n: 'COCOMO 81 intermedio', v: costoCocomo, c: '#94a3b8' },
  { n: 'COCOMO II', v: c2.PM * PM_COSTO, c: '#94a3b8' },
  { n: 'Presupuesto realista (total)', v: base.total, c: '#0284c7' },
], miles, { marca: { v: TECHO, n: 'Techo' } });

// ---------- Cronograma ----------
const PERIODOS = [
  ['Semana 1 · G1', 'Modelo de amenazas, base de datos, autenticación y RBAC', 0.25],
  ['Semana 2 · G2', 'Alertas, borradores, firma aislada y WORM', 0.25],
  ['Semana 3 · G3', 'Confianza, revocación y verificación en la PWA', 0.25],
  ['Semana 4 · G4', 'Auditoría HMAC, pruebas P01–P16 y rendimiento', 0.25],
  ['Cierre (2 semanas)', 'Memoria, informes, video y defensa', 0.50],
];
let acum = 0;
const filasCrono = PERIODOS.map(([p, h, pm]) => { const c = pm * PM_COSTO; acum += c; return [p, h, n2(pm), ent(c), ent(acum)]; });

// ---------- HTML ----------
const logo = `data:image/png;base64,${readFileSync(join(root, 'apps/web/public/logo-alertasegura.png')).toString('base64')}`;
const pct = (x) => `${n1((x / TECHO) * 100)} %`;
const margen = TECHO - base.total;

const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Informe de costos realista y COCOMO — AlertaSegura</title><style>${css}</style></head><body>

<section class="portada">
  <img src="${logo}" alt="AlertaSegura"/>
  <div class="sup">INFORME TÉCNICO-ECONÓMICO</div>
  <h1>Presupuesto realista y estimación COCOMO</h1>
  <div class="sub">AlertaSegura — verificación criptográfica de alertas climáticas en el navegador del ciudadano (Bolivia)</div>
  <div class="techo">Techo presupuestario <b>Bs 55 000</b> · Presupuesto propuesto <b>${bs(base.total)}</b></div>
  <div class="meta">
    <div><b>Autor:</b> Jhamil Calixto Mamani Quea</div><div><b>Área:</b> Seguridad de la Información</div>
    <div><b>Propuesta:</b> Seguridad en 4 semanas (G1–G4)</div><div><b>Fecha:</b> 24 de noviembre de 2026</div>
    <div><b>Periodo de desarrollo:</b> 19-oct → 17-nov-2026</div><div><b>Modelos:</b> COCOMO 81 y COCOMO II, calibrados</div>
  </div>
</section>

<h1 style="margin-top:0">1. Resumen ejecutivo</h1>
<div class="kpis">
  ${kpi(bs(TECHO), 'Techo presupuestario', 'restricción de la propuesta')}
  ${kpi(bs(base.total), 'Presupuesto propuesto', `${pct(base.total)} del techo`)}
  ${kpi(bs(margen), 'Margen disponible', `${pct(margen)} del techo sin comprometer`)}
  ${kpi(`≈ ${n1(K)} KSLOC`, 'Tamaño medido', `${ARCHIVOS} archivos de producción`)}
  ${kpi(`${n1(inter.E)} PM`, 'COCOMO 81 (referencia)', `COCOMO II: ${n1(c2.PM)} PM`)}
  ${kpi(`${n1(base.pmReal)} PM`, 'Esfuerzo humano real', `factor de calibración ${n2(FACTOR)}`)}
</div>
<div class="callout ok"><b>Conclusión.</b> COCOMO, aplicado tal cual, estima ≈ ${n1(inter.E)} personas-mes (${bs(costoCocomo)}): el costo de que <i>un equipo humano tradicional</i> escriba ${n1(K)} KSLOC.
Ese número no cabe en un techo de ${bs(TECHO)} ni refleja cómo se construyó AlertaSegura. Se calibró el modelo con el esfuerzo humano real (${n1(base.pmReal)} PM, factor ${n2(FACTOR)}) y resulta un presupuesto de
<b>${bs(base.total)}</b>, que <b>cumple el techo con ${bs(margen)} de margen</b>. Incluso en el escenario pesimista, con la reserva incluida, el costo es ${bs(pes.total)}, todavía bajo el techo. El presupuesto es el de <b>una sola persona</b> que ejecuta todo el ciclo.</div>
${chartTecho}

<h1>2. Alcance y restricción presupuestaria</h1>
<p>La propuesta <i>AlertaSegura — Seguridad en 4 semanas</i> entrega un prototipo de publicación, firma y verificación local de alertas climáticas con cinco módulos (M1–M5) y 16 pruebas de seguridad (P01–P16) repartidas en cuatro gates (G1–G4).
La restricción dura es un <b>techo de ${bs(TECHO)}</b>. El presupuesto debe ser creíble —sin esconder rubros— y debe incluir lo que un proyecto de seguridad realmente necesita: operación de la infraestructura, mantenimiento tras la entrega y una reserva para imprevistos. Se presupuesta <b>una sola persona</b> (desarrollador-arquitecto de seguridad) que realiza desarrollo, pruebas, documentación y soporte; la verificación independiente se resuelve con las pruebas automáticas P01–P16.</p>
<table><thead><tr><th>Incluido en el presupuesto</th><th>No incluido</th></tr></thead><tbody><tr>
<td><ul><li>Desarrollo, pruebas y documentación a cargo de una persona (4 semanas + 2 de cierre)</li><li>Herramientas de IA durante el desarrollo</li><li>Hosting, dominio y TLS por 6 meses</li><li>Mantenimiento 6 meses tras la entrega (la misma persona)</li><li>Reserva de contingencia del 15 %</li></ul></td>
<td><ul><li>Auditoría o pentest externo (recomendado, ver §9)</li><li>Revisor técnico independiente</li><li>Integración con sistemas oficiales de protección civil</li><li>Despliegue con alta disponibilidad y carga real</li><li>Notificaciones push masivas / SMS</li><li>Campañas de difusión y capacitación de usuarios</li><li>Impuestos y facturación (según el régimen del contratante)</li></ul></td></tr></tbody></table>

<h1 class="pb">3. Medición del tamaño</h1>
<p><b>Método.</b> Líneas <b>no vacías</b> de los archivos versionados y también de los aún sin versionar (<code>git ls-files -c -o --exclude-standard</code>), sin <code>node_modules</code>, <code>dist</code>, <code>docs/</code>, evidencias, lockfiles, imágenes ni JSON.</p>
${tabla(['Componente', 'Ruta', { t: 'Archivos', r: 1 }, { t: 'SLOC', r: 1 }], [
  ...COMPONENTES.map((c) => [c[0], `<code>${c[1]}</code>`, String(c[2]), ent(c[3])]),
  ['<b>Código de producción</b>', '', String(ARCHIVOS), ent(SLOC), hl],
  ['Pruebas (unitarias, e2e, seguridad P01–P16, rendimiento)', '<code>*.test.*</code>, <code>tests/</code>', '86', ent(TESTS)],
  ['Scripts de informes, evidencias y video', '<code>scripts/</code>', '21', ent(SCRIPTS)],
])}
<p>COCOMO estima el <i>producto entregable</i>: la base es <b>K = ${n2(K)}</b> KSLOC. Las pruebas (${n1(TESTS / 1000)} KSLOC) y los scripts de evidencia no entran en la base; con las pruebas incluidas, COCOMO 81 subiría a ${n1(cocomo81(K + TESTS / 1000, MODOS['Semi-acoplado']).E)} PM.</p>

<h1>4. Estimación con COCOMO 81</h1>
<h2>4.1 Modo y ecuaciones</h2>
<p>Se usa el modo <b>semi-acoplado</b>: requisitos rígidos (ECDSA P-256, JCS RFC 8785, HMAC, WORM) con equipo pequeño y entorno conocido; no es orgánico (seguridad crítica) ni embebido (sin hardware ni tiempo real).</p>
<div class="eq">E = a · K<sup>b</sup> · EAF &nbsp;(personas-mes) &nbsp;·&nbsp; D = 2,5 · E<sup>c</sup> &nbsp;(meses) &nbsp;·&nbsp; P = E / D</div>
${tabla(['Modo', { t: 'Esfuerzo (PM)', r: 1 }, { t: 'Duración (meses)', r: 1 }, { t: 'Personas', r: 1 }, { t: 'Costo de personal', r: 1 }],
  Object.entries(basico).map(([n, r]) => n === 'Semi-acoplado'
    ? [`<b>${n}</b> (a=3,0 · b=1,12 · c=0,35)`, n1(r.E), n1(r.D), n1(r.P), bs(r.E * PM_COSTO), hl]
    : [n, n1(r.E), n1(r.D), n1(r.P), bs(r.E * PM_COSTO)]))}
<h2>4.2 COCOMO intermedio: atributos de costo</h2>
${tabla(['Atributo', 'Nivel', { t: 'Multiplicador', r: 1 }, 'Justificación'], DRIVERS.map((d) => [d[0], d[1], n2(d[2]), d[3]]))}
<div class="eq">EAF = 1,15 × 1,15 × 0,86 × 0,91 × 0,90 = <b>${EAF.toFixed(3).replace('.', ',')}</b></div>
${tabla([{ t: 'Esfuerzo (PM)', r: 1 }, { t: 'Duración (meses)', r: 1 }, { t: 'Personas', r: 1 }, { t: 'Costo de personal', r: 1 }],
  [[`<b>${n1(inter.E)}</b>`, `<b>${n1(inter.D)}</b>`, `<b>${n1(inter.P)}</b>`, `<b>${bs(costoCocomo)}</b>`, hl]])}

<h1 class="pb">5. Contraste con COCOMO II</h1>
<p>COCOMO II (Post-Architecture) sustituye el «modo» por cinco factores de escala que modifican el exponente, y usa multiplicadores de esfuerzo actualizados. Sirve como segunda opinión independiente de COCOMO 81.</p>
${tabla(['Factor de escala', 'Nivel', { t: 'Valor', r: 1 }], [...SF.map((s) => [s[0], s[1], n2(s[2])]), ['<b>Σ SF</b>', '', `<b>${n2(SF.reduce((a, s) => a + s[2], 0))}</b>`, hl]])}
${tabla(['Multiplicador de esfuerzo', 'Nivel', { t: 'Valor', r: 1 }], [...EM.map((s) => [s[0], s[1], n2(s[2])]), ['<b>Π EM</b> (resto nominal = 1,00)', '', `<b>${n2(c2.EM)}</b>`, hl]])}
<div class="eq">E = 0,91 + 0,01·ΣSF = <b>${n2(c2.E)}</b> &nbsp;·&nbsp; PM = 2,94 · EM · K<sup>E</sup> = <b>${n1(c2.PM)}</b> &nbsp;·&nbsp; TDEV = 3,67 · PM<sup>${n2(0.28 + 0.2 * (c2.E - 0.91))}</sup> = <b>${n1(c2.TDEV)} meses</b></div>
${tabla(['Modelo', { t: 'Esfuerzo (PM)', r: 1 }, { t: 'Duración (meses)', r: 1 }, { t: 'Personas', r: 1 }, { t: 'Costo de personal', r: 1 }], [
  ['COCOMO 81 intermedio', n1(inter.E), n1(inter.D), n1(inter.P), bs(costoCocomo)],
  ['COCOMO II Post-Architecture', n1(c2.PM), n1(c2.TDEV), n1(c2.P), bs(c2.PM * PM_COSTO)],
  [`Diferencia entre modelos`, `${n1(Math.abs(inter.E - c2.PM) / inter.E * 100)} %`, '', '', ''],
])}
<p>Ambos modelos coinciden en el orden de magnitud (≈ ${ent(Math.min(inter.E, c2.PM))}–${ent(Math.max(inter.E, c2.PM))} PM): la estimación de tamaño es consistente y no depende de un modelo concreto.</p>
${chartCocomoVsReal}

<h1>6. Calibración local: del estimado teórico al esfuerzo real</h1>
<p>COCOMO se calibró con proyectos de los años 70–90 construidos íntegramente por programadores humanos. AlertaSegura se construyó con <b>una sola persona</b> (desarrollador-arquitecto) que dirigía y revisaba, y agentes de IA que escribían el código bajo gates de aceptación. El método estándar para adaptar COCOMO a un entorno propio es un <b>factor de calibración local</b> = esfuerzo observado / esfuerzo estimado.</p>
${tabla(['Actividad de la persona (100 %)', { t: 'Personas-mes', r: 1 }, { t: 'Costo', r: 1 }, 'Qué cubre'], [
  ['Desarrollo y dirección técnica', n2(BASE.pmDev * 0.6), ent(BASE.pmDev * 0.6 * PM_COSTO), 'Dirección de agentes, revisión del código generado, gates G1–G4, integración'],
  ['Pruebas y verificación de seguridad', n2(BASE.pmDev * 0.2), ent(BASE.pmDev * 0.2 * PM_COSTO), 'P01–P16, caja negra, proxy hostil, revisión propia del modelo de amenazas'],
  ['Documentación, memoria y video', n2(BASE.pmDev * 0.2), ent(BASE.pmDev * 0.2 * PM_COSTO), 'Memoria técnica, informes semanales, video demostrativo, defensa'],
  ['<b>Esfuerzo humano de desarrollo</b>', `<b>${n2(base.pmReal)}</b>`, `<b>${ent(base.dev)}</b>`, '', hl],
])}
<div class="eq">Factor local = ${n2(base.pmReal)} PM real / ${n1(inter.E)} PM COCOMO = <b>${n2(FACTOR)}</b> &nbsp;(≈ ${n1(1 / FACTOR)}× menos esfuerzo humano)</div>
${tabla(['Indicador', { t: 'COCOMO 81', r: 1 }, { t: 'Real calibrado', r: 1 }], [
  ['Esfuerzo humano de desarrollo', `${n1(inter.E)} PM`, `${n1(base.pmReal)} PM`],
  ['Productividad', `${ent(PROD_COCOMO)} SLOC/PM`, `${ent(PROD_REAL)} SLOC/PM`],
  ['Duración', `${n1(inter.D)} meses`, '≈ 1 mes (4 sem.) + 2 sem. de cierre, 1 persona'],
])}
<div class="callout"><b>Advertencia honesta.</b> El factor ${n2(FACTOR)} no es una constante universal: parte de un esfuerzo humano <i>asumido</i> (no hay bitácora de horas). Su función es justificar por qué el presupuesto no es el de COCOMO sin calibrar. Si hay registros de horas reales, deben sustituir los valores de la tabla.</div>

<h1 class="pb">7. Presupuesto realista</h1>
<h2>7.1 Supuestos económicos (editar aquí)</h2>
${tabla(['Supuesto', 'Valor', 'Nota'], [
  ['Salario base mensual', bs(SAL), 'Supuesto. Perfil medio en Bolivia'],
  ['Cargas sociales y beneficios', `+${CARGAS * 100} % → <b>${bs(PM_COSTO)} / persona-mes</b>`, 'Supuesto. Costo cargado para el empleador'],
  ['Tipo de cambio', `Bs ${n2(TC)} por USD`, 'Oficial; solo afecta rubros en USD'],
  ['Hosting (VPS + base de datos)', `USD ${VPS_USD} / mes × ${MESES_INFRA} meses`, 'Supuesto. Prototipo desplegado 6 meses'],
  ['Dominio y certificado TLS', `USD ${DOMINIO_USD} / año`, 'Let’s Encrypt = 0'],
  ['Herramientas de IA', `USD ${BASE.iaUsd} / mes × 2 meses`, 'Supuesto. Reemplazar por el gasto real'],
  ['Equipo y conectividad', bs(EQUIPO), 'Uso proporcional de equipo, energía e internet'],
  ['Reserva de contingencia', `${CONT * 100} % del subtotal`, 'Mayor que el 10 % usual por no haber horas medidas'],
])}
<h2>7.2 Presupuesto base</h2>
${tabla(['Rubro', 'Cálculo', { t: 'Bs', r: 1 }, { t: '% del techo', r: 1 }], [
  ['Personal de desarrollo', `${n2(base.pmReal)} PM × ${ent(PM_COSTO)}`, ent(base.dev), pct(base.dev)],
  ['Mantenimiento 6 meses tras la entrega', `${n2(BASE.pmMant)} PM × ${ent(PM_COSTO)}`, ent(base.mant), pct(base.mant)],
  ['Herramientas de IA', `USD ${BASE.iaUsd} × 2 × ${n2(TC)}`, ent(base.ia), pct(base.ia)],
  ['Infraestructura y dominio', `USD ${VPS_USD}×${MESES_INFRA} + ${DOMINIO_USD}, × ${n2(TC)}`, ent(base.infra), pct(base.infra)],
  ['Equipo y conectividad', '', ent(base.equipo), pct(base.equipo)],
  ['<b>Subtotal</b>', '', `<b>${ent(base.subtotal)}</b>`, `<b>${pct(base.subtotal)}</b>`],
  ['Reserva de contingencia 15 %', 'Sobre el subtotal', ent(base.reserva), pct(base.reserva)],
  ['<b>TOTAL PROPUESTO</b>', `≈ USD ${ent(base.total / TC)}`, `<b>${ent(base.total)}</b>`, `<b>${pct(base.total)}</b>`, hl],
  ['<b>Margen frente al techo de Bs 55 000</b>', '', `<b>${ent(margen)}</b>`, `<b>${pct(margen)}</b>`, hl],
])}
${chartRubros}

<h1 class="pb">8. Cronograma y flujo de costos</h1>
<p>El costo de personal se reparte según el avance de los gates. Los demás rubros (hosting desde G3, herramientas durante todo el desarrollo) se detallan en §7.</p>
${tabla(['Periodo · Gate', 'Hito', { t: 'PM', r: 1 }, { t: 'Costo de personal (Bs)', r: 1 }, { t: 'Acumulado (Bs)', r: 1 }], [
  ...filasCrono,
  ['<b>Total desarrollo</b>', '', `<b>${n2(base.pmReal)}</b>`, `<b>${ent(base.dev)}</b>`, `<b>${ent(base.dev)}</b>`, hl],
])}

<h1>9. Análisis de sensibilidad y riesgos</h1>
<p>Se evalúan tres escenarios variando el esfuerzo de la persona y el gasto en IA y mantenimiento. La contingencia del 15 % existe para absorber justo el escenario pesimista.</p>
${tabla(['Escenario', { t: 'PM desarrollo', r: 1 }, { t: 'Subtotal (gasto)', r: 1 }, { t: 'Con reserva 15 %', r: 1 }, { t: 'vs. techo', r: 1 }], [
  ['Optimista (menos retrabajo)', n2(opt.pmReal), ent(opt.subtotal), ent(opt.total), `${ent(TECHO - opt.total)} de margen`],
  ['<b>Base (propuesto)</b>', n2(base.pmReal), ent(base.subtotal), ent(base.total), `${ent(margen)} de margen`, hl],
  ['Pesimista (+30 % esfuerzo, IA ×1,5, mantenimiento ×1,6)', n2(pes.pmReal), ent(pes.subtotal), ent(pes.total), `${ent(TECHO - pes.total)} de margen`],
])}
<div class="callout"><b>Regla de gobierno.</b> Con una sola persona, incluso el escenario pesimista con reserva (${bs(pes.total)}) deja ${bs(TECHO - pes.total)} bajo el techo. Ese margen permite, si el cliente lo exige, <b>contratar una auditoría externa puntual</b> (≈ Bs 6 000–8 000) sin superar los ${bs(TECHO)}.</div>
${tabla(['Riesgo', 'Impacto', 'Mitigación'], [
  ['Más retrabajo del previsto en criptografía o verificación', 'Alto en PM', 'Gates con pruebas P01–P16 automáticas; reserva 15 %'],
  ['El gasto en IA supera lo supuesto', 'Bajo (≈ Bs 4 200 en el pesimista)', 'Tope mensual de herramientas; revisar mes a mes'],
  ['Una sola persona: enfermedad o indisponibilidad', 'Alto en plazo', 'Gates con evidencia en el repositorio; documentación de operación; reserva de 15 %'],
  ['Sin revisor independiente (sesgo de autor)', 'Medio', 'Pruebas P01–P16 automáticas y reproducibles; margen para auditoría externa'],
  ['Tipo de cambio paralelo más alto', 'Bajo (solo rubros en USD ≈ Bs 4 600)', 'Contratar hosting y herramientas por adelantado'],
  ['Cambios de alcance tras G4', 'Medio', 'Controlar contra el techo; recortar mantenimiento primero'],
])}

<h1>10. Limitaciones</h1>
<ul>
<li><b>No hay bitácora de horas.</b> El esfuerzo humano de la persona es un supuesto razonado; el factor de calibración ${n2(FACTOR)} depende de él.</li>
<li><b>SLOC no vacías ≠ SLOC lógicas.</b> No se descontaron comentarios ni código generado (migraciones SQL, <code>schema.prisma</code>); COCOMO tiende a sobreestimar levemente.</li>
<li><b>El árbol de trabajo tiene cambios sin confirmar</b> (registro, recuperación, compartir alerta). Se midieron igualmente.</li>
<li><b>El PDF original de la propuesta no está en el repositorio.</b> Alcance y objetivos se tomaron de <code>docs/memoria/memoria-borrador.md</code>.</li>
<li><b>Salario, tipo de cambio, hosting y gasto en IA son supuestos</b> (§7.1). Los montos reales deben sustituirlos antes de presentar el documento.</li>
<li>COCOMO 81 tiene un error típico de ±25–30 %; COCOMO II, similar.</li>
</ul>

<h1>11. Reproducibilidad</h1>
<pre>git ls-files -c -o --exclude-standard 'apps/api/src/*.ts' | grep -v -E '\\.(test|spec)\\.ts$' | xargs cat | grep -c -v '^\\s*$'
node scripts/informe_costos/generate_presupuesto_real.mjs   # regenera este PDF (supuestos al inicio del script)</pre>
<p class="nota"><b>Referencias:</b> B. Boehm, <i>Software Engineering Economics</i>, Prentice-Hall, 1981 (COCOMO 81) · B. Boehm et al., <i>Software Cost Estimation with COCOMO II</i>, Prentice-Hall, 2000.</p>
</body></html>`;

const htmlPath = join(outDir, 'informe_costos_realista.html');
writeFileSync(htmlPath, html, 'utf8');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
await page.setContent(html, { waitUntil: 'load' });
const pdfPath = join(outDir, 'INFORME_COSTOS_REALISTA_COCOMO_ALERTASEGURA.pdf');
const pie = 'font-family: Segoe UI, Arial, sans-serif; font-size: 7.2pt; width: 100%; padding: 0 16mm; display: flex; justify-content: space-between; color: #64748b;';
await page.pdf({
  path: pdfPath, format: 'A4', printBackground: true,
  margin: { top: '18mm', bottom: '18mm', left: '16mm', right: '16mm' },
  displayHeaderFooter: true,
  headerTemplate: `<div style="${pie} border-bottom: 1px solid #e2e8f0; padding-bottom: 3px;"><span style="font-weight:700;color:#0f172a;">ALERTASEGURA · PRESUPUESTO REALISTA (1 PERSONA) Y COCOMO</span><span style="font-weight:700;color:#0284c7;">TECHO Bs 55 000</span></div>`,
  footerTemplate: `<div style="${pie} border-top: 1px solid #e2e8f0; padding-top: 3px;"><span>Autor: Jhamil Calixto Mamani Quea · Seguridad de la Información</span><span style="font-weight:bold;color:#0f172a;"><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
});
await browser.close();
console.log(`[OK] PDF: ${pdfPath} (${(statSync(pdfPath).size / 1024).toFixed(0)} KB)`);
console.log(`base=${ent(base.total)} subtotal=${ent(base.subtotal)} pes=${ent(pes.subtotal)}/${ent(pes.total)} opt=${ent(opt.total)} E81=${n1(inter.E)} E2=${n1(c2.PM)} factor=${n2(FACTOR)}`);
try { copyFileSync(pdfPath, join(homedir(), 'Downloads', 'INFORME_COSTOS_REALISTA_COCOMO_ALERTASEGURA.pdf')); console.log('[OK] Copia en Descargas'); } catch (e) { console.warn('[AVISO]', e.message); }
