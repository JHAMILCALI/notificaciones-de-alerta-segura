#!/usr/bin/env node
/**
 * Video final de AlertaSegura (máx. 5 min), con narración y subtítulos sincronizados con la pantalla:
 *   1. Dramatización del problema (alerta falsa que circula por el celular).
 *   2. Caso de uso real, grabado en Chrome contra el sistema en marcha: emisor publica, ciudadano verifica,
 *      comparte, alteración (Manipulada), cancelación y auditoría.
 *   3. La tríada de la seguridad: cada pilar se enuncia con una diapositiva (cada frase revela su punto) y se
 *      DEMUESTRA EN VIVO en el sistema (roles y 403, laboratorio de firmas, límite de intentos y sin conexión).
 *
 * Sincronía: cada frase tiene `pre` (lleva la pantalla al estado que se va a describir; la voz espera) y `during`
 * (lo que ocurre mientras se habla). La voz de una frase empieza cuando `pre` terminó.
 *
 * Requisitos (no los arranca): PostgreSQL, firmante y API (perfil g2 de Docker) con manifiesto vigente que autorice
 * al emisor (`pnpm trust:renew`), y la web en :5173. Chrome, ffmpeg y la voz «Microsoft Helena» de Windows.
 * Publica alertas de simulacro con el emisor 1 (o el 2 si se agota su cuota). Las contraseñas se leen de .env y nunca se muestran ni se guardan.
 *
 * Uso: node scripts/video/grabar-video-triada.mjs [--out docs/video]
 * Salida: AlertaSegura-video-triada.mp4 y .srt (1280×720, con voz).
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const arg = (n, f) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : f; };
const root = resolve(import.meta.dirname, '..', '..');
const OUT = resolve(root, arg('--out', join('docs', 'video')));
const BASE = 'AlertaSegura-video-triada';
const WEB = 'http://localhost:5173';
const MAX_SEG = 295; // límite duro: 5 min con margen
mkdirSync(OUT, { recursive: true });

const env = Object.fromEntries(readFileSync(join(root, '.env'), 'utf8').split(/\r?\n/)
  .filter((l) => /^[A-Z_0-9]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const cred = (rol, def) => [env[`SEED_${rol}_EMAIL`] ?? def, env[`SEED_${rol}_PASSWORD`]];
const EMISOR = cred('ISSUER1', 'emisor1@alertasegura.local'); // la cuota de publicación es por emisor (10 por hora)
const AUDITOR = cred('AUDITOR', 'auditor@alertasegura.local');
for (const [r, [, p]] of Object.entries({ EMISOR, AUDITOR })) if (!p) throw new Error(`Falta la contraseña de ${r} en .env`);

const V = await import(pathToFileURL(join(root, 'packages', 'verification', 'dist', 'index.js')).href);
const { createHash } = await import('node:crypto');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const uniq = () => Math.random().toString(36).slice(2, 8);

if (!(await fetch(`${WEB}/api/v1/health`).then((r) => r.ok).catch(() => false))) {
  throw new Error(`No responde la web/API en ${WEB}: arranca Docker (perfil g2) y la web`);
}

// `tts` es lo que lee la voz (siglas deletreadas a mano); `c` es el subtítulo.
const TTS_FIX = [[/ECDSA/g, 'E C D S A'], [/HMAC/g, 'hache mac'], [/Argon2id/g, 'Argón dos i de'], [/HttpOnly/g, 'http only'], [/PWA/g, 'aplicación web']];
const ttsOf = (s) => TTS_FIX.reduce((t, [re, to]) => t.replace(re, to), s);

// ====================== HTML de la dramatización y de la tríada ======================
const logo = `data:image/png;base64,${readFileSync(join(root, 'apps', 'web', 'public', 'logo-alertasegura.png')).toString('base64')}`;
const BASE_CSS = `*{box-sizing:border-box}html,body{margin:0;width:1280px;height:720px;overflow:hidden;font-family:"Segoe UI",system-ui,Arial,sans-serif;color:#f8fafc}`;

const DRAMA_HTML = `<!doctype html><meta charset=utf-8><style>${BASE_CSS}
body{background:radial-gradient(circle at 30% 20%,#1e293b,#020617 70%)}
body.alarma::after{content:"";position:fixed;inset:0;box-shadow:inset 0 0 160px 40px rgba(220,38,38,.55);animation:pulso 1.2s infinite alternate;pointer-events:none}
@keyframes pulso{from{opacity:.25}to{opacity:1}}
.tag{position:absolute;top:22px;left:28px;letter-spacing:.2em;font-size:13px;color:#fca5a5;border:1px solid #7f1d1d;padding:5px 12px;border-radius:99px;background:#450a0a99}
.left{position:absolute;left:70px;top:210px;width:560px}
#clock{font-size:104px;font-weight:700;letter-spacing:-.02em;transition:color .6s}
#sub{font-size:24px;color:#94a3b8;margin-top:4px}
#meta{margin-top:34px;font-size:30px;line-height:1.35;color:#e2e8f0;min-height:120px;transition:opacity .5s;opacity:0}
#meta.show{opacity:1}#meta b{color:#fca5a5}
.phone{position:absolute;right:120px;top:36px;width:350px;height:640px;border-radius:44px;background:#0b141a;border:10px solid #1f2937;box-shadow:0 30px 80px #000a;overflow:hidden;display:flex;flex-direction:column}
.notch{align-self:center;width:120px;height:22px;background:#1f2937;border-radius:0 0 16px 16px}
.head{padding:12px 16px;background:#202c33;font-size:16px;font-weight:600;display:flex;gap:10px;align-items:center}
.head small{display:block;font-weight:400;color:#8696a0;font-size:12px}
.av{width:36px;height:36px;border-radius:50%;background:#475569;display:grid;place-items:center}
#chat{flex:1;padding:12px;display:flex;flex-direction:column;justify-content:flex-end;gap:9px;background:#0b141a}
.m{max-width:88%;padding:9px 12px;border-radius:12px;font-size:15px;line-height:1.3;background:#202c33;align-self:flex-start;animation:entra .35s ease-out}
.m .q{font-size:11px;color:#8696a0;margin-bottom:3px}
.m.red{background:#7f1d1d;border:1px solid #dc2626}.m.red .q{color:#fecaca}
.m.me{align-self:flex-end;background:#005c4b}
.m.ok{background:#14532d}
@keyframes entra{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
.type{height:30px;padding:0 16px;font-size:13px;color:#8696a0;background:#0b141a}
.bar{padding:10px 14px;background:#202c33;font-size:14px;color:#8696a0}
#final{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 40%,#0f2a4a,#020617 75%);text-align:center}
#final.show{display:flex;animation:fade .9s}
#final img{width:170px;height:auto;background:#fff;padding:18px;border-radius:30px;box-shadow:0 10px 40px #0008}
#final h1{font-size:60px;margin:22px 0 8px}#final p{font-size:25px;color:#bae6fd;margin:0;max-width:760px}
@keyframes fade{from{opacity:0}to{opacity:1}}
</style>
<div class=tag>DRAMATIZACIÓN</div>
<div class=left><div id=clock>03:12 a. m.</div><div id=sub>Madrugada · Cochabamba</div><div id=meta></div></div>
<div class=phone><div class=notch></div>
<div class=head><div class=av>👥</div><div>Vecinos del barrio<small>214 participantes</small></div></div>
<div id=chat></div><div class=type id=typ></div><div class=bar>Escribe un mensaje</div></div>
<div id=final><img src="${logo}"><h1>AlertaSegura</h1><p>Alertas oficiales que se verifican solas, en tu propio navegador.</p></div>
<script>
window.msg=(t,cls,q)=>{const d=document.createElement('div');d.className='m '+(cls||'');d.innerHTML=(q?'<div class=q>'+q+'</div>':'')+t;document.getElementById('chat').appendChild(d)};
window.meta=(h)=>{const m=document.getElementById('meta');m.innerHTML=h;m.classList.add('show')};
window.typ=(t)=>{document.getElementById('typ').textContent=t};
window.alarma=()=>document.body.classList.add('alarma');
window.final=()=>{document.body.classList.remove('alarma');document.getElementById('final').classList.add('show')};
</script>`;

// Cada pilar: título, lema, viñetas (una por frase de voz) y la etiqueta de lo que se verá en vivo.
const PILARES = {
  c: { n: 'Confidencialidad', k: '#3b82f6', lema: 'Que solo accedan quienes deben.', vio: 'Lo comprobamos en vivo ▸',
    b: ['Contraseñas guardadas con Argon2id', 'Sesión en cookie HttpOnly, SameSite estricta', 'Roles: el ADMIN no publica · el AUDITOR no modifica', 'Clave del firmante aislada en su contenedor'] },
  i: { n: 'Integridad', k: '#10b981', lema: 'Que nada cambie sin que se note.', vio: 'Lo comprobamos en vivo ▸',
    b: ['Firma ECDSA P-256 sobre JSON canónico (JCS)', 'Verificación local, en el navegador del ciudadano', 'Base de datos sin UPDATE ni DELETE sobre lo publicado', 'Bitácora de auditoría con HMAC encadenado'] },
  d: { n: 'Disponibilidad', k: '#f59e0b', lema: 'Que el servicio responda y no se abuse.', vio: 'Lo comprobamos en vivo ▸',
    b: ['Límites de intentos y cuotas de publicación', 'PWA con copia para consultar sin red', '500 alertas verificadas en menos de 1 s en Chrome (p50 650 ms)'] },
};
const panel = (id) => { const p = PILARES[id]; return `<section class="panel" id="p-${id}" style="--k:${p.k}"><h2>${p.n}</h2><div class=lema>${p.lema}</div><ul>${p.b.map((t, i) => `<li data-s="${i}">${t}</li>`).join('')}</ul><div class=vio>${p.vio}</div></section>`; };
const TRIADA_HTML = `<!doctype html><meta charset=utf-8><style>${BASE_CSS}
body{background:radial-gradient(circle at 25% 40%,#14213d,#020617 75%)}
.t{position:absolute;left:46px;top:56px;font-size:15px;letter-spacing:.2em;color:#93c5fd}
svg{position:absolute;left:30px;top:120px}
.node{transition:all .5s;opacity:.45}.node.on{opacity:1;filter:drop-shadow(0 0 18px currentColor)}
.panel{position:absolute;left:560px;top:100px;width:670px;display:none}
.panel.on{display:block;animation:in .6s}
@keyframes in{from{opacity:0;transform:translateX(30px)}to{opacity:1;transform:none}}
.panel h2{font-size:54px;margin:0;color:var(--k)}
.lema{font-size:24px;color:#cbd5e1;margin:6px 0 24px}
ul{list-style:none;padding:0;margin:0}
li{font-size:25px;line-height:1.3;padding:14px 20px;margin-bottom:12px;border-left:6px solid var(--k);background:#ffffff0d;border-radius:0 12px 12px 0;opacity:0;transform:translateX(24px);transition:all .6s}
li.show{opacity:1;transform:none}
.vio{margin-top:12px;display:inline-block;font-size:19px;padding:8px 16px;border-radius:99px;background:var(--k);color:#fff;opacity:0;transition:opacity .6s}.vio.show{opacity:1}
#cierre{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 40%,#0f2a4a,#020617 75%);text-align:center}
#cierre.show{display:flex;animation:in .9s}
#cierre img{width:130px;background:#fff;padding:14px;border-radius:26px}#cierre h1{font-size:54px;margin:18px 0 6px}#cierre p{font-size:30px;color:#bae6fd;margin:0}
</style>
<div class=t>LA TRÍADA DE LA SEGURIDAD</div>
<svg width="500" height="470" viewBox="0 0 500 470" font-family="Segoe UI,Arial">
<polygon points="250,70 430,380 70,380" fill="#ffffff08" stroke="#475569" stroke-width="3"/>
<g class="node" id="n-c" style="color:#3b82f6"><circle cx="250" cy="70" r="52" fill="#3b82f6"/><text x="250" y="88" text-anchor="middle" font-size="52" font-weight="700" fill="#fff">C</text><text x="250" y="152" text-anchor="middle" font-size="22" fill="#93c5fd">Confidencialidad</text></g>
<g class="node" id="n-i" style="color:#10b981"><circle cx="430" cy="380" r="52" fill="#10b981"/><text x="430" y="398" text-anchor="middle" font-size="52" font-weight="700" fill="#fff">I</text><text x="430" y="460" text-anchor="middle" font-size="22" fill="#6ee7b7">Integridad</text></g>
<g class="node" id="n-d" style="color:#f59e0b"><circle cx="70" cy="380" r="52" fill="#f59e0b"/><text x="70" y="398" text-anchor="middle" font-size="52" font-weight="700" fill="#fff">D</text><text x="70" y="460" text-anchor="middle" font-size="22" fill="#fcd34d">Disponibilidad</text></g>
<text x="250" y="262" text-anchor="middle" font-size="30" font-weight="600" fill="#e2e8f0">AlertaSegura</text></svg>
${panel('c')}${panel('i')}${panel('d')}
<div id=cierre><img src="${logo}"><h1>AlertaSegura</h1><p>Si no se puede probar, no se afirma.</p></div>
<script>
window.todos=()=>['c','i','d'].forEach(k=>document.getElementById('n-'+k).classList.add('on'));
window.pilar=(k)=>{['c','i','d'].forEach(x=>{document.getElementById('n-'+x).classList.toggle('on',x===k);document.getElementById('p-'+x).classList.toggle('on',x===k)})};
window.punto=(k,i)=>{const p=document.getElementById('p-'+k);if(i==='vio')p.querySelector('.vio').classList.add('show');else p.querySelector('[data-s="'+i+'"]').classList.add('show')};
window.cierre=()=>document.getElementById('cierre').classList.add('show');
</script>`;

// ====================== Utilidades de pantalla ======================
let pg; // página grabada
const E = {}; // estado compartido entre escenas
const ev = (fn, ...a) => async () => { await pg.evaluate(fn, ...a); };

async function mover(loc, clic = true) {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  const x = b.x + Math.min(b.width / 2, 120), y = b.y + Math.min(b.height / 2, 24);
  await pg.mouse.move(x, y, { steps: 24 });
  await sleep(280);
  if (clic) { await pg.mouse.down(); await pg.mouse.up(); }
  await sleep(220);
}
async function smoothScroll(px) { for (let i = 0; i < 10; i++) { await pg.mouse.wheel(0, px / 10); await sleep(60); } }
const arriba = () => pg.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
const badge = (txt) => pg.locator('.alerta-estado .badge.estado', { hasText: txt }).first();
async function escribirLogin([correo, clave], delay = 40) {
  await mover(pg.locator('#login-email')); await pg.locator('#login-email').pressSequentially(correo, { delay });
  await mover(pg.locator('#login-password')); await pg.locator('#login-password').pressSequentially(clave, { delay });
  await mover(pg.locator('button[type=submit]')); await pg.waitForURL('**/admin', { timeout: 15000 });
}
/** Tarjeta con un resultado real (código HTTP, valor de document.cookie…) sobre la pantalla en vivo. */
async function mostrar(titulo, valor, color = '#34d399') {
  await pg.evaluate(([t, v, c]) => {
    document.getElementById('__res')?.remove();
    const d = document.createElement('div'); d.id = '__res';
    d.style.cssText = `position:fixed;right:28px;top:150px;z-index:2147483645;background:#020617ee;border:2px solid ${c};border-radius:14px;padding:16px 22px;max-width:520px;color:#fff;font:600 20px "Segoe UI",sans-serif;box-shadow:0 12px 40px #000a`;
    d.innerHTML = `<div style="font-size:14px;color:#94a3b8;margin-bottom:6px">${t}</div><div style="font:700 28px Consolas,monospace;color:${c}">${v}</div>`;
    document.documentElement.appendChild(d);
  }, [titulo, valor, color]);
}
const quitar = () => pg.evaluate(() => document.getElementById('__res')?.remove());

