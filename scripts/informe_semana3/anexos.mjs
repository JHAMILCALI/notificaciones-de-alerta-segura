import { esc, insignia } from './datos.mjs';

const figura = (src, pie) => `<div class="figure-box"><img src="${src}" alt="${esc(pie)}"/><div class="figure-caption">${pie}</div></div>`;

function ficha({ id, titulo, preparacion, pasos, esperado, observado, evidencia, ok, responsable = 'ATLAS (aceptación) · 2026-11-01' }) {
  return `<div class="no-break">
    <h2>Ficha técnica ${id}: ${titulo}</h2>
    <table>
      <tr><th style="width:22%">Campo</th><th>Detalle</th></tr>
      <tr><td>Preparación</td><td>${preparacion}</td></tr>
      <tr><td>Pasos</td><td>${pasos}</td></tr>
      <tr><td>Resultado esperado</td><td>${esperado}</td></tr>
      <tr><td>Resultado observado</td><td>${observado}</td></tr>
      <tr><td>Evidencia</td><td>${evidencia}</td></tr>
      <tr><td>Responsable · fecha</td><td>${responsable}</td></tr>
      <tr><td>Condición</td><td>${insignia(ok)}</td></tr>
    </table></div>`;
}

export function renderAnexos(d, img) {
  const vr = d.proxy['estado-antiguo'].ventana_replay;
  const tlsOk = d.tls.pasos.filter((p) => p.ok).length;
  const p08 = d.p08.verificadorTrasManipular;
  return `
  <div class="page-break"></div>
  <h1 id="anx-a">Anexo A: Trazabilidad objetivos → requisitos → módulos → pruebas</h1>
  <table>
    <tr><th>Objetivo (§01)</th><th>Requisitos</th><th>Módulo</th><th>Pruebas</th><th>Estado tras S3</th></tr>
    <tr><td>OE1 Amenazas altas con control y prueba</td><td>—</td><td>Transversal</td><td>Matriz T1–T11</td><td>${insignia(true, 'CUMPLIDO')}</td></tr>
    <tr><td>OE2 Autenticación, RBAC y propiedad</td><td>RF01–02</td><td>M1</td><td>P01, P02a–c, P09</td><td>${insignia(true, 'CUMPLIDO')}</td></tr>
    <tr><td>OE3 Publicación y cancelación firmadas</td><td>RF03–07</td><td>M2, M3</td><td>P03, P07, P13, P15, P16</td><td>${insignia(true, 'CUMPLIDO')}</td></tr>
    <tr><td>OE4 Confianza, revocación y rotación</td><td>RF08–09</td><td>M3</td><td>P04 ✓, P14</td><td><span class="badge-partial">PARCIAL (P14 en S4)</span></td></tr>
    <tr><td>OE5 Verificación local con estados y frescura</td><td>RF08–12, RNF08</td><td>M4</td><td>P03–P06b, P10, P11 ✓; P12</td><td><span class="badge-partial">PARCIAL (P12 en S4)</span></td></tr>
    <tr><td>OE6 Auditoría con manipulación detectable</td><td>RF10–12</td><td>M5</td><td>P08, P08b ✓; reporte P01–P16</td><td><span class="badge-partial">PARCIAL (reporte final en S4)</span></td></tr>
  </table>

  <div class="page-break"></div>
  <h1 id="anx-b">Anexo B: Galería del verificador en Chrome (P04, P05, P06, P10)</h1>
  <div class="galeria">
    ${figura(img.N04, 'P04 · Manifiesto que revoca la clave: NO CONFIABLE, sin contenido')}
    ${figura(img.N05, 'P04 · Evidencia: firma ✅ y clave ❌ «revocada»')}
    ${figura(img.N06, 'P05 · Reloj adelantado: VENCIDA')}
    ${figura(img.N07, 'P05 · Evidencia: firma ✅ y vigencia ❌')}
    ${figura(img.N09, 'P06 · Detalle público: CANCELADA con historial')}
    ${figura(img.N10, 'P06 · Evento falsificado rechazado con su motivo')}
    ${figura(img.N11, 'P10 · Sin red y con el ESTADO caducado: NO COMPROBABLE')}
    ${figura(img.N12, 'P10 · Recarga sin red: el shell sale del service worker')}
  </div>

  <div class="page-break"></div>
  <h1 id="anx-c">Anexo C: Galería del ataque por proxy (P11, P06b)</h1>
  <div class="galeria">
    ${figura(img.X1, '<code>pasar</code> (control): VIGENTE con 7 ✅')}
    ${figura(img.X2, 'P11 <code>alterar-mensaje</code>: MANIPULADA')}
    ${figura(img.X3, 'P11 <code>alterar-fecha</code>: MANIPULADA')}
    ${figura(img.X4, 'P11 <code>alterar-manifiesto</code>: NO COMPROBABLE')}
    ${figura(img.X5, 'P06b <code>borrar-eventos</code>: sigue CANCELADA por el ESTADO firmado')}
    ${figura(img.X6, 'P06b <code>estado-antiguo</code>: NO COMPROBABLE tras la ventana')}
  </div>

  <div class="page-break"></div>
  <h1 id="anx-d">Anexo D: Fichas técnicas de P06b, P08, P08b y P11</h1>
  ${ficha({
    id: 'P06b', titulo: 'Supresión de la cancelación y replay del ESTADO',
    preparacion: 'Alerta publicada por el emisor 1 del seed; proxy <code>tamper-proxy.mjs</code> en modo <code>borrar-eventos</code> o <code>estado-antiguo</code> delante de la web de producción; Chrome con <code>page.clock</code>.',
    pasos: 'Cancelar por la ruta directa → leer la alerta a través del proxy → avanzar el reloj de 30 s en 30 s y registrar cada lectura.',
    esperado: 'Sin eventos: CANCELADA por el ESTADO firmado. Con un ESTADO reproducido: nunca VIGENTE después de su caducidad; medir la ventana.',
    observado: `Sin eventos: CANCELADA. Con replay: VIGENTE hasta los ${vr.vigente_tras_cancelar_hasta_s} s (máximo teórico ${vr.maximo_teorico_s} s); NO COMPROBABLE desde los ${vr.primera_lectura_no_comprobable_a_los_s} s.`,
    evidencia: '<code>proxy/resultado-borrar-eventos.json</code>, <code>proxy/resultado-estado-antiguo.json</code>, logs del proxy y capturas.',
    ok: d.proxy['borrar-eventos'].status === 'APROBADO' && d.proxy['estado-antiguo'].status === 'APROBADO',
  })}
  ${ficha({
    id: 'P08', titulo: 'Fila de auditoría alterada e insertada',
    preparacion: 'Base desechable creada por el script, migrada, con 20 registros encadenados con una clave efímera que nunca se imprime.',
    pasos: 'Con el rol propietario: <code>DISABLE TRIGGER</code>, alterar la fila 10, insertar la 22, restaurar el trigger y ejecutar <code>audit:verify</code>.',
    esperado: 'El verificador detecta la MAC inválida de ambas filas.',
    observado: `exit ${p08.exitCode}; ${p08.problemas.map((p) => `<code>${esc(p.code)}@${esc(p.seq)}</code>`).join(', ')}.`,
    evidencia: '<code>docs/evidence/g3/P08.json</code>',
    ok: d.p08.aprobada === true,
    responsable: `SHIRO (ejecución) · ATLAS (revisión) · ${esc(String(d.p08.fecha).slice(0, 10))}`,
  })}
  ${ficha({
    id: 'P08b', titulo: 'Truncamiento de la bitácora',
    preparacion: 'Igual que P08, con un checkpoint guardado en el seq 21.',
    pasos: 'Borrar las últimas filas tras el checkpoint y ejecutar <code>audit:verify</code>. Control: la misma cadena sin checkpoint.',
    esperado: 'Truncamiento detectado contra el checkpoint.',
    observado: `exit ${d.p08b.verificadorTrasManipular.exitCode}; ${(d.p08b.verificadorTrasManipular.problemas ?? []).map((p) => `<code>${esc(p.code)}</code>`).join(', ')}. Límite documentado: sin checkpoint, la cadena truncada pasa.`,
    evidencia: '<code>docs/evidence/g3/P08b.json</code>',
    ok: d.p08b.aprobada === true,
    responsable: `SHIRO (ejecución) · ATLAS (revisión) · ${esc(String(d.p08b.fecha).slice(0, 10))}`,
  })}
  ${ficha({
    id: 'P11', titulo: 'Proxy con CA de laboratorio que altera la API',
    preparacion: 'Proxy delante de la web de producción; la PWA carga la raíz desde su propio bundle.',
    pasos: 'Modos <code>pasar</code>, <code>alterar-mensaje</code>, <code>alterar-fecha</code> y <code>alterar-manifiesto</code>; comparar el bundle servido por el proxy con el directo.',
    esperado: 'Firma rechazada (MANIPULADA) o NO COMPROBABLE; la clave de confianza no cambia.',
    observado: 'MANIPULADA con mensaje o fecha alterados; NO COMPROBABLE con el manifiesto alterado; bundle idéntico (mismo SHA-256) y raíz intacta en los 6 modos.',
    evidencia: `<code>proxy/resultado-*.json</code>; demostración TLS con mkcert: ${tlsOk}/${d.tls.pasos.length} pasos (<code>S3-44-tls.json</code>).`,
    ok: ['pasar', 'alterar-mensaje', 'alterar-fecha', 'alterar-manifiesto'].every((m) => d.proxy[m].status === 'APROBADO'),
  })}

  <div class="page-break"></div>
  <h1 id="anx-e">Anexo E: Salidas reales saneadas</h1>
  <h2>E.1. <code>pnpm audit:verify</code> sobre la base principal</h2>
  <pre>${esc(d.auditoria)}</pre>
  <h2>E.2. Registro del proxy en modo <code>alterar-mensaje</code> (primeras líneas)</h2>
  <pre>${esc(d.logProxy)}</pre>
  <h2>E.3. Informe del verificador tras la manipulación de P08</h2>
  <pre>${esc(JSON.stringify(p08.problemas, null, 2))}</pre>
  <p class="fuente">Estas salidas no contienen contraseñas, tokens de sesión, la clave HMAC ni claves privadas. Antes de generar el
    informe se escanearon con los valores secretos del <code>.env</code>.</p>
  `;
}
