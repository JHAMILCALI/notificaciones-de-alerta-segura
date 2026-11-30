import { useCallback, useState } from 'react'
import type { UserSummary } from '@alertasegura/shared'
import { describeError, useResource } from '../../hooks/useResource.ts'
import { useApi } from '../../lib/api-context.ts'
import { useAuth } from '../auth/auth-context.ts'

const dateFormat = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' })

export function UsersPage() {
  const api = useApi()
  const { state } = useAuth()
  const load = useCallback(() => api.listUsers(), [api])
  const resource = useResource(load)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const me = state.status === 'authenticated' ? state.user : null
  const canManage = me?.permissions.includes('users:manage') ?? false

  async function cambiar(user: UserSummary, status: 'ACTIVE' | 'DISABLED') {
    setBusyId(user.id)
    setActionError(null)
    try {
      await api.setUserStatus(user.id, status)
      resource.reload()
    } catch (error) {
      setActionError(describeError(error))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section className="card" aria-labelledby="users-title">
      <h1 id="users-title">Usuarios</h1>
      {canManage && (
        <p className="muted">
          Suspender una cuenta cierra sus sesiones abiertas y le impide iniciar sesión hasta que la reactives. No puedes
          cambiar tu propia cuenta. Las cuentas PENDING son solicitudes hechas desde «Crear cuenta»: apruébalas para que
          puedan entrar o recházalas.
        </p>
      )}
      <div role="status">{actionError !== null && <p className="alert error">{actionError}</p>}</div>
      {resource.status === 'loading' && <p role="status">Cargando usuarios…</p>}
      {resource.status === 'error' && (
        <p role="alert" className="alert error">
          {resource.message}
        </p>
      )}
      {resource.status === 'ready' &&
        (resource.data.length === 0 ? (
          <p>No hay usuarios.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <caption className="sr-only">Usuarios registrados</caption>
              <thead>
                <tr>
                  <th scope="col">Nombre</th>
                  <th scope="col">Correo</th>
                  <th scope="col">Rol</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Creado</th>
                  {canManage && <th scope="col">Acción</th>}
                </tr>
              </thead>
              <tbody>
                {resource.data.map((user) => (
                  <tr key={user.id}>
                    <td>{user.displayName}</td>
                    <td>{user.email}</td>
                    <td>{user.role}</td>
                    <td>{user.status}</td>
                    <td>
                      <time dateTime={user.createdAt}>{dateFormat.format(new Date(user.createdAt))}</time>
                    </td>
                    {canManage && (
                      <td>
                        {user.id === me?.id ? (
                          <span className="muted">Tu cuenta</span>
                        ) : user.status === 'PENDING' ? (
                          <div className="actions">
                            <button
                              type="button"
                              className="primary"
                              onClick={() => void cambiar(user, 'ACTIVE')}
                              disabled={busyId !== null}
                              aria-label={`Aprobar la cuenta de ${user.email}`}
                            >
                              {busyId === user.id ? 'Guardando…' : 'Aprobar'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void cambiar(user, 'DISABLED')}
                              disabled={busyId !== null}
                              aria-label={`Rechazar la cuenta de ${user.email}`}
                            >
                              Rechazar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void cambiar(user, user.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE')}
                            disabled={busyId !== null}
                            aria-label={`${user.status === 'ACTIVE' ? 'Suspender' : 'Reactivar'} la cuenta de ${user.email}`}
                          >
                            {busyId === user.id ? 'Guardando…' : user.status === 'ACTIVE' ? 'Suspender' : 'Reactivar'}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
    </section>
  )
}