// ====================== Guion ======================
const escenas = [
  // ---------- 1. Dramatización ----------
  { chip: '', frases: [
    { c: 'Son las tres de la mañana. En el celular de doña Rosa llega un mensaje reenviado miles de veces: el río se desborda, hay que evacuar ahora.',
      pre: async () => { await pg.setContent(DRAMA_HTML); await sleep(500); },
      during: async () => { await sleep(1500); await pg.evaluate(() => { window.msg('🚨 <b>ALERTA</b>: el río se desborda en Cochabamba. <b>EVACUEN AHORA.</b> Reenvía a todos.', 'red', '↪ Reenviado muchas veces'); window.alarma(); window.meta('Mensaje <b>reenviado 2 184 veces</b>. ¿Quién lo envió?'); }); } },
    { c: 'Minutos después, otro grupo asegura que es falso y que nadie debe moverse.',
      during: async () => { await pg.evaluate(() => { window.msg('Es <b>FALSO</b>, no se muevan, no hay ninguna alerta.', 'ok', 'Don Mario'); window.typ('Lucía está escribiendo…'); }); } },
    { c: 'Y un tercero jura que lo vio en las noticias.',
      during: async () => { await pg.evaluate(() => { window.msg('Yo lo vi en las noticias, <b>evacuen</b>.', '', 'Lucía'); window.typ(''); }); } },
    { c: 'Doña Rosa no sabe a quién creerle. En una emergencia, una alerta falsa, o una verdadera pero alterada en el camino, puede costar vidas.',
      during: async () => { await sleep(1200); await pg.evaluate(() => { window.msg('¿A quién le creo? 😰', 'me', 'Doña Rosa'); window.meta('Sin una fuente que se pueda <b>comprobar</b>, cualquiera puede alterar un aviso… o inventarlo.'); document.getElementById('clock').style.color = '#fca5a5'; }); } },
    { c: 'Para eso existe AlertaSegura: alertas oficiales que se verifican solas, en tu propio navegador.',
      pre: async () => { await pg.evaluate(() => window.final()); await sleep(700); } },
  ] },

  // ---------- 2. Caso de uso ----------
  { chip: 'Caso de uso 1/7 · Consulta pública', frases: [
    { c: 'Así se ve AlertaSegura. El ciudadano entra sin cuenta, sin instalar nada, y consulta las alertas oficiales de Bolivia.',
      pre: async () => { await pg.goto(WEB + '/'); await pg.locator('h1').first().waitFor(); },
      during: async () => { await mover(pg.getByRole('link', { name: 'Consultar alertas' }).first(), false); await sleep(900); await smoothScroll(380); await sleep(1400); await arriba(); } },
  ] },
  { chip: 'Caso de uso 2/7 · El emisor inicia sesión', frases: [
    { c: 'Veamos un caso completo: una helada en el altiplano de Oruro. Primero, el emisor oficial inicia sesión con su cuenta.',
      pre: async () => { await pg.goto(WEB + '/login'); await pg.locator('#login-email').waitFor(); },
      during: async () => { await escribirLogin(EMISOR, 70); await pg.locator('#panel-title').waitFor(); await sleep(800); } },
  ] },
  { chip: 'Caso de uso 3/7 · Redactar y publicar', frases: [
    { c: 'Redacta la alerta: elige el tipo, helada,',
      pre: async () => { await pg.goto(WEB + '/admin/borradores'); await pg.locator('#new-draft-title').waitFor(); E.msg = `Helada de -12 °C en el altiplano de Oruro esta madrugada (simulacro ${uniq()}).`; },
      during: async () => { await mover(pg.locator('#draft-tipo'), false); await pg.selectOption('#draft-tipo', 'HELADA'); } },
    { c: 'el departamento, Oruro, y la severidad,',
      during: async () => { await mover(pg.locator('#draft-departamento'), false); await pg.selectOption('#draft-departamento', 'ORURO'); await sleep(500); await mover(pg.locator('#draft-severidad'), false); await pg.selectOption('#draft-severidad', 'AMARILLA'); } },
    { c: 'y escribe el mensaje.',
      during: async () => { await mover(pg.locator('#draft-mensaje')); await pg.locator('#draft-mensaje').pressSequentially(E.msg, { delay: 24 }); await mover(pg.locator('#draft-vigencia')); await pg.locator('#draft-vigencia').fill('12'); await sleep(300); } },
    { c: 'Al publicarla, un servicio firmante aislado la firma digitalmente con ECDSA. Nadie más tiene esa clave.',
      pre: async () => { await mover(pg.locator('form button[type=submit]')); E.item = pg.locator('.draft-list li', { hasText: E.msg }); await E.item.waitFor({ timeout: 10000 }); await sleep(500); },
      during: async () => {
        const [r] = await Promise.all([
          pg.waitForResponse((x) => /\/drafts\/[0-9a-f-]{36}\/publish$/.test(x.url()) && x.request().method() === 'POST'),
          mover(E.item.getByRole('button', { name: /Publicar borrador/ })),
        ]);
        if (r.status() !== 201) throw new Error(`Publicar falló (${r.status()}): ¿firmante y manifiesto en marcha?`);
        E.id = (await r.json()).alerta.id;
        await pg.locator('p.alert.ok code').waitFor({ timeout: 15000 }); await sleep(1500);
      } },
  ] },
  { chip: 'Caso de uso 4/7 · El ciudadano verifica', frases: [
    { c: 'Ahora el ciudadano la consulta. Su navegador, no el servidor, comprueba la firma, la clave, la vigencia y la frescura.',
      pre: async () => { await pg.goto(`${WEB}/alertas/${E.id}`); await pg.getByRole('heading', { name: 'Evidencia de verificación' }).waitFor({ timeout: 20000 }); await badge('Vigente').waitFor({ timeout: 20000 }); },
      during: async () => { await sleep(1600); await pg.getByRole('heading', { name: 'Evidencia de verificación' }).scrollIntoViewIfNeeded(); await smoothScroll(250); } },
    { c: 'Siete comprobaciones en verde: la alerta está vigente.',
      during: async () => { await smoothScroll(260); await sleep(900); } },
  ] },
  { chip: 'Caso de uso 5/7 · Compartir por enlace o QR', frases: [
    { c: 'Cualquier ciudadano puede compartir la alerta con un enlace o un código QR.',
      pre: async () => { await pg.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: WEB }); await arriba(); await sleep(700); await pg.locator('#compartir-title').scrollIntoViewIfNeeded(); await smoothScroll(120); },
      during: async () => { await sleep(1200); await mover(pg.getByRole('button', { name: 'Copiar enlace' })); await pg.getByText('Enlace copiado.').waitFor({ timeout: 8000 }); E.enlace = await pg.evaluate(() => navigator.clipboard.readText()); await sleep(900); } },
    { c: 'Quien lo recibe, aunque sea por WhatsApp, la vuelve a verificar en su propio navegador: una alerta falsa no tiene una firma válida.',
      pre: async () => { await pg.goto(WEB + '/v'); await pg.locator('#enlace-alerta').waitFor(); await mover(pg.locator('#enlace-alerta')); await pg.locator('#enlace-alerta').fill(E.enlace); await sleep(500); },
      during: async () => { await sleep(2500); await mover(pg.getByRole('button', { name: 'Verificar' }).first()); await pg.getByText(/Vigente/).first().waitFor({ timeout: 20000 }); await sleep(1200); } },
  ] },
  { chip: 'Ataque · Alguien altera el mensaje en el camino', frases: [
    { c: '¿Y si alguien, en el camino, cambia el mensaje?',
      pre: async () => { await pg.goto(`${WEB}/alertas/${E.id}`); await badge('Vigente').waitFor({ timeout: 20000 }); },
      during: async () => { await sleep(1800); } },
    { c: 'La firma deja de coincidir: el sistema marca la alerta como manipulada y se niega a mostrar el texto falso.',
      pre: async () => {
        const url = `**/api/v1/alerts/${E.id}`; E.urlAtaque = url;
        await pg.route(url, async (route) => {
          const response = await route.fetch(); const json = await response.json();
          const payload = JSON.parse(Buffer.from(json.alerta.alerta.payload_canonico, 'base64url').toString('utf8'));
          payload.mensaje = 'Evacuen de inmediato hacia el río (mensaje alterado por un intermediario).';
          const bytes = Buffer.from(V.canonicalize(payload), 'utf8');
          json.alerta.alerta = { ...json.alerta.alerta, payload_canonico: bytes.toString('base64url'), hash_payload: createHash('sha256').update(bytes).digest('hex') };
          await route.fulfill({ response, json });
        });
        await pg.goto(`${WEB}/alertas/${E.id}`); await badge('Manipulada').waitFor({ timeout: 20000 });
      },
      during: async () => { await sleep(1500); await pg.getByRole('heading', { name: 'Evidencia de verificación' }).scrollIntoViewIfNeeded(); await smoothScroll(300); await sleep(1500); await pg.unroute(E.urlAtaque); } },
  ] },
  { chip: 'Caso de uso 6/7 · Cancelación firmada', frases: [
    { c: 'Cuando la emergencia termina, el emisor la cancela con un evento firmado,',
      pre: async () => { await pg.goto(WEB + '/admin/borradores'); E.item = pg.locator('.draft-list li', { hasText: E.msg }); await E.item.waitFor({ timeout: 10000 }); },
      during: async () => { await mover(E.item.getByRole('button', { name: /Cancelar la alerta/ })); await mover(E.item.getByRole('button', { name: 'Sí, cancelar alerta' })); await E.item.getByText('Cancelada').waitFor({ timeout: 15000 }); await sleep(600); } },
    { c: 'y el ciudadano ve cancelada, con su historial.',
      pre: async () => { await pg.goto(`${WEB}/alertas/${E.id}`); await badge('Cancelada').waitFor({ timeout: 20000 }); },
      during: async () => { await sleep(1200); await smoothScroll(300); await sleep(900); } },
  ] },
  { chip: 'Caso de uso 7/7 · Auditoría encadenada', frases: [
    { c: 'Ahora entra el auditor, con su propia cuenta.',
      pre: async () => { await pg.context().clearCookies(); await pg.goto(WEB + '/login'); await pg.locator('#login-email').waitFor(); },
      during: async () => { await escribirLogin(AUDITOR, 55); await pg.locator('#panel-title').waitFor(); } },
    { c: 'Cada acción queda en una bitácora encadenada con HMAC.',
      pre: async () => { await pg.goto(WEB + '/admin/auditoria'); await pg.locator('#audit-title').waitFor(); },
      during: async () => { await sleep(1200); await smoothScroll(220); await sleep(700); await arriba(); } },
    { c: 'Con un clic, verifica que nadie la haya alterado.',
      during: async () => { await mover(pg.getByRole('button', { name: 'Verificar cadena de auditoría' })); await pg.getByText(/Cadena íntegra|Se detectaron problemas/).first().waitFor({ timeout: 30000 }); await sleep(1500); } },
  ] },

  // ---------- 3. Tríada: enunciado + demostración en vivo ----------
  { chip: '', frases: [
    { c: 'Para cerrar, la tríada de la seguridad: confidencialidad, integridad y disponibilidad.',
      pre: async () => { await pg.setContent(TRIADA_HTML); await sleep(400); }, during: ev(() => window.todos()) },
  ] },
  // Confidencialidad
  { chip: '', frases: [
    { c: 'Confidencialidad: que solo accedan quienes deben.',
      pre: async () => { await pg.setContent(TRIADA_HTML); await sleep(300); await pg.evaluate(() => window.pilar('c')); } },
    { c: 'Las contraseñas se guardan con Argon2id,', during: ev(() => window.punto('c', 0)) },
    { c: 'la sesión viaja en una cookie HttpOnly,', during: ev(() => window.punto('c', 1)) },
    { c: 'cada rol ve solo lo suyo,', during: ev(() => window.punto('c', 2)) },
    { c: 'y la clave del firmante vive aislada en su propio contenedor.', during: ev(() => { window.punto('c', 3); window.punto('c', 'vio'); }), cola: 600 },
  ] },
  { chip: 'Tríada · Confidencialidad, en vivo', frases: [
    { c: 'En vivo: el auditor entra a su panel. Solo puede leer y verificar.',
      pre: async () => { await pg.goto(WEB + '/admin'); await pg.locator('#panel-title').waitFor(); },
      during: async () => { await sleep(1200); await smoothScroll(120); await sleep(1500); } },
    { c: 'Si intenta publicar de todos modos, la API lo rechaza: prohibido.',
      during: async () => {
        await sleep(600);
        const r = await pg.evaluate(async () => {
          const csrf = (await (await fetch('/api/v1/auth/csrf')).json()).csrfToken;
          const x = await fetch('/api/v1/drafts', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ tipo: 'HELADA', zona: { departamento: 'ORURO', municipio: null }, severidad: 'AMARILLA', mensaje: 'Prueba de permisos: un auditor no puede crear alertas.', vigenciaHoras: 12 }) });
          return { s: x.status };
        });
        if (r.s !== 403) throw new Error(`Se esperaba 403 y llegó ${r.s}`);
        await mostrar('POST /api/v1/drafts (como AUDITOR)', `${r.s} Forbidden`, '#f87171'); await sleep(900);
      } },
    { c: 'Y desde JavaScript, la cookie de sesión no se puede leer.',
      during: async () => { await quitar(); const ck = await pg.evaluate(() => document.cookie); if (/as_session|as_csrf/.test(ck)) throw new Error('document.cookie expone la sesión'); await mostrar('document.cookie', ck === '' ? '"" (vacío)' : '"…sin sesión"', '#34d399'); await sleep(900); } },
  ] },
  // Integridad
  { chip: '', frases: [
    { c: 'Integridad: que nada cambie sin que se note.',
      pre: async () => { await quitar().catch(() => {}); await pg.setContent(TRIADA_HTML); await sleep(300); await pg.evaluate(() => window.pilar('i')); } },
    { c: 'Cada alerta lleva una firma digital sobre bytes canónicos,', during: ev(() => window.punto('i', 0)) },
    { c: 'que se verifica en el navegador del ciudadano,', during: ev(() => window.punto('i', 1)) },
    { c: 'la base de datos no permite actualizar ni borrar lo publicado,', during: ev(() => window.punto('i', 2)) },
    { c: 'y la bitácora está encadenada.', during: ev(() => { window.punto('i', 3); window.punto('i', 'vio'); }), cola: 600 },
  ] },
  { chip: 'Tríada · Integridad, en vivo', frases: [
    { c: 'En vivo: el laboratorio verifica firmas reales con la criptografía del navegador.',
      pre: async () => { await pg.goto(WEB + '/laboratorio/criptografia'); await pg.getByTestId('baseline-summary').filter({ hasText: /verificados/ }).waitFor({ timeout: 20000 }); },
      during: async () => { await sleep(1500); await pg.getByTestId('baseline-summary').scrollIntoViewIfNeeded(); await smoothScroll(100); await sleep(900); } },
    { c: 'Basta alterar un solo campo, y la firma se rechaza.',
      during: async () => { await mover(pg.getByRole('button', { name: 'Alterar un campo' })); await sleep(500); await pg.getByTestId('lab-result').scrollIntoViewIfNeeded(); await sleep(1800); } },
  ] },
  // Disponibilidad
  { chip: '', frases: [
    { c: 'Disponibilidad: que el servicio responda y no se abuse.',
      pre: async () => { await pg.setContent(TRIADA_HTML); await sleep(300); await pg.evaluate(() => window.pilar('d')); } },
    { c: 'Hay límites de intentos contra el abuso,', during: ev(() => window.punto('d', 0)) },
    { c: 'la aplicación guarda copia para consultar sin red,', during: ev(() => window.punto('d', 1)) },
    { c: 'y verifica quinientas alertas en menos de un segundo en Chrome.', during: ev(() => { window.punto('d', 2); window.punto('d', 'vio'); }), cola: 600 },
  ] },
  { chip: 'Tríada · Disponibilidad, en vivo', frases: [
    { c: 'En vivo: alguien prueba contraseñas una y otra vez,',
      pre: async () => { await pg.context().clearCookies(); await pg.goto(WEB + '/login'); await pg.locator('#login-email').waitFor(); await mover(pg.locator('#login-email')); await pg.locator('#login-email').pressSequentially(`intruso-${uniq()}@ejemplo.bo`, { delay: 35 }); },
      during: async () => {
        for (let i = 1; i <= 5; i++) {
          await pg.locator('#login-password').fill(''); await pg.locator('#login-password').pressSequentially(`intento-${i}-x`, { delay: 30 });
          await pg.locator('button[type=submit]').click(); await pg.locator('form [role=alert]').filter({ hasText: /./ }).waitFor({ timeout: 8000 }); await sleep(450);
        }
      } },
    { c: 'y el sistema lo frena: demasiados intentos.',
      during: async () => { await pg.locator('#login-password').fill(''); await pg.locator('#login-password').pressSequentially('intento-6-x', { delay: 30 }); await pg.locator('button[type=submit]').click(); await pg.getByText(/Demasiados intentos/).first().waitFor({ timeout: 8000 }); await sleep(1400); } },
    { c: 'Y si se pierde la conexión,',
      pre: async () => { await pg.clock.install({ time: new Date() }); await pg.goto(`${WEB}/alertas/${E.id2}`); await badge('Vigente').waitFor({ timeout: 20000 }); },
      during: async () => { await sleep(900); await pg.context().setOffline(true); await sleep(700); } },
    { c: 'en lugar de arriesgarse, el sistema dice: no comprobable. Nunca vigente.',
      during: async () => { await pg.clock.fastForward(11 * 60 * 1000); await badge('No comprobable').waitFor({ timeout: 20000 }); await sleep(1800); } },
  ] },
  // Cierre
  { chip: '', frases: [
    { c: 'Esa es la idea de AlertaSegura: si no se puede probar, no se afirma. Gracias.',
      pre: async () => { await pg.context().setOffline(false); await pg.setContent(TRIADA_HTML); await sleep(300); await pg.evaluate(() => window.cierre()); await sleep(500); }, cola: 2500 },
  ] },
];

