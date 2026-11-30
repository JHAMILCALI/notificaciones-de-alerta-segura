import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@alertasegura/shared'
import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { restablecerContrasena } from './recuperacion-mock.ts'

export function RestablecerPage() {
  // El token viaja en el fragmento (#): el navegador no lo envía al servidor ni queda en sus registros.
  const token = useLocation().hash.slice(1)
  const [contrasena, setContrasena] = useState('')
  const [repetida, setRepetida] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [listo, setListo] = useState(false)

  if (token === '') {
    return (
      <section className="card narrow" aria-labelledby="restablecer-title">
        <h1 id="restablecer-title">Enlace no válido</h1>
        <p role="alert" className="alert error">
          Este enlace está incompleto, venció o ya se usó.
        </p>
        <Link to="/recuperar">Pedir un enlace nuevo</Link>
      </section>
    )
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (enviando) return
    if (contrasena.length < PASSWORD_MIN_LENGTH) {
      setError(`La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`)
      return
    }
    if (contrasena.length > PASSWORD_MAX_LENGTH) {
      setError(`La contraseña no puede pasar de ${PASSWORD_MAX_LENGTH} caracteres.`)
      return
    }
    if (contrasena !== repetida) {
      setError('Las contraseñas no coinciden.')
      return
    }
    setEnviando(true)
    setError(null)
    await restablecerContrasena(token, contrasena)
    setContrasena('')
    setRepetida('')
    setListo(true)
  }

  if (listo) {
    return (
      <section className="card narrow" aria-labelledby="restablecer-title">
        <h1 id="restablecer-title">Contraseña actualizada</h1>
        <p role="status">Ya puedes iniciar sesión con tu contraseña nueva. Las sesiones abiertas se cerrarán.</p>
        <Link to="/login">Ir a iniciar sesión</Link>
      </section>
    )
  }

  return (
    <section className="card narrow" aria-labelledby="restablecer-title">
      <h1 id="restablecer-title">Crear contraseña nueva</h1>
      <p className="muted">Mínimo {PASSWORD_MIN_LENGTH} caracteres.</p>
      <form onSubmit={(event) => void onSubmit(event)} noValidate>
        <div className="field">
          <label htmlFor="nueva-contrasena">Contraseña nueva</label>
          <input
            id="nueva-contrasena"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            value={contrasena}
            onChange={(event) => setContrasena(event.target.value)}
            disabled={enviando}
          />
        </div>
        <div className="field">
          <label htmlFor="repetir-contrasena">Repite la contraseña</label>
          <input
            id="repetir-contrasena"
            name="password-confirm"
            type="password"
            autoComplete="new-password"
            required
            value={repetida}
            onChange={(event) => setRepetida(event.target.value)}
            disabled={enviando}
          />
        </div>
        <div role="alert" className={error ? 'alert error' : undefined}>
          {error}
        </div>
        <button type="submit" className="primary" disabled={enviando} aria-busy={enviando}>
          {enviando ? 'Guardando…' : 'Guardar contraseña'}
        </button>
      </form>
    </section>
  )
}
