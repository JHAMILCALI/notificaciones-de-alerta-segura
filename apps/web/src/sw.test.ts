import { beforeEach, describe, expect, it, vi } from 'vitest'
import swSource from '../public/sw.js?raw'

type Listener = (event: unknown) => void

/** Entorno mínimo de un ServiceWorkerGlobalScope con una caché en memoria. */
function createWorker(network: (url: string) => Response | Promise<Response>) {
  const listeners = new Map<string, Listener>()
  const store = new Map<string, Response>()
  const cacheNames = new Set<string>()
  const key = (input: string | Request) => (typeof input === 'string' ? new URL(input, 'https://app.test').href : input.url)

  const cache = {
    put: vi.fn(async (input: string | Request, response: Response) => void store.set(key(input), response)),
    add: vi.fn(async (input: string) => {
      const response = await network(key(input))
      if (!response.ok) throw new Error('no ok')
      store.set(key(input), response)
    }),
  }
  const caches = {
    open: vi.fn(async (name: string) => (cacheNames.add(name), cache)),
    keys: vi.fn(async () => [...cacheNames]),
    delete: vi.fn(async (name: string) => cacheNames.delete(name)),
    match: vi.fn(async (input: string | Request) => store.get(key(input))?.clone()),
  }
  const fetchMock = vi.fn(async (input: string | Request) => network(key(input)))
  const self = { addEventListener: (type: string, fn: Listener) => listeners.set(type, fn), location: { origin: 'https://app.test' }, skipWaiting: vi.fn(), clients: { claim: vi.fn() } }
  new Function('self', 'caches', 'fetch', 'Response', swSource)(self, caches, fetchMock, Response)

  async function dispatch(type: 'install' | 'activate') {
    let pending: Promise<unknown> = Promise.resolve()
    listeners.get(type)?.({ waitUntil: (p: Promise<unknown>) => (pending = p) })
    await pending
  }
  async function fetchEvent(url: string, init: { method?: string; mode?: string } = {}) {
    const request = { url, method: init.method ?? 'GET', mode: init.mode ?? 'no-cors' }
    let answer: Promise<Response> | undefined
    const waits: Promise<unknown>[] = []
    listeners.get('fetch')?.({
      request,
      respondWith: (p: Promise<Response>) => (answer = p),
      waitUntil: (p: Promise<unknown>) => waits.push(p),
    })
    const response = answer === undefined ? undefined : await answer
    await Promise.all(waits)
    return { intercepted: answer !== undefined, response }
  }
  return { dispatch, fetchEvent, store, cache, caches, fetchMock }
}

const INDEX = `<!doctype html><html><head>
<link rel="icon" href="/favicon.svg">
<script type="module" src="/assets/index-AbC123.js"></script>
<link rel="stylesheet" href="/assets/index-AbC123.css">
<link rel="prefetch" href="/api/v1/alerts">
<script src="https://cdn.ejemplo.test/x.js"></script>
</head><body></body></html>`

function server(url: string): Response {
  const { pathname } = new URL(url)
  if (pathname === '/index.html') return new Response(INDEX, { status: 200 })
  if ((pathname.startsWith('/assets/') && !pathname.includes('no-existe')) || pathname === '/favicon.svg') return new Response('contenido', { status: 200 })
  if (pathname.startsWith('/api/')) return new Response('{"alertas":[]}', { status: 200 })
  return new Response('no existe', { status: 404 })
}

describe('service worker del shell (E-3, P10)', () => {
  let worker: ReturnType<typeof createWorker>
  beforeEach(() => {
    worker = createWorker(server)
  })

  it('al instalar guarda el shell y los archivos de /assets que cita index.html', async () => {
    await worker.dispatch('install')
    const urls = [...worker.store.keys()]
    expect(urls).toEqual(
      expect.arrayContaining([
        'https://app.test/index.html',
        'https://app.test/favicon.svg',
        'https://app.test/assets/index-AbC123.js',
        'https://app.test/assets/index-AbC123.css',
      ]),
    )
  })

  it('la caché no contiene ninguna URL /api ni de otro origen, aunque index.html las cite', async () => {
    await worker.dispatch('install')
    await worker.fetchEvent('https://app.test/api/v1/alerts')
    await worker.fetchEvent('https://app.test/api/v1/trust/manifest')
    await worker.fetchEvent('https://app.test/assets/index-AbC123.js')
    const urls = [...worker.store.keys()]
    expect(urls.length).toBeGreaterThan(0)
    expect(urls.some((u) => u.includes('/api'))).toBe(false)
    expect(urls.every((u) => u.startsWith('https://app.test/'))).toBe(true)
    for (const [input] of worker.cache.put.mock.calls) expect(String(typeof input === 'string' ? input : input.url)).not.toContain('/api')
    for (const [input] of worker.cache.add.mock.calls) expect(String(input)).not.toContain('/api')
  })

  it('las peticiones a /api no se interceptan: van siempre a la red', async () => {
    await worker.dispatch('install')
    const { intercepted } = await worker.fetchEvent('https://app.test/api/v1/alerts')
    expect(intercepted).toBe(false)
    expect((await worker.fetchEvent('https://app.test/api/v1/alerts/abc')).intercepted).toBe(false)
  })

  it('no intercepta métodos distintos de GET ni otros orígenes ni rutas fuera de la lista blanca', async () => {
    await worker.dispatch('install')
    expect((await worker.fetchEvent('https://app.test/assets/index-AbC123.js', { method: 'POST' })).intercepted).toBe(false)
    expect((await worker.fetchEvent('https://cdn.ejemplo.test/x.js')).intercepted).toBe(false)
    expect((await worker.fetchEvent('https://app.test/secreto.json')).intercepted).toBe(false)
    expect((await worker.fetchEvent('https://app.test/assets/../api/v1/alerts')).intercepted).toBe(false)
  })

  it('sin red, una navegación recibe el index.html guardado y los assets salen de la caché', async () => {
    await worker.dispatch('install')
    let online = false
    const offline = createWorker((url) => (online ? server(url) : Promise.reject(new TypeError('sin red'))))
    online = true
    await offline.dispatch('install')
    online = false
    const page = await offline.fetchEvent('https://app.test/alertas/abc', { mode: 'navigate' })
    expect(page.intercepted).toBe(true)
    expect(await page.response?.text()).toContain('<script type="module"')
    const asset = await offline.fetchEvent('https://app.test/assets/index-AbC123.js')
    expect(await asset.response?.text()).toBe('contenido')
  })

  it('un asset nuevo de la lista blanca se guarda al pedirlo; uno que falla (404) no', async () => {
    await worker.fetchEvent('https://app.test/assets/otro-Zz9.js')
    expect(worker.store.has('https://app.test/assets/otro-Zz9.js')).toBe(true)
    await worker.fetchEvent('https://app.test/assets/no-existe.js')
    expect(worker.store.has('https://app.test/assets/no-existe.js')).toBe(false)
  })

  it('al activar borra las cachés antiguas', async () => {
    await worker.caches.open('alertasegura-shell-v0')
    await worker.dispatch('install')
    await worker.dispatch('activate')
    expect(worker.caches.delete).toHaveBeenCalledWith('alertasegura-shell-v0')
  })
})
