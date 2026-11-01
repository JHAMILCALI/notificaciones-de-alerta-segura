import { createHash } from 'node:crypto';
import { COMPROBACIONES, type ComprobacionId, type EstadoVerificacion } from '@alertasegura/shared';
import { describe, expect, it } from 'vitest';
import { bytesToBase64Url, canonicalize, verifyAlerta, type ResultadoAlerta } from '../src/index.ts';
import { alerta, estado, evento, makeKey, signDocument, UUID_A, UUID_B, type Envelope, type TestKey } from './helpers.ts';

const AHORA = new Date('2026-10-26T14:10:00Z'); // alerta emitida 14:05:09, expira 20:05:09; ESTADO válido hasta 14:15:10

interface World {
  root: TestKey;
  signer: TestKey;
  manifiesto: Envelope;
  alerta: Envelope;
  estado: Envelope;
}

function manifestDoc(root: TestKey, claves: TestKey[], activo: TestKey, opts: { revocadas?: string[]; version?: number; issuedAt?: string; expiresAt?: string } = {}) {
  return {
    tipo_doc: 'MANIFIESTO' as const,
    version: opts.version ?? 3,
    root_key_id: root.kid,
    issued_at: opts.issuedAt ?? '2026-10-26T12:00:00Z',
    expires_at: opts.expiresAt ?? '2026-10-27T12:00:00Z',
    key_id_activo: activo.kid,
    claves: claves.map((k) => ({ key_id: k.kid, jwk: k.jwk })),
    revocadas: opts.revocadas ?? [],
    emisores_autorizados: [UUID_B],
  };
}

async function world(): Promise<World> {
  const root = await makeKey();
  const signer = await makeKey();
  return {
    root,
    signer,
    manifiesto: signDocument(manifestDoc(root, [signer], signer), root),
    alerta: signDocument(alerta(signer.kid), signer),
    estado: signDocument(estado(signer.kid), signer),
  };
}

function verify(w: World, over: Record<string, unknown> = {}): Promise<ResultadoAlerta> {
  return verifyAlerta({
    alerta: w.alerta,
    eventos: [],
    estado: w.estado,
    manifiesto: w.manifiesto,
    rootJwk: w.root.jwk,
    ahora: AHORA,
    versionMinimaVista: 0,
    ...over,
  });
}

function expectEstado(r: ResultadoAlerta, estadoEsperado: EstadoVerificacion, decididaPor: ComprobacionId | null) {
  expect(r.estado).toBe(estadoEsperado);
  expect(r.decidida_por).toBe(decididaPor);
}

/** Sobre cuyo payload se altera tras firmar: el hash se recalcula pero la firma es la original. */
function tamperPayload(original: Envelope, mutate: (doc: Record<string, unknown>) => void): Envelope {
  const doc = JSON.parse(Buffer.from(original.payload_canonico, 'base64url').toString('utf8')) as Record<string, unknown>;
  mutate(doc);
  const bytes = Buffer.from(canonicalize(doc), 'utf8');
  return { ...original, payload_canonico: bytesToBase64Url(bytes), hash_payload: createHash('sha256').update(bytes).digest('hex') };
}

describe('VIGENTE', () => {
  it('solo cuando manifiesto, firma, clave, eventos, vigencia y ESTADO fresco pasan', async () => {
    const w = await world();
    const r = await verify(w);
    expectEstado(r, 'VIGENTE', null);
    expect(r.evidencia.map((c) => c.id)).toEqual([...COMPROBACIONES]);
    expect(r.evidencia.every((c) => c.ok)).toBe(true);
    expect(r.alerta?.alerta_id).toBe(UUID_A);
    expect(r.estadoFirmado?.estado).toBe('VIGENTE');
    expect(r.manifiestoVerificado?.version).toBe(3);
  });

  it('nunca es VIGENTE sin ESTADO (sin conexión o ausente)', async () => {
    const w = await world();
    for (const estadoAusente of [null, undefined]) {
      expectEstado(await verify(w, { estado: estadoAusente }), 'NO_COMPROBABLE', 'estado_fresco');
    }
  });
});

