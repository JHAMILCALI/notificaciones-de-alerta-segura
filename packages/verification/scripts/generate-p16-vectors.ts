/**
 * Genera tests/fixtures/crypto/p16-vectors.json (P16: separación de tipos de documento),
 * tests/fixtures/crypto/p06-vectors.json (P06: cancelaciones falsificadas) y
 * tests/fixtures/crypto/p04-vectors.json (P04: alertas firmadas por una clave ajena o revocada).
 *
 * - Pares de claves ECDSA P-256 EFÍMEROS creados con node:crypto: la clave del firmante legítimo y la
 *   de un atacante. Las privadas solo viven en memoria durante esta ejecución: nunca se escriben ni
 *   se imprimen. En los archivos solo quedan claves públicas, sobres firmados y el resultado esperado.
 * - Los sobres siguen el contrato de packages/shared (SignedEnvelope): bytes JCS en base64url, SHA-256 en
 *   hexadecimal, firma IEEE P1363 en base64url y key_id = SHA-256 de la SPKI.
 *
 * Ejecución: pnpm --filter @alertasegura/verification vectors:p16 [p04|p06|p16]   (Node >= 24).
 */
import { createHash, generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bytesToBase64Url } from '../src/base64url.ts';
import { canonicalize } from '../src/canonicalize.ts';
import { computeKid } from '../src/verify.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '../../../tests/fixtures/crypto');

interface Signer {
  privateKey: KeyObject;
  jwk: { kty: 'EC'; crv: 'P-256'; x: string; y: string };
  keyId: string;
}

async function newSigner(): Promise<Signer> {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const { kty, crv, x, y } = publicKey.export({ format: 'jwk' });
  const jwk = { kty: kty as 'EC', crv: crv as 'P-256', x: x!, y: y! };
  return { privateKey, jwk, keyId: await computeKid(jwk) };
}

interface Envelope {
  payload_canonico: string;
  hash_payload: string;
  firma: string;
  key_id: string;
}

function signBytes(signer: Signer, bytes: Buffer): Envelope {
  return {
    payload_canonico: bytesToBase64Url(bytes),
    hash_payload: createHash('sha256').update(bytes).digest('hex'),
    firma: bytesToBase64Url(sign('sha256', bytes, { key: signer.privateKey, dsaEncoding: 'ieee-p1363' })),
    key_id: signer.keyId,
  };
}

const signDoc = (signer: Signer, doc: unknown): Envelope => signBytes(signer, Buffer.from(canonicalize(doc), 'utf8'));

const EMISOR = '9b2e7f10-4a6d-4d58-8c33-5e0f1a7b2d44';
const OTRO_EMISOR = '5d7a3c92-1e48-4b0f-a6c5-3f9e8d2b7a10';
const ALERTA_ID = '3f1c9a52-8d3e-4c1b-9f6a-2b7d5e1a0c11';
const OTRA_ALERTA_ID = '7e4b1d36-9a02-4c58-b1f7-0d6c3a5e8b92';
const EVENTO_ID = 'c4d8a1e6-7b52-4f09-a1d3-6e8b9c0f2a77';

const alerta = (keyId: string, overrides: Record<string, unknown> = {}) => ({
  tipo_doc: 'ALERTA',
  version: 1,
  key_id: keyId,
  alerta_id: ALERTA_ID,
  emisor_id: EMISOR,
  tipo: 'INUNDACION',
  zona: { departamento: 'SANTA_CRUZ', municipio: 'Warnes' },
  severidad: 'NARANJA',
  mensaje: 'Desborde del río Piraí en la zona norte: evacuar hacia terreno alto.',
  emitida_en: '2026-10-26T14:05:09Z',
  expira_en: '2026-10-26T20:05:09Z',
  ...overrides,
});

