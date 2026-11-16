import { useCallback, useState } from 'react'
import type { AuditVerifyResponse } from '@alertasegura/shared'
import { describeError, useResource } from '../../hooks/useResource.ts'
import { useApi } from '../../lib/api-context.ts'
import { useAuth } from '../auth/auth-context.ts'

const dateFormat = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'medium' })
const LIMITS = [25, 50, 100, 200]

export function AuditPage() {
  const api = useApi()
  const [limit, setLimit] = useState(50)
  const load = useCallback(() => api.listAudit(limit), [api, limit])
  const resource = useResource(load)
  const { state } = useAuth()
  const canVerify = state.status === 'authenticated' && state.user.permissions.includes('audit:verify')
  const [verifying, setVerifying] = useState(false)
  const [report, setReport] = useState<AuditVerifyResponse | null>(null)
  const [verifyError, setVerifyError] = useState<string | null>(null)

  async function verify() {
    setVerifying(true)
    setVerifyError(null)
    setReport(null)
    try {
      setReport(await api.verifyAudit())
      resource.reload() // la propia verificación queda registrada como AUDIT_VERIFIED
    } catch (error) {
      setVerifyError(describeError(error))
    } finally {
      setVerifying(false)
    }
  }

  return (
    <section className="card" aria-labelledby="audit-title">
      <h1 id="audit-title">Auditoría</h1>
      {canVerify && (
        <div className="field">
          <button type="button" onClick={() => void verify()} disabled={verifying}>
            {verifying ? 'Verificando…' : 'Verificar cadena de auditoría'}
          </button>
          <div role="status">
            {verifyError !== null && <p className="alert error">{verifyError}</p>}
            {report !== null && (
              <div className={report.ok ? 'alert ok' : 'alert error'}>
                <p>
                  <strong>{report.ok ? 'Cadena íntegra' : 'Se detectaron problemas en la cadena'}</strong>:{' '}
                  {report.rows.chained} filas encadenadas
                  {report.legacy.count > 0 ? `, ${report.legacy.count} anteriores a la cadena` : ''}
                  {report.head !== null ? `, última fila #${report.head.seq}` : ''}.
                </p>
                {report.problems.length > 0 && (
                  <ul>
                    {report.problems.map((problem, index) => (
                      <li key={`${problem.code}-${problem.seq ?? 'x'}-${index}`}>
                        <code>{problem.code}</code>
                        {problem.seq !== null ? ` en la fila #${problem.seq}` : ''}: {problem.message}
                      </li>
                    ))}
                  </ul>
                )}
                {report.aviso !== null && <p className="muted">{report.aviso}</p>}
              </div>
            )}
          </div>
        </div>
      )}
      <div className="field inline">
        <label htmlFor="audit-limit">Registros</label>
        <select id="audit-limit" value={limit} onChange={(event) => setLimit(Number(event.target.value))}>
          {LIMITS.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <button type="button" onClick={resource.reload}>
          Actualizar
        </button>
      </div>
      {resource.status === 'loading' && <p role="status">Cargando registros…</p>}
      {resource.status === 'error' && (
        <p role="alert" className="alert error">
          {resource.message}
        </p>
      )}
      {resource.status === 'ready' &&
        (resource.data.length === 0 ? (
          <p>No hay registros.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <caption className="sr-only">Registro de auditoría, más recientes primero</caption>
              <thead>
                <tr>
                  <th scope="col">Fecha</th>
                  <th scope="col">Acción</th>
                  <th scope="col">Resultado</th>
                  <th scope="col">Actor</th>
                  <th scope="col">IP</th>
                  <th scope="col">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {resource.data.map((entry) => (
                  <tr key={entry.id}>
                    <td>
                      <time dateTime={entry.occurredAt}>{dateFormat.format(new Date(entry.occurredAt))}</time>
                    </td>
                    <td>
                      <code>{entry.action}</code>
                    </td>
                    <td>{entry.outcome}</td>
                    <td className="mono">{entry.actorId ?? '—'}</td>
                    <td>{entry.ip ?? '—'}</td>
                    <td>
                      {entry.targetType !== null && (
                        <span>
                          {entry.targetType}
                          {entry.targetId !== null ? `:${entry.targetId}` : ''}{' '}
                        </span>
                      )}
                      {Object.keys(entry.metadata).length > 0 && <code>{JSON.stringify(entry.metadata)}</code>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
    </section>
  )
}