describe('fila 1: manifiesto → NO_COMPROBABLE', () => {
  it('manifiesto vencido', async () => {
    const w = await world();
    const r = await verify(w, { ahora: new Date('2026-10-27T12:00:00Z') });
    expectEstado(r, 'NO_COMPROBABLE', 'manifiesto');
    expect(r.evidencia).toHaveLength(1);
    expect(r.manifiestoVerificado).toBeNull();
  });

  it('versión inferior a la máxima vista (rollback)', async () => {
    const w = await world();
    expectEstado(await verify(w, { versionMinimaVista: 4 }), 'NO_COMPROBABLE', 'manifiesto');
    expectEstado(await verify(w, { versionMinimaVista: 3 }), 'VIGENTE', null);
  });

  it('issued_at en el futuro más allá de la tolerancia de reloj', async () => {
    const w = await world();
    const futuro = signDocument(
      manifestDoc(w.root, [w.signer], w.signer, { issuedAt: '2026-10-26T14:15:01Z', expiresAt: '2026-10-27T14:15:01Z' }),
      w.root,
    );
    expectEstado(await verify(w, { manifiesto: futuro }), 'NO_COMPROBABLE', 'manifiesto');
  });

  it('firmado por otra raíz (sustituir la raíz es lo que P11 intenta)', async () => {
    const w = await world();
    const otra = await makeKey();
    const falso = signDocument(manifestDoc(otra, [w.signer], w.signer), otra);
    expectEstado(await verify(w, { manifiesto: falso }), 'NO_COMPROBABLE', 'manifiesto');
  });

  it('manifiesto alterado sin volver a firmar (alterar-manifiesto)', async () => {
    const w = await world();
    const intruso = await makeKey();
    const alterado = tamperPayload(w.manifiesto, (doc) => {
      (doc.claves as unknown[]).push({ key_id: intruso.kid, jwk: intruso.jwk });
    });
    expectEstado(await verify(w, { manifiesto: alterado }), 'NO_COMPROBABLE', 'manifiesto');
  });

  it('manifiesto ausente o basura', async () => {
    const w = await world();
    expectEstado(await verify(w, { manifiesto: null }), 'NO_COMPROBABLE', 'manifiesto');
    expectEstado(await verify(w, { manifiesto: { payload_canonico: 1 } }), 'NO_COMPROBABLE', 'manifiesto');
  });

  it('gana a una alerta manipulada: sin confianza establecida no se afirma nada más', async () => {
    const w = await world();
    const alterada = tamperPayload(w.alerta, (d) => { d.mensaje = 'Mensaje alterado por un intermediario.'; });
    expectEstado(await verify(w, { alerta: alterada, versionMinimaVista: 99 }), 'NO_COMPROBABLE', 'manifiesto');
  });

  it('hora de referencia inválida', async () => {
    const w = await world();
    expectEstado(await verify(w, { ahora: new Date('no es fecha') }), 'NO_COMPROBABLE', 'manifiesto');
  });
});

describe('fila 2: firma de la alerta → MANIPULADA', () => {
  it('mensaje alterado con un ESTADO VIGENTE válido (P03/P11)', async () => {
    const w = await world();
    const alterada = tamperPayload(w.alerta, (d) => { d.mensaje = 'Mensaje alterado por un intermediario.'; });
    const r = await verify(w, { alerta: alterada });
    expectEstado(r, 'MANIPULADA', 'firma_alerta');
    expect(r.alerta).toBeNull();
    expect(r.evidencia.find((c) => c.id === 'firma_alerta')?.ok).toBe(false);
  });

  it('fecha de expiración alterada', async () => {
    const w = await world();
    const alterada = tamperPayload(w.alerta, (d) => { d.expira_en = '2030-01-01T00:00:00Z'; });
    expectEstado(await verify(w, { alerta: alterada }), 'MANIPULADA', 'firma_alerta');
  });

  it('hash_payload que no corresponde a los bytes', async () => {
    const w = await world();
    expectEstado(await verify(w, { alerta: { ...w.alerta, hash_payload: 'a'.repeat(64) } }), 'MANIPULADA', 'firma_alerta');
  });

  it('un EVENTO firmado presentado como ALERTA (P16)', async () => {
    const w = await world();
    const comoAlerta = signDocument(evento(w.signer.kid), w.signer);
    expectEstado(await verify(w, { alerta: comoAlerta }), 'MANIPULADA', 'firma_alerta');
  });

  it('firma ajena con el key_id de una clave del manifiesto', async () => {
    const w = await world();
    const atacante = await makeKey();
    const falsa = { ...signDocument(alerta(w.signer.kid), atacante), key_id: w.signer.kid };
    expectEstado(await verify(w, { alerta: falsa }), 'MANIPULADA', 'firma_alerta');
  });

  it('sobre basura', async () => {
    const w = await world();
    expectEstado(await verify(w, { alerta: { hola: 'mundo' } }), 'NO_CONFIABLE', 'clave_confiable');
    expectEstado(await verify(w, { alerta: { ...w.alerta, firma: 'x' } }), 'MANIPULADA', 'firma_alerta');
  });

  it('gana a una clave revocada: si la firma ya falla, MANIPULADA', async () => {
    const w = await world();
    const manifiesto = signDocument(manifestDoc(w.root, [w.signer], w.signer, { revocadas: [] }), w.root);
    const nueva = await makeKey();
    const conRevocada = signDocument(manifestDoc(w.root, [w.signer, nueva], nueva, { revocadas: [w.signer.kid] }), w.root);
    const alterada = tamperPayload(w.alerta, (d) => { d.mensaje = 'Mensaje alterado por un intermediario.'; });
    expectEstado(await verify(w, { manifiesto, alerta: alterada }), 'MANIPULADA', 'firma_alerta');
    expectEstado(await verify(w, { manifiesto: conRevocada, alerta: alterada }), 'MANIPULADA', 'firma_alerta');
  });
});