// ====================== Voz: un WAV por frase (Helena, es-ES) ======================
const trabajo = mkdtempSync(join(tmpdir(), 'video-triada-'));
const limpiar = () => rmSync(trabajo, { recursive: true, force: true });
process.on('exit', limpiar);
const frases = escenas.flatMap((e) => e.frases);
frases.forEach((f, i) => { f.file = join(trabajo, `f${String(i).padStart(2, '0')}.wav`); f.tts = ttsOf(f.c); });
writeFileSync(join(trabajo, 'frases.json'), JSON.stringify(frases.map((f) => ({ file: f.file, text: f.tts }))), 'utf8');
writeFileSync(join(trabajo, 'tts.ps1'), [
  'Add-Type -AssemblyName System.Speech',
  '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer',
  "$s.SelectVoice('Microsoft Helena Desktop')",
  '$s.Rate = 0',
  '$items = Get-Content -Raw -Encoding UTF8 $args[0] | ConvertFrom-Json',
  'foreach ($it in $items) { $s.SetOutputToWaveFile($it.file); $s.Speak($it.text); $s.SetOutputToNull() }',
].join('\r\n'));
const tts = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(trabajo, 'tts.ps1'), join(trabajo, 'frases.json')], { encoding: 'utf8' });
if (tts.status !== 0) throw new Error(`La voz falló:\n${tts.stderr}`);
for (const f of frases) {
  const d = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f.file], { encoding: 'utf8' });
  f.dur = parseFloat(d.stdout);
  if (!(f.dur > 0)) throw new Error(`No se pudo medir ${f.file}`);
}
const GAP = 0.3; // pausa mínima entre frases
console.log(`Narración: ${frases.length} frases, ${frases.reduce((s, f) => s + f.dur + GAP, 0).toFixed(0)} s de voz`);

