import { esc, insignia, resumenG3 } from './datos.mjs';

export const INDICE = [
  ['cap-00', '00. Guía de lectura y alcance documental'],
  ['cap-01', '01. Presentación del sistema y delimitación de la Semana 3'],
  ['cap-02', '02. Requerimientos y trazabilidad'],
  ['cap-03', '03. Actores, permisos y casos de uso'],
  ['cap-04', '04. Arquitectura y límites de confianza'],
  ['cap-05', '05. Datos: auditoría con cadena HMAC'],
  ['cap-06', '06. Modelo estático: verificador, PWA y herramientas'],
  ['cap-07', '07. Modelos dinámicos: precedencia, verificación y offline'],
  ['cap-08', '08. Seguridad: amenazas T1–T11 y riesgos residuales'],
  ['cap-09', '09. Aseguramiento de calidad y evidencias del GATE G3'],
  ['cap-10', '10. Interfaz: los 6 estados y la evidencia visible'],
  ['cap-11', '11. Operación, reproducción y gestión de secretos'],
  ['cap-12', '12. Hallazgos, decisiones y estado del corte'],
  ['cap-13', '13. Glosario y bibliografía'],
  ['anx-a', 'Anexo A: Trazabilidad objetivos → requisitos → módulos → pruebas'],
  ['anx-b', 'Anexo B: Galería del verificador en Chrome (P04, P05, P06, P10)'],
  ['anx-c', 'Anexo C: Galería del ataque por proxy (P11, P06b)'],
  ['anx-d', 'Anexo D: Fichas técnicas de P06b, P08, P08b y P11'],
  ['anx-e', 'Anexo E: Salidas reales saneadas'],
];