const evento = (keyId: string, hashAlerta: string, overrides: Record<string, unknown> = {}) => ({
  tipo_doc: 'EVENTO',
  version: 1,
  key_id: keyId,
  evento_id: EVENTO_ID,
  alerta_id: ALERTA_ID,
  hash_alerta: hashAlerta,
  emisor_id: EMISOR,
  accion: 'CANCELACION',
  emitida_en: '2026-10-26T15:00:00Z',
  ...overrides,
});

const estado = (keyId: string) => ({
  tipo_doc: 'ESTADO',
  version: 1,
  key_id: keyId,
  alerta_id: ALERTA_ID,
  secuencia: 0,
  ultimo_evento_hash: null,
  estado: 'VIGENTE',
  issued_at: '2026-10-26T14:05:10Z',
  expires_at: '2026-10-26T14:15:10Z',
});

type Tipo = 'ALERTA' | 'EVENTO' | 'ESTADO';
interface P16Vector {
  id: string;
  description: string;
  tipoEsperado: Tipo;
  envelope: Envelope;
  expected: { valid: true } | { valid: false; code: string };
}

/** Altera los bytes firmados y recalcula el hash, pero conserva la firma original. */
function tamper(original: Envelope, mutate: (doc: Record<string, unknown>) => void): Envelope {
  const doc = JSON.parse(Buffer.from(original.payload_canonico, 'base64url').toString('utf8')) as Record<string, unknown>;
  mutate(doc);
  const bytes = Buffer.from(canonicalize(doc), 'utf8');
  return {
    ...original,
    payload_canonico: bytesToBase64Url(bytes),
    hash_payload: createHash('sha256').update(bytes).digest('hex'),
  };
}

async function generateP16(): Promise<void> {
  const signer = await newSigner();
  const a = signDoc(signer, alerta(signer.keyId));
  const e = signDoc(signer, evento(signer.keyId, a.hash_payload));
  const s = signDoc(signer, estado(signer.keyId));
  const otraAlerta = signDoc(signer, alerta(signer.keyId, { alerta_id: OTRA_ALERTA_ID, mensaje: 'Otro mensaje de alerta distinto.' }));

  const vectors: P16Vector[] = [
    { id: 'ok-alerta', description: 'Control: ALERTA legítima verificada como ALERTA', tipoEsperado: 'ALERTA', envelope: a, expected: { valid: true } },
    { id: 'ok-evento', description: 'Control: EVENTO legítimo verificado como EVENTO', tipoEsperado: 'EVENTO', envelope: e, expected: { valid: true } },
    { id: 'ok-estado', description: 'Control: ESTADO legítimo verificado como ESTADO', tipoEsperado: 'ESTADO', envelope: s, expected: { valid: true } },
    {
      id: 'evento-como-alerta',
      description: 'La firma válida de un EVENTO presentada como ALERTA',
      tipoEsperado: 'ALERTA',
      envelope: e,
      expected: { valid: false, code: 'TIPO_DOC_MISMATCH' },
    },
    {
      id: 'alerta-como-evento',
      description: 'La firma válida de una ALERTA presentada como EVENTO',
      tipoEsperado: 'EVENTO',
      envelope: a,
      expected: { valid: false, code: 'TIPO_DOC_MISMATCH' },
    },
    {
      id: 'estado-como-evento',
      description: 'La firma válida de un ESTADO presentada como EVENTO',
      tipoEsperado: 'EVENTO',
      envelope: s,
      expected: { valid: false, code: 'TIPO_DOC_MISMATCH' },
    },
    {
      id: 'estado-como-alerta',
      description: 'La firma válida de un ESTADO presentada como ALERTA',
      tipoEsperado: 'ALERTA',
      envelope: s,
      expected: { valid: false, code: 'TIPO_DOC_MISMATCH' },
    },
    {
      id: 'tipo-doc-cambiado',
      description: 'ALERTA firmada con tipo_doc cambiado a EVENTO después de firmar (hash recalculado, firma original)',
      tipoEsperado: 'EVENTO',
      envelope: tamper(a, (doc) => {
        doc.tipo_doc = 'EVENTO';
      }),
      expected: { valid: false, code: 'SIGNATURE_INVALID' },
    },
    {
      id: 'tipo-doc-cambiado-sin-recalcular-hash',
      description: 'ALERTA con tipo_doc cambiado y el hash_payload original',
      tipoEsperado: 'EVENTO',
      envelope: { ...a, payload_canonico: tamper(a, (doc) => { doc.tipo_doc = 'EVENTO'; }).payload_canonico },
      expected: { valid: false, code: 'HASH_MISMATCH' },
    },
    {
      id: 'bytes-de-un-documento-con-firma-de-otro',
      description: 'Bytes y hash de una ALERTA con la firma de otra ALERTA del mismo firmante',
      tipoEsperado: 'ALERTA',
      envelope: { ...a, firma: otraAlerta.firma },
      expected: { valid: false, code: 'SIGNATURE_INVALID' },
    },
    {
      id: 'bytes-de-alerta-con-firma-de-evento',
      description: 'Bytes y hash de una ALERTA con la firma de un EVENTO',
      tipoEsperado: 'ALERTA',
      envelope: { ...a, firma: e.firma },
      expected: { valid: false, code: 'SIGNATURE_INVALID' },
    },
  ];

  write('p16-vectors.json', {
    $comment:
      'Generado por packages/verification/scripts/generate-p16-vectors.ts con una clave ECDSA P-256 efimera ya descartada. Solo contiene la clave publica, sobres firmados y el resultado esperado de verifyDocument.',
    publicKeyJwk: signer.jwk,
    keyId: signer.keyId,
    vectors,
  });
}