describe('fila 3: clave de confianza → NO_CONFIABLE', () => {
  it('clave ajena que no está en el manifiesto (P04)', async () => {
    const w = await world();
    const ajena = await makeKey();
    const r = await verify(w, { alerta: signDocument(alerta(ajena.kid), ajena) });
    expectEstado(r, 'NO_CONFIABLE', 'clave_confiable');
    expect(r.alerta).toBeNull();
  });

  it('clave revocada con firma válida (P04)', async () => {
    const w = await world();
    const nueva = await makeKey();
    const manifiesto = signDocument(manifestDoc(w.root, [w.signer, nueva], nueva, { revocadas: [w.signer.kid], version: 4 }), w.root);
    const r = await verify(w, { manifiesto });
    expectEstado(r, 'NO_CONFIABLE', 'clave_confiable');
    // La firma sí era válida: el documento se informa, pero no se le tiene confianza.
    expect(r.evidencia.find((c) => c.id === 'firma_alerta')?.ok).toBe(true);
    expect(r.alerta?.alerta_id).toBe(UUID_A);
  });

  it('una clave retirada pero no revocada sigue siendo de confianza', async () => {
    const w = await world();
    const nueva = await makeKey();
    const manifiesto = signDocument(manifestDoc(w.root, [w.signer, nueva], nueva, { version: 4 }), w.root);
    expectEstado(await verify(w, { manifiesto }), 'VIGENTE', null);
  });

  it('emisor que no está en emisores_autorizados del manifiesto, con clave de confianza y firma válida (B1)', async () => {
    const w = await world();
    const sinEmisor = signDocument({ ...manifestDoc(w.root, [w.signer], w.signer), emisores_autorizados: [UUID_A] }, w.root);
    const r = await verify(w, { manifiesto: sinEmisor });
    expectEstado(r, 'NO_CONFIABLE', 'clave_confiable');
    expect(r.evidencia.find((c) => c.id === 'firma_alerta')?.ok).toBe(true);
    expect(r.evidencia.find((c) => c.id === 'clave_confiable')?.detalle).toMatch(/emisores_autorizados/);
    const vacio = signDocument({ ...manifestDoc(w.root, [w.signer], w.signer), emisores_autorizados: [] }, w.root);
    expectEstado(await verify(w, { manifiesto: vacio }), 'NO_CONFIABLE', 'clave_confiable');
  });

  it('NO_CONFIABLE gana a una cancelación con evento válido (no se interpretan eventos de una alerta sin confianza)', async () => {
    const w = await world();
    const nueva = await makeKey();
    const manifiesto = signDocument(manifestDoc(w.root, [w.signer, nueva], nueva, { revocadas: [w.signer.kid], version: 4 }), w.root);
    const ev = signDocument({ ...evento(w.signer.kid), hash_alerta: w.alerta.hash_payload }, w.signer);
    const r = await verify(w, { manifiesto, eventos: [ev] });
    expectEstado(r, 'NO_CONFIABLE', 'clave_confiable');
    expect(r.eventos).toHaveLength(0);
  });
});

