import { EmailSchema, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, RegisterRequestSchema } from '@alertasegura/shared'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Icon } from '../../components/Icon.tsx'
import { useApi } from '../../lib/api-context.ts'
import { isApiError } from '../../lib/api.ts'

function registroErrorMessage(error: unknown): string {
  if (isApiError(error)) {
    if (error.status === 429 || error.code === 'RATE_LIMITED') return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.'
    if (error.code === 'CSRF_INVALID') return 'No se pudo validar la solicitud de seguridad. Recarga la página e inténtalo de nuevo.'
    if (error.code === 'NETWORK_ERROR') return 'No se pudo conectar con el servidor. Revisa tu conexión.'
    if (error.code === 'VALIDATION_FAILED') return 'Revisa los datos ingresados.'
  }
  return 'No se pudo enviar la solicitud. Inténtalo de nuevo más tarde.'
}

export function RegistroPage() {
  const api = useApi()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [repeated, setRepeated] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    if (displayName.trim().length < 2) return setError('Escribe tu nombre completo.')
    if (!EmailSchema.safeParse(email).success) return setError('Ingresa un correo válido.')
    if (password.length < PASSWORD_MIN_LENGTH) return setError(`La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`)
    if (password.length > PASSWORD_MAX_LENGTH) return setError(`La contraseña no puede pasar de ${PASSWORD_MAX_LENGTH} caracteres.`)
    if (password !== repeated) return setError('Las contraseñas no coinciden.')
    const parsed = RegisterRequestSchema.safeParse({ email, displayName, password })
    if (!parsed.success) return setError('Revisa los datos ingresados.')

    setSubmitting(true)
    setError(null)
    try {
      await api.register(parsed.data)
      setPassword('')
      setRepeated('')
      setSent(true)
    } catch (caught) {
      setError(registroErrorMessage(caught))
      setSubmitting(false)
    }
  }

  if (sent) {
    return (
      <section className="card narrow" aria-labelledby="registro-title">
        <span className="page-kicker">
          <Icon name="check" /> Solicitud enviada
        </span>
        <h1 id="registro-title">Recibimos tu solicitud</h1>
        <p role="status">
          Un administrador revisará tu cuenta de emisor. Cuando la apruebe podrás iniciar sesión con el correo y la
          contraseña que elegiste. Hasta entonces, el acceso permanece bloqueado.
        </p>
        <p className="muted">
          Para publicar alertas también hace falta que tu clave de firma sea autorizada por el responsable de la
          plataforma.
        </p>
        <p>
          <Link to="/login">Volver a iniciar sesión</Link>
        </p>
      </section>
    )
  }

  return (
    <section className="card narrow" aria-labelledby="registro-title">
      <span className="page-kicker">
        <Icon name="lock" /> Cuenta de emisor
      </span>
      <h1 id="registro-title">Crear cuenta</h1>
      <p className="muted">
        Solicita acceso como emisor de alertas. Tu cuenta quedará pendiente hasta que un administrador la apruebe.
      </p>
      <form onSubmit={(event) => void onSubmit(event)} noValidate>
        <div className="field">
          <label htmlFor="registro-nombre">Nombre completo</label>
          <input
            id="registro-nombre"
            name="displayName"
            type="text"
            autoComplete="name"
            required
            maxLength={100}
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            disabled={submitting}
          />
        </div>
        <div className="field">
          <label htmlFor="registro-email">Correo electrónico</label>
          <input
            id="registro-email"
            name="email"
            type="email"
            autoComplete="username"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={submitting}
          />
        </div>
        <div className="field">
          <label htmlFor="registro-password">Contraseña</label>
          <input
            id="registro-password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={submitting}
          />
          <small className="muted">Mínimo {PASSWORD_MIN_LENGTH} caracteres.</small>
        </div>
        <div className="field">
          <label htmlFor="registro-repetir">Repite la contraseña</label>
          <input
            id="registro-repetir"
            name="password-confirm"
            type="password"
            autoComplete="new-password"
            required
            value={repeated}
            onChange={(event) => setRepeated(event.target.value)}
            disabled={submitting}
          />
        </div>
        <div role="alert" className={error ? 'alert error' : undefined}>
          {error}
        </div>
        <button type="submit" className="primary" disabled={submitting} aria-busy={submitting}>
          {submitting ? 'Enviando…' : 'Solicitar cuenta'}
        </button>
      </form>
      <p>
        ¿Ya tienes cuenta? <Link to="/login">Inicia sesión</Link>
      </p>
    </section>
  )
}