interface P06Vector {
  id: string;
  description: string;
  evento: Envelope;
  expected: { valid: true } | { valid: false; code: string };
}

async function generateP06(): Promise<void> {
  const signer = await newSigner();
  const attacker = await newSigner();
  const a = signDoc(signer, alerta(signer.keyId));
  const otraAlerta = signDoc(signer, alerta(signer.keyId, { alerta_id: OTRA_ALERTA_ID, mensaje: 'Otro mensaje de alerta distinto.' }));

  const vectors: P06Vector[] = [
    {
      id: 'ok-cancelacion',
      description: 'Control: cancelación legítima de la alerta',
      evento: signDoc(signer, evento(signer.keyId, a.hash_payload)),
      expected: { valid: true },
    },
    {
      id: 'evento-otra-clave',
      description: 'EVENTO bien formado firmado con una clave del atacante',
      evento: signDoc(attacker, evento(attacker.keyId, a.hash_payload)),
      expected: { valid: false, code: 'KEY_ID_MISMATCH' },
    },
    {
      id: 'evento-otra-clave-con-key-id-legitimo',
      description: 'EVENTO firmado por el atacante pero declarando el key_id del firmante legítimo',
      evento: { ...signDoc(attacker, evento(signer.keyId, a.hash_payload)), key_id: signer.keyId },
      expected: { valid: false, code: 'SIGNATURE_INVALID' },
    },
    {
      id: 'hash-alerta-no-coincide',
      description: 'EVENTO legítimo cuyo hash_alerta corresponde a otra alerta',
      evento: signDoc(signer, evento(signer.keyId, otraAlerta.hash_payload)),
      expected: { valid: false, code: 'CANCELACION_HASH_MISMATCH' },
    },
    {
      id: 'hash-alerta-inventado',
      description: 'EVENTO legítimo con un hash_alerta que no es de ninguna alerta',
      evento: signDoc(signer, evento(signer.keyId, 'f'.repeat(64))),
      expected: { valid: false, code: 'CANCELACION_HASH_MISMATCH' },
    },
    {
      id: 'firma-de-alerta-como-evento',
      description: 'Se presenta como evento la firma válida de otra ALERTA',
      evento: otraAlerta,
      expected: { valid: false, code: 'TIPO_DOC_MISMATCH' },
    },
    {
      id: 'evento-de-otra-alerta',
      description: 'EVENTO legítimo para otra alerta_id pero con el hash de esta alerta',
      evento: signDoc(signer, evento(signer.keyId, a.hash_payload, { alerta_id: OTRA_ALERTA_ID })),
      expected: { valid: false, code: 'CANCELACION_ALERTA_MISMATCH' },
    },
    {
      id: 'evento-de-otro-emisor',
      description: 'EVENTO legítimo emitido por un emisor distinto del de la alerta',
      evento: signDoc(signer, evento(signer.keyId, a.hash_payload, { emisor_id: OTRO_EMISOR })),
      expected: { valid: false, code: 'CANCELACION_EMISOR_MISMATCH' },
    },
    {
      id: 'evento-con-hash-alterado-tras-firmar',
      description: 'EVENTO con hash_alerta cambiado después de firmar (hash_payload recalculado, firma original)',
      evento: tamper(signDoc(signer, evento(signer.keyId, a.hash_payload)), (doc) => {
        doc.hash_alerta = 'f'.repeat(64);
      }),
      expected: { valid: false, code: 'SIGNATURE_INVALID' },
    },
  ];

  write('p06-vectors.json', {
    $comment:
      'Generado por packages/verification/scripts/generate-p16-vectors.ts con claves ECDSA P-256 efimeras ya descartadas (firmante y atacante). Solo contiene claves publicas, sobres firmados y el resultado esperado de verifyCancelacion.',
    publicKeyJwk: signer.jwk,
    keyId: signer.keyId,
    alerta: a,
    vectors,
  });
}