// ====================== Preparación fuera de cámara ======================
const browser = await chromium.launch({ channel: 'chrome', headless: true });
{
  const ctx = await browser.newContext({ locale: 'es-BO' });
  const p = await ctx.newPage(); p.setDefaultTimeout(15000);
  await p.goto(`${WEB}/login`);
  await p.locator('#login-email').fill(EMISOR[0]); await p.locator('#login-password').fill(EMISOR[1]);
  await p.click('button[type=submit]'); await p.waitForURL('**/admin');
  E.id2 = await p.evaluate(async (b) => {
    const h = async () => ({ 'Content-Type': 'application/json', 'X-CSRF-Token': (await (await fetch('/api/v1/auth/csrf')).json()).csrfToken });
    const d = await fetch('/api/v1/drafts', { method: 'POST', headers: await h(), body: JSON.stringify(b) });
    if (d.status !== 201) throw new Error(`borrador ${d.status}`);
    const id = (await d.json()).draft.id;
    const r = await fetch(`/api/v1/drafts/${id}/publish`, { method: 'POST', headers: await h() });
    if (r.status !== 201) throw new Error(`publicar ${r.status}: ¿firmante y manifiesto en marcha?`);
    return (await r.json()).alerta.id;
  }, { tipo: 'LLUVIAS_INTENSAS', zona: { departamento: 'COCHABAMBA', municipio: 'Quillacollo' }, severidad: 'NARANJA', mensaje: `Lluvias intensas en Quillacollo durante las próximas horas (simulacro ${uniq()}).`, vigenciaHoras: 12 });
  await ctx.close();
}

