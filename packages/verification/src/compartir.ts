import { SignedEnvelopeSchema, type SignedEnvelope } from '@alertasegura/shared';
import { base64UrlToBytes } from './base64url.ts';
import { VerificationError } from './errors.ts';
import { bytesToHex, sha256 } from './hash.ts';

/**
 * Alerta compartible: los sobres firmados viajan dentro de un texto (enlace o QR) y el receptor los verifica
 * con su PROPIO manifiesto. El texto nunca lleva claves ni manifiesto: no añade ninguna confianza.
 *
 * Formato: `1~<alerta>~<estado>~<evento>...`, donde cada sobre es `payload.firma.key_id` (base64url) y el
 * estado puede ir vacío. `hash_payload` no viaja: se recalcula sobre los bytes recibidos.
 * Solo usa A-Z a-z 0-9 - _ . ~ , así que cabe en un fragmento de URL sin escapes.
 */
export const COMPARTIBLE_VERSION = '1';
/** Una alerta firmada ronda 1 KB y 2 KB con estado y cancelación; esto corta cualquier abuso. */
export const COMPARTIBLE_MAX_CARACTERES = 8192;
/** La API admite una sola cancelación por alerta; se toleran algunas más para que el verificador las rechace. */
export const COMPARTIBLE_MAX_EVENTOS = 4;

export interface Compartible {
  alerta: SignedEnvelope;
  /** `null`: sin estado firmado, el resultado nunca podrá ser VIGENTE. */
  estado: SignedEnvelope | null;
  eventos: SignedEnvelope[];
}

const invalido = (detalle: string) => new VerificationError('INVALID_ENVELOPE', `Alerta compartida no válida: ${detalle}`);

const sobreATexto = (e: SignedEnvelope) => `${e.payload_canonico}.${e.firma}.${e.key_id}`;

export function encodeCompartible(input: { alerta: SignedEnvelope; estado?: SignedEnvelope | null; eventos?: readonly SignedEnvelope[] }): string {
  const eventos = input.eventos ?? [];
  if (eventos.length > COMPARTIBLE_MAX_EVENTOS) throw invalido('demasiados eventos');
  const texto = [
    COMPARTIBLE_VERSION,
    sobreATexto(input.alerta),
    input.estado ? sobreATexto(input.estado) : '',
    ...eventos.map(sobreATexto),
  ].join('~');
  if (texto.length > COMPARTIBLE_MAX_CARACTERES) throw invalido('excede el tamaño máximo');
  return texto;
}

async function textoASobre(texto: string): Promise<SignedEnvelope> {
  const partes = texto.split('.');
  if (partes.length !== 3) throw invalido('sobre mal formado');
  const [payload_canonico, firma, key_id] = partes as [string, string, string];
  // El hash se deriva de los bytes recibidos; la forma exacta la valida el esquema estricto.
  let hash_payload: string;
  try {
    hash_payload = bytesToHex(new Uint8Array(await sha256(base64UrlToBytes(payload_canonico))));
  } catch {
    throw invalido('payload no es base64url');
  }
  const parsed = SignedEnvelopeSchema.safeParse({ payload_canonico, hash_payload, firma, key_id });
  if (!parsed.success) throw invalido('sobre mal formado');
  return parsed.data;
}

/** Acepta el texto crudo o un enlace completo (se toma lo que sigue al último `#`). Lanza VerificationError. */
export async function decodeCompartible(entrada: string): Promise<Compartible> {
  const hash = entrada.lastIndexOf('#');
  const texto = (hash >= 0 ? entrada.slice(hash + 1) : entrada).trim();
  if (texto.length === 0) throw invalido('vacía');
  if (texto.length > COMPARTIBLE_MAX_CARACTERES) throw invalido('excede el tamaño máximo');
  if (!/^[A-Za-z0-9_.~-]+$/.test(texto)) throw invalido('caracteres no permitidos');
  const [version, alerta, estado, ...eventos] = texto.split('~');
  if (version !== COMPARTIBLE_VERSION) throw invalido('versión de formato desconocida');
  if (alerta === undefined || alerta === '') throw invalido('falta la alerta');
  if (eventos.length > COMPARTIBLE_MAX_EVENTOS) throw invalido('demasiados eventos');
  return {
    alerta: await textoASobre(alerta),
    estado: estado ? await textoASobre(estado) : null,
    eventos: await Promise.all(eventos.map(textoASobre)),
  };
}
