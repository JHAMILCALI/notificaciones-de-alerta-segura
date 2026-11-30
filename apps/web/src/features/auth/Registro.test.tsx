import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { calls, errorResponse, jsonResponse, makeFetch, renderApp, USER_ID } from '../../test/helpers.tsx'

const PENDIENTE_ID = '8a1b2c3d-4e5f-4a6b-9c7d-0e1f2a3b4c5d'

const summary = (id: string, email: string, status: string) => ({
  id,
  email,
  displayName: email.split('@')[0],
  role: 'ISSUER',
  status,
  createdAt: '2026-11-24T12:00:00.000Z',
})

function anonimo(register: () => Response = () => jsonResponse({ received: true }, { status: 202 })) {
  return makeFetch((call) => {
    if (call.url.endsWith('/auth/me')) return errorResponse(401, 'UNAUTHENTICATED', 'Sesión requerida')
    if (call.url.endsWith('/auth/csrf')) return jsonResponse({ csrfToken: 'anon-token' })
    if (call.url.endsWith('/auth/register')) return register()
    if (call.url.endsWith('/auth/login')) return errorResponse(403, 'ACCOUNT_PENDING', 'Tu cuenta está pendiente')
    return errorResponse(404, 'NOT_FOUND', 'No existe')
  })
}

async function llenar(user: ReturnType<typeof userEvent.setup>, over: { password?: string; repetir?: string; email?: string } = {}) {
  await user.type(await screen.findByLabelText('Nombre completo'), 'Maria Quispe')
  await user.type(screen.getByLabelText('Correo electrónico'), over.email ?? 'Maria@AlertaSegura.test')
  await user.type(screen.getByLabelText('Contraseña'), over.password ?? 'una-clave-larga-123')
  await user.type(screen.getByLabelText('Repite la contraseña'), over.repetir ?? over.password ?? 'una-clave-larga-123')
  await user.click(screen.getByRole('button', { name: 'Solicitar cuenta' }))
}

describe('Crear cuenta desde el login', () => {
  it('el login ofrece «Crear cuenta»', async () => {
    renderApp({ fetchMock: anonimo(), route: '/login' })
    expect(await screen.findByRole('link', { name: 'Crear cuenta' })).toHaveAttribute('href', '/registro')
  })

  it('envía la solicitud con CSRF, sin rol ni estado, y explica que falta la aprobación', async () => {
    const user = userEvent.setup({ delay: null })
    const fetchMock = anonimo()
    renderApp({ fetchMock, route: '/registro' })
    await llenar(user)

    expect(await screen.findByRole('heading', { name: 'Recibimos tu solicitud' })).toBeInTheDocument()
    expect(screen.getByText(/Un administrador revisará tu cuenta/)).toBeInTheDocument()
    const envio = calls(fetchMock).find((c) => c.url.endsWith('/auth/register'))
    expect(envio?.method).toBe('POST')
    expect(envio?.headers.get('X-CSRF-Token')).toBe('anon-token')
    // El correo se normaliza y el cliente nunca elige rol ni estado.
    expect(JSON.parse(envio?.body ?? '{}')).toEqual({
      email: 'maria@alertasegura.test',
      displayName: 'Maria Quispe',
      password: 'una-clave-larga-123',
    })
  })

  it('valida longitud mínima y coincidencia sin llamar a la API', async () => {
    const user = userEvent.setup({ delay: null })
    const fetchMock = anonimo()
    renderApp({ fetchMock, route: '/registro' })
    await llenar(user, { password: 'corta' })
    expect(await screen.findByText('La contraseña debe tener al menos 12 caracteres.')).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Contraseña'))
    await user.clear(screen.getByLabelText('Repite la contraseña'))
    await user.type(screen.getByLabelText('Contraseña'), 'una-clave-larga-123')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'otra-clave-larga-456')
    await user.click(screen.getByRole('button', { name: 'Solicitar cuenta' }))
    expect(await screen.findByText('Las contraseñas no coinciden.')).toBeInTheDocument()
    expect(calls(fetchMock).some((c) => c.url.endsWith('/auth/register'))).toBe(false)
  })

  it('muestra el límite de intentos cuando la API responde 429', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp({ fetchMock: anonimo(() => errorResponse(429, 'RATE_LIMITED', 'Demasiadas solicitudes', { 'Retry-After': '60' })), route: '/registro' })
    await llenar(user)
    expect(await screen.findByText(/Demasiados intentos/)).toBeInTheDocument()
  })

  it('una cuenta pendiente que intenta entrar con la contraseña correcta ve el aviso de aprobación', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp({ fetchMock: anonimo(), route: '/login' })
    await user.type(await screen.findByLabelText('Correo electrónico'), 'maria@alertasegura.test')
    await user.type(screen.getByLabelText('Contraseña'), 'una-clave-larga-123')
    await user.click(screen.getByRole('button', { name: 'Ingresar' }))
    expect(await screen.findByText(/pendiente de aprobación/)).toBeInTheDocument()
  })
})