// ====================== Grabación ======================
let capActual = '';
let chipActual = '';
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 }, locale: 'es-BO', serviceWorkers: 'allow',
});
await context.exposeFunction('__cap', () => capActual);
await context.exposeFunction('__chip', () => chipActual);
await context.addInitScript(() => {
  const css = `#__cap{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);max-width:1040px;padding:11px 22px;border-radius:12px;background:rgba(2,6,23,.86);color:#fff;font:600 21px/1.35 "Segoe UI",system-ui,sans-serif;text-align:center;z-index:2147483646;pointer-events:none;box-shadow:0 6px 24px #0008}
#__chip{position:fixed;left:16px;top:100px;padding:6px 14px;border-radius:99px;background:rgba(15,23,42,.9);color:#e2e8f0;font:600 14px "Segoe UI",system-ui,sans-serif;z-index:2147483646;pointer-events:none;border:1px solid #334155}
#__cur{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;transition:transform .02s}
#__rip{position:fixed;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:3px solid #38bdf8;z-index:2147483646;pointer-events:none;animation:__r .5s ease-out forwards}@keyframes __r{from{opacity:1;transform:scale(.3)}to{opacity:0;transform:scale(1.5)}}`;
  const ensure = (id, tag = 'div') => { let e = document.getElementById(id); if (!e && document.documentElement) { e = document.createElement(tag); e.id = id; document.documentElement.appendChild(e); } return e; };
  const style = () => { if (!document.getElementById('__st') && document.documentElement) { const s = document.createElement('style'); s.id = '__st'; s.textContent = css; document.documentElement.appendChild(s); } };
  setInterval(async () => {
    style();
    const c = ensure('__cap'), h = ensure('__chip'); if (!c || !h) return;
    try { const t = await window.__cap(); c.textContent = t; c.style.display = t ? 'block' : 'none'; const k = await window.__chip(); h.textContent = k; h.style.display = k ? 'block' : 'none'; } catch { /* navegando */ }
  }, 100);
  document.addEventListener('mousemove', (e) => {
    style(); const cur = ensure('__cur'); if (!cur) return;
    if (!cur.firstChild) cur.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M3 2l17 8-7.5 2L9 20z" fill="#fff" stroke="#0f172a" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    cur.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
  }, true);
  document.addEventListener('mousedown', (e) => { style(); const r = document.createElement('div'); r.id = '__rip'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.documentElement.appendChild(r); setTimeout(() => r.remove(), 600); }, true);
});

