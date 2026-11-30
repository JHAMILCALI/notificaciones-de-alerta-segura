import { Navigate, Route, Routes, useLocation, useParams } from 'react-router'
import { Layout } from '../components/Layout.tsx'
import { AuditPage } from '../features/audit/AuditPage.tsx'
import { ProtectedRoute } from '../features/auth/ProtectedRoute.tsx'
import { LoginPage } from '../features/auth/LoginPage.tsx'
import { RecuperarPage } from '../features/auth/RecuperarPage.tsx'
import { RegistroPage } from '../features/auth/RegistroPage.tsx'
import { RestablecerPage } from '../features/auth/RestablecerPage.tsx'
import { DashboardPage } from '../features/dashboard/DashboardPage.tsx'
import { AllDraftsPage } from '../features/dashboard/AllDraftsPage.tsx'
import { DraftsPage } from '../features/dashboard/DraftsPage.tsx'
import { UsersPage } from '../features/dashboard/UsersPage.tsx'
import { CryptoLabPage } from '../features/verification/CryptoLabPage.tsx'
import { AlertaDetallePage } from '../features/alertas/AlertaDetallePage.tsx'
import { AlertasPage } from '../features/alertas/AlertasPage.tsx'
import { VerificarCompartidaPage } from '../features/alertas/VerificarCompartidaPage.tsx'
import { NotFoundPage } from '../pages/NotFoundPage.tsx'
import { HomePage } from '../pages/HomePage.tsx'

/**
 * D-3: el panel con sesión vive en /admin. /panel (rutas de la semana 1) redirige conservando el
 * subpath, la búsqueda y el hash, para que los marcadores y las pruebas antiguas sigan funcionando.
 */
function PanelRedirect() {
  const { '*': rest } = useParams()
  const location = useLocation()
  // El destino siempre empieza por /admin: no se puede usar para saltar a otro origen.
  const subpath = rest ? `/${rest.replace(/^\/+/, '')}` : ''
  return <Navigate to={`/admin${subpath}${location.search}${location.hash}`} replace />
}

/** Tabla de rutas. El control de acceso real está en la API; aquí solo se guía la interfaz. */
export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="alertas" element={<AlertasPage />} />
        <Route path="alertas/:id" element={<AlertaDetallePage />} />
        <Route path="v" element={<VerificarCompartidaPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="registro" element={<RegistroPage />} />
        <Route path="recuperar" element={<RecuperarPage />} />
        <Route path="restablecer" element={<RestablecerPage />} />
        <Route path="laboratorio/criptografia" element={<CryptoLabPage />} />
        <Route path="panel/*" element={<PanelRedirect />} />
        <Route path="admin" element={<ProtectedRoute />}>
          <Route index element={<DashboardPage />} />
          <Route element={<ProtectedRoute permission="users:read" />}>
            <Route path="usuarios" element={<UsersPage />} />
          </Route>
          <Route element={<ProtectedRoute permission="drafts:read-own" />}>
            <Route path="borradores" element={<DraftsPage />} />
          </Route>
          <Route element={<ProtectedRoute permission="drafts:read-all" />}>
            <Route path="borradores-todos" element={<AllDraftsPage />} />
          </Route>
          <Route element={<ProtectedRoute permission="audit:read" />}>
            <Route path="auditoria" element={<AuditPage />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
