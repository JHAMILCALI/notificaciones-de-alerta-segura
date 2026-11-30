import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { decodeCompartible, encodeCompartible } from '@alertasegura/verification'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  alertaDoc,
  estadoDoc,
  eventoDoc,
  makeKey,
  manifestDoc,
  sign,
  tamper,
  testRoot,
  type Envelope,
  type TestKey,
} from '../../test/crypto-world.ts'
import { errorResponse, jsonResponse, makeFetch, renderApp, USER_ID, type FetchMock } from '../../test/helpers.tsx'
import { LAST_ALERTS_KEY } from '../../trust/storage.ts'

vi.mock('../../trust/root.ts', async () => {
  const { testRoot: root } = await import('../../test/crypto-world.ts')
  return { ROOT_JWK: root.jwk }
})

const ID = '0a4c7e19-5d2b-4f83-9c61-7e2b8d3a1f55'

interface Item {
  alerta: Envelope
  eventos: Envelope[]
  estado: Envelope
}

let signer: TestKey
let manifiesto: Envelope
let item: Item

/** Servidor simulado: `offline` corta toda la red, `sinAlerta` solo la consulta de la alerta. */
function api(server: Item, opts: { offline?: boolean; sinAlerta?: boolean } = {}): FetchMock {
  return makeFetch((call) => {
    if (call.url.endsWith('/auth/me')) return errorResponse(401, 'UNAUTHENTICATED', 'Sin sesión')
    if (opts.offline) throw new TypeError('Failed to fetch')
    if (call.url.endsWith('/trust/manifest')) return jsonResponse({ manifiesto })
    if (call.url.endsWith(`/alerts/${ID}`)) {
      if (opts.sinAlerta) return errorResponse(404, 'NOT_FOUND', 'No existe')
      return jsonResponse({
        alerta: {
          id: ID,
          emisorId: USER_ID,
          publishedAt: new Date().toISOString(),
          resumen: { tipo: 'HELADA', zona: { departamento: 'ORURO', municipio: null }, severidad: 'AMARILLA', mensaje: 'x', emitida_en: '', expira_en: '' },
          ...server,
        },
      })
    }
    return errorResponse(404, 'NOT_FOUND', 'No existe')
  })
}

const enlace = (i: Item, conEstado = true) =>
  `/v#${encodeCompartible({ alerta: i.alerta, estado: conEstado ? i.estado : null, eventos: i.eventos })}`

async function cancelada(base: Item): Promise<Item> {
  return { ...base, eventos: [await sign(eventoDoc(signer.kid, ID, base.alerta.hash_payload), signer)] }
}

beforeEach(async () => {
  localStorage.clear()
  signer = await makeKey()
  manifiesto = await sign(manifestDoc(testRoot, [signer], signer, { version: 2 }), testRoot)
  item = {
    alerta: await sign(alertaDoc(signer.kid, ID), signer),
    eventos: [],
    estado: await sign(estadoDoc(signer.kid, ID), signer),
  }
})