function write(name: string, content: unknown): void {
  mkdirSync(outDir, { recursive: true });
  const text = `${JSON.stringify(content, null, 2)}\n`;
  // Red de seguridad: ningún material privado puede llegar al archivo.
  if (/"d"\s*:|PRIVATE KEY/.test(text)) throw new Error(`El vector ${name} contiene material privado`);
  writeFileSync(resolve(outDir, name), text);
  console.log(`Escrito ${name}`);
}

interface P04Vector {
  id: string;
  description: string;
  /** Entradas completas de verifyAlerta, salvo rootJwk y ahora, que son comunes al archivo. */
  input: { alerta: Envelope; eventos: Envelope[]; estado: Envelope; manifiesto: Envelope; versionMinimaVista: number };
  expected: { estado: string; decidida_por: string | null };
}

const AHORA = '2026-10-26T14:10:00Z';

async function generateP04(): Promise<void> {
  const root = await newSigner();
  const legitima = await newSigner();
  const ajena = await newSigner();
  const revocada = await newSigner();
  const nueva = await newSigner();

  const manifiesto = (version: number, activo: Signer, claves: Signer[], revocadas: string[], emisores = [EMISOR]) =>
    signDoc(root, {
      tipo_doc: 'MANIFIESTO',
      version,
      root_key_id: root.keyId,
      issued_at: '2026-10-26T12:00:00Z',
      expires_at: '2026-10-27T12:00:00Z',
      key_id_activo: activo.keyId,
      claves: claves.map((k) => ({ key_id: k.keyId, jwk: k.jwk })),
      revocadas,
      emisores_autorizados: emisores,
    });
  const manifiestoV1 = manifiesto(1, legitima, [legitima], []);
  // v2: la clave 'revocada' estuvo activa y se revoca al pasar a 'nueva' (las firmas antiguas dejan de valer).
  const manifiestoV2 = manifiesto(2, nueva, [revocada, nueva], [revocada.keyId]);

  const alertaDe = (firmante: Signer) => signDoc(firmante, alerta(firmante.keyId));
  const estadoDe = (firmante: Signer) => signDoc(firmante, estado(firmante.keyId));

  const vectors: P04Vector[] = [
    {
      id: 'ok-control',
      description: 'Control: alerta de la clave activa del manifiesto, con ESTADO fresco',
      input: { alerta: alertaDe(legitima), eventos: [], estado: estadoDe(legitima), manifiesto: manifiestoV1, versionMinimaVista: 1 },
      expected: { estado: 'VIGENTE', decidida_por: null },
    },
    {
      id: 'clave-ajena',
      description: 'Alerta con firma válida de una clave que no está en el manifiesto',
      input: { alerta: alertaDe(ajena), eventos: [], estado: estadoDe(ajena), manifiesto: manifiestoV1, versionMinimaVista: 1 },
      expected: { estado: 'NO_CONFIABLE', decidida_por: 'clave_confiable' },
    },
    {
      id: 'clave-ajena-con-estado-de-la-legitima',
      description: 'Alerta de una clave ajena acompañada de un ESTADO VIGENTE legítimo de la misma alerta',
      input: {
        alerta: alertaDe(ajena),
        eventos: [],
        estado: signDoc(legitima, { ...estado(legitima.keyId) }),
        manifiesto: manifiestoV1,
        versionMinimaVista: 1,
      },
      expected: { estado: 'NO_CONFIABLE', decidida_por: 'clave_confiable' },
    },
    {
      id: 'clave-revocada',
      description: 'Alerta con firma válida de una clave que el manifiesto v2 revoca (revocar invalida todas sus firmas)',
      input: { alerta: alertaDe(revocada), eventos: [], estado: estadoDe(revocada), manifiesto: manifiestoV2, versionMinimaVista: 2 },
      expected: { estado: 'NO_CONFIABLE', decidida_por: 'clave_confiable' },
    },
    {
      id: 'clave-revocada-anterior-a-la-revocacion',
      description: 'La misma alerta con el manifiesto v1 (antes de revocar) era de confianza: la revocación no mira emitida_en',
      input: {
        alerta: alertaDe(revocada),
        eventos: [],
        estado: estadoDe(revocada),
        manifiesto: manifiesto(1, revocada, [revocada], []),
        versionMinimaVista: 1,
      },
      expected: { estado: 'VIGENTE', decidida_por: null },
    },
    {
      id: 'emisor-no-autorizado',
      description: 'Firma válida de una clave de confianza, pero el emisor_id de la alerta no figura en emisores_autorizados (B1)',
      input: {
        alerta: alertaDe(legitima),
        eventos: [],
        estado: estadoDe(legitima),
        manifiesto: manifiesto(1, legitima, [legitima], [], [OTRO_EMISOR]),
        versionMinimaVista: 1,
      },
      expected: { estado: 'NO_CONFIABLE', decidida_por: 'clave_confiable' },
    },
    {
      id: 'clave-ajena-declarando-key-id-legitimo',
      description: 'Firma de una clave ajena con el key_id de la clave legítima: la firma no verifica',
      input: {
        alerta: { ...alertaDe(ajena), key_id: legitima.keyId },
        eventos: [],
        estado: estadoDe(legitima),
        manifiesto: manifiestoV1,
        versionMinimaVista: 1,
      },
      expected: { estado: 'MANIPULADA', decidida_por: 'firma_alerta' },
    },
  ];

  write('p04-vectors.json', {
    $comment:
      'Generado por packages/verification/scripts/generate-p16-vectors.ts con claves ECDSA P-256 efimeras ya descartadas (raiz, firmante, clave ajena, clave revocada). Solo contiene claves publicas, sobres firmados y el resultado esperado de verifyAlerta.',
    rootJwk: root.jwk,
    ahora: AHORA,
    vectors,
  });
}

// Sin argumentos genera los tres; con `p04`, `p06` o `p16` solo ese (no cambia los demás archivos versionados).
const only = process.argv.slice(2);
if (only.length === 0 || only.includes('p16')) await generateP16();
if (only.length === 0 || only.includes('p06')) await generateP06();
if (only.length === 0 || only.includes('p04')) await generateP04();
