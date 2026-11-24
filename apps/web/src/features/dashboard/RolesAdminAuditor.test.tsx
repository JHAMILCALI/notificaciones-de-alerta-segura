import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { calls, errorResponse, jsonResponse, makeFetch, renderApp, USER_ID } from '../../test/helpers.tsx'

const ISSUER_ID = '7d3e5a10-2b9c-4f61-8a0d-3c4e5f6a7b81'
const DRAFT_ID = '6c1f9d52-8b0e-4a77-b3a1-0e5d2f9c7a10'

const admin = {
  id: USER_ID,
  email: 'admin@alertasegura.test',
  displayName: 'Admin Prueba',
  role: 'ADMIN',
  permissions: ['users:read', 'users:manage', 'drafts:read-all', 'audit:read'],
}
const auditor = {
  id: USER_ID,
  email: 'auditor@alertasegura.test',
  displayName: 'Auditor Prueba',
  role: 'AUDITOR',
  permissions: ['users:read', 'drafts:read-all', 'audit:read', 'audit:verify'],
}
const issuer = {
  id: USER_ID,
  email: 'emisor@alertasegura.test',
  displayName: 'Emisor Prueba',
  role: 'ISSUER',
  permissions: ['drafts:create', 'drafts:read-own', 'drafts:read-all', 'alerts:publish', 'alerts:cancel'],
}

const summary = (id: string, email: string, role: string, status: string) => ({
  id,
  email,
  displayName: email.split('@')[0],
  role,
  status,
  createdAt: '2026-10-19T12:00:00.000Z',
})

const draft = {
  id: DRAFT_ID,
  tipo: 'LLUVIAS_INTENSAS',
  zona: { departamento: 'COCHABAMBA', municipio: 'Quillacollo' },
  severidad: 'NARANJA',
  mensaje: 'Se esperan lluvias intensas esta noche',
  vigenciaHoras: 12,
  status: 'DRAFT',
  ownerId: ISSUER_ID,
  alertaId: null,
  createdAt: '2026-10-19T12:00:00.000Z',
  updatedAt: '2026-10-19T12:00:00.000Z',
}

const report = (overrides: object = {}) => ({
  ok: true,
  at: '2026-11-16T12:00:00.000Z',
  rows: { total: 12, unchained: 2, chained: 10 },
  legacy: { count: 2, firstSeq: '1', lastSeq: '2' },
  genesisSeq: '3',
  head: { seq: '12', mac: 'a'.repeat(64) },
  checkpoints: { total: 0, verified: 0 },
  problems: [],
  aviso: 'Sin checkpoints externos: no se detecta un truncamiento.',
  ...overrides,
})

describe('ADMIN: suspender y reactivar cuentas', () => {
  function adminRoutes() {
    let issuerStatus = 'ACTIVE'
    const fetchMock = makeFetch((call) => {
      if (call.url.endsWith('/auth/me')) return jsonResponse({ user: admin })
      if (call.url.endsWith('/auth/csrf')) return jsonResponse({ csrfToken: 'tok-admin' })
      if (call.method === 'PATCH' && call.url.endsWith(`/admin/users/${ISSUER_ID}/status`)) {
        issuerStatus = (JSON.parse(call.body ?? '{}') as { status: string }).status
        return jsonResponse({ user: summary(ISSUER_ID, 'emisor@alertasegura.test', 'ISSUER', issuerStatus) })
      }
      if (call.url.endsWith('/admin/users')) {
        return jsonResponse({
          users: [
            summary(USER_ID, 'admin@alertasegura.test', 'ADMIN', 'ACTIVE'),
            summary(ISSUER_ID, 'emisor@alertasegura.test', 'ISSUER', issuerStatus),
          ],
        })
      }
      return errorResponse(404, 'NOT_FOUND', 'No existe')
    })
    return fetchMock
  }

  it('suspende a otro con X-CSRF-Token, recarga y luego lo reactiva; su propia cuenta no tiene botón', async () => {
    const user = userEvent.setup({ delay: null })
    const fetchMock = adminRoutes()
    renderApp({ fetchMock, route: '/admin/usuarios' })

    expect(await screen.findByText('Tu cuenta')).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Suspender la cuenta de emisor@alertasegura.test' }))
    expect(await screen.findByRole('button', { name: 'Reactivar la cuenta de emisor@alertasegura.test' })).toBeInTheDocument()

    const patch = calls(fetchMock).find((c) => c.method === 'PATCH')
    expect(patch?.headers.get('X-CSRF-Token')).toBe('tok-admin')
    expect(JSON.parse(patch?.body ?? '{}')).toEqual({ status: 'DISABLED' })

    await user.click(screen.getByRole('button', { name: 'Reactivar la cuenta de emisor@alertasegura.test' }))
    expect(await screen.findByRole('button', { name: 'Suspender la cuenta de emisor@alertasegura.test' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /admin@alertasegura.test/ })).not.toBeInTheDocument()
  })

  it('si la API rechaza el cambio, lo muestra y no cambia nada', async () => {
    const user = userEvent.setup({ delay: null })
    const fetchMock = makeFetch((call) => {
      if (call.url.endsWith('/auth/me')) return jsonResponse({ user: admin })
      if (call.url.endsWith('/auth/csrf')) return jsonResponse({ csrfToken: 'tok-admin' })
      if (call.method === 'PATCH') return errorResponse(409, 'CONFLICT', 'No puedes cambiar el estado de tu propia cuenta.')
      return jsonResponse({ users: [summary(ISSUER_ID, 'emisor@alertasegura.test', 'ISSUER', 'ACTIVE')] })
    })
    renderApp({ fetchMock, route: '/admin/usuarios' })
    await user.click(await screen.findByRole('button', { name: 'Suspender la cuenta de emisor@alertasegura.test' }))
    expect(await screen.findByText('No puedes cambiar el estado de tu propia cuenta.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Suspender la cuenta de emisor@alertasegura.test' })).toBeEnabled()
  })

  it('el AUDITOR ve la lista de usuarios pero sin acciones', async () => {
    const fetchMock = makeFetch((call) => {
      if (call.url.endsWith('/auth/me')) return jsonResponse({ user: auditor })
      return jsonResponse({ users: [summary(ISSUER_ID, 'emisor@alertasegura.test', 'ISSUER', 'ACTIVE')] })
    })
    renderApp({ fetchMock, route: '/admin/usuarios' })
    expect(await screen.findByText('emisor@alertasegura.test')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Suspender/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Acción' })).not.toBeInTheDocument()
  })
})

