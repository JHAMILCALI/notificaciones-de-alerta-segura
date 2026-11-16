import { DEPARTAMENTO_ETIQUETAS, TIPO_ALERTA_ETIQUETAS, type Draft } from '@alertasegura/shared'
import { useCallback } from 'react'
import { NivelBadge } from '../../components/NivelBadge.tsx'
import { useResource } from '../../hooks/useResource.ts'
import { useApi } from '../../lib/api-context.ts'
import { formatDateTimeBolivia } from '../../lib/format.ts'

function zonaTexto(draft: Draft): string {
  const departamento = DEPARTAMENTO_ETIQUETAS[draft.zona.departamento]
  return draft.zona.municipio === null ? departamento : `${draft.zona.municipio}, ${departamento}`
}

/** Solo lectura (drafts:read-all, ADMIN y AUDITOR): sin publicar, cancelar ni editar. */
export function AllDraftsPage() {
  const api = useApi()
  // Los correos salen de /admin/users, que ADMIN y AUDITOR también pueden leer.
  const load = useCallback(async () => {
    const [drafts, users] = await Promise.all([api.listAllDrafts(), api.listUsers()])
    const emails = new Map(users.map((user) => [user.id, user.email]))
    return drafts.map((draft) => ({ draft, emisor: emails.get(draft.ownerId) ?? draft.ownerId }))
  }, [api])
  const resource = useResource(load)

  return (
    <section className="card" aria-labelledby="all-drafts-title">
      <h1 id="all-drafts-title">Borradores de todos los emisores</h1>
      <p className="muted">Solo lectura: desde aquí no se puede publicar, cancelar ni editar.</p>
      {resource.status === 'loading' && <p role="status">Cargando borradores…</p>}
      {resource.status === 'error' && (
        <p role="alert" className="alert error">
          {resource.message}
        </p>
      )}
      {resource.status === 'ready' &&
        (resource.data.length === 0 ? (
          <p>No hay borradores.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <caption className="sr-only">Borradores de todos los emisores, más recientes primero</caption>
              <thead>
                <tr>
                  <th scope="col">Creado</th>
                  <th scope="col">Emisor</th>
                  <th scope="col">Alerta</th>
                  <th scope="col">Zona</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Mensaje</th>
                </tr>
              </thead>
              <tbody>
                {resource.data.map(({ draft, emisor }) => (
                  <tr key={draft.id}>
                    <td>
                      <time dateTime={draft.createdAt}>{formatDateTimeBolivia(draft.createdAt)}</time>
                    </td>
                    <td>{emisor}</td>
                    <td>
                      {TIPO_ALERTA_ETIQUETAS[draft.tipo]} <NivelBadge nivel={draft.severidad} />
                    </td>
                    <td>{zonaTexto(draft)}</td>
                    <td>{draft.status === 'PUBLISHED' ? 'Publicado' : 'Borrador'}</td>
                    <td className="pre-wrap">{draft.mensaje}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
    </section>
  )
}
