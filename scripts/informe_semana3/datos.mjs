// Datos del informe leídos de las evidencias reales y de Git: ningún resultado se escribe a mano.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function cargarDatos(root) {
  const ev = (p) => join(root, 'docs', 'evidence', 'g3', p);
  const json = (p) => JSON.parse(readFileSync(ev(p), 'utf8'));
  const git = (cmd) => execSync(`git ${cmd}`, { cwd: root, encoding: 'utf8' }).trim();

  const navegador = json('navegador/resultado.json');
  const recorrido = json('recorrido/resultado.json');
  const modos = ['pasar', 'alterar-mensaje', 'alterar-fecha', 'alterar-manifiesto', 'borrar-eventos', 'estado-antiguo'];
  const proxy = Object.fromEntries(modos.map((m) => [m, json(`proxy/resultado-${m}.json`)]));
  const regresion = (dir, ids) => ids.map((id) => {
    const r = json(`${dir}/${id}.json`);
    return { id, titulo: r.title, estado: r.status, total: r.steps.length, ok: r.steps.filter((s) => s.result === 'OK').length };
  });

  return {
    commit: git('rev-parse --short HEAD'),
    rama: git('branch --show-current'),
    commitsSemana: Number(git('rev-list --count feat/semana-2..HEAD')),
    navegador,
    recorrido,
    proxy,
    p08: json('P08.json'),
    p08b: json('P08b.json'),
    tls: json('S3-44-tls.json'),
    g1: regresion('regresion-g1', ['P01', 'P02a', 'P02b', 'P09']),
    g2: regresion('regresion-g2', ['P02c', 'P03', 'P06', 'P07', 'P15', 'P16']),
    auditoria: readFileSync(ev('audit-verify-principal.txt'), 'utf8').trim(),
    logProxy: readFileSync(ev('proxy/proxy-alterar-mensaje.log'), 'utf8').trim().split(/\r?\n/).slice(0, 6).join('\n'),
  };
}

/** Las 8 pruebas del GATE G3, cada una decidida por su evidencia. */
export function resumenG3(d) {
  const nav = (id) => { const p = pasosDe(d.navegador, id); return p.length > 0 && aprobados(p) === p.length; };
  const prx = (...modos) => modos.every((m) => d.proxy[m].status === 'APROBADO');
  return [
    { id: 'P04', titulo: 'Firma válida con clave revocada o ajena', esperado: 'NO CONFIABLE', ok: nav('P04'), fuente: 'navegador/resultado.json' },
    { id: 'P05', titulo: 'Reloj adelantado más allá de expira_en', esperado: 'VENCIDA, firma válida', ok: nav('P05'), fuente: 'navegador/resultado.json' },
    { id: 'P06', titulo: 'Cancelación válida / evento falsificado (PWA)', esperado: 'CANCELADA; evento falso rechazado', ok: nav('P06'), fuente: 'navegador/resultado.json' },
    { id: 'P06b', titulo: 'Proxy borra la cancelación o reproduce un ESTADO', esperado: 'Nunca VIGENTE con estado vencido; replay ≤ 10 min', ok: prx('borrar-eventos', 'estado-antiguo'), fuente: 'proxy/resultado-*.json' },
    { id: 'P08', titulo: 'Fila de auditoría alterada o insertada', esperado: 'MAC inválido detectado', ok: d.p08.aprobada === true, fuente: 'P08.json' },
    { id: 'P08b', titulo: 'Truncamiento de la bitácora', esperado: 'Detectado contra el checkpoint', ok: d.p08b.aprobada === true, fuente: 'P08b.json' },
    { id: 'P10', titulo: 'Sin Internet con una alerta vista antes', esperado: 'NO COMPROBABLE', ok: nav('P10'), fuente: 'navegador/resultado.json' },
    { id: 'P11', titulo: 'Proxy que altera respuestas de la API', esperado: 'MANIPULADA / NO COMPROBABLE; raíz intacta', ok: prx('pasar', 'alterar-mensaje', 'alterar-fecha', 'alterar-manifiesto'), fuente: 'proxy/resultado-*.json' },
  ];
}

/** Pasos de una prueba del recorrido del navegador (por id: BASE, P04…). */
export const pasosDe = (resultado, id) => resultado.steps.filter((s) => s.id === id);
export const aprobados = (pasos) => pasos.filter((s) => s.result === 'OK').length;

/** Escapa texto de las evidencias antes de insertarlo en el HTML. */
export const esc = (v) => String(v ?? '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export function imagen(root, relPath) {
  const full = join(root, relPath);
  if (!existsSync(full)) throw new Error(`Falta la imagen de evidencia: ${relPath}`);
  return `data:image/png;base64,${readFileSync(full).toString('base64')}`;
}

/** Insignia de estado de una prueba. */
export const insignia = (ok, texto) => `<span class="${ok ? 'badge-ok' : 'badge-danger'}">${esc(texto ?? (ok ? 'APROBADO' : 'NO APROBADO'))}</span>`;
