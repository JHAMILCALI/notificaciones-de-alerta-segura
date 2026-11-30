import { verifyAlerta, verifyManifest, type ResultadoAlerta } from '@alertasegura/verification'
import type { AlertaPublicada, EstadoVerificacion, SignedEnvelope } from '@alertasegura/shared'
import { isApiError } from '../../lib/api.ts'
import type { ApiClient } from '../../lib/api.ts'
import { ROOT_JWK } from '../../trust/root.ts'
import {
  loadSnapshot,
  readManifestVersionMax,
  rememberManifestVersion,
  saveSnapshot,
  type StoredAlert,
} from '../../trust/storage.ts'

/** Lo que se verifica: como StoredAlert, pero el estado puede faltar (alerta compartida sin él). */
export type Verificable = Omit<StoredAlert, 'estado'> & { estado: SignedEnvelope | null }

export interface AlertaVerificada {
  id: string
  /** Resultado criptográfico de la copia recibida o guardada, conservado para mostrar su evidencia. */
  resultado: ResultadoAlerta
  /** Sobres tal como se verificaron: lo único que viaja en un enlace o QR compartido. */
  crudo: Verificable
  /** Sin red no se confirma la vigencia actual, aunque el ESTADO guardado aún no haya caducado. */
  estadoMostrado: EstadoVerificacion
}

export interface Carga<T> {
  data: T
  /** `guardada`: no hubo red y se volvió a verificar la última respuesta con la hora real. */
  fuente: 'red' | 'guardada'
  verificadoEn: Date
}

function aStored(alerta: AlertaPublicada): StoredAlert {
  return { id: alerta.id, alerta: alerta.alerta, eventos: alerta.eventos, estado: alerta.estado }
}

/**
 * Verifica en el navegador, con la raíz anclada y la hora real. La versión máxima del manifiesto solo sube
 * con un manifiesto verificado (S3-22): un manifiesto antiguo o alterado nunca la modifica.
 */
export async function verificar(
  alertas: Verificable[], manifiesto: SignedEnvelope | null, ahora: Date, fuente: Carga<unknown>['fuente'],
): Promise<AlertaVerificada[]> {
  const versionMinimaVista = readManifestVersionMax()
  try {
    const verificado = await verifyManifest({ envelope: manifiesto, rootJwk: ROOT_JWK, ahora, versionMinima: versionMinimaVista })
    rememberManifestVersion(verificado.version)
  } catch {
    // El detalle de por qué falla el manifiesto queda en la evidencia de cada alerta.
  }
  return Promise.all(
    alertas.map(async (a) => {
      const resultado = await verifyAlerta({
        alerta: a.alerta,
        eventos: a.eventos,
        estado: a.estado,
        manifiesto,
        rootJwk: ROOT_JWK,
        ahora,
        versionMinimaVista,
      })
      return { id: a.id, resultado, crudo: a, estadoMostrado: fuente === 'guardada' ? 'NO_COMPROBABLE' : resultado.estado }
    }),
  )
}

/** Sin red o con la API caída se usa la última respuesta; cualquier otro error se muestra tal cual. */
function sinServicio(error: unknown): boolean {
  return isApiError(error) && (error.code === 'NETWORK_ERROR' || error.status >= 500)
}

export async function cargarAlertas(api: ApiClient): Promise<Carga<AlertaVerificada[]>> {
  let alertas: StoredAlert[]
  let manifiesto: SignedEnvelope
  let fuente: 'red' | 'guardada' = 'red'
  try {
    const [lista, manifest] = await Promise.all([api.listAlerts(), api.getTrustManifest()])
    alertas = lista.map(aStored)
    manifiesto = manifest
    saveSnapshot({ manifiesto, alertas })
  } catch (error) {
    const guardada = sinServicio(error) ? loadSnapshot() : null
    if (guardada === null) throw error
    alertas = guardada.alertas
    manifiesto = guardada.manifiesto
    fuente = 'guardada'
  }
  const ahora = new Date()
  return { data: await verificar(alertas, manifiesto, ahora, fuente), fuente, verificadoEn: ahora }
}

export async function cargarAlerta(api: ApiClient, id: string): Promise<Carga<AlertaVerificada>> {
  let alerta: StoredAlert
  let manifiesto: SignedEnvelope
  let fuente: 'red' | 'guardada' = 'red'
  try {
    const [una, manifest] = await Promise.all([api.getAlert(id), api.getTrustManifest()])
    alerta = aStored(una)
    manifiesto = manifest
    // La última alerta vista también sirve para volver a verificarla sin red.
    const otras = (loadSnapshot()?.alertas ?? []).filter((a) => a.id !== alerta.id)
    saveSnapshot({ manifiesto, alertas: [alerta, ...otras] })
  } catch (error) {
    const guardada = sinServicio(error) ? loadSnapshot() : null
    const encontrada = guardada?.alertas.find((a) => a.id === id)
    if (guardada === null || encontrada === undefined) throw error
    alerta = encontrada
    manifiesto = guardada.manifiesto
    fuente = 'guardada'
  }
  const ahora = new Date()
  const [item] = await verificar([alerta], manifiesto, ahora, fuente)
  if (item === undefined) throw new Error('Sin resultado de verificación')
  return { data: item, fuente, verificadoEn: ahora }
}
