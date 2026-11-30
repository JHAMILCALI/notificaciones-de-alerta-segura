import { EmailSchema } from '@alertasegura/shared'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { solicitarRecuperacion } from './recuperacion-mock.ts'

/** `admin@alertasegura.test` → `a***n@alertasegura.test`: confirma el destino sin mostrarlo entero. */
function ocultarCorreo(correo: string): string {
  const [usuario = '', dominio = ''] = correo.trim().toLowerCase().split('@')
  return `${usuario.slice(0, 1)}***${usuario.length > 1 ? usuario.slice(-1) : ''}@${dominio}`
}

export function RecuperarPage() {
  const [email, setEmail] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [enlaceDemo, setEnlaceDemo] = useState<string | null>(null)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (enviando) return
    if (!EmailSchema.safeParse(email).success) {
      setError('Ingresa un correo válido.')
      return
    }
    setEnviando(true)
    setError(null)
    setEnlaceDemo((await solicitarRecuperacion(email)).enlaceDemo)
    setEnviando(false)
  }

  if (enlaceDemo !== null) {
    return (
      <section className="card narrow" aria-labelledby="recuperar-title">
        <h1 id="recuperar-title">Revisa tu correo</h1>
        <p role="status">
          Si existe una cuenta con <strong>{ocultarCorreo(email)}</strong>, te enviamos las instrucciones para crear una
          contraseña nueva. El enlace vence en 30 minutos y solo sirve una vez.
        </p>
        <p className="muted">Si no lo ves en unos minutos, revisa la carpeta de correo no deseado.</p>
        <p>
          <Link to={enlaceDemo} className="button">
            Abrir el correo de recuperación
          </Link>
        </p>
        <p>
          <Link to="/login">Volver a iniciar sesión</Link>
        </p>
      </section>
    )
  }

  return (
    <section className="card narrow" aria-labelledby="recuperar-title">
      <h1 id="recuperar-title">Recuperar contraseña</h1>
      <p className="muted">Escribe el correo de tu cuenta y te enviaremos un enlace para crear una contraseña nueva.</p>
      <form onSubmit={(event) => void onSubmit(event)} noValidate>
        <div className="field">
          <label htmlFor="recuperar-email">Correo electrónico</label>
          <input
            id="recuperar-email"
            name="email"
            type="email"
            autoComplete="username"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={enviando}
          />
        </div>
        <div role="alert" className={error ? 'alert error' : undefined}>
          {error}
        </div>
        <button type="submit" className="primary" disabled={enviando} aria-busy={enviando}>
          {enviando ? 'Enviando…' : 'Enviar instrucciones'}
        </button>
      </form>
      <p>
        <Link to="/login">Volver a iniciar sesión</Link>
      </p>
    </section>
  )
}
