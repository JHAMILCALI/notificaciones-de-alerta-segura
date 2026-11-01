import { describe, expect, it } from 'vitest'
import indexHtml from '../index.html?raw'
import manifestRaw from '../public/manifest.webmanifest?raw'
import swSource from '../public/sw.js?raw'

interface WebManifest {
  name: string
  short_name: string
  lang: string
  start_url: string
  scope: string
  display: string
  theme_color: string
  background_color: string
  icons: Array<{ src: string; sizes: string; type: string; purpose: string }>
}
const manifest = JSON.parse(manifestRaw) as WebManifest

describe('manifest.webmanifest (S3-46)', () => {
  it('es instalable: nombre, inicio en /alertas, modo standalone y colores de la marca', () => {
    expect(manifest.name).toBe('AlertaSegura')
    expect(manifest.start_url).toBe('/alertas')
    expect(manifest.scope).toBe('/')
    expect(manifest.display).toBe('standalone')
    expect(manifest.lang).toBe('es-BO')
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i)
    expect(manifest.background_color).toMatch(/^#[0-9a-f]{6}$/i)
  })

  it('declara iconos PNG de 192 y 512 px y uno maskable, y el service worker los guarda', () => {
    const sizes = manifest.icons.map((i) => i.sizes)
    expect(sizes).toContain('192x192')
    expect(sizes).toContain('512x512')
    expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true)
    for (const icon of manifest.icons) {
      expect(icon.type).toBe('image/png')
      expect(swSource).toContain(`'${icon.src}'`)
    }
  })

  it('index.html enlaza el manifiesto y el color del tema', () => {
    expect(indexHtml).toContain('rel="manifest" href="/manifest.webmanifest"')
    expect(indexHtml).toContain(`name="theme-color" content="${manifest.theme_color}"`)
  })
})
