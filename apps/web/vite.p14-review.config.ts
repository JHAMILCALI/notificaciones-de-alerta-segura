/** Build de revisión P14: ancla pública de una corrida de laboratorio, sin editar la raíz versionada. */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, mergeConfig } from 'vitest/config'
import baseConfig from './vite.config.ts'

const supplied = process.env.P14_ROOT_PUBLIC
if (!supplied) throw new Error('Defina P14_ROOT_PUBLIC con la JWK pública de la corrida P14')
const rootPublic = resolve(supplied)
if (!existsSync(rootPublic)) throw new Error(`No existe la JWK pública P14: ${rootPublic}`)
const jwk = JSON.parse(readFileSync(rootPublic, 'utf8')) as Record<string, unknown>
if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || typeof jwk.x !== 'string' || typeof jwk.y !== 'string' || 'd' in jwk) {
  throw new Error('P14_ROOT_PUBLIC debe contener únicamente una JWK pública P-256')
}

export default defineConfig(mergeConfig(baseConfig, {
  resolve: {
    alias: [{ find: './root.public.jwk.json', replacement: rootPublic }],
  },
}))
