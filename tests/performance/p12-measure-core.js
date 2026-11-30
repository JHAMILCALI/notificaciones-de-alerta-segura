// Núcleo de medición P12 (S4-11). JS plano para correr igual en Node y en una página de Chrome.
// Recibe ya cargados el verificador (`lib`), los datos y un reloj monotónico `now()` en ms.
// Nada de generar claves ni firmar aquí: los datos llegan listos y solo se cronometra la verificación.

export function stats(samples) {
  const s = [...samples].sort((a, b) => a - b);
  const rank = (p) => s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)]; // nearest-rank
  const mean = s.reduce((a, b) => a + b, 0) / s.length;
  return { n: s.length, min: s[0], p50: rank(0.5), p95: rank(0.95), max: s[s.length - 1], media: mean };
}

function check(item, res, where) {
  if (res.estado !== item.expected.estado || res.decidida_por !== item.expected.decidida_por) {
    throw new Error(`Medición inválida (${where}): ${item.id} dio ${res.estado}/${res.decidida_por}, se esperaba ${item.expected.estado}/${item.expected.decidida_por}`);
  }
}

async function individual(lib, items, now, { warmup, n }) {
  for (let i = 0; i < warmup; i++) check(items[i], await lib.verifyAlerta(items[i].input), 'calentamiento');
  const samples = [];
  const results = [];
  for (let i = 0; i < n; i++) {
    const item = items[(warmup + i) % items.length];
    const t0 = now();
    const res = await lib.verifyAlerta(item.input);
    samples.push(now() - t0);
    results.push([item, res]);
  }
  for (const [item, res] of results) check(item, res, 'individual');
  return { calentamiento: warmup, samples_ms: samples, stats_ms: stats(samples) };
}

async function batchOnce(lib, items, now, concurrent) {
  const t0 = now();
  const results = concurrent
    ? await Promise.all(items.map((it) => lib.verifyAlerta(it.input)))
    : await (async () => {
        const out = new Array(items.length);
        for (let i = 0; i < items.length; i++) out[i] = await lib.verifyAlerta(items[i].input);
        return out;
      })();
  const total = now() - t0;
  results.forEach((res, i) => check(items[i], res, 'lote'));
  return total;
}

async function batches(lib, items, now, reps, concurrent = false) {
  const calentamiento = await batchOnce(lib, items, now, concurrent); // descartado de las estadísticas
  const totals = [];
  for (let r = 0; r < reps; r++) totals.push(await batchOnce(lib, items, now, concurrent));
  return {
    alertas: items.length,
    lote_calentamiento_ms: calentamiento,
    totales_ms: totals,
    stats_ms: stats(totals),
    por_alerta_media_ms: stats(totals).media / items.length,
  };
}

/** Parte el coste por tramo del verificador usando sus propias funciones públicas (sin tocar verifyAlerta). */
async function segmentos(lib, items, now) {
  const first = items[0].input;
  const manifestPayload = JSON.parse(new TextDecoder().decode(lib.base64UrlToBytes(first.manifiesto.payload_canonico)));
  const signerJwk = manifestPayload.claves[0].jwk;
  const timeLoop = async (fn) => {
    await fn(items[0]); // calentamiento
    const t0 = now();
    for (const it of items) await fn(it);
    return now() - t0;
  };
  const manifiesto = await timeLoop(() =>
    lib.verifyManifest({ envelope: first.manifiesto, rootJwk: first.rootJwk, ahora: first.ahora, versionMinima: 0 }),
  );
  const alerta = await timeLoop((it) => lib.verifyDocument({ envelope: it.input.alerta, jwk: signerJwk, tipoEsperado: 'ALERTA' }));
  const estado = await timeLoop((it) => lib.verifyDocument({ envelope: it.input.estado, jwk: signerJwk, tipoEsperado: 'ESTADO' }));
  const payloads = items.map((it) => JSON.parse(new TextDecoder().decode(lib.base64UrlToBytes(it.input.alerta.payload_canonico))));
  const t0 = now();
  for (const p of payloads) lib.canonicalize(p);
  const canon = now() - t0;
  const n = items.length;
  return {
    nota: 'Cada tramo se repite sobre las 500 alertas con las funciones públicas del verificador; ms totales y por alerta.',
    verifyManifest_x500_ms: manifiesto,
    verifyDocument_ALERTA_x500_ms: alerta,
    verifyDocument_ESTADO_x500_ms: estado,
    canonicalize_x500_ms: canon,
    por_alerta_ms: { manifiesto: manifiesto / n, alerta: alerta / n, estado: estado / n, canonicalize: canon / n },
  };
}

