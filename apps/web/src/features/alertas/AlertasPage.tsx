import {
  DEPARTAMENTO_ETIQUETAS,
  DEPARTAMENTOS,
  NIVELES_ALERTA,
  NIVEL_ALERTA_ETIQUETAS,
  TIPO_ALERTA_ETIQUETAS,
  type Departamento,
  type NivelAlerta,
} from '@alertasegura/shared'
import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import { NivelBadge } from '../../components/NivelBadge.tsx'
import { Icon } from '../../components/Icon.tsx'
import { useApi } from '../../lib/api-context.ts'
import { formatDateTimeBolivia } from '../../lib/format.ts'
import { ESTADO_EXPLICACION, contenidoConfiable } from './estado.ts'
import { EstadoBadge } from './EstadoBadge.tsx'
import { useCarga } from './useCarga.ts'
import { cargarAlertas, type AlertaVerificada } from './verificar.ts'

function AlertaItem({ item }: { item: AlertaVerificada }) {
  const { estadoMostrado } = item
  const alerta = contenidoConfiable(item)
  return (
    <li className="alerta-item">
      <p className="alerta-estado">
        <EstadoBadge estado={estadoMostrado} />
        {alerta !== null && <NivelBadge nivel={alerta.severidad} />}
      </p>
      {alerta === null ? (
        <>
          <h3>Alerta sin contenido verificable</h3>
          <p className="muted">{ESTADO_EXPLICACION[estadoMostrado]}</p>
        </>
      ) : (
        <>
          <h3>{TIPO_ALERTA_ETIQUETAS[alerta.tipo]}</h3>
          <p className="muted">
            {DEPARTAMENTO_ETIQUETAS[alerta.zona.departamento]}
            {alerta.zona.municipio !== null && ` · ${alerta.zona.municipio}`} · emitida{' '}
            <time dateTime={alerta.emitida_en}>{formatDateTimeBolivia(alerta.emitida_en)}</time>
          </p>
          {estadoMostrado !== 'VIGENTE' && <p className="muted">{ESTADO_EXPLICACION[estadoMostrado]}</p>}
          <p className="alerta-mensaje">{alerta.mensaje}</p>
        </>
      )}
      <Link to={`/alertas/${item.id}`}>Ver evidencia de verificación</Link>
    </li>
  )
}

/**
 * Filtra solo lo verificado: una alerta sin contenido de confianza no tiene departamento ni nivel fiables,
 * así que se muestra siempre (ocultarla escondería precisamente las manipuladas).
 */
function Lista({
  items,
  departamento,
  nivel,
}: {
  items: AlertaVerificada[]
  departamento: Departamento | ''
  nivel: NivelAlerta | ''
}) {
  const [mostradas, setMostradas] = useState(9)
  const visibles = items.filter((item) => {
    const alerta = contenidoConfiable(item)
    if (alerta === null) return true
    return (departamento === '' || alerta.zona.departamento === departamento) && (nivel === '' || alerta.severidad === nivel)
  })
  if (items.length === 0) return <p>No hay alertas publicadas.</p>
  if (visibles.length === 0) return <p>Ninguna alerta coincide con los filtros.</p>
  return (
    <>
      <ul className="alerta-lista">
        {visibles.slice(0, mostradas).map((item) => (
          <AlertaItem key={item.id} item={item} />
        ))}
      </ul>
      {visibles.length > 9 && (
        <div className="alert-list-footer">
          <p>Mostrando {Math.min(mostradas, visibles.length)} de {visibles.length} alertas</p>
          {visibles.length > mostradas && <button type="button" onClick={() => setMostradas((actual) => actual + 9)}>Mostrar más alertas</button>}
        </div>
      )}
    </>
  )
}

export function AlertasPage() {
  const api = useApi()
  const load = useCallback(() => cargarAlertas(api), [api])
  const carga = useCarga(load)
  const [departamento, setDepartamento] = useState<Departamento | ''>('')
  const [nivel, setNivel] = useState<NivelAlerta | ''>('')

  return (
    <>
      <section className="card alerts-intro" aria-labelledby="alertas-title">
        <span className="page-kicker"><Icon name="bell" /> Consulta pública</span>
        <h1 id="alertas-title">Alertas oficiales verificables</h1>
        <p>
          Cada alerta se verifica en tu propio navegador: su firma, la confianza en quien la firmó y si sigue vigente. No
          dependes de lo que diga el servidor. Las horas se muestran en hora de Bolivia.
        </p>
        <p className="muted">
          Sin una comprobación completa y reciente, una alerta nunca se muestra como vigente.{' '}
          <Link to="/laboratorio/criptografia">Laboratorio criptográfico</Link>
        </p>
      </section>

      <section className="card alerts-consulta" aria-labelledby="consulta-title">
        <h2 id="consulta-title">Consulta ciudadana</h2>
        {carga.status === 'loading' && <p role="status">Cargando y verificando alertas…</p>}
        {carga.status === 'error' && (
          <p role="alert" className="alert error">
            {carga.message}
          </p>
        )}
        {carga.status === 'ready' && (
          <>
            {carga.data.fuente === 'guardada' && (
              <p role="status" className="alert warn">
                Sin conexión con el servidor: se revisan las firmas de las últimas alertas guardadas, pero no se puede
                confirmar su vigencia actual.
              </p>
            )}
            <p className="muted">
              {carga.data.fuente === 'guardada' ? 'Copia revisada a las ' : 'Verificado a las '}
              <time dateTime={carga.data.verificadoEn.toISOString()}>
                {formatDateTimeBolivia(carga.data.verificadoEn.toISOString())}
              </time>
            </p>
            <div className="filtros">
              <div className="field inline">
                <label htmlFor="filtro-departamento">Departamento</label>
                <select
                  id="filtro-departamento"
                  value={departamento}
                  onChange={(e) => setDepartamento(e.target.value as Departamento | '')}
                >
                  <option value="">Todos</option>
                  {DEPARTAMENTOS.map((d) => (
                    <option key={d} value={d}>
                      {DEPARTAMENTO_ETIQUETAS[d]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field inline">
                <label htmlFor="filtro-nivel">Nivel</label>
                <select id="filtro-nivel" value={nivel} onChange={(e) => setNivel(e.target.value as NivelAlerta | '')}>
                  <option value="">Todos</option>
                  {NIVELES_ALERTA.map((n) => (
                    <option key={n} value={n}>
                      {NIVEL_ALERTA_ETIQUETAS[n]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <Lista key={`${departamento}/${nivel}`} items={carga.data.data} departamento={departamento} nivel={nivel} />
          </>
        )}
      </section>
    </>
  )
}
