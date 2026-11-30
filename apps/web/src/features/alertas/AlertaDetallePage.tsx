import { COMPROBACIONES, DEPARTAMENTO_ETIQUETAS, TIPO_ALERTA_ETIQUETAS, type ComprobacionId } from '@alertasegura/shared'
import { useCallback, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { NivelBadge } from '../../components/NivelBadge.tsx'
import { useApi } from '../../lib/api-context.ts'
import { formatDateTimeBolivia } from '../../lib/format.ts'
import { ESTADO_EXPLICACION, contenidoConfiable } from './estado.ts'
import { EstadoBadge } from './EstadoBadge.tsx'
import { useCarga } from './useCarga.ts'
import { CompartirAlerta } from './CompartirAlerta.tsx'
import { cargarAlerta, type AlertaVerificada, type Carga } from './verificar.ts'

const NOMBRE_COMPROBACION: Record<ComprobacionId, string> = {
  manifiesto: 'Manifiesto de confianza',
  firma_alerta: 'Firma de la alerta',
  clave_confiable: 'Clave de confianza',
  eventos: 'Eventos',
  cancelacion: 'Cancelación',
  vigencia: 'Vigencia',
  estado_fresco: 'Estado firmado reciente',
}

function Evidencia({ item, sinRed }: { item: AlertaVerificada; sinRed: boolean }) {
  const { resultado } = item
  const evaluadas = new Set(resultado.evidencia.map((c) => c.id))
  return (
    <section className="card" aria-labelledby="evidencia-title">
      <h2 id="evidencia-title">Evidencia de verificación</h2>
      {sinRed && <p className="muted">Estas comprobaciones corresponden a la copia guardada; no confirman la vigencia actual.</p>}
      {resultado.decidida_por !== null && (
        <p className="muted">
          {sinRed ? 'En la copia guardada, decidió el resultado: ' : 'Decidió el resultado: '}
          <strong>{NOMBRE_COMPROBACION[resultado.decidida_por]}</strong>
        </p>
      )}
      <ul className="evidencia-lista">
        {resultado.evidencia.map((c) => (
          <li key={c.id} className={c.ok ? 'ok' : 'fallo'}>
            <span aria-hidden="true">{c.ok ? '✅' : '❌'}</span> <strong>{NOMBRE_COMPROBACION[c.id]}</strong>
            <span className="visually-hidden">{c.ok ? ': correcta' : ': no pasó'}</span>
            <br />
            <span className="muted">{c.detalle}</span>
          </li>
        ))}
        {COMPROBACIONES.filter((id) => !evaluadas.has(id)).map((id) => (
          <li key={id} className="pendiente">
            <span aria-hidden="true">➖</span> <strong>{NOMBRE_COMPROBACION[id]}</strong>
            <span className="visually-hidden">: no se evaluó</span>
            <br />
            <span className="muted">No se evaluó: un resultado anterior ya decidió el estado.</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Eventos({ item }: { item: AlertaVerificada }) {
  const { eventos } = item.resultado
  return (
    <section className="card" aria-labelledby="eventos-title">
      <h2 id="eventos-title">Historial de eventos</h2>
      {eventos.length === 0 ? (
        <p>Sin eventos recibidos.</p>
      ) : (
        <ol className="evidencia-lista">
          {eventos.map((evento, index) => (
            <li key={index} className={evento.aceptado ? 'ok' : 'fallo'}>
              <span aria-hidden="true">{evento.aceptado ? '✅' : '❌'}</span>{' '}
              <strong>{evento.aceptado ? 'Cancelación aceptada' : 'Evento rechazado'}</strong>
              {evento.evento !== null && (
                <>
                  {' · '}
                  <time dateTime={evento.evento.emitida_en}>{formatDateTimeBolivia(evento.evento.emitida_en)}</time>
                </>
              )}
              <br />
              <span className="muted">{evento.motivo}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/** Contenido verificado de una alerta con su evidencia; lo comparten el detalle y la alerta recibida por enlace. */
export function DetalleAlerta({
  item,
  fuente,
  verificadoEn,
  avisoSinRed = 'Sin conexión con el servidor: se usó la última copia guardada para revisar sus firmas. No se puede confirmar la vigencia actual.',
  children,
}: {
  item: AlertaVerificada
  fuente: Carga<unknown>['fuente']
  verificadoEn: Date
  avisoSinRed?: string
  children?: ReactNode
}) {
  const alerta = contenidoConfiable(item)
  return (
    <>
      <section className="card" aria-labelledby="detalle-title">
        <h1 id="detalle-title">{alerta === null ? 'Alerta sin contenido verificable' : TIPO_ALERTA_ETIQUETAS[alerta.tipo]}</h1>
        <p className="alerta-estado">
          <EstadoBadge estado={item.estadoMostrado} />
          {alerta !== null && <NivelBadge nivel={alerta.severidad} />}
        </p>
        <p>{ESTADO_EXPLICACION[item.estadoMostrado]}</p>
        {fuente === 'guardada' && (
          <p role="status" className="alert warn">
            {avisoSinRed}
          </p>
        )}
        {alerta !== null && (
          <>
            <dl className="kv">
              <dt>Zona</dt>
              <dd>
                {DEPARTAMENTO_ETIQUETAS[alerta.zona.departamento]}
                {alerta.zona.municipio !== null && ` · ${alerta.zona.municipio}`}
              </dd>
              <dt>Emitida</dt>
              <dd>
                <time dateTime={alerta.emitida_en}>{formatDateTimeBolivia(alerta.emitida_en)}</time>
              </dd>
              <dt>Vence</dt>
              <dd>
                <time dateTime={alerta.expira_en}>{formatDateTimeBolivia(alerta.expira_en)}</time>
              </dd>
            </dl>
            <p className="alerta-mensaje">{alerta.mensaje}</p>
          </>
        )}
        <p className="muted">
          {fuente === 'guardada' ? 'Copia revisada a las ' : 'Verificado a las '}
          <time dateTime={verificadoEn.toISOString()}>{formatDateTimeBolivia(verificadoEn.toISOString())}</time> ·
          Identificador: <code>{alerta?.alerta_id ?? item.id}</code>
        </p>
      </section>
      {children}
      <Evidencia item={item} sinRed={fuente === 'guardada'} />
      <Eventos item={item} />
    </>
  )
}

export function AlertaDetallePage() {
  const api = useApi()
  const { id = '' } = useParams()
  const load = useCallback(() => cargarAlerta(api, id), [api, id])
  const carga = useCarga(load)

  if (carga.status === 'loading') return <p role="status">Cargando y verificando la alerta…</p>
  if (carga.status === 'error') {
    return (
      <section className="card">
        <p role="alert" className="alert error">
          {carga.message}
        </p>
        <Link to="/alertas">Volver a las alertas</Link>
      </section>
    )
  }
  const { data: item, fuente, verificadoEn } = carga.data
  return (
    <>
      <p>
        <Link to="/alertas">← Todas las alertas</Link>
      </p>
      <DetalleAlerta item={item} fuente={fuente} verificadoEn={verificadoEn}>
        {contenidoConfiable(item) !== null && <CompartirAlerta crudo={item.crudo} />}
      </DetalleAlerta>
    </>
  )
}
