import { bytesToBase64Url, canonicalize, computeKid } from '@alertasegura/verification'

/** Claves efímeras de prueba (Web Crypto, P-256). Nada se guarda: viven solo mientras corre el test. */
export interface TestKey {
  privateKey: CryptoKey
  jwk: { kty: 'EC'; crv: 'P-256'; x: string; y: string }
  kid: string
}

export async function makeKey(): Promise<TestKey> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const { kty, crv, x, y } = await crypto.subtle.exportKey('jwk', pair.publicKey)
  const jwk = { kty: kty as 'EC', crv: crv as 'P-256', x: x as string, y: y as string }
  return { privateKey: pair.privateKey, jwk, kid: await computeKid(jwk) }
}

export interface Envelope {
  payload_canonico: string
  hash_payload: string
  firma: string
  key_id: string
}

function hex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function sign(document: unknown, key: TestKey): Promise<Envelope> {
  const bytes = new TextEncoder().encode(canonicalize(document))
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key.privateKey, bytes))
  return {
    payload_canonico: bytesToBase64Url(bytes),
    hash_payload: hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))),
    firma: bytesToBase64Url(signature),
    key_id: key.kid,
  }
}

/** Altera el payload tras firmar: el hash se recalcula, pero la firma es la original. */
export async function tamper(original: Envelope, mutate: (doc: Record<string, unknown>) => void): Promise<Envelope> {
  const text = new TextDecoder().decode(Uint8Array.from(atob(original.payload_canonico.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))
  const doc = JSON.parse(text) as Record<string, unknown>
  mutate(doc)
  const bytes = new TextEncoder().encode(canonicalize(doc))
  return {
    ...original,
    payload_canonico: bytesToBase64Url(bytes),
    hash_payload: hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))),
  }
}

/** ISO 8601 UTC con segundos, relativo a ahora (en segundos). */
export function iso(offsetSeconds: number): string {
  return new Date(Math.floor(Date.now() / 1000) * 1000 + offsetSeconds * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z')
}

export const EMISOR = '9b2e7f10-4a6d-4d58-8c33-5e0f1a7b2d44'

export function manifestDoc(root: TestKey, claves: TestKey[], activo: TestKey, opts: { version?: number; revocadas?: string[] } = {}) {
  return {
    tipo_doc: 'MANIFIESTO' as const,
    version: opts.version ?? 1,
    root_key_id: root.kid,
    issued_at: iso(-3600),
    expires_at: iso(23 * 3600),
    key_id_activo: activo.kid,
    claves: claves.map((k) => ({ key_id: k.kid, jwk: k.jwk })),
    revocadas: opts.revocadas ?? [],
    emisores_autorizados: [EMISOR],
  }
}

export function alertaDoc(
  keyId: string,
  id: string,
  over: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    tipo_doc: 'ALERTA',
    version: 1,
    key_id: keyId,
    alerta_id: id,
    emisor_id: EMISOR,
    tipo: 'LLUVIAS_INTENSAS',
    zona: { departamento: 'COCHABAMBA', municipio: 'Quillacollo' },
    severidad: 'NARANJA',
    mensaje: 'Se esperan lluvias intensas esta noche en el valle.',
    emitida_en: iso(-300),
    expira_en: iso(5 * 3600),
    ...over,
  }
}

export function estadoDoc(keyId: string, id: string, over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    tipo_doc: 'ESTADO',
    version: 1,
    key_id: keyId,
    alerta_id: id,
    secuencia: 0,
    ultimo_evento_hash: null,
    estado: 'VIGENTE',
    issued_at: iso(-60),
    expires_at: iso(540),
    ...over,
  }
}

export function eventoDoc(keyId: string, id: string, hashAlerta: string): Record<string, unknown> {
  return {
    tipo_doc: 'EVENTO',
    version: 1,
    key_id: keyId,
    evento_id: '7e4b1d36-9a02-4c58-b1f7-0d6c3a5e8b92',
    alerta_id: id,
    hash_alerta: hashAlerta,
    emisor_id: EMISOR,
    accion: 'CANCELACION',
    emitida_en: iso(-30),
  }
}

/** Raíz de prueba única de este archivo: las pruebas de las páginas la sustituyen por la anclada. */
export const testRoot = await makeKey()
