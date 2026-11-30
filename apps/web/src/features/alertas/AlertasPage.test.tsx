import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  alertaDoc,
  estadoDoc,
  eventoDoc,
  iso,
  makeKey,
  manifestDoc,
  sign,
  tamper,
  testRoot,
  type Envelope,
  type TestKey,
} from '../../test/crypto-world.ts'
import { errorResponse, jsonResponse, makeFetch, renderApp, USER_ID, type FetchMock } from '../../test/helpers.tsx'
import { LAST_ALERTS_KEY, MANIFEST_VERSION_KEY } from '../../trust/storage.ts'

// La raíz anclada real no tiene clave privada en el repositorio: las pruebas anclan una raíz efímera.
vi.mock('../../trust/root.ts', async () => {
  const { testRoot: root } = await import('../../test/crypto-world.ts')
  return { ROOT_JWK: root.jwk }
})

const ID_A = '0a4c7e19-5d2b-4f83-9c61-7e2b8d3a1f55'
const ID_B = '5b9d3f20-6c41-4a8e-b7d2-1f0e8c4a9b66'

interface Item {
  id: string
  alerta: Envelope
  eventos: Envelope[]
  estado: Envelope
}

function publicada(item: Item) {
  return {
    id: item.id,
    emisorId: USER_ID,
    publishedAt: new Date().toISOString(),
    // Copia NO verificada para listar: la PWA debe ignorarla.
    resumen: {
      tipo: 'HELADA',
      zona: { departamento: 'ORURO', municipio: null },
      severidad: 'AMARILLA',
      mensaje: 'RESUMEN SIN VERIFICAR',
      emitida_en: iso(-300),
      expira_en: iso(3600),
    },
    alerta: item.alerta,
    eventos: item.eventos,
    estado: item.estado,
  }
}

function api(items: Item[], manifiesto: Envelope, offline = false): FetchMock {
  return makeFetch((call) => {
    if (call.url.endsWith('/auth/me')) return errorResponse(401, 'UNAUTHENTICATED', 'Sin sesión')
    if (offline) throw new TypeError('Failed to fetch')
    if (call.url.endsWith('/trust/manifest')) return jsonResponse({ manifiesto })
    const detail = /\/alerts\/([0-9a-f-]{36})$/.exec(call.url)
    if (detail) {
      const found = items.find((i) => i.id === detail[1])
      return found ? jsonResponse({ alerta: publicada(found) }) : errorResponse(404, 'NOT_FOUND', 'No existe')
    }
    if (call.url.includes('/alerts')) return jsonResponse({ alertas: items.map(publicada) })
    return errorResponse(404, 'NOT_FOUND', 'No existe')
  })
}

let signer: TestKey
let manifiesto: Envelope
let vigente: Item

async function item(id: string, over: { alerta?: Record<string, unknown>; estado?: Record<string, unknown>; key?: TestKey } = {}): Promise<Item> {
  const key = over.key ?? signer
  return {
    id,
    alerta: await sign(alertaDoc(key.kid, id, over.alerta), key),
    eventos: [],
    estado: await sign(estadoDoc(key.kid, id, over.estado), key),
  }
}

beforeEach(async () => {
  localStorage.clear()
  signer = await makeKey()
  manifiesto = await sign(manifestDoc(testRoot, [signer], signer, { version: 2 }), testRoot)
  vigente = await item(ID_A)
})

