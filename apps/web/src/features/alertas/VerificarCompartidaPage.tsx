import { VerificationError } from '@alertasegura/verification'
import { useCallback, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Icon } from '../../components/Icon.tsx'
import { useApi } from '../../lib/api-context.ts'
import { cargarCompartida } from './compartida.ts'
import { DetalleAlerta } from './AlertaDetallePage.tsx'
import { useCarga } from './useCarga.ts'
import type { AlertaVerificada, Carga } from './verificar.ts'

type Resultado = { invalida: true } | { invalida: false; carga: Carga<AlertaVerificada> }

const AVISO_SIN_RED =
  'Sin conexión con el servidor: se revisaron las firmas con lo que traía el enlace y el manifiesto guardado en este dispositivo. ' +
  'Sirve para saber si la alerta es auténtica, no para confirmar que sigue vigente.'

function PegarAlerta() {
  const navigate = useNavigate()
  const [texto, setTexto] = useState('')
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const i = texto.lastIndexOf('#')
    const token = (i >= 0 ? texto.slice(i + 1) : texto).trim()
    if (token !== '') void navigate({ hash: token })
  }
  return (
    <div className="verify-layout"><section className="card verify-card" aria-labelledby="pegar-title">
      <span className="page-kicker"><Icon name="shield" /> Verificación ciudadana</span>
      <h1 id="pegar-title">Verificar una alerta recibida</h1>
      <p>
        Escanea el código QR con la cámara del teléfono o abre el enlace que te enviaron. También puedes pegarlo aquí. La
        firma se comprueba en este navegador: nadie tiene que creer en quien te la envió.
      </p>
      <form onSubmit={enviar} className="verify-form">
        <label htmlFor="enlace-alerta">Enlace o código de la alerta</label>
        <textarea id="enlace-alerta" rows={5} value={texto} onChange={(e) => setTexto(e.target.value)} spellCheck={false} placeholder="Pega aquí el enlace que recibiste" />
        <button type="submit" className="primary" disabled={texto.trim() === ''}>
          <Icon name="search" /> Verificar
        </button>
      </form>
    </section><aside className="verify-aside"><span className="verify-aside-icon"><Icon name="shield" /></span><h2>Comprueba antes de compartir</h2><p>El resultado te indica si la firma es válida, si el emisor es confiable y si el estado de la alerta se puede confirmar.</p><div className="verify-aside-steps"><span><Icon name="link" /> Pega el enlace o código</span><span><Icon name="shield" /> Revisa la firma</span><span><Icon name="file" /> Consulta la evidencia</span></div></aside></div>
  )
}

export function VerificarCompartidaPage() {
  const api = useApi()
  const token = useLocation().hash.slice(1)
  const load = useCallback(async (): Promise<Resultado> => {
    try {
      return { invalida: false, carga: await cargarCompartida(api, token) }
    } catch (error) {
      if (error instanceof VerificationError) return { invalida: true }
      throw error
    }
  }, [api, token])
  const carga = useCarga(load)

  if (token === '') return <PegarAlerta />
  if (carga.status === 'loading') return <p role="status">Verificando la firma de la alerta…</p>
  if (carga.status === 'error' || carga.data.invalida) {
    return (
      <section className="card">
        <p role="alert" className="alert error">
          {carga.status === 'error' ? carga.message : 'Este enlace o código no es una alerta de AlertaSegura bien formada. No lo uses.'}
        </p>
        <Link to="/v">Probar con otro enlace</Link>
      </section>
    )
  }
  const { data: item, fuente, verificadoEn } = carga.data.carga
  return (
    <>
      <p className="muted">Alerta recibida por enlace o código QR, verificada en este navegador.</p>
      <DetalleAlerta item={item} fuente={fuente} verificadoEn={verificadoEn} avisoSinRed={AVISO_SIN_RED} />
    </>
  )
}
