import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  LAST_ALERTS_KEY,
  MANIFEST_VERSION_KEY,
  loadSnapshot,
  readManifestVersionMax,
  rememberManifestVersion,
  saveSnapshot,
  type Snapshot,
} from './storage.ts'

const envelope = { payload_canonico: 'e30', hash_payload: 'a'.repeat(64), firma: 'A'.repeat(86), key_id: 'B'.repeat(43) }
const snapshot: Snapshot = {
  manifiesto: envelope,
  alertas: [{ id: '0a4c7e19-5d2b-4f83-9c61-7e2b8d3a1f55', alerta: envelope, eventos: [envelope], estado: envelope }],
}

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('versión máxima del manifiesto (S3-22)', () => {
  it('empieza en 0, solo sube y nunca baja', () => {
    expect(readManifestVersionMax()).toBe(0)
    rememberManifestVersion(2)
    rememberManifestVersion(1)
    expect(readManifestVersionMax()).toBe(2)
    rememberManifestVersion(3)
    expect(localStorage.getItem(MANIFEST_VERSION_KEY)).toBe('3')
  })

  it('ignora valores corruptos y versiones no enteras', () => {
    localStorage.setItem(MANIFEST_VERSION_KEY, 'abc')
    expect(readManifestVersionMax()).toBe(0)
    localStorage.setItem(MANIFEST_VERSION_KEY, '-4')
    expect(readManifestVersionMax()).toBe(0)
    rememberManifestVersion(1.5)
    rememberManifestVersion(Number.NaN)
    expect(localStorage.getItem(MANIFEST_VERSION_KEY)).toBe('-4')
  })

  it('no falla si localStorage lanza', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    expect(readManifestVersionMax()).toBe(0)
    expect(() => rememberManifestVersion(5)).not.toThrow()
    expect(() => saveSnapshot(snapshot)).not.toThrow()
    expect(loadSnapshot()).toBeNull()
  })
})

describe('última respuesta vista (as_last_alerts)', () => {
  it('guarda y recupera solo sobres firmados', () => {
    saveSnapshot(snapshot)
    expect(loadSnapshot()).toEqual(snapshot)
    const raw = localStorage.getItem(LAST_ALERTS_KEY) ?? ''
    expect(raw).not.toMatch(/csrf|session|cookie|password/i)
  })

  it('descarta datos corruptos o con forma distinta', () => {
    for (const bad of ['no json', '[]', '{"manifiesto":1,"alertas":[]}', '{"manifiesto":null}']) {
      localStorage.setItem(LAST_ALERTS_KEY, bad)
      expect(loadSnapshot()).toBeNull()
    }
  })

  it('omite las alertas mal formadas y conserva las válidas', () => {
    const mixto = { manifiesto: envelope, alertas: [{ id: 'x' }, snapshot.alertas[0], null, { ...snapshot.alertas[0], estado: {} }] }
    localStorage.setItem(LAST_ALERTS_KEY, JSON.stringify(mixto))
    expect(loadSnapshot()?.alertas).toHaveLength(1)
  })

  it('no conserva campos extra guardados por error (por ejemplo un token)', () => {
    const conExtra = { manifiesto: envelope, csrfToken: 'secreto', alertas: [{ ...snapshot.alertas[0], sessionId: 'abc' }] }
    localStorage.setItem(LAST_ALERTS_KEY, JSON.stringify(conExtra))
    const cargado = JSON.stringify(loadSnapshot())
    expect(cargado).not.toContain('secreto')
    expect(cargado).not.toContain('abc')
  })
})
