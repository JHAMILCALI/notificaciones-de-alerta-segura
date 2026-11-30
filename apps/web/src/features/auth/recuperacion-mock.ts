/**
 * SIMULACIÓN de «recuperar contraseña». No llama a la API, no envía correos y no cambia ninguna contraseña.
 * Cuando exista el backend, este archivo es lo único que se sustituye por llamadas a `POST /auth/forgot` y
 * `POST /auth/reset`; las pantallas no cambian.
 */
const RETRASO_MS = 600

const esperar = () => new Promise<void>((resolve) => setTimeout(resolve, RETRASO_MS))

/** Siempre «funciona», exista o no la cuenta: la respuesta real tampoco debe revelarlo. */
export async function solicitarRecuperacion(_email: string): Promise<{ enlaceDemo: string }> {
  await esperar()
  return { enlaceDemo: '/restablecer#token-de-demostracion' }
}

export async function restablecerContrasena(_token: string, _contrasena: string): Promise<void> {
  await esperar()
}