describe('listado /alertas (S3-20)', () => {
  it('verifica cada alerta en el navegador y muestra estado con texto, nivel, departamento y hora de Bolivia', async () => {
    renderApp({ fetchMock: api([vigente], manifiesto), route: '/alertas' })
    const card = (await screen.findByRole('heading', { name: 'Lluvias intensas' })).closest('li') as HTMLElement
    expect(within(card).getByText(/Vigente/)).toBeInTheDocument()
    expect(within(card).getByText('Alerta naranja')).toBeInTheDocument()
    expect(within(card).getByText(/Cochabamba · Quillacollo/)).toBeInTheDocument()
    expect(within(card).getByText('Se esperan lluvias intensas esta noche en el valle.')).toBeInTheDocument()
    // Nunca se muestra el resumen sin verificar que envía la API.
    expect(screen.queryByText('RESUMEN SIN VERIFICAR')).not.toBeInTheDocument()
    expect(within(card).getByRole('link', { name: /evidencia/i })).toHaveAttribute('href', `/alertas/${ID_A}`)
  })

  it('MANIPULADA: mensaje alterado con un ESTADO VIGENTE válido; no se muestra el contenido alterado', async () => {
    const alterada = { ...vigente, alerta: await tamper(vigente.alerta, (d) => { d.mensaje = 'Evacuen hacia el río inmediatamente.' }) }
    renderApp({ fetchMock: api([alterada], manifiesto), route: '/alertas' })
    expect(await screen.findByText(/Manipulada/)).toBeInTheDocument()
    expect(screen.queryByText(/Evacuen hacia el río/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Vigente/)).not.toBeInTheDocument()
  })

  it('NO CONFIABLE: clave ajena (P04); no se muestra su contenido', async () => {
    const ajena = await makeKey()
    renderApp({ fetchMock: api([await item(ID_A, { key: ajena })], manifiesto), route: '/alertas' })
    expect(await screen.findByText(/No confiable/)).toBeInTheDocument()
    expect(screen.queryByText('Lluvias intensas')).not.toBeInTheDocument()
  })

  it('CANCELADA, VENCIDA y NO COMPROBABLE se distinguen por su texto', async () => {
    const cancelada: Item = { ...(await item(ID_A)), eventos: [] }
    cancelada.eventos = [await sign(eventoDoc(signer.kid, ID_A, cancelada.alerta.hash_payload), signer)]
    const vencida = await item(ID_B, { alerta: { emitida_en: iso(-7200), expira_en: iso(-60) } })
    const sinEstado = await item('7c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f', { estado: { issued_at: iso(-1200), expires_at: iso(-600) } })
    renderApp({ fetchMock: api([cancelada, vencida, sinEstado], manifiesto), route: '/alertas' })
    expect(await screen.findByText(/Cancelada/)).toBeInTheDocument()
    expect(screen.getByText(/Vencida/)).toBeInTheDocument()
    expect(screen.getByText(/No comprobable/)).toBeInTheDocument()
    expect(screen.queryByText(/^✔ Vigente/)).not.toBeInTheDocument()
  })

  it('un ESTADO caducado nunca se muestra como vigente', async () => {
    const caducado = await item(ID_A, { estado: { issued_at: iso(-1200), expires_at: iso(-600) } })
    renderApp({ fetchMock: api([caducado], manifiesto), route: '/alertas' })
    expect(await screen.findByText(/No comprobable/)).toBeInTheDocument()
    expect(screen.queryByText(/Vigente/)).not.toBeInTheDocument()
  })

  it('lista vacía', async () => {
    renderApp({ fetchMock: api([], manifiesto), route: '/alertas' })
    expect(await screen.findByText('No hay alertas publicadas.')).toBeInTheDocument()
  })

  it('muestra las alertas en bloques manejables y permite ver las siguientes', async () => {
    const user = userEvent.setup()
    const muchos = await Promise.all(Array.from({ length: 10 }, (_, index) =>
      item(`0a4c7e19-5d2b-4f83-9c61-7e2b8d3a1f${index.toString(16).padStart(2, '0')}`),
    ))
    renderApp({ fetchMock: api(muchos, manifiesto), route: '/alertas' })
    expect(await screen.findByText('Mostrando 9 de 10 alertas')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Ver evidencia de verificación' })).toHaveLength(9)
    await user.click(screen.getByRole('button', { name: 'Mostrar más alertas' }))
    expect(screen.getAllByRole('link', { name: 'Ver evidencia de verificación' })).toHaveLength(10)
  })

  it('un error de la API que no es de red se muestra sin usar copias guardadas', async () => {
    localStorage.setItem(LAST_ALERTS_KEY, JSON.stringify({ manifiesto, alertas: [{ id: ID_A, alerta: vigente.alerta, eventos: [], estado: vigente.estado }] }))
    const fetchMock = makeFetch((call) =>
      call.url.endsWith('/auth/me') ? errorResponse(401, 'UNAUTHENTICATED', 'Sin sesión') : errorResponse(429, 'RATE_LIMITED', 'Demasiadas'),
    )
    renderApp({ fetchMock, route: '/alertas' })
    expect(await screen.findByText(/Demasiadas solicitudes/)).toBeInTheDocument()
    expect(screen.queryByText('Lluvias intensas')).not.toBeInTheDocument()
  })
})

describe('filtros por departamento y nivel (S3-47)', () => {
  it('filtra por departamento y por nivel', async () => {
    const user = userEvent.setup({ delay: null })
    const orur = await item(ID_B, { alerta: { tipo: 'HELADA', zona: { departamento: 'ORURO', municipio: null }, severidad: 'ROJA', mensaje: 'Helada fuerte en el altiplano.' } })
    renderApp({ fetchMock: api([vigente, orur], manifiesto), route: '/alertas' })
    await screen.findByRole('heading', { name: 'Lluvias intensas' })
    expect(screen.getByRole('heading', { name: 'Helada' })).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Departamento'), 'ORURO')
    expect(screen.queryByRole('heading', { name: 'Lluvias intensas' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Helada' })).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Departamento'), '')
    await user.selectOptions(screen.getByLabelText('Nivel'), 'NARANJA')
    expect(screen.getByRole('heading', { name: 'Lluvias intensas' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Helada' })).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Departamento'), 'ORURO')
    expect(screen.getByText('Ninguna alerta coincide con los filtros.')).toBeInTheDocument()
  })

  it('los filtros no esconden las alertas manipuladas o no confiables', async () => {
    const user = userEvent.setup({ delay: null })
    const alterada = { ...vigente, alerta: await tamper(vigente.alerta, (d) => { d.mensaje = 'Mensaje alterado por un intermediario.' }) }
    renderApp({ fetchMock: api([alterada], manifiesto), route: '/alertas' })
    await screen.findByText(/Manipulada/)
    await user.selectOptions(screen.getByLabelText('Departamento'), 'PANDO')
    expect(screen.getByText(/Manipulada/)).toBeInTheDocument()
  })
})

describe('versión máxima del manifiesto (S3-22)', () => {
  it('recuerda la v2 solo después de verificarla', async () => {
    renderApp({ fetchMock: api([vigente], manifiesto), route: '/alertas' })
    expect(await screen.findByText(/Vigente/)).toBeInTheDocument()
    await waitFor(() => expect(localStorage.getItem(MANIFEST_VERSION_KEY)).toBe('2'))
  })

  it('con la v2 ya vista, un manifiesto v1 legítimo pero antiguo da NO COMPROBABLE', async () => {
    localStorage.setItem(MANIFEST_VERSION_KEY, '2')
    const v1 = await sign(manifestDoc(testRoot, [signer], signer, { version: 1 }), testRoot)
    renderApp({ fetchMock: api([vigente], v1), route: '/alertas' })
    expect(await screen.findByText(/No comprobable/)).toBeInTheDocument()
    expect(screen.queryByText(/Vigente/)).not.toBeInTheDocument()
    expect(localStorage.getItem(MANIFEST_VERSION_KEY)).toBe('2')
  })

  it('un manifiesto sin verificar (otra raíz) nunca sube la versión máxima', async () => {
    const otraRaiz = await makeKey()
    const falso = await sign(manifestDoc(otraRaiz, [signer], signer, { version: 99 }), otraRaiz)
    renderApp({ fetchMock: api([vigente], falso), route: '/alertas' })
    expect(await screen.findByText(/No comprobable/)).toBeInTheDocument()
    expect(localStorage.getItem(MANIFEST_VERSION_KEY)).toBeNull()
  })
})

describe('sin conexión (P10)', () => {
  it('sin red y sin copia guardada se muestra el error, no un estado inventado', async () => {
    renderApp({ fetchMock: api([vigente], manifiesto, true), route: '/alertas' })
    expect(await screen.findByText(/No se pudo conectar con el servidor/)).toBeInTheDocument()
    expect(screen.queryByText(/Vigente/)).not.toBeInTheDocument()
  })

  it('con una copia guardada cuyo ESTADO ya caducó: carga y muestra NO COMPROBABLE', async () => {
    const vieja = await item(ID_A, { estado: { issued_at: iso(-1200), expires_at: iso(-600) } })
    localStorage.setItem(LAST_ALERTS_KEY, JSON.stringify({ manifiesto, alertas: [{ id: vieja.id, alerta: vieja.alerta, eventos: [], estado: vieja.estado }] }))
    renderApp({ fetchMock: api([], manifiesto, true), route: '/alertas' })
    expect(await screen.findByText(/Sin conexión con el servidor/)).toBeInTheDocument()
    expect(await screen.findByText(/No comprobable/)).toBeInTheDocument()
    expect(screen.queryByText(/Vigente/)).not.toBeInTheDocument()
  })

  it('ve la alerta con red, se corta la red y se vuelve a verificar con la copia guardada', async () => {
    const primera = renderApp({ fetchMock: api([vigente], manifiesto), route: '/alertas' })
    await screen.findByText(/Vigente/)
    const guardado = JSON.parse(localStorage.getItem(LAST_ALERTS_KEY) ?? '{}') as { alertas: unknown[] }
    expect(guardado.alertas).toHaveLength(1)
    // Solo sobres firmados y el id: nada de la sesión, el CSRF ni el resumen sin verificar.
    expect(localStorage.getItem(LAST_ALERTS_KEY)).not.toMatch(/csrf|RESUMEN SIN VERIFICAR|session/i)
    primera.unmount()

    renderApp({ fetchMock: api([], manifiesto, true), route: '/alertas' })
    expect(await screen.findByText(/Sin conexión con el servidor/)).toBeInTheDocument()
    expect(await screen.findByText(/No comprobable/)).toBeInTheDocument()
    expect(screen.queryByText(/^✔ Vigente/)).not.toBeInTheDocument()
    // La firma de la copia sigue siendo verificable, pero la red ausente impide confirmar vigencia.
    expect(await screen.findByRole('heading', { name: 'Lluvias intensas' })).toBeInTheDocument()
  })

  it('sin red muestra NO COMPROBABLE también para una clave no confiable de la copia', async () => {
    const ajena = await makeKey()
    const noConfiable = await item(ID_B, { key: ajena })
    localStorage.setItem(LAST_ALERTS_KEY, JSON.stringify({ manifiesto, alertas: [
      { id: vigente.id, alerta: vigente.alerta, eventos: [], estado: vigente.estado },
      { id: noConfiable.id, alerta: noConfiable.alerta, eventos: [], estado: noConfiable.estado },
    ] }))
    renderApp({ fetchMock: api([], manifiesto, true), route: '/alertas' })
    expect((await screen.findAllByText(/No comprobable/)).length).toBeGreaterThanOrEqual(2)
    expect(screen.queryByText(/^✔ Vigente/)).not.toBeInTheDocument()
    expect(screen.queryByText(/No confiable/)).not.toBeInTheDocument()
    expect(screen.getByText(/Sin conexión con el servidor/)).toBeInTheDocument()
  })

  it('el detalle también funciona con la copia guardada', async () => {
    const vieja = await item(ID_A, { estado: { issued_at: iso(-1200), expires_at: iso(-600) } })
    localStorage.setItem(LAST_ALERTS_KEY, JSON.stringify({ manifiesto, alertas: [{ id: vieja.id, alerta: vieja.alerta, eventos: [], estado: vieja.estado }] }))
    renderApp({ fetchMock: api([], manifiesto, true), route: `/alertas/${ID_A}` })
    expect(await screen.findByText(/Sin conexión con el servidor/)).toBeInTheDocument()
    expect(screen.getAllByText(/No comprobable/).length).toBeGreaterThan(0)
  })

  it('el detalle sin red mantiene la evidencia firmada sin afirmar vigencia actual', async () => {
    localStorage.setItem(LAST_ALERTS_KEY, JSON.stringify({ manifiesto, alertas: [
      { id: vigente.id, alerta: vigente.alerta, eventos: [], estado: vigente.estado },
    ] }))
    renderApp({ fetchMock: api([], manifiesto, true), route: `/alertas/${ID_A}` })
    expect(await screen.findByText(/Sin conexión con el servidor/)).toBeInTheDocument()
    expect(screen.getAllByText(/No comprobable/).length).toBeGreaterThan(0)
    expect(screen.queryByText(/^✔ Vigente/)).not.toBeInTheDocument()
    const evidencia = screen.getByRole('heading', { name: 'Evidencia de verificación' }).closest('section') as HTMLElement
    expect(within(evidencia).getByText('Firma de la alerta')).toBeInTheDocument()
    expect(within(evidencia).getByText(/copia guardada; no confirman la vigencia actual/)).toBeInTheDocument()
  })
})

describe('detalle /alertas/:id con evidencia (S3-21)', () => {
  it('muestra cada comprobación con ✅ y su detalle', async () => {
    renderApp({ fetchMock: api([vigente], manifiesto), route: `/alertas/${ID_A}` })
    const evidencia = (await screen.findByRole('heading', { name: 'Evidencia de verificación' })).closest('section') as HTMLElement
    for (const nombre of ['Manifiesto de confianza', 'Firma de la alerta', 'Clave de confianza', 'Eventos', 'Cancelación', 'Vigencia', 'Estado firmado reciente']) {
      expect(within(evidencia).getByText(nombre)).toBeInTheDocument()
    }
    expect(within(evidencia).queryByText('❌')).not.toBeInTheDocument()
    expect(screen.getByText('Sin eventos recibidos.')).toBeInTheDocument()
  })

  it('MANIPULADA: la evidencia marca la firma con ❌ y las siguientes como no evaluadas', async () => {
    const alterada = { ...vigente, alerta: await tamper(vigente.alerta, (d) => { d.mensaje = 'Mensaje alterado por un intermediario.' }) }
    renderApp({ fetchMock: api([alterada], manifiesto), route: `/alertas/${ID_A}` })
    const evidencia = (await screen.findByRole('heading', { name: 'Evidencia de verificación' })).closest('section') as HTMLElement
    expect(within(evidencia).getByText('❌')).toBeInTheDocument()
    expect(within(evidencia).getAllByText(/No se evaluó/).length).toBeGreaterThan(0)
    expect(within(evidencia).getByText(/Decidió el resultado/)).toHaveTextContent('Firma de la alerta')
    expect(screen.queryByText(/Mensaje alterado/)).not.toBeInTheDocument()
  })

  it('historial de eventos: la cancelación aceptada y un evento falsificado rechazado con su motivo (P06)', async () => {
    const atacante = await makeKey()
    const base = await item(ID_A)
    const bueno = await sign(eventoDoc(signer.kid, ID_A, base.alerta.hash_payload), signer)
    const falso = await sign(eventoDoc(atacante.kid, ID_A, base.alerta.hash_payload), atacante)
    renderApp({ fetchMock: api([{ ...base, eventos: [falso, bueno] }], manifiesto), route: `/alertas/${ID_A}` })
    const historial = (await screen.findByRole('heading', { name: 'Historial de eventos' })).closest('section') as HTMLElement
    expect(within(historial).getByText('Evento rechazado')).toBeInTheDocument()
    expect(within(historial).getByText(/su clave no es de confianza/)).toBeInTheDocument()
    expect(within(historial).getByText('Cancelación aceptada')).toBeInTheDocument()
    expect(screen.getAllByText(/Cancelada/).length).toBeGreaterThan(0)
  })

  it('un evento falsificado no cancela una alerta vigente', async () => {
    const atacante = await makeKey()
    const base = await item(ID_A)
    const falso = await sign(eventoDoc(atacante.kid, ID_A, base.alerta.hash_payload), atacante)
    renderApp({ fetchMock: api([{ ...base, eventos: [falso] }], manifiesto), route: `/alertas/${ID_A}` })
    expect(await screen.findByText('Evento rechazado')).toBeInTheDocument()
    expect(screen.getAllByText(/Vigente/).length).toBeGreaterThan(0)
  })

  it('una alerta inexistente muestra el error y un enlace de vuelta', async () => {
    renderApp({ fetchMock: api([], manifiesto), route: `/alertas/${ID_B}` })
    expect(await screen.findByRole('alert')).toHaveTextContent(/No existe/)
    expect(screen.getByRole('link', { name: 'Volver a las alertas' })).toHaveAttribute('href', '/alertas')
  })
})