describe('fila 4: eventos (se rechazan y quedan en la evidencia)', () => {
  it('un evento falsificado con otra clave se rechaza y la alerta sigue VIGENTE (P06)', async () => {
    const w = await world();
    const atacante = await makeKey();
    const falso = signDocument({ ...evento(atacante.kid), hash_alerta: w.alerta.hash_payload }, atacante);
    const r = await verify(w, { eventos: [falso] });
    expectEstado(r, 'VIGENTE', null);
    expect(r.eventos).toHaveLength(1);
    expect(r.eventos[0]?.aceptado).toBe(false);
    expect(r.eventos[0]?.motivo).toMatch(/clave no es de confianza/);
    expect(r.eventos[0]?.evento).toBeNull();
    expect(r.evidencia.find((c) => c.id === 'eventos')).toMatchObject({ ok: false });
  });

  it('un evento de la clave de confianza con hash_alerta de otra alerta se rechaza', async () => {
    const w = await world();
    const ev = signDocument({ ...evento(w.signer.kid), hash_alerta: 'f'.repeat(64) }, w.signer);
    const r = await verify(w, { eventos: [ev] });
    expectEstado(r, 'VIGENTE', null);
    expect(r.eventos[0]?.motivo).toMatch(/CANCELACION_HASH_MISMATCH/);
  });

  it('un evento de otro emisor distinto del de la alerta se rechaza y no cancela', async () => {
    const w = await world();
    const ev = signDocument({ ...evento(w.signer.kid), hash_alerta: w.alerta.hash_payload, emisor_id: UUID_A }, w.signer);
    const r = await verify(w, { eventos: [ev] });
    expectEstado(r, 'VIGENTE', null);
    expect(r.eventos[0]?.motivo).toMatch(/CANCELACION_EMISOR_MISMATCH/);
  });

  it('un evento con la firma de una ALERTA se rechaza', async () => {
    const w = await world();
    const r = await verify(w, { eventos: [w.alerta] });
    expectEstado(r, 'VIGENTE', null);
    expect(r.eventos[0]?.motivo).toMatch(/TIPO_DOC_MISMATCH/);
  });

  it('un evento firmado por una clave revocada se rechaza', async () => {
    const w = await world();
    const vieja = await makeKey();
    const nueva = w.signer;
    const manifiesto = signDocument(manifestDoc(w.root, [nueva, vieja], nueva, { revocadas: [vieja.kid], version: 4 }), w.root);
    const ev = signDocument({ ...evento(vieja.kid), hash_alerta: w.alerta.hash_payload }, vieja);
    expectEstado(await verify(w, { manifiesto, eventos: [ev] }), 'VIGENTE', null);
  });

  it('basura entre los eventos no rompe la verificación', async () => {
    const w = await world();
    const r = await verify(w, { eventos: [null, 7, {}, 'x'] });
    expectEstado(r, 'VIGENTE', null);
    expect(r.eventos.every((e) => !e.aceptado)).toBe(true);
    expect(await verify(w, { eventos: 'no-es-lista' })).toMatchObject({ estado: 'VIGENTE' });
  });

  it('se informan aceptados y rechazados en el orden recibido', async () => {
    const w = await world();
    const atacante = await makeKey();
    const falso = signDocument({ ...evento(atacante.kid), hash_alerta: w.alerta.hash_payload }, atacante);
    const bueno = signDocument({ ...evento(w.signer.kid), hash_alerta: w.alerta.hash_payload }, w.signer);
    const r = await verify(w, { eventos: [falso, bueno] });
    expectEstado(r, 'CANCELADA', 'cancelacion');
    expect(r.eventos.map((e) => e.aceptado)).toEqual([false, true]);
    expect(r.eventos[1]?.evento?.accion).toBe('CANCELACION');
  });
});