describe('borradores de todos (solo lectura)', () => {
  const routes = (me: object) =>
    makeFetch((call) => {
      if (call.url.endsWith('/auth/me')) return jsonResponse({ user: me })
      if (call.url.endsWith('/drafts/all')) return jsonResponse({ drafts: [draft] })
      if (call.url.endsWith('/admin/users')) {
        return jsonResponse({ users: [summary(ISSUER_ID, 'emisor@alertasegura.test', 'ISSUER', 'ACTIVE')] })
      }
      return errorResponse(404, 'NOT_FOUND', 'No existe')
    })

  it.each([
    ['ADMIN', admin],
    ['AUDITOR', auditor],
  ])('%s ve los borradores con el correo del emisor y sin botones de publicar', async (_rol, me) => {
    renderApp({ fetchMock: routes(me), route: '/admin/borradores-todos' })
    expect(await screen.findByText('emisor@alertasegura.test')).toBeInTheDocument()
    expect(screen.getByText('Se esperan lluvias intensas esta noche')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /publicar|cancelar|editar/i })).not.toBeInTheDocument()
  })

  it('el ISSUER ve los borradores de todos en solo lectura, sin pedir la lista de usuarios ni mostrar botones', async () => {
    const fetchMock = routes(issuer)
    renderApp({ fetchMock, route: '/admin/borradores-todos' })
    expect(await screen.findByText('Se esperan lluvias intensas esta noche')).toBeInTheDocument()
    expect(screen.queryByText('Acceso no permitido')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /publicar|cancelar|editar/i })).not.toBeInTheDocument()
    // Sin users:read no se consulta /admin/users: el emisor ajeno se muestra con un identificador corto.
    expect(calls(fetchMock).some((c) => c.url.endsWith('/admin/users'))).toBe(false)
    expect(screen.queryByText('emisor@alertasegura.test')).not.toBeInTheDocument()
  })

  it('el ISSUER no entra a Usuarios ni a Auditoría', async () => {
    for (const route of ['/admin/usuarios', '/admin/auditoria']) {
      const { unmount } = renderApp({ fetchMock: routes(issuer), route })
      expect(await screen.findByText('Acceso no permitido')).toBeInTheDocument()
      unmount()
    }
  })
})

describe('AUDITOR: verificar la cadena de auditoría', () => {
  const routes = (me: object, verify: () => Response = () => jsonResponse(report())) =>
    makeFetch((call) => {
      if (call.url.endsWith('/auth/me')) return jsonResponse({ user: me })
      if (call.url.endsWith('/audit/verify')) return verify()
      if (call.url.includes('/audit')) return jsonResponse({ entries: [] })
      return errorResponse(404, 'NOT_FOUND', 'No existe')
    })

  it('muestra "Cadena íntegra" y el aviso de que faltan checkpoints', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp({ fetchMock: routes(auditor), route: '/admin/auditoria' })
    await user.click(await screen.findByRole('button', { name: 'Verificar cadena de auditoría' }))
    expect(await screen.findByText('Cadena íntegra')).toBeInTheDocument()
    expect(screen.getByText(/Sin checkpoints externos/)).toBeInTheDocument()
  })

  it('si hay manipulación, la señala con el código y la fila', async () => {
    const user = userEvent.setup({ delay: null })
    const verify = () =>
      jsonResponse(report({ ok: false, problems: [{ code: 'BAD_MAC', seq: '7', message: 'MAC distinto al recalculado' }] }))
    renderApp({ fetchMock: routes(auditor, verify), route: '/admin/auditoria' })
    await user.click(await screen.findByRole('button', { name: 'Verificar cadena de auditoría' }))
    expect(await screen.findByText('Se detectaron problemas en la cadena')).toBeInTheDocument()
    expect(screen.getByText('BAD_MAC')).toBeInTheDocument()
    expect(screen.getByText(/en la fila #7/)).toBeInTheDocument()
  })

  it('el ADMIN ve la auditoría pero no tiene el botón de verificar', async () => {
    renderApp({ fetchMock: routes(admin), route: '/admin/auditoria' })
    expect(await screen.findByRole('heading', { name: 'Auditoría' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Verificar cadena de auditoría' })).not.toBeInTheDocument()
  })
})

describe('panel: secciones según el rol', () => {
  it.each([
    ['ADMIN', admin, ['Usuarios', 'Borradores de todos (solo lectura)', 'Auditoría']],
    ['AUDITOR', auditor, ['Usuarios', 'Borradores de todos (solo lectura)', 'Auditoría']],
  ])('%s ve sus secciones', async (_rol, me, links) => {
    const fetchMock = makeFetch((call) => (call.url.endsWith('/auth/me') ? jsonResponse({ user: me }) : errorResponse(404, 'NOT_FOUND', 'x')))
    renderApp({ fetchMock, route: '/admin' })
    for (const name of links) expect(await screen.findByRole('link', { name })).toBeInTheDocument()
  })
})