describe('ADMIN: aprobar o rechazar solicitudes de cuenta', () => {
  const admin = {
    id: USER_ID,
    email: 'admin@alertasegura.test',
    displayName: 'Admin Prueba',
    role: 'ADMIN',
    permissions: ['users:read', 'users:manage', 'drafts:read-all', 'audit:read'],
  }

  function adminApi() {
    let estado = 'PENDING'
    const fetchMock = makeFetch((call) => {
      if (call.url.endsWith('/auth/me')) return jsonResponse({ user: admin })
      if (call.url.endsWith('/auth/csrf')) return jsonResponse({ csrfToken: 'tok-admin' })
      if (call.method === 'PATCH' && call.url.endsWith(`/admin/users/${PENDIENTE_ID}/status`)) {
        estado = (JSON.parse(call.body ?? '{}') as { status: string }).status
        return jsonResponse({ user: summary(PENDIENTE_ID, 'maria@alertasegura.test', estado) })
      }
      if (call.url.endsWith('/admin/users')) {
        return jsonResponse({ users: [{ ...summary(USER_ID, 'admin@alertasegura.test', 'ACTIVE'), role: 'ADMIN' }, summary(PENDIENTE_ID, 'maria@alertasegura.test', estado)] })
      }
      return errorResponse(404, 'NOT_FOUND', 'No existe')
    })
    return fetchMock
  }

  it('una cuenta PENDING ofrece Aprobar y Rechazar; Aprobar envía ACTIVE y la fila pasa a ACTIVE', async () => {
    const user = userEvent.setup({ delay: null })
    const fetchMock = adminApi()
    renderApp({ fetchMock, route: '/admin/usuarios' })
    const fila = (await screen.findByText('maria@alertasegura.test')).closest('tr') as HTMLElement
    expect(within(fila).getByText('PENDING')).toBeInTheDocument()
    expect(within(fila).getByRole('button', { name: 'Rechazar la cuenta de maria@alertasegura.test' })).toBeInTheDocument()

    await user.click(within(fila).getByRole('button', { name: 'Aprobar la cuenta de maria@alertasegura.test' }))
    expect(await screen.findByRole('button', { name: 'Suspender la cuenta de maria@alertasegura.test' })).toBeInTheDocument()
    const patch = calls(fetchMock).find((c) => c.method === 'PATCH')
    expect(JSON.parse(patch?.body ?? '{}')).toEqual({ status: 'ACTIVE' })
  })

  it('Rechazar envía DISABLED', async () => {
    const user = userEvent.setup({ delay: null })
    const fetchMock = adminApi()
    renderApp({ fetchMock, route: '/admin/usuarios' })
    await user.click(await screen.findByRole('button', { name: 'Rechazar la cuenta de maria@alertasegura.test' }))
    expect(await screen.findByRole('button', { name: 'Reactivar la cuenta de maria@alertasegura.test' })).toBeInTheDocument()
    const patch = calls(fetchMock).find((c) => c.method === 'PATCH')
    expect(JSON.parse(patch?.body ?? '{}')).toEqual({ status: 'DISABLED' })
  })
})
