import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useAuth } from '../features/auth/auth-context.ts'
import { Icon } from './Icon.tsx'

export function Layout() {
  const { state, logout } = useAuth()
  const location = useLocation()
  const [loggingOut, setLoggingOut] = useState(false)
  const [openPath, setOpenPath] = useState<string | null>(null)
  const menuOpen = openPath === location.pathname

  async function onLogout() {
    setLoggingOut(true)
    try {
      await logout()
    } catch {
      // El estado local ya pasó a anónimo; el fallo solo afecta a la limpieza remota.
    } finally {
      setLoggingOut(false)
    }
  }

  return (
    <>
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <header className="site-header">
        <div className="container header-inner">
          <Link to="/" className="brand" aria-label="AlertaSegura, ir al inicio">
            <img src="/logo-alertasegura.png" alt="" width="62" height="50" />
            <span className="brand-name">Alerta<span>Segura</span></span>
          </Link>
          <span className="header-tagline">Alertas de riesgo verificadas para Bolivia</span>
          <button
            type="button"
            className="menu-toggle"
            aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-controls="principal-nav"
            aria-expanded={menuOpen}
            onClick={() => setOpenPath(menuOpen ? null : location.pathname)}
          >
            <Icon name={menuOpen ? 'close' : 'menu'} />
          </button>
          <nav id="principal-nav" aria-label="Principal" className={menuOpen ? 'nav nav-open' : 'nav'} onClick={() => setOpenPath(null)}>
            <NavLink to="/" end>Inicio</NavLink>
            <NavLink to="/alertas">
              Alertas
            </NavLink>
            <NavLink to="/v">Verificar</NavLink>
            <NavLink to="/laboratorio/criptografia">Laboratorio</NavLink>
            {state.status === 'authenticated' ? (
              <>
                <NavLink to="/admin">Panel</NavLink>
                <button type="button" className="link-button" onClick={() => void onLogout()} disabled={loggingOut}>
                  Salir
                </button>
              </>
            ) : (
              <NavLink to="/login" className="nav-login"><Icon name="lock" /> Ingresar</NavLink>
            )}
          </nav>
        </div>
      </header>
      <main id="contenido" className={location.pathname === '/' ? 'site-main home-main' : 'site-main container inner-main'} tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="container footer-inner"><span className="footer-brand"><img src="/logo-alertasegura.png" alt="" width="48" height="38" /> AlertaSegura</span><span>Alertas verificables para Bolivia</span><span className="footer-links"><Link to="/alertas">Listado de alertas</Link><Link to="/v">Verificar enlace</Link><Link to="/laboratorio/criptografia">Laboratorio criptográfico</Link></span></div>
      </footer>
    </>
  )
}
