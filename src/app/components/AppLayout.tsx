import { useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { useAuth } from '../../features/auth/AuthContext.ts'
import {
  navigateTo,
  obtenerRutasNavegables,
  type AppRoute,
  type DefinicionRuta,
} from '../router.ts'

export interface AppLayoutProps {
  readonly rutaActual: string
  readonly children: ReactNode
}

function esEnlaceNormal(event: MouseEvent<HTMLAnchorElement>): boolean {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.shiftKey
  )
}

export function AppLayout({ rutaActual, children }: AppLayoutProps) {
  const { usuario, cerrarSesion } = useAuth()
  const [cerrando, setCerrando] = useState(false)
  const cerrandoRef = useRef(false)

  if (!usuario) {
    return null
  }

  const { autenticadas: rutasAutenticadas, administrativas: rutasAdministrativas } =
    obtenerRutasNavegables(usuario)

  async function handleCerrarSesion() {
    if (cerrandoRef.current) {
      return
    }
    cerrandoRef.current = true
    setCerrando(true)
    try {
      await cerrarSesion()
    } finally {
      cerrandoRef.current = false
      setCerrando(false)
    }
  }

  function handleNavClick(event: MouseEvent<HTMLAnchorElement>, path: AppRoute) {
    if (!esEnlaceNormal(event)) {
      return
    }
    event.preventDefault()
    navigateTo(path)
  }

  function renderEnlace(ruta: DefinicionRuta) {
    const activo =
      rutaActual === ruta.path ||
      (ruta.path !== '/' && rutaActual.startsWith(`${ruta.path}/`))

    return (
      <li key={ruta.path}>
        <a
          href={ruta.path}
          className={`nav-link${activo ? ' nav-link-active' : ''}`}
          aria-current={activo ? 'page' : undefined}
          onClick={(event) => handleNavClick(event, ruta.path)}
        >
          {ruta.titulo}
        </a>
      </li>
    )
  }

  return (
    <div className="app-shell">
      <header className="app-topbar">
        <div className="app-topbar-inner">
          <div className="app-brand-group">
            <a
              href="/"
              className="app-brand-link"
              onClick={(event) => handleNavClick(event, '/')}
            >
              ReservaX · ITLA
            </a>
            <span className="app-session-note">Sesión en memoria</span>
          </div>

          <div className="app-identity" aria-label="Usuario autenticado">
            <div className="app-identity-meta">
              <span className="app-user-name" data-testid="usuario-nombre">
                {usuario.nombre}
              </span>
              <span className="app-user-email" data-testid="usuario-correo">
                {usuario.correo}
              </span>
            </div>
            <span className="role-badge" data-testid="usuario-rol">
              {usuario.rol}
            </span>
            <button
              type="button"
              className="btn-secondary btn-logout"
              onClick={handleCerrarSesion}
              disabled={cerrando}
            >
              {cerrando ? 'Cerrando sesión...' : 'Cerrar sesión'}
            </button>
          </div>
        </div>

        <nav className="app-nav" aria-label="Navegación principal">
          <ul className="nav-list">{rutasAutenticadas.map(renderEnlace)}</ul>
          {rutasAdministrativas.length > 0 && (
            <div className="nav-admin-group" aria-label="Sección administrativa">
              <span className="nav-section-label">Administración</span>
              <ul className="nav-list">{rutasAdministrativas.map(renderEnlace)}</ul>
            </div>
          )}
        </nav>
      </header>

      <main className="app-main">{children}</main>
    </div>
  )
}
