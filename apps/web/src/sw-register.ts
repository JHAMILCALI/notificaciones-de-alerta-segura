/** Registra el service worker del shell solo en producción: en desarrollo cachearía módulos de Vite. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Sin service worker la PWA sigue funcionando; solo pierde la carga sin conexión.
    })
  })
}
