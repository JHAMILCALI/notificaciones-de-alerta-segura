import { SignedEnvelopeSchema, type SignedEnvelope } from '@alertasegura/shared'

export const MANIFEST_VERSION_KEY = 'as_manifest_version_max'
export const LAST_ALERTS_KEY = 'as_last_alerts'

/** Un sobre firmado más el id con el que la API lo sirve. Nada de la sesión ni del CSRF. */
export interface StoredAlert {
  id: string
  alerta: SignedEnvelope
  eventos: SignedEnvelope[]
  estado: SignedEnvelope
}

/** Última respuesta vista: se vuelve a verificar con la hora real cuando no hay red. */
export interface Snapshot {
  manifiesto: SignedEnvelope
  alertas: StoredAlert[]
}

// localStorage puede faltar o lanzar (modo privado, cuota, bloqueo): la PWA funciona igual sin él.
function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/** Mayor versión de manifiesto verificada hasta ahora; 0 si no hay ninguna. */
export function readManifestVersionMax(): number {
  try {
    const value = Number(storage()?.getItem(MANIFEST_VERSION_KEY))
    return Number.isInteger(value) && value > 0 ? value : 0
  } catch {
    return 0
  }
}

/** Solo sube la marca y solo debe llamarse con la versión de un manifiesto ya VERIFICADO. */
export function rememberManifestVersion(version: number): void {
  if (!Number.isInteger(version) || version <= readManifestVersionMax()) return
  try {
    storage()?.setItem(MANIFEST_VERSION_KEY, String(version))
  } catch {
    // Sin almacenamiento no hay protección frente a rollback entre sesiones, pero sí dentro de la sesión.
  }
}

export function saveSnapshot(snapshot: Snapshot): void {
  try {
    storage()?.setItem(LAST_ALERTS_KEY, JSON.stringify(snapshot))
  } catch {
    // Cuota llena o almacenamiento bloqueado: se pierde solo la comodidad sin conexión.
  }
}

export function loadSnapshot(): Snapshot | null {
  try {
    const raw = storage()?.getItem(LAST_ALERTS_KEY)
    if (!raw) return null
    const data: unknown = JSON.parse(raw)
    if (typeof data !== 'object' || data === null) return null
    const { manifiesto, alertas } = data as { manifiesto?: unknown; alertas?: unknown }
    const manifest = SignedEnvelopeSchema.safeParse(manifiesto)
    if (!manifest.success || !Array.isArray(alertas)) return null
    const items: StoredAlert[] = []
    for (const candidate of alertas as unknown[]) {
      const item = candidate as Partial<Record<keyof StoredAlert, unknown>> | null
      const alerta = SignedEnvelopeSchema.safeParse(item?.alerta)
      const estado = SignedEnvelopeSchema.safeParse(item?.estado)
      const eventos = Array.isArray(item?.eventos) ? item.eventos.map((e) => SignedEnvelopeSchema.safeParse(e)) : null
      if (typeof item?.id !== 'string' || !alerta.success || !estado.success || eventos === null) continue
      if (!eventos.every((e) => e.success)) continue
      items.push({
        id: item.id,
        alerta: alerta.data,
        estado: estado.data,
        eventos: eventos.flatMap((e) => (e.success ? [e.data] : [])),
      })
    }
    return { manifiesto: manifest.data, alertas: items }
  } catch {
    return null
  }
}