describe('fila 5: cancelación → CANCELADA', () => {
  it('un evento de cancelación válido', async () => {
    const w = await world();
    const ev = signDocument({ ...evento(w.signer.kid), hash_alerta: w.alerta.hash_payload }, w.signer);
    const r = await verify(w, { eventos: [ev] });
    expectEstado(r, 'CANCELADA', 'cancelacion');
    expect(r.evidencia.map((c) => c.id)).toEqual(['manifiesto', 'firma_alerta', 'clave_confiable', 'eventos', 'cancelacion']);
  });

  it('un evento firmado por la clave nueva tras rotar el firmante', async () => {
    const w = await world();
    const nueva = await makeKey();
    const manifiesto = signDocument(manifestDoc(w.root, [w.signer, nueva], nueva, { version: 4 }), w.root);
    const ev = signDocument({ ...evento(nueva.kid), hash_alerta: w.alerta.hash_payload }, nueva);
    expectEstado(await verify(w, { manifiesto, eventos: [ev] }), 'CANCELADA', 'cancelacion');
  });

  it('eventos borrados por el proxy, pero el ESTADO firmado dice CANCELADA (P06b)', async () => {
    const w = await world();
    const cancelado = signDocument(
      { ...estado(w.signer.kid), secuencia: 1, ultimo_evento_hash: 'a'.repeat(64), estado: 'CANCELADA' },
      w.signer,
    );
    const r = await verify(w, { eventos: [], estado: cancelado });
    expectEstado(r, 'CANCELADA', 'cancelacion');
    expect(r.estadoFirmado?.estado).toBe('CANCELADA');
  });

  it('un ESTADO CANCELADA ya caducado sigue cancelando: la cancelación no se deshace con el tiempo', async () => {
    const w = await world();
    const cancelado = signDocument({ ...estado(w.signer.kid), secuencia: 1, estado: 'CANCELADA' }, w.signer);
    expectEstado(await verify(w, { estado: cancelado, ahora: new Date('2026-10-26T15:00:00Z') }), 'CANCELADA', 'cancelacion');
  });

  it('un ESTADO CANCELADA de otra alerta no cancela esta', async () => {
    const w = await world();
    const otra = signDocument({ ...estado(w.signer.kid), alerta_id: UUID_B, secuencia: 1, estado: 'CANCELADA' }, w.signer);
    expectEstado(await verify(w, { estado: otra }), 'NO_COMPROBABLE', 'estado_fresco');
  });

  it('un ESTADO CANCELADA firmado por una clave ajena no cancela (y no se cree)', async () => {
    const w = await world();
    const ajena = await makeKey();
    const falso = signDocument({ ...estado(ajena.kid), secuencia: 1, estado: 'CANCELADA' }, ajena);
    expectEstado(await verify(w, { estado: falso }), 'NO_COMPROBABLE', 'estado_fresco');
  });

  it('CANCELADA gana a VENCIDA', async () => {
    const w = await world();
    const ev = signDocument({ ...evento(w.signer.kid), hash_alerta: w.alerta.hash_payload }, w.signer);
    expectEstado(await verify(w, { eventos: [ev], ahora: new Date('2026-10-26T21:00:00Z') }), 'CANCELADA', 'cancelacion');
  });
});

describe('fila 6: vigencia → VENCIDA', () => {
  it('ahora pasada la expiración, aunque la firma sea válida (P05)', async () => {
    const w = await world();
    const r = await verify(w, { ahora: new Date('2026-10-26T20:05:10Z') });
    expectEstado(r, 'VENCIDA', 'vigencia');
    expect(r.evidencia.find((c) => c.id === 'firma_alerta')?.ok).toBe(true);
  });

  it('exactamente en expira_en ya está vencida; un segundo antes no', async () => {
    const w = await world();
    const largo = signDocument(
      manifestDoc(w.root, [w.signer], w.signer, { issuedAt: '2026-10-26T12:00:00Z', expiresAt: '2026-10-27T12:00:00Z' }),
      w.root,
    );
    expectEstado(await verify(w, { manifiesto: largo, ahora: new Date('2026-10-26T20:05:09Z') }), 'VENCIDA', 'vigencia');
    const casi = signDocument(estado(w.signer.kid), w.signer);
    expectEstado(await verify(w, { estado: casi, ahora: new Date('2026-10-26T14:10:00Z') }), 'VIGENTE', null);
  });

  it('VENCIDA gana a un ESTADO caducado', async () => {
    const w = await world();
    expectEstado(await verify(w, { ahora: new Date('2026-10-26T22:00:00Z') }), 'VENCIDA', 'vigencia');
  });
});

