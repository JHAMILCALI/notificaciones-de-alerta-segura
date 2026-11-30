import type { SignedEnvelope } from '@alertasegura/shared'
import { base64UrlToBytes, decodeCompartible, encodeCompartible } from '@alertasegura/verification'
import type { ApiClient } from '../../lib/api.ts'
import { loadSnapshot, saveSnapshot } from '../../trust/storage.ts'
import { verificar, type AlertaVerificada, type Carga, type Verificable } from './verificar.ts'

/** Ruta de la PWA que verifica una alerta compartida. Los datos van en el fragmento: nunca llegan al servidor. */
export const RUTA_COMPARTIDA = '/v'

export function enlaceCompartible(origen: string, crudo: Verificable, conEstado = true): string {
  const texto = encodeCompartible({ alerta: crudo.alerta, estado: conEstado ? crudo.estado : null, eventos: crudo.eventos })
  return `${origen}${RUTA_COMPARTIDA}#${texto}`
}

/** Solo sirve para pedir al servidor el estado actual; lo que responda se verifica igual que todo lo demás. */
function alertaIdDe(sobre: SignedEnvelope): string | null {
  try {
    const doc: unknown = JSON.parse(new TextDecoder().decode(base64UrlToBytes(sobre.payload_canonico)))
    const id = (doc as { alerta_id?: unknown } | null)?.alerta_id
    return typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id) ? id : null
  } catch {
    return null
  }
}

/**
 * Verifica una alerta recibida por enlace o QR. La confianza sale SOLO del manifiesto propio del receptor
 * (el de la API o el guardado); el texto compartido no trae claves. Con red se piden además los eventos y el
 * estado actuales: así un enlace al que le quitaron la cancelación no puede aparentar vigencia. Sin red se
 * revisan las firmas con lo que traía el enlace y nunca se confirma la vigencia.
 * Lanza VerificationError si el texto no es una alerta compartida.
 */
export async function cargarCompartida(api: ApiClient, texto: string): Promise<Carga<AlertaVerificada>> {
  const compartida = await decodeCompartible(texto)
  const id = alertaIdDe(compartida.alerta)
  const [manifest, actual] = await Promise.allSettled([
    api.getTrustManifest(),
    id === null ? Promise.reject(new Error('sin identificador')) : api.getAlert(id),
  ])

  const previo = loadSnapshot()
  let manifiesto: SignedEnvelope | null = previo?.manifiesto ?? null
  if (manifest.status === 'fulfilled') {
    manifiesto = manifest.value
    // Primera vez que este dispositivo ve el manifiesto: queda guardado para verificar después sin red.
    saveSnapshot({ manifiesto, alertas: previo?.alertas ?? [] })
  }

  // `guardada` solo cuando no se pudo traer el manifiesto: ahí nunca se confirma la vigencia. Si hay red pero el
  // servidor no responde por esta alerta, valen los sobres del enlace; su estado caduca a los 10 minutos.
  const fuente = manifest.status === 'fulfilled' ? 'red' : 'guardada'
  const delServidor = actual.status === 'fulfilled' ? actual.value : null
  const crudo: Verificable = {
    id: id ?? 'compartida',
    alerta: compartida.alerta,
    eventos: delServidor?.eventos ?? compartida.eventos,
    // Sin estado firmado el resultado no puede ser VIGENTE.
    estado: delServidor?.estado ?? compartida.estado,
  }
  const ahora = new Date()
  const [item] = await verificar([crudo], manifiesto, ahora, fuente)
  if (item === undefined) throw new Error('Sin resultado de verificación')
  return { data: item, fuente, verificadoEn: ahora }
}
