import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { allowedHosts, apiTarget, loadLabTls } from './lab-tls.ts'

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'lab-tls-'))
})
afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

function writeCert(dir = 'secrets/tls', cert = 'localhost.pem', key = 'localhost-key.pem') {
  mkdirSync(join(root, dir), { recursive: true })
  writeFileSync(join(root, dir, cert), 'CERT')
  writeFileSync(join(root, dir, key), 'KEY')
}

describe('loadLabTls', () => {
  it('sin LAB_TLS=1 no activa TLS aunque existan los archivos', () => {
    writeCert()
    expect(loadLabTls({}, root)).toBeNull()
    expect(loadLabTls({ LAB_TLS: '0' }, root)).toBeNull()
  })

  it('con LAB_TLS=1 lee secrets/tls/localhost.pem y localhost-key.pem', () => {
    writeCert()
    const tls = loadLabTls({ LAB_TLS: '1' }, root)
    expect(tls?.cert.toString()).toBe('CERT')
    expect(tls?.key.toString()).toBe('KEY')
  })

  it('permite rutas propias con LAB_TLS_CERT y LAB_TLS_KEY', () => {
    writeCert('otra', 'a.pem', 'b.pem')
    const tls = loadLabTls({ LAB_TLS: '1', LAB_TLS_CERT: 'otra/a.pem', LAB_TLS_KEY: 'otra/b.pem' }, root)
    expect(tls?.cert.toString()).toBe('CERT')
  })

  it('con LAB_TLS=1 y sin archivos falla con instrucciones de mkcert, sin degradar a HTTP', () => {
    expect(() => loadLabTls({ LAB_TLS: '1' }, root)).toThrow(/mkcert/)
    expect(() => loadLabTls({ LAB_TLS: '1' }, root)).toThrow(/localhost-key\.pem/)
  })
})

describe('apiTarget', () => {
  it('HTTP por defecto y HTTPS con TLS de laboratorio', () => {
    expect(apiTarget({}, false)).toBe('http://localhost:3000')
    expect(apiTarget({}, true)).toBe('https://localhost:3000')
  })

  it('respeta API_TARGET (por ejemplo la API de otro puerto) sin la barra final', () => {
    expect(apiTarget({ API_TARGET: 'http://localhost:3200/' }, false)).toBe('http://localhost:3200')
    expect(apiTarget({ API_TARGET: 'https://localhost:3200' }, true)).toBe('https://localhost:3200')
  })
})

describe('allowedHosts', () => {
  it('sin WEB_ALLOWED_HOSTS no añade hosts (Vite conserva su valor seguro por defecto)', () => {
    expect(allowedHosts({})).toEqual([])
    expect(allowedHosts({ WEB_ALLOWED_HOSTS: '' })).toEqual([])
    expect(allowedHosts({ WEB_ALLOWED_HOSTS: '   ' })).toEqual([])
  })

  it('lee una lista separada por comas, sin espacios', () => {
    expect(allowedHosts({ WEB_ALLOWED_HOSTS: 'demo.ngrok-free.app, otro.example.com' })).toEqual([
      'demo.ngrok-free.app',
      'otro.example.com',
    ])
  })

  it('acepta hostnames exactos (también un solo nombre o una IP)', () => {
    expect(allowedHosts({ WEB_ALLOWED_HOSTS: 'Demo-1.ngrok-free.app' })).toEqual(['Demo-1.ngrok-free.app'])
    expect(allowedHosts({ WEB_ALLOWED_HOSTS: 'mi-equipo,192.0.2.7' })).toEqual(['mi-equipo', '192.0.2.7'])
  })

  it.each([
    ['comodín', '*'],
    ['comodín de subdominio', '*.ngrok-free.app'],
    ['comodín en medio', 'demo.*.app'],
    ['punto inicial (sufijo en Vite)', '.ngrok-free.app'],
    ['punto inicial de un TLD', '.com'],
    ['un punto solo', '.'],
    ['punto final', 'demo.ngrok-free.app.'],
    ['puntos seguidos', 'demo..app'],
    ['esquema https', 'https://demo.ngrok-free.app'],
    ['esquema sin barras', 'https:demo.ngrok-free.app'],
    ['con barra', 'demo.ngrok-free.app/'],
    ['con ruta', 'demo.ngrok-free.app/api'],
    ['con puerto', 'demo.ngrok-free.app:5173'],
    ['IPv6', '[::1]'],
    ['con espacios dentro', 'demo ngrok.app'],
    ['guion inicial', '-demo.app'],
    ['entrada vacía entre comas', 'demo.ngrok-free.app,,otro.example.com'],
    ['coma final', 'demo.ngrok-free.app,'],
    ['coma inicial', ',demo.ngrok-free.app'],
    ['una entrada válida y otra inválida', 'demo.ngrok-free.app,.com'],
    ['solo comas', ' , '],
  ])('rechaza al arrancar: %s (%s)', (_name, value) => {
    expect(() => allowedHosts({ WEB_ALLOWED_HOSTS: value })).toThrow(/WEB_ALLOWED_HOSTS solo admite hostnames exactos/)
  })

  it('el error nombra las entradas inválidas', () => {
    expect(() => allowedHosts({ WEB_ALLOWED_HOSTS: 'ok.example.com,.com' })).toThrow(/"\.com"/)
  })
})