const SUBTLE_OPS = ['importKey', 'exportKey', 'digest', 'verify'];

/** Envuelve crypto.subtle para sumar tiempo y llamadas por operación. Devuelve `restore()`. */
function instrument(now, acc, memo) {
  const subtle = globalThis.crypto.subtle;
  const proto = Object.getPrototypeOf(subtle);
  const cache = new Map();
  const exported = new WeakMap();
  for (const op of SUBTLE_OPS) {
    const orig = proto[op];
    subtle[op] = async function (...args) {
      if (memo && op === 'importKey' && args[0] === 'jwk') {
        const j = args[1];
        const key = JSON.stringify([j.x, j.y, args[3], args[4]]);
        if (!cache.has(key)) cache.set(key, orig.apply(this, args));
        return cache.get(key);
      }
      if (memo && op === 'exportKey') {
        if (!exported.has(args[1])) exported.set(args[1], orig.apply(this, args));
        return exported.get(args[1]);
      }
      const t0 = now();
      try {
        return await orig.apply(this, args);
      } finally {
        acc[op].ms += now() - t0;
        acc[op].llamadas += 1;
      }
    };
  }
  return () => {
    for (const op of SUBTLE_OPS) delete subtle[op];
  };
}

/** Desglose por primitiva (con sobrecarga del envoltorio) y estimación de la caché de CryptoKey. */
async function desglose(lib, items, now, reps) {
  const acc = Object.fromEntries(SUBTLE_OPS.map((op) => [op, { ms: 0, llamadas: 0 }]));
  const restore = instrument(now, acc, false);
  let totals = [];
  try {
    await batchOnce(lib, items, now, false);
    for (const op of SUBTLE_OPS) acc[op] = { ms: 0, llamadas: 0 };
    for (let r = 0; r < reps; r++) totals.push(await batchOnce(lib, items, now, false));
  } finally {
    restore();
  }
  const n = items.length * reps;
  const total = totals.reduce((a, b) => a + b, 0);
  const porAlerta = {};
  let sub = 0;
  for (const op of SUBTLE_OPS) {
    porAlerta[op] = { llamadas: acc[op].llamadas / n, ms: acc[op].ms / n };
    sub += acc[op].ms;
  }
  const instrumentado = {
    nota: 'Con envoltorio de crypto.subtle (añade algo de sobrecarga); "resto_js" = zod, canonicalize, base64, TextDecoder, JSON.',
    lotes_ms: totals,
    por_alerta_ms: { total: total / n, subtle: sub / n, resto_js: (total - sub) / n },
    por_primitiva_por_alerta: porAlerta,
  };

  // Estimación: mismo lote con importKey/exportKey memoizados por clave (como lo haría una caché por key_id).
  const acc2 = Object.fromEntries(SUBTLE_OPS.map((op) => [op, { ms: 0, llamadas: 0 }]));
  const restore2 = instrument(now, acc2, true);
  const totals2 = [];
  try {
    await batchOnce(lib, items, now, false);
    for (let r = 0; r < reps; r++) totals2.push(await batchOnce(lib, items, now, false));
  } finally {
    restore2();
  }
  return {
    instrumentado,
    simulacion_cache_cryptokey: {
      nota: 'Simulación fuera de verifyAlerta: importKey(jwk) y exportKey memoizados. No es el código de producción.',
      lotes_ms: totals2,
      stats_ms: stats(totals2),
    },
  };
}

export async function runAll(lib, data, now, opts = {}) {
  const { warmup = 20, individualN = 200, reps = 10, repsDesglose = 3 } = opts;
  const items = data.valid.map((it) => ({ ...it, input: { ...it.input, ahora: new Date(data.ahora) } }));
  const altered = data.altered.map((it) => ({ ...it, input: { ...it.input, ahora: new Date(data.ahora) } }));
  for (const it of altered) {
    const res = await lib.verifyAlerta(it.input);
    check(it, res, 'alterada');
  }
  const out = { alterados_rechazados: altered.length };
  out.individual = await individual(lib, items, now, { warmup, n: individualN });
  out.lote = await batches(lib, items, now, reps);
  out.lote_concurrente_informativo = await batches(lib, items, now, reps, true);
  out.segmentos = await segmentos(lib, items, now);
  out.desglose = await desglose(lib, items, now, repsDesglose);
  return out;
}