// Captura propia: el grabador de Playwright estira la línea de tiempo cuando el equipo va justo de RAM (305 s de video
// para 270 s reales) y la voz se desfasaba. Aquí cada fotograma se guarda con su hora real y el video se arma con ellas.
pg = await context.newPage();
pg.setDefaultTimeout(20000);
const cdp = await context.newCDPSession(pg);
const fotos = []; // { t: segundos desde epoch, file }
cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
  const file = join(trabajo, `fr${String(fotos.length).padStart(6, '0')}.jpg`);
  writeFileSync(file, Buffer.from(data, 'base64'));
  fotos.push({ t: metadata.timestamp, file });
  cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});
await pg.goto('about:blank');
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 85, maxWidth: 1280, maxHeight: 720, everyNthFrame: 1 });
const T0 = Date.now();
const el = () => (Date.now() - T0) / 1000;

const marcas = []; // frases con su instante de inicio, para mezclar el audio
for (const [n, esc] of escenas.entries()) {
  chipActual = esc.chip ?? '';
  for (const f of esc.frases) {
    try {
      if (f.pre) await f.pre(); // la pantalla llega al estado que se va a describir; la voz espera
      f.at = el(); marcas.push(f); capActual = f.c;
      await Promise.all([f.during ? f.during() : Promise.resolve(), sleep((f.dur + GAP) * 1000)]);
    } catch (e) { throw new Error(`Escena ${n + 1}, «${f.c.slice(0, 50)}…»: ${e.message}`); }
  }
  capActual = '';
  await sleep(esc.frases.at(-1).cola ?? 350);
  console.log(`  escena ${n + 1}/${escenas.length} lista · ${el().toFixed(0)} s`);
}
const total = el();
await cdp.send('Page.stopScreencast').catch(() => {});
await context.close();
await browser.close();
if (fotos.length < 10) throw new Error('No se capturaron fotogramas');
// Lista de fotogramas con su duración real (de su hora a la del siguiente); el último dura hasta el final.
const t0 = T0 / 1000;
const rel = fotos.map((x) => Math.max(0, x.t - t0));
const ruta = (x) => x.file.replaceAll('\\', '/');
let lista = '';
fotos.forEach((x, i) => {
  const fin = i + 1 < fotos.length ? rel[i + 1] : total + 0.3;
  lista += `file '${ruta(x)}'\nduration ${Math.max(0.001, fin - rel[i]).toFixed(4)}\n`;
});
lista += `file '${ruta(fotos.at(-1))}'\n`;
writeFileSync(join(trabajo, 'fotos.txt'), lista);
const webm = join(trabajo, 'video.mp4');
const mk = spawnSync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', join(trabajo, 'fotos.txt'), '-vf', 'fps=25,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', webm], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
if (mk.status !== 0) throw new Error(`ffmpeg (video) falló:\n${mk.stderr.slice(-1500)}`);
if (process.env.KEEP_VIDEO) copyFileSync(webm, process.env.KEEP_VIDEO); // solo para revisar
console.log(`Fotogramas: ${fotos.length} (${(fotos.length / total).toFixed(1)} por segundo reales)`);
console.log(`Grabado: ${total.toFixed(1)} s`);
if (total > MAX_SEG) throw new Error(`Dura ${total.toFixed(0)} s: pasa de ${MAX_SEG} s. Recorta frases o pausas`);

