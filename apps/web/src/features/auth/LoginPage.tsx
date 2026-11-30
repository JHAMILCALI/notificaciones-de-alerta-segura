import { LoginRequestSchema } from '@alertasegura/shared'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { Icon } from '../../components/Icon.tsx'
import { useAuth } from './auth-context.ts'
import { loginErrorMessage } from './login-messages.ts'

function redirectTarget(state: unknown): string {
  if (typeof state === 'object' && state !== null && 'from' in state) {
    const from = (state as { from: unknown }).from
    // Solo rutas internas absolutas; evita redirecciones abiertas.
    if (typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')) return from
  }
  return '/admin'
}

export function LoginPage() {
  const { state, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (state.status === 'authenticated') {
    return <Navigate to={redirectTarget(location.state)} replace />
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const parsed = LoginRequestSchema.safeParse({ email, password })
    if (!parsed.success) {
      setError('Ingresa un correo válido y tu contraseña.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await login(parsed.data.email, parsed.data.password)
      void navigate(redirectTarget(location.state), { replace: true })
    } catch (caught) {
      setError(loginErrorMessage(caught))
      setPassword('')
      setSubmitting(false)
    }
  }

  return (
    <div className="login-layout"><aside className="login-aside"><img src="/logo-alertasegura.png" alt="" /><span>Acceso institucional</span><h2>Gestiona alertas con confianza.</h2><p>Espacio de trabajo para el personal autorizado de AlertaSegura.</p><div><Icon name="shield" /> Acceso protegido y auditable</div></aside><section className="card login-card" aria-labelledby="login-title">
      <span className="page-kicker"><Icon name="lock" /> Área de acceso</span>
      <h1 id="login-title">Iniciar sesión</h1>
      <p className="muted">Acceso para personal autorizado (administradores, emisores y auditores).</p>
      <form onSubmit={(event) => void onSubmit(event)} noValidate>
        <div className="field">
          <label htmlFor="login-email">Correo electrónico</label>
          <input
            id="login-email"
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
          <label htmlFor="login-password">Contraseña</label>
          <input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={submitting}
          />
        </div>
        <div role="alert" className={error ? 'alert error' : undefined}>
          {error}
        </div>
        <button type="submit" className="primary" disabled={submitting} aria-busy={submitting}>
          {submitting ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
      <p className="login-recovery">
        <Link to="/recuperar">¿Olvidaste tu contraseña?</Link>
      </p>
      <p className="login-recovery">
        ¿Aún no tienes cuenta? <Link to="/registro">Crear cuenta</Link>
      </p>
    </section></div>
  )
}