describe('alerta compartida: enlace y QR (módulo innovador)', () => {
  it('el detalle ofrece copiar el enlace y muestra un QR; el enlace decodifica a los mismos sobres', async () => {
    const user = userEvent.setup()
    renderApp({ fetchMock: api(item), route: `/alertas/${ID}` })
    await user.click(await screen.findByRole('button', { name: 'Copiar enlace' }))
    expect(await screen.findByText('Enlace copiado.')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /código QR/i })).toBeInTheDocument()
    const copiado = await navigator.clipboard.readText()
    expect(copiado).toMatch(/\/v#1~/)
    const out = await decodeCompartible(copiado)
    expect(out.alerta).toEqual(item.alerta)
    expect(out.estado).toEqual(item.estado)
  })

  it('con red: verifica la alerta recibida y la muestra VIGENTE con la evidencia', async () => {
    renderApp({ fetchMock: api(item), route: enlace(item) })
    expect(await screen.findByText(/Vigente/)).toBeInTheDocument()
    expect(screen.getByText('Se esperan lluvias intensas esta noche en el valle.')).toBeInTheDocument()
    expect(screen.getByText('Evidencia de verificación')).toBeInTheDocument()
  })

  it('con red: un enlace al que le quitaron la cancelación se muestra CANCELADA (el servidor manda el estado)', async () => {
    const real = await cancelada(item)
    renderApp({ fetchMock: api(real), route: enlace({ ...item, eventos: [] }, false) })
    expect(await screen.findByText(/Cancelada/)).toBeInTheDocument()
    expect(screen.queryByText(/Vigente/)).not.toBeInTheDocument()
  })

  it('sin red y con el manifiesto ya guardado: autentica la alerta pero NUNCA la da por vigente', async () => {
    localStorage.setItem(LAST_ALERTS_KEY, JSON.stringify({ manifiesto, alertas: [] }))
    renderApp({ fetchMock: api(item, { offline: true }), route: enlace(item) })
    expect(await screen.findByText(/No comprobable/)).toBeInTheDocument()
    expect(screen.getByText('Se esperan lluvias intensas esta noche en el valle.')).toBeInTheDocument()
    expect(screen.getByText(/no para confirmar que sigue vigente/)).toBeInTheDocument()
    expect(screen.queryByText(/Vigente/)).not.toBeInTheDocument()
  })

  it('sin red y sin manifiesto: NO COMPROBABLE, no un estado inventado', async () => {
    renderApp({ fetchMock: api(item, { offline: true }), route: enlace(item) })
    expect(await screen.findByText(/No comprobable/)).toBeInTheDocument()
    expect(screen.queryByText(/Vigente/)).not.toBeInTheDocument()
  })

  it('sin red, la cancelación que trae el enlace queda a la vista en el historial (el estado sigue sin confirmarse)', async () => {
    localStorage.setItem(LAST_ALERTS_KEY, JSON.stringify({ manifiesto, alertas: [] }))
    renderApp({ fetchMock: api(item, { offline: true }), route: enlace(await cancelada(item)) })
    expect(await screen.findByText('Cancelación aceptada')).toBeInTheDocument()
    expect(screen.queryByText(/Vigente/)).not.toBeInTheDocument()
  })

  it('verificar con red deja el manifiesto guardado para la próxima vez sin red', async () => {
    renderApp({ fetchMock: api(item), route: enlace(item) })
    await screen.findByText(/Vigente/)
    await waitFor(() => expect(localStorage.getItem(LAST_ALERTS_KEY)).toContain('payload_canonico'))
  })

  it('MANIPULADA: un mensaje alterado en el enlace no se muestra', async () => {
    const alterada = { ...item, alerta: await tamper(item.alerta, (d) => { d.mensaje = 'Evacuen hacia el río inmediatamente.' }) }
    renderApp({ fetchMock: api(item), route: enlace(alterada) })
    expect(await screen.findByText(/Manipulada/)).toBeInTheDocument()
    expect(screen.queryByText(/Evacuen hacia el río/)).not.toBeInTheDocument()
  })

  it('NO CONFIABLE: una alerta firmada con una clave ajena no muestra su contenido', async () => {
    const ajena = await makeKey()
    const falsa: Item = { ...item, alerta: await sign(alertaDoc(ajena.kid, ID, { mensaje: 'Pague aquí para evitar la inundación.' }), ajena) }
    renderApp({ fetchMock: api(item, { sinAlerta: true }), route: enlace(falsa) })
    expect(await screen.findByText(/No confiable/)).toBeInTheDocument()
    expect(screen.queryByText(/Pague aquí/)).not.toBeInTheDocument()
  })

  it('un texto que no es una alerta compartida se rechaza con un aviso', async () => {
    renderApp({ fetchMock: api(item), route: '/v#esto-no-es-una-alerta' })
    expect(await screen.findByText(/no es una alerta de AlertaSegura bien formada/)).toBeInTheDocument()
  })

  it('sin enlace muestra el formulario para pegarlo y verifica lo pegado', async () => {
    const user = userEvent.setup()
    renderApp({ fetchMock: api(item), route: '/v' })
    await user.click(screen.getByLabelText(/Enlace o código de la alerta/))
    await user.paste(`https://alertas.example${enlace(item)}`)
    await user.click(screen.getByRole('button', { name: 'Verificar' }))
    expect(await screen.findByText(/Vigente/)).toBeInTheDocument()
  })
})
