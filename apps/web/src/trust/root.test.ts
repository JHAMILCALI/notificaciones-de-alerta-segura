import { computeKid, importPublicKeyJwk } from '@alertasegura/verification'
import { describe, expect, it } from 'vitest'
import rawRoot from './root.public.jwk.json?raw'
import { ROOT_JWK } from './root.ts'

describe('raíz anclada (E-1)', () => {
  it('solo contiene kty, crv, x e y: ninguna clave privada en el bundle', () => {
    expect(Object.keys(ROOT_JWK).sort()).toEqual(['crv', 'kty', 'x', 'y'])
    expect(rawRoot).not.toMatch(/"d"\s*:|PRIVATE KEY/)
  })

  it('es una clave P-256 válida con una huella calculable', async () => {
    await expect(importPublicKeyJwk(ROOT_JWK)).resolves.toBeDefined()
    expect(await computeKid(ROOT_JWK)).toMatch(/^[A-Za-z0-9_-]{43}$/)
  })
})
