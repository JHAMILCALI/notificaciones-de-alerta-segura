import { useMemo, useState } from 'react'
import { QrCode } from '../../components/QrCode.tsx'
import { enlaceCompartible } from './compartida.ts'
import type { Verificable } from './verificar.ts'

/**
 * Comparte la alerta tal como llegó firmada. El QR lleva solo la alerta y sus cancelaciones, sin el ESTADO de
 * 10 minutos: así no caduca en un afiche y cabe en menos módulos. El enlace sí lleva el estado.
 */
export function CompartirAlerta({ crudo }: { crudo: Verificable }) {
  const [copiado, setCopiado] = useState<'si' | 'no' | null>(null)
  const origen = globalThis.location.origin
  const enlace = useMemo(() => enlaceCompartible(origen, crudo, true), [origen, crudo])
  const enlaceQr = useMemo(() => enlaceCompartible(origen, crudo, false), [origen, crudo])
  const puedeCompartir = typeof navigator.share === 'function'

  async function copiar() {
    try {
      await navigator.clipboard.writeText(enlace)
      setCopiado('si')
    } catch {
      setCopiado('no')
    }
  }

  return (
    <section className="card" aria-labelledby="compartir-title">
      <h2 id="compartir-title">Compartir esta alerta verificable</h2>
      <p className="muted">
        Quien reciba el enlace o escanee el QR comprueba la firma en su propio navegador, aunque llegue por WhatsApp o
        impreso. Una alerta falsa no tiene una firma válida.
      </p>
      <div className="actions">
        <button type="button" className="primary" onClick={() => void copiar()}>
          Copiar enlace
        </button>
        {puedeCompartir && (
          <button type="button" onClick={() => void navigator.share({ title: 'AlertaSegura', url: enlace }).catch(() => undefined)}>
            Compartir…
          </button>
        )}
      </div>
      {copiado === 'si' && <p role="status">Enlace copiado.</p>}
      {copiado === 'no' && (
        <p role="alert" className="alert error">
          No se pudo copiar. Selecciona el enlace y cópialo a mano:
          <br />
          <code>{enlace}</code>
        </p>
      )}
      <QrCode texto={enlaceQr} etiqueta="Código QR de la alerta firmada" />
    </section>
  )
}