// ====================== Mezcla: video + voz → MP4, y subtítulos ======================
const mp4 = join(OUT, `${BASE}.mp4`);
const en = (m) => m.at; // los fotogramas llevan la hora real: voz y subtítulos usan el mismo reloj
const args = ['-y', '-i', webm];
marcas.forEach((m) => args.push('-i', m.file));
const filt = marcas.map((m, i) => `[${i + 1}:a]adelay=${Math.round(en(m) * 1000)}|${Math.round(en(m) * 1000)}[a${i}]`).join(';')
  + `;${marcas.map((_, i) => `[a${i}]`).join('')}amix=inputs=${marcas.length}:normalize=0:dropout_transition=0,volume=1.25,alimiter=limit=0.95[a]`;
args.push('-filter_complex', filt, '-map', '0:v', '-map', '[a]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-t', String(total + 0.3), mp4);
const mux = spawnSync('ffmpeg', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
if (mux.status !== 0) throw new Error(`ffmpeg falló:\n${mux.stderr.slice(-1500)}`);

const ts = (s) => { const ms = Math.round(s * 1000); const p = (n, w = 2) => String(n).padStart(w, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
writeFileSync(join(OUT, `${BASE}.srt`), marcas.map((m, i) => `${i + 1}\n${ts(en(m))} --> ${ts(en(m) + m.dur)}\n${m.c}\n`).join('\n'), 'utf8');
console.log(`Listo: ${mp4} (${total.toFixed(0)} s) y ${BASE}.srt`);
