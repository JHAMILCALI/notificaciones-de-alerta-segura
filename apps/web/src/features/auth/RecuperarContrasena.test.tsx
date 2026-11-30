import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { calls, errorResponse, makeFetch, renderApp } from '../../test/helpers.tsx'

function sinSesion() {
  return makeFetch((call) =>
    call.url.endsWith('/auth/me') ? errorResponse(401, 'UNAUTHENTICATED', 'Sesión requerida') : errorResponse(404, 'NOT_FOUND', 'No existe'),
  )
}

/** Las únicas llamadas permitidas son las de comprobar la sesión: la recuperación es una simulación. */
function soloSesion(fetchMock: ReturnType<typeof sinSesion>) {
  return calls(fetchMock).filter((c) => !c.url.endsWith('/auth/me'))
}

describe('recuperar contraseña (simulación)', () => {
  it('el login ofrece el enlace «¿Olvidaste tu contraseña?»', async () => {
    renderApp({ fetchMock: sinSesion(), route: '/login' })
    expect(await screen.findByRole('link', { name: '¿Olvidaste tu contraseña?' })).toHaveAttribute('href', '/recuperar')
  })

  it('rechaza un correo inválido sin simular el envío', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp({ fetchMock: sinSesion(), route: '/recuperar' })
    await user.type(await screen.findByLabelText('Correo electrónico'), 'no-es-un-correo')
    await user.click(screen.getByRole('button', { name: 'Enviar instrucciones' }))
    expect(await screen.findByText('Ingresa un correo válido.')).toBeInTheDocument()
  })

  it('con un correo válido responde igual exista o no la cuenta y confirma el destino con el correo parcialmente oculto', async () => {
    const user = userEvent.setup({ delay: null })
    const fetchMock = sinSesion()
    renderApp({ fetchMock, route: '/recuperar' })
    await user.type(await screen.findByLabelText('Correo electrónico'), 'nadie@alertasegura.test')
    await user.click(screen.getByRole('button', { name: 'Enviar instrucciones' }))
    expect(await screen.findByText(/Si existe una cuenta con/)).toBeInTheDocument()
    expect(screen.getByText('n***e@alertasegura.test')).toBeInTheDocument()
    expect(soloSesion(fetchMock)).toEqual([])
  })

  it('flujo completo: pedir enlace, abrirlo, crear la contraseña y volver al login', async () => {
    const user = userEvent.setup({ delay: null })
    const fetchMock = sinSesion()
    renderApp({ fetchMock, route: '/recuperar' })
    await user.type(await screen.findByLabelText('Correo electrónico'), 'admin@alertasegura.test')
    await user.click(screen.getByRole('button', { name: 'Enviar instrucciones' }))
    await user.click(await screen.findByRole('link', { name: 'Abrir el correo de recuperación' }))

    await user.type(await screen.findByLabelText('Contraseña nueva'), 'una-clave-larga-123')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'una-clave-larga-123')
    await user.click(screen.getByRole('button', { name: 'Guardar contraseña' }))

    expect(await screen.findByRole('heading', { name: 'Contraseña actualizada' })).toBeInTheDocument()
    expect(soloSesion(fetchMock)).toEqual([])
    await user.click(screen.getByRole('link', { name: 'Ir a iniciar sesión' }))
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument()
  })

  it('valida longitud mínima y coincidencia antes de aceptar la contraseña', async () => {
    const user = userEvent.setup({ delay: null })
    renderApp({ fetchMock: sinSesion(), route: '/restablecer#token-de-demostracion' })
    await user.type(await screen.findByLabelText('Contraseña nueva'), 'corta')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'corta')
    await user.click(screen.getByRole('button', { name: 'Guardar contraseña' }))
    expect(await screen.findByText('La contraseña debe tener al menos 12 caracteres.')).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Contraseña nueva'))
    await user.clear(screen.getByLabelText('Repite la contraseña'))
    await user.type(screen.getByLabelText('Contraseña nueva'), 'una-clave-larga-123')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'otra-clave-larga-456')
    await user.click(screen.getByRole('button', { name: 'Guardar contraseña' }))
    expect(await screen.findByText('Las contraseñas no coinciden.')).toBeInTheDocument()
  })

  it('sin token en el enlace muestra «Enlace no válido» y ofrece pedir otro', async () => {
    renderApp({ fetchMock: sinSesion(), route: '/restablecer' })
    expect(await screen.findByRole('heading', { name: 'Enlace no válido' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Pedir un enlace nuevo' })).toHaveAttribute('href', '/recuperar')
  })
})
