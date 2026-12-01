import { useEffect, useSyncExternalStore } from 'react'
import './App.css'
import { AccessDeniedView } from './app/components/AccessDeniedView.tsx'
import { AppLayout } from './app/components/AppLayout.tsx'
import { NotFoundView } from './app/components/NotFoundView.tsx'
import { PendingRouteView } from './app/components/PendingRouteView.tsx'
import {
  getBrowserPathname,
  getBrowserSearch,
  navigateTo,
  resolverRutaAcceso,
  subscribeBrowserPathname,
} from './app/router.ts'
import { useAuth } from './features/auth/AuthContext.ts'
import { ActivationView } from './features/auth/components/ActivationView.tsx'
import { HomeView } from './features/auth/components/HomeView.tsx'
import { LoginView } from './features/auth/components/LoginView.tsx'
import { ProfileView } from './features/auth/components/ProfileView.tsx'
import { RecoverPasswordView } from './features/auth/components/RecoverPasswordView.tsx'
import { RegisterView } from './features/auth/components/RegisterView.tsx'
import { ResetPasswordView } from './features/auth/components/ResetPasswordView.tsx'
import { AdminPermissionsView } from './features/permisos/components/AdminPermissionsView.tsx'
import { MyPermissionsView } from './features/permisos/components/MyPermissionsView.tsx'
import { DocumentsView } from './features/documentos/components/DocumentsView.tsx'
import { NotificationsView } from './features/notificaciones/components/NotificationsView.tsx'
import { AdminReservationsView } from './features/reservas/components/AdminReservationsView.tsx'
import { MyReservationsView } from './features/reservas/components/MyReservationsView.tsx'
import { NewReservationView } from './features/reservas/components/NewReservationView.tsx'
import { AdminUsersView } from './features/usuarios/components/AdminUsersView.tsx'
import { AdminMailQueueView } from './features/correos/AdminMailQueueView.tsx'
import { AdminAuditView } from './features/auditoria/AdminAuditView.tsx'
import { ReportsView } from './features/reportes/ReportsView.tsx'

function App() {
  const { status, usuario } = useAuth()
  const pathname = useSyncExternalStore(
    subscribeBrowserPathname,
    getBrowserPathname,
    () => '/login'
  )
  const search = useSyncExternalStore(
    subscribeBrowserPathname,
    getBrowserSearch,
    () => ''
  )

  const resolucion = resolverRutaAcceso(pathname, status, usuario)
  const { rutaEfectiva, redirigirA, vista, pathnameSolicitado, definicion } =
    resolucion

  useEffect(() => {
    if (redirigirA) {
      navigateTo(redirigirA, { replace: true })
    }
  }, [redirigirA])

  if (status === 'authenticated' && usuario) {
    let contenido = null

    if (vista === 'no_encontrada') {
      contenido = <NotFoundView rutaSolicitada={pathnameSolicitado} />
    } else if (vista === 'acceso_denegado') {
      contenido = (
        <AccessDeniedView
          rutaSolicitada={pathnameSolicitado}
          definicion={definicion}
        />
      )
    } else if (rutaEfectiva === '/') {
      contenido = <HomeView />
    } else if (rutaEfectiva === '/perfil') {
      contenido = <ProfileView />
    } else if (rutaEfectiva === '/permisos') {
      contenido = <MyPermissionsView />
    } else if (rutaEfectiva === '/admin/permisos') {
      contenido = <AdminPermissionsView />
    } else if (rutaEfectiva === '/reservas') {
      contenido = <MyReservationsView />
    } else if (rutaEfectiva === '/reservas/nueva') {
      contenido = <NewReservationView />
    } else if (rutaEfectiva === '/admin/reservas') {
      contenido = <AdminReservationsView />
    } else if (rutaEfectiva === '/documentos') {
      contenido = <DocumentsView />
    } else if (rutaEfectiva === '/notificaciones') {
      contenido = <NotificationsView />
    } else if (rutaEfectiva === '/admin/usuarios') {
      contenido = <AdminUsersView />
    } else if (rutaEfectiva === '/admin/correos') {
      contenido = <AdminMailQueueView />
    } else if (rutaEfectiva === '/admin/auditoria') {
      contenido = <AdminAuditView />
    } else if (rutaEfectiva === '/reportes') {
      contenido = <ReportsView key={usuario.rol} />
    } else if (definicion) {
      contenido = <PendingRouteView definicion={definicion} />
    }

    return (
      <AppLayout key={usuario.id} rutaActual={pathnameSolicitado}>
        {contenido}
      </AppLayout>
    )
  }

  if (rutaEfectiva === '/registro') {
    return <RegisterView />
  }

  if (rutaEfectiva === '/activar') {
    return <ActivationView search={search} />
  }

  if (rutaEfectiva === '/recuperar-contrasena') {
    return <RecoverPasswordView />
  }

  if (rutaEfectiva === '/restablecer-contrasena') {
    return <ResetPasswordView />
  }

  if (definicion && definicion.acceso === 'publica' && definicion.path !== '/login') {
    return <PendingRouteView definicion={definicion} />
  }

  return <LoginView />
}

export default App