describe('fila 7: ESTADO fresco → NO_COMPROBABLE', () => {
  it('ESTADO caducado: P10 sin conexión o replay de un estado antiguo (P06b)', async () => {
    const w = await world();
    const r = await verify(w, { ahora: new Date('2026-10-26T14:15:10Z') });
    expectEstado(r, 'NO_COMPROBABLE', 'estado_fresco');
    expect(r.evidencia.find((c) => c.id === 'vigencia')?.ok).toBe(true);
  });

  it('ESTADO con issued_at futuro más allá de la tolerancia', async () => {
    const w = await world();
    const futuro = signDocument({ ...estado(w.signer.kid), issued_at: '2026-10-26T14:15:01Z', expires_at: '2026-10-26T14:25:01Z' }, w.signer);
    expectEstado(await verify(w, { estado: futuro }), 'NO_COMPROBABLE', 'estado_fresco');
    const tolerado = signDocument({ ...estado(w.signer.kid), issued_at: '2026-10-26T14:15:00Z', expires_at: '2026-10-26T14:25:00Z' }, w.signer);
    expectEstado(await verify(w, { estado: tolerado }), 'VIGENTE', null);
  });

  it('ESTADO de otra alerta', async () => {
    const w = await world();
    const otra = signDocument({ ...estado(w.signer.kid), alerta_id: UUID_B }, w.signer);
    expectEstado(await verify(w, { estado: otra }), 'NO_COMPROBABLE', 'estado_fresco');
  });

  it('ESTADO alterado sin volver a firmar', async () => {
    const w = await world();
    const alterado = tamperPayload(w.estado, (d) => { d.expires_at = '2030-01-01T00:00:00Z'; });
    expectEstado(await verify(w, { estado: alterado }), 'NO_COMPROBABLE', 'estado_fresco');
  });

  it('secuencia incoherente con los eventos válidos', async () => {
    const w = await world();
    const incoherente = signDocument({ ...estado(w.signer.kid), secuencia: 2 }, w.signer);
    expectEstado(await verify(w, { estado: incoherente }), 'NO_COMPROBABLE', 'estado_fresco');
  });

  it('ESTADO con vigencia de más de 10 minutos', async () => {
    const w = await world();
    const largo = signDocument({ ...estado(w.signer.kid), expires_at: '2026-10-26T14:15:11Z' }, w.signer);
    expectEstado(await verify(w, { estado: largo }), 'NO_COMPROBABLE', 'estado_fresco');
  });

  it('un ESTADO fresco que dice VENCIDA se respeta', async () => {
    const w = await world();
    const vencida = signDocument({ ...estado(w.signer.kid), estado: 'VENCIDA' }, w.signer);
    expectEstado(await verify(w, { estado: vencida }), 'VENCIDA', 'estado_fresco');
  });
});

describe('propiedades generales', () => {
  it('es pura: no modifica sus entradas y repite el resultado', async () => {
    const w = await world();
    const entrada = { alerta: w.alerta, eventos: [] as unknown[], estado: w.estado, manifiesto: w.manifiesto };
    const antes = JSON.stringify(entrada);
    const a = await verify(w);
    const b = await verify(w);
    expect(JSON.stringify(entrada)).toBe(antes);
    expect(b).toEqual(a);
  });

  it('nunca lanza con entradas hostiles y nunca devuelve VIGENTE', async () => {
    const w = await world();
    const basura: unknown[] = [undefined, null, 0, 'texto', [], {}, { a: { b: 1 } }, () => 1, Symbol('x')];
    for (const x of basura) {
      for (const campo of ['alerta', 'estado', 'manifiesto', 'rootJwk'] as const) {
        const r = await verify(w, { [campo]: x });
        expect(r.estado).not.toBe('VIGENTE');
      }
    }
  });

  it('la evidencia sigue siempre el orden de COMPROBACIONES y cada línea trae detalle', async () => {
    const w = await world();
    const casos = [await verify(w), await verify(w, { ahora: new Date('2026-10-26T21:00:00Z') }), await verify(w, { estado: null })];
    for (const r of casos) {
      const ids = r.evidencia.map((c) => c.id);
      expect(ids).toEqual(COMPROBACIONES.filter((id) => ids.includes(id)));
      expect(r.evidencia.every((c) => c.detalle.length > 0)).toBe(true);
    }
  });

  it('el resultado no expone material privado', async () => {
    const w = await world();
    expect(JSON.stringify(await verify(w))).not.toMatch(/"d"\s*:|PRIVATE KEY/);
  });
});