export function renderCapitulos00_03(d) {
  const g3 = resumenG3(d);
  const g3ok = g3.filter((p) => p.ok).length;
  const nav = d.navegador.steps;
  const navOk = nav.filter((s) => s.result === 'OK').length;
  const modos = Object.values(d.proxy);
  const regTotal = d.g1.length + d.g2.length;
  const regOk = [...d.g1, ...d.g2].filter((r) => r.estado === 'APROBADO').length;
  const fecha = new Date(d.navegador.at).toLocaleDateString('es-BO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/La_Paz' });

  return `
  <div class="cover">
    <div class="cover-decor"></div>
    <div class="cover-top">
      <div class="cover-badge">Universidad Mayor de San Andrés · Carrera de Informática</div>
      <div class="cover-brand">
        <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="color: #38bdf8;">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>
        </svg>
        Alerta<span>Segura</span>
      </div>
    </div>
    <div class="cover-middle">
      <div class="cover-title">INFORME INTEGRAL DE INGENIERÍA Y ARQUITECTURA DE SOFTWARE — SEMANA 3</div>
      <div class="cover-subtitle">
        Verificador local en la PWA con seis estados y evidencia visible, modo sin conexión seguro, auditoría con cadena HMAC
        y checkpoint externo, ataque por proxy con CA de laboratorio y evaluación formal del GATE G3.
      </div>
    </div>
    <div class="cover-meta">
      <div class="meta-group"><span class="meta-label">Estudiante / Autor</span><span class="meta-value">Jhamil Calixto Mamani Quea</span></div>
      <div class="meta-group"><span class="meta-label">Mención Académica</span><span class="meta-value">Seguridad de la Información</span></div>
      <div class="meta-group"><span class="meta-label">Proyecto de Grado / Modalidad</span><span class="meta-value">Técnico Superior · Proyecto de Grado</span></div>
      <div class="meta-group"><span class="meta-label">Dictamen de Evaluación</span><span class="meta-value" style="color: #4ade80;">GATE G3 ${g3ok === g3.length ? 'APROBADO' : 'NO APROBADO'} (${g3ok}/${g3.length} pruebas)</span></div>
      <div class="meta-group"><span class="meta-label">Corte Técnico</span><span class="meta-value">${esc(fecha)} (rama ${esc(d.rama)}, commit ${esc(d.commit)})</span></div>
      <div class="meta-group"><span class="meta-label">Versión Documental</span><span class="meta-value">v3.0 · Generado desde las evidencias</span></div>
    </div>
    <div class="cover-footer">
      <span>AlertaSegura · Sistema web y PWA para alertas climáticas simuladas con firma digital</span>
      <span>La Paz, Bolivia · Noviembre 2026</span>
    </div>
  </div>

  <div class="page-break"></div>

  <div class="summary-grid">
    <div class="summary-card"><div class="number">${g3ok} / ${g3.length}</div><div class="label">Pruebas del GATE G3</div></div>
    <div class="summary-card"><div class="number">${navOk} / ${nav.length}</div><div class="label">Comprobaciones en Chrome</div></div>
    <div class="summary-card"><div class="number">${modos.filter((m) => m.status === 'APROBADO').length} / ${modos.length}</div><div class="label">Modos de ataque por proxy</div></div>
    <div class="summary-card"><div class="number">${regOk} / ${regTotal}</div><div class="label">Regresión G1 + G2</div></div>
  </div>

  <div class="callout-security">
    <strong>DICTAMEN DEL GATE G3 (SEMANA 3): ${g3ok === g3.length ? 'APROBADO' : 'NO APROBADO'}.</strong>
    ATLAS repitió las pruebas del navegador (P04, P05, P06, P10) y del proxy (P06b, P11) en un entorno propio, independiente de los
    de SHIRO y MOTO: API compilada con el rol PostgreSQL restringido <code>alertasegura_app</code>, firmante aislado, web de producción
    con service worker y manifiesto v2 emitido por la raíz real del laboratorio. P08 y P08b los ejecutó SHIRO sobre bases desechables;
    ATLAS revisó sus evidencias y comprobó la cadena real de la base principal con <code>audit:verify</code>. P15 se repitió dentro del
    contenedor Docker. Las cifras de este informe se leen de los archivos de evidencia al generarlo; no se escriben a mano.
  </div>

  <h1>Índice de Contenidos</h1>
  <ul class="toc-list">
    ${INDICE.map(([id, t]) => `<li class="toc-item"><a href="#${id}"><span class="toc-item-chapter">${esc(t)}</span><span class="toc-dots"></span><span class="toc-page">→</span></a></li>`).join('\n    ')}
  </ul>
  <p class="fuente">El índice es clicable en el PDF. A diferencia del informe de la semana 2, no muestra números de página escritos a mano que puedan quedar desfasados.</p>

  <div class="page-break"></div>

  <h1 id="cap-00">00. Guía de lectura y alcance documental</h1>
  <h2>00.1. Fuentes y orden de prioridad</h2>
  <ol>
    <li><strong>Alcance oficial:</strong> <code>AlertaSegura_Propuesta_Definitiva_Seguridad_4_Semanas.pdf</code>, secciones 07.2, 07.3, 09, 10 y 11
      (semana 3: D11–D15; GATE G3: P04, P05, P06, P06b, P08, P08b, P10 y P11).</li>
    <li><strong>Fuente de verdad técnica:</strong> la rama <code>${esc(d.rama)}</code> (commit <code>${esc(d.commit)}</code>, ${d.commitsSemana} commits sobre la semana 2) y las evidencias de <code>docs/evidence/g3/</code>.</li>
    <li><strong>Planificación:</strong> <code>docs/plan-semana3.md</code> (fases, prioridades, decisiones E-1 a E-6) y <code>docs/coordination/api-contract-semana3.md</code>.</li>
  </ol>

  <h2>00.2. Criterios de clasificación</h2>
  <ul>
    <li><span class="badge-ok">IMPLEMENTADO Y VERIFICADO</span>: código integrado y comprobado con pruebas reproducibles cuya evidencia está en el repositorio.</li>
    <li><span class="badge-partial">PARCIAL</span>: control implementado y probado; la prueba oficial que falta pertenece a un gate posterior.</li>
    <li><span class="badge-info">DECISIÓN / LÍMITE</span>: elección de diseño o límite aceptado y documentado.</li>
    <li><span class="badge-danger">PENDIENTE</span>: programado para la semana 4.</li>
  </ul>

  <h2>00.3. Síntesis del ciclo D11–D15</h2>
  <p>
    La semana 2 dejó alertas <strong>firmadas e inmutables</strong> en el servidor. La semana 3 traslada la decisión de confianza al
    <strong>receptor</strong>: el ciudadano abre <code>/alertas</code> y su navegador comprueba, sin creer a la API, la firma, la
    confianza de la clave, la vigencia, la cancelación y la frescura del estado. Además, la auditoría pasa de «no modificable» a
    «manipulación detectable», y se demuestra que un intermediario que altere la red no consigue que una alerta falsa parezca vigente.
  </p>

  <h2>00.4. Qué cambia respecto al corte de la Semana 2</h2>
  <table>
    <tr><th>Aspecto</th><th>Semana 2</th><th>Semana 3</th></tr>
    <tr><td>Quién decide el estado de una alerta</td><td>El servidor firma un ESTADO</td><td>El navegador, con <code>verifyAlerta</code> y la raíz anclada en el bundle</td></tr>
    <tr><td>Consulta ciudadana</td><td>API pública sin interfaz de verificación</td><td><code>/alertas</code> y <code>/alertas/:id</code> con panel de evidencia</td></tr>
    <tr><td>Sin conexión</td><td>Sin soporte</td><td>Service worker solo del shell; sin estado fresco → NO COMPROBABLE</td></tr>
    <tr><td>Auditoría</td><td>Append-only y rol SQL sin UPDATE/DELETE</td><td>Además, cadena HMAC con checkpoint externo y <code>audit:verify</code></td></tr>
    <tr><td>Atacante de red</td><td>No evaluado</td><td>Proxy de manipulación con 6 modos (P11, P06b)</td></tr>
  </table>

  <div class="page-break"></div>

  <h1 id="cap-01">01. Presentación del sistema y delimitación de la Semana 3</h1>
  <h2>1.1. Propósito</h2>
  <p>
    AlertaSegura es un prototipo académico que estudia si una PWA puede detectar localmente alertas climáticas simuladas
    <strong>manipuladas, vencidas, canceladas o firmadas con una clave revocada</strong> (pregunta central de la propuesta, §01).
    El contexto es Bolivia: nueve departamentos, fenómenos como granizada, helada, surazo o mazamorra, y niveles de alerta
    amarilla, naranja y roja. Ninguna alerta del prototipo es una comunicación oficial.
  </p>
  <h2>1.2. Entregables de la semana (§11)</h2>
  <table>
    <tr><th>Día</th><th>Entregable</th><th>Responsable</th><th>Estado</th></tr>
    <tr><td>D11</td><td>Librería <code>verifyAlerta</code>: función pura, precedencia fija y evidencia</td><td>MOTO</td><td>${insignia(true, 'VERIFICADO')}</td></tr>
    <tr><td>D12</td><td>Listado, detalle y evidencia en <code>/alertas</code></td><td>MOTO</td><td>${insignia(true, 'VERIFICADO')}</td></tr>
    <tr><td>D13</td><td>Caché solo del shell y modo sin conexión</td><td>MOTO</td><td>${insignia(true, 'VERIFICADO')}</td></tr>
    <tr><td>D14</td><td>HMAC encadenado y checkpoint externo</td><td>SHIRO</td><td>${insignia(true, 'VERIFICADO')}</td></tr>
    <tr><td>D15</td><td>Integración y proxy de manipulación</td><td>SHIRO + ATLAS</td><td>${insignia(true, 'VERIFICADO')}</td></tr>
  </table>
  <h2>1.3. Fuera de alcance de la semana</h2>
  <ul>
    <li><strong>P12</strong> (latencia de 1 y de 500 verificaciones) y <strong>P14</strong> (ventana de revocación y rotación): semana 4.</li>
    <li>Servidor que sirve una PWA maliciosa, dispositivo comprometido, superusuario con la clave HMAC y reloj del cliente alterado (§02).</li>
  </ul>

  <h1 id="cap-02">02. Requerimientos y trazabilidad</h1>
  <table>
    <tr><th>ID</th><th>Requerimiento (§05)</th><th>Cómo se cumple en la semana 3</th><th>Prueba</th></tr>
    <tr><td>RF08–09</td><td>Verificar manifiesto confiable, clave no revocada, firma, vencimiento y estado</td><td><code>verifyAlerta</code> en el navegador con la precedencia del capítulo 07</td><td>P04, P05, P10</td></tr>
    <tr><td>RF06–07</td><td>Cancelación por evento firmado; historial</td><td>Detalle con eventos aceptados y rechazados, con su motivo</td><td>P06, P06b</td></tr>
    <tr><td>RF10–12</td><td>Evidencia de verificación visible; auditoría de operaciones</td><td>Panel de evidencia con 7 comprobaciones; cadena HMAC</td><td>P08, P08b</td></tr>
    <tr><td>RNF08</td><td>Estado sin conexión seguro</td><td>Service worker solo del shell; NO COMPROBABLE sin un ESTADO fresco</td><td>P10</td></tr>
    <tr><td>RNF01</td><td>TLS de laboratorio</td><td>Demostración con certificado de mkcert (S3-44)</td><td>${d.tls.aprobada ? 'S3-44 ✓' : 'S3-44 ✗'}</td></tr>
    <tr><td>RNF02</td><td>Secretos fuera del repositorio y de la BD</td><td><code>AUDIT_HMAC_KEY</code> solo en <code>.env</code>; checkpoints y raíz fuera del repositorio</td><td>Escaneo de secretos</td></tr>
  </table>

  <h1 id="cap-03">03. Actores, permisos y casos de uso</h1>
  <table>
    <tr><th>Actor</th><th>Qué hace en la semana 3</th><th>Restricción</th></tr>
    <tr><td>Ciudadano (sin sesión)</td><td>Consulta <code>/alertas</code> y el detalle con su evidencia, también sin conexión</td><td>Solo lecturas públicas; nunca ve VIGENTE sin un ESTADO fresco</td></tr>
    <tr><td>Emisor A / B</td><td>Publica y cancela sus alertas desde la UI</td><td>Propiedad por <code>emisor_id</code> (P02c en regresión)</td></tr>
    <tr><td>Responsable del laboratorio</td><td><code>trust:renew</code>, <code>export-root-public</code>, <code>audit:checkpoint</code> y <code>audit:verify</code></td><td>Raíz y checkpoints fuera del repositorio</td></tr>
    <tr><td>Atacante de red (proxy con CA de laboratorio)</td><td>Altera mensaje, fecha o manifiesto; borra eventos; reproduce estados</td><td>No puede firmar ni cambiar la raíz anclada (P11, P06b)</td></tr>
    <tr><td>Atacante con acceso a la BD (rol propietario)</td><td>Desactiva triggers, altera, inserta o trunca la auditoría</td><td>Sin la clave HMAC no puede rehacer la cadena (P08, P08b)</td></tr>
  </table>
  <h2>3.1. Casos de uso críticos</h2>
  <table>
    <tr><th>Caso</th><th>Flujo principal</th><th>Resultado de seguridad</th></tr>
    <tr><td>CU-31 Verificar una alerta</td><td>La PWA descarga los sobres y el manifiesto → <code>verifyAlerta</code> → insignia + evidencia</td><td>${g3.find((p) => p.id === 'P04').ok ? 'Probado' : 'Falla'} con P04, P05, P06</td></tr>
    <tr><td>CU-32 Consultar sin red</td><td>El service worker sirve el shell → se verifica de nuevo la última copia → NO COMPROBABLE si caducó</td><td>Probado con P10</td></tr>
    <tr><td>CU-33 Auditar la bitácora</td><td><code>audit:checkpoint</code> periódico → <code>audit:verify</code> → código de salida 0/1/2</td><td>Probado con P08 y P08b</td></tr>
  </table>
  `;
}
