import rootJwk from './root.public.jwk.json'

/**
 * Raíz de confianza anclada en el bundle (E-1): clave pública del laboratorio exportada con
 * `trust-cli export-root-public`. Si se regenera la raíz hay que volver a exportarla y reconstruir.
 */
export const ROOT_JWK = rootJwk
