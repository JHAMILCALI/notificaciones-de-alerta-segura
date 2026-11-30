/* Service worker del shell (E-3). Escrito a mano y sin dependencias.
 * Guarda solo el shell propio (HTML, JS, CSS e iconos) para que la PWA cargue sin red.
 * NUNCA guarda ni intercepta /api: las alertas, el estado y el manifiesto van siempre a la red, y la
 * última respuesta se vuelve a verificar desde localStorage (as_last_alerts), no desde esta caché. */
const CACHE = 'alertasegura-shell-v3'
const STATIC = new Set([
  '/',
  '/index.html',
  '/favicon.svg',
  '/logo-alertasegura.png',
  '/manifest.webmanifest',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
])
const ASSET = /^\/assets\/[\w.-]+\.(?:js|css|svg|png|woff2?)$/

/** Lista blanca: solo rutas del shell. Cualquier otra cosa, y en particular /api, queda fuera. */
function cacheable(pathname) {
  return !pathname.startsWith('/api') && (STATIC.has(pathname) || ASSET.test(pathname))
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      const page = await fetch('/index.html', { cache: 'reload' })
      const html = await page.clone().text()
      await cache.put('/index.html', page)
      // Los archivos de /assets llevan hash en el nombre: se descubren leyendo el propio index.html.
      const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1])
      const urls = [...STATIC, ...assets].filter((p) => p !== '/index.html' && cacheable(p))
      await Promise.allSettled(urls.map((u) => cache.add(u)))
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name)
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api')) return // siempre a la red, sin tocar la respuesta

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.match('/index.html')) ?? Response.error()))
    return
  }
  if (!cacheable(url.pathname)) return
  event.respondWith(
    (async () => {
      const hit = await caches.match(request)
      if (hit) return hit
      const response = await fetch(request)
      if (response.ok) {
        const copy = response.clone()
        event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)))
      }
      return response
    })(),
  )
})
