import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react'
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

type DestinoFocoPostCierre = 'boton' | 'contenido' | 'escritorio' | null

const DESKTOP_MEDIA_QUERY = '(min-width: 960px)'
const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function esEnlaceNormal(event: MouseEvent<HTMLAnchorElement>): boolean {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.shiftKey
  )
}

function formatearRolVisible(rol: string): string {
  return rol === 'Estandar' ? 'Estándar' : rol
}

function obtenerEsEscritorioInicial(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true
  }
  return window.matchMedia(DESKTOP_MEDIA_QUERY).matches
}

function esElementoVisibleYEnfocable(el: HTMLElement): boolean {
  if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') {
    return false
  }
  const style = window.getComputedStyle(el)
  if (style.display === 'none' || style.visibility === 'hidden') {
    return false
  }
  return el.getClientRects().length > 0
}

export function AppLayout({ rutaActual, children }: AppLayoutProps) {
  const { usuario, cerrarSesion } = useAuth()
  const [cerrando, setCerrando] = useState(false)
  const [esEscritorio, setEsEscritorio] = useState<boolean>(obtenerEsEscritorioInicial)
  const [menuAbierto, setMenuAbierto] = useState(false)

  const cerrandoRef = useRef(false)
  const focoPendienteRef = useRef<DestinoFocoPostCierre>(null)
  const menuButtonRef = useRef<HTMLButtonElement | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)
  const sidebarRef = useRef<HTMLElement | null>(null)
  const mainRef = useRef<HTMLElement | null>(null)

  const menuMovilActivo = !esEscritorio && menuAbierto
  const menuMovilOculto = !esEscritorio && !menuAbierto

  const cerrarMenu = useCallback((destinoFoco: DestinoFocoPostCierre) => {
    focoPendienteRef.current = destinoFoco
    setMenuAbierto(false)
  }, [])

  useEffect(() => {
    if (menuMovilActivo) {
      return
    }

    const destino = focoPendienteRef.current
    if (!destino) {
      return
    }
    focoPendienteRef.current = null

    if (destino === 'boton') {
      menuButtonRef.current?.focus()
      return
    }

    if (destino === 'contenido') {
      mainRef.current?.focus()
      return
    }

    if (destino === 'escritorio') {
      const enlaceActivo =
        sidebarRef.current?.querySelector<HTMLElement>('.nav-link-active')
      ;(enlaceActivo ?? mainRef.current)?.focus()
    }
  }, [menuMovilActivo, esEscritorio, rutaActual])

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return
    }
    const mediaQuery = window.matchMedia(DESKTOP_MEDIA_QUERY)
    function handleMediaChange(event: MediaQueryListEvent) {
      if (event.matches) {
        const focoEnCerrar =
          closeButtonRef.current !== null &&
          document.activeElement instanceof Node &&
          closeButtonRef.current.contains(document.activeElement)
        if (focoEnCerrar) {
          focoPendienteRef.current = 'escritorio'
        }
        setMenuAbierto(false)
      }
      setEsEscritorio(event.matches)
    }
    mediaQuery.addEventListener('change', handleMediaChange)
    return () => {
      mediaQuery.removeEventListener('change', handleMediaChange)
    }
  }, [])

  useEffect(() => {
    if (!menuMovilActivo) {
      return
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const focusTimer = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus()
    })

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        cerrarMenu('boton')
        return
      }

      if (event.key !== 'Tab' || !sidebarRef.current) {
        return
      }

      const focusables = Array.from(
        sidebarRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter(esElementoVisibleYEnfocable)

      if (focusables.length === 0) {
        event.preventDefault()
        return
      }

      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement
      const dentroDelMenu = active instanceof Node && sidebarRef.current.contains(active)

      if (!dentroDelMenu) {
        event.preventDefault()
        ;(event.shiftKey ? last : first)?.focus()
        return
      }

      if (event.shiftKey && active === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first?.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.cancelAnimationFrame(focusTimer)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [menuMovilActivo, cerrarMenu])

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
    focoPendienteRef.current = null
    setMenuAbierto(false)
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
    if (menuMovilActivo) {
      cerrarMenu('contenido')
    }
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

  const rolVisible = formatearRolVisible(usuario.rol)

  return (
    <div className="app-shell">
      <a
        href="#contenido-principal"
        className="skip-link"
        aria-hidden={menuMovilActivo || undefined}
        inert={menuMovilActivo}
      >
        Saltar al contenido principal
      </a>

      <header
        className="app-mobile-bar"
        aria-hidden={menuMovilActivo || undefined}
        inert={menuMovilActivo}
      >
        <button
          ref={menuButtonRef}
          type="button"
          className="app-mobile-menu-btn"
          aria-expanded={menuMovilActivo}
          aria-controls="app-sidebar-nav"
          aria-haspopup="dialog"
          aria-label={menuMovilActivo ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
          data-testid="btn-menu-movil"
          onClick={() => setMenuAbierto((prev) => !prev)}
        >
          <span aria-hidden="true">☰</span>
          <span>Menú</span>
        </button>

        <a
          href="/"
          className="app-brand-link"
          onClick={(event) => handleNavClick(event, '/')}
        >
          <span className="app-brand-name">ReservaX</span>
        </a>

        <span className="role-badge app-mobile-role">{rolVisible}</span>
      </header>

      {menuMovilActivo && (
        <div
          className="app-sidebar-backdrop"
          aria-hidden="true"
          data-testid="backdrop-menu-movil"
          onClick={() => cerrarMenu('boton')}
        />
      )}

      <aside
        id="app-sidebar-nav"
        ref={sidebarRef}
        className={`app-sidebar${menuMovilActivo ? ' app-sidebar-open' : ''}`}
        role={menuMovilActivo ? 'dialog' : undefined}
        aria-modal={menuMovilActivo ? true : undefined}
        aria-label={menuMovilActivo ? 'Menú de navegación' : 'Menú lateral'}
        aria-hidden={menuMovilOculto || undefined}
        inert={menuMovilOculto}
      >
        <div className="app-sidebar-header">
          <a
            href="/"
            className="app-brand-link"
            onClick={(event) => handleNavClick(event, '/')}
          >
            <span className="app-brand-name">ReservaX</span>
            <span className="app-brand-sub">Reservas institucionales · ITLA</span>
          </a>

          <button
            ref={closeButtonRef}
            type="button"
            className="app-sidebar-close"
            aria-label="Cerrar menú de navegación"
            data-testid="btn-cerrar-menu-movil"
            onClick={() => cerrarMenu('boton')}
          >
            Cerrar
          </button>
        </div>

        <nav className="app-nav" aria-label="Navegación principal">
          <div className="nav-group">
            <span className="nav-section-label">Mi espacio</span>
            <ul className="nav-list">{rutasAutenticadas.map(renderEnlace)}</ul>
          </div>

          {rutasAdministrativas.length > 0 && (
            <div
              className="nav-group nav-group-admin"
              aria-label="Sección administrativa"
            >
              <span className="nav-section-label">Administración</span>
              <ul className="nav-list">{rutasAdministrativas.map(renderEnlace)}</ul>
            </div>
          )}
        </nav>

        <div className="app-sidebar-footer">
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
              {rolVisible}
            </span>
          </div>

          <button
            type="button"
            className="btn-secondary btn-logout"
            onClick={handleCerrarSesion}
            disabled={cerrando}
          >
            {cerrando ? 'Cerrando sesión...' : 'Cerrar sesión'}
          </button>
        </div>
      </aside>

      <div
        className="app-content-column"
        aria-hidden={menuMovilActivo || undefined}
        inert={menuMovilActivo}
      >
        <main
          id="contenido-principal"
          ref={mainRef}
          className="app-main"
          tabIndex={-1}
        >
          {children}
        </main>
      </div>
    </div>
  )
}
