import {
  esAdministrador,
  type EstadoAutenticacion,
  type UsuarioAutenticado,
} from '../features/auth/types/auth.ts'

export type NivelAccesoRuta = 'publica' | 'autenticada' | 'administrativa'

export type PublicRoute =
  | '/login'
  | '/registro'
  | '/activar'
  | '/recuperar-contrasena'
  | '/restablecer-contrasena'

export type AuthenticatedRoute =
  | '/'
  | '/perfil'
  | '/permisos'
  | '/reservas'
  | '/reservas/nueva'
  | '/documentos'
  | '/notificaciones'
  | '/reportes'

export type AdminRoute =
  | '/admin/permisos'
  | '/admin/reservas'
  | '/admin/usuarios'
  | '/admin/correos'
  | '/admin/auditoria'

export type AppRoute = PublicRoute | AuthenticatedRoute | AdminRoute

export interface DefinicionRuta {
  readonly path: AppRoute
  readonly titulo: string
  readonly descripcion: string
  readonly acceso: NivelAccesoRuta
  readonly mostrarEnNavegacion: boolean
  readonly bloquePlan: string
}

export const DEFINICIONES_RUTAS: readonly DefinicionRuta[] = [
  {
    path: '/login',
    titulo: 'Iniciar sesión',
    descripcion: 'Acceso con credenciales institucionales.',
    acceso: 'publica',
    mostrarEnNavegacion: false,
    bloquePlan: 'Base / Login',
  },
  {
    path: '/registro',
    titulo: 'Registro de cuenta',
    descripcion: 'Creación de cuenta de usuario en estado pendiente de activación.',
    acceso: 'publica',
    mostrarEnNavegacion: false,
    bloquePlan: 'Bloque 02',
  },
  {
    path: '/activar',
    titulo: 'Activación de cuenta',
    descripcion: 'Confirmación del enlace de activación o solicitud de reenvío.',
    acceso: 'publica',
    mostrarEnNavegacion: false,
    bloquePlan: 'Bloque 02',
  },
  {
    path: '/recuperar-contrasena',
    titulo: 'Recuperar contraseña',
    descripcion: 'Solicitud de código de recuperación por correo electrónico.',
    acceso: 'publica',
    mostrarEnNavegacion: false,
    bloquePlan: 'Bloque 03',
  },
  {
    path: '/restablecer-contrasena',
    titulo: 'Restablecer contraseña',
    descripcion: 'Canje del código de recuperación para definir una contraseña nueva.',
    acceso: 'publica',
    mostrarEnNavegacion: false,
    bloquePlan: 'Bloque 03',
  },
  {
    path: '/',
    titulo: 'Inicio',
    descripcion: 'Resumen de identidad verificada y accesos del sistema.',
    acceso: 'autenticada',
    mostrarEnNavegacion: true,
    bloquePlan: 'Bloque 01',
  },
  {
    path: '/perfil',
    titulo: 'Mi perfil',
    descripcion: 'Identidad del usuario autenticado y cambio de contraseña propia.',
    acceso: 'autenticada',
    mostrarEnNavegacion: true,
    bloquePlan: 'Bloque 04',
  },
  {
    path: '/permisos',
    titulo: 'Mis permisos',
    descripcion: 'Solicitud del permiso CrearReserva y consulta de solicitudes propias.',
    acceso: 'autenticada',
    mostrarEnNavegacion: true,
    bloquePlan: 'Bloque 05',
  },
  {
    path: '/reservas',
    titulo: 'Mis reservas',
    descripcion: 'Consulta y cancelación de reservas propias.',
    acceso: 'autenticada',
    mostrarEnNavegacion: true,
    bloquePlan: 'Bloque 06',
  },
  {
    path: '/reservas/nueva',
    titulo: 'Nueva reserva',
    descripcion: 'Formulario de solicitud de reserva de espacio por fecha y horario.',
    acceso: 'autenticada',
    mostrarEnNavegacion: false,
    bloquePlan: 'Bloque 06',
  },
  {
    path: '/documentos',
    titulo: 'Documentos',
    descripcion: 'Subida, consulta, descarga y eliminación lógica de documentos.',
    acceso: 'autenticada',
    mostrarEnNavegacion: true,
    bloquePlan: 'Bloque 09',
  },
  {
    path: '/notificaciones',
    titulo: 'Notificaciones',
    descripcion: 'Bandeja de notificaciones internas filtrable por estado de lectura.',
    acceso: 'autenticada',
    mostrarEnNavegacion: true,
    bloquePlan: 'Bloque 10',
  },
  {
    path: '/reportes',
    titulo: 'Reportes',
    descripcion: 'Reportes agregados de solicitudes por estado y reservas por espacio.',
    acceso: 'autenticada',
    mostrarEnNavegacion: true,
    bloquePlan: 'Bloque 13',
  },
  {
    path: '/admin/permisos',
    titulo: 'Gestión de permisos',
    descripcion: 'Consulta y resolución administrativa de solicitudes pendientes.',
    acceso: 'administrativa',
    mostrarEnNavegacion: true,
    bloquePlan: 'Bloque 05',
  },
  {
    path: '/admin/reservas',
    titulo: 'Gestión de reservas',
    descripcion: 'Confirmación, rechazo, cancelación y finalización de reservas.',
    acceso: 'administrativa',
    mostrarEnNavegacion: true,
    bloquePlan: 'Bloque 07',
  },
  {
    path: '/admin/usuarios',
    titulo: 'Usuarios',
    descripcion: 'Administración de roles, estado activo y envío de código de restablecimiento.',
    acceso: 'administrativa',
    mostrarEnNavegacion: true,
    bloquePlan: 'Bloque 11',
  },
  {
    path: '/admin/correos',
    titulo: 'Cola de correos',
    descripcion: 'Seguimiento administrativo del estado, intentos y errores de correos.',
    acceso: 'administrativa',
    mostrarEnNavegacion: true,
    bloquePlan: 'Bloque 12',
  },
  {
    path: '/admin/auditoria',
    titulo: 'Auditoría',
    descripcion: 'Consulta administrativa de solo lectura del historial de auditoría.',
    acceso: 'administrativa',
    mostrarEnNavegacion: true,
    bloquePlan: 'Bloque 14',
  },
]

const RUTAS_MAP = new Map<string, DefinicionRuta>(
  DEFINICIONES_RUTAS.map((definicion) => [definicion.path, definicion])
)

export function normalizarPathname(pathname: string): string {
  const trimmed = pathname.trim()
  if (!trimmed || trimmed === '/') {
    return '/'
  }
  const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  return withLeadingSlash.length > 1 && withLeadingSlash.endsWith('/')
    ? withLeadingSlash.replace(/\/+$/, '')
    : withLeadingSlash
}

export function obtenerDefinicionRuta(pathname: string): DefinicionRuta | undefined {
  return RUTAS_MAP.get(normalizarPathname(pathname))
}

export type TipoVistaResuelta = 'ruta' | 'acceso_denegado' | 'no_encontrada'

export interface ResolucionRutaAcceso {
  readonly rutaEfectiva: AppRoute
  readonly redirigirA: AppRoute | null
  readonly vista: TipoVistaResuelta
  readonly pathnameSolicitado: string
  readonly definicion: DefinicionRuta | null
}

/**
 * Resuelve la ruta y la vista según el estado de autenticación y el rol del usuario:
 * - Sin sesión autenticada (`anonymous` o `loading`):
 *   - Si la ruta es pública (`/login`, `/registro`, `/activar`, `/recuperar-contrasena`, `/restablecer-contrasena`),
 *     permite renderizarla sin redirigir.
 *   - Si la ruta es autenticada, administrativa o inexistente, redirige a `/login`.
 * - Con sesión autenticada (`authenticated`):
 *   - Cualquier ruta pública redirige a `/`.
 *   - Si la ruta no existe en el catálogo, presenta la vista `no_encontrada` (conservando el pathname).
 *   - Si la ruta es `administrativa` y el usuario no es `Administrador`, presenta la vista `acceso_denegado`
 *     sin cerrar la sesión.
 *   - La autorización efectiva sigue verificándose en la API (RD-06).
 */
export function resolverRutaAcceso(
  pathname: string,
  status: EstadoAutenticacion,
  usuario: UsuarioAutenticado | null = null
): ResolucionRutaAcceso {
  const normalizada = normalizarPathname(pathname)
  const definicion = obtenerDefinicionRuta(normalizada) ?? null

  if (status !== 'authenticated') {
    if (definicion && definicion.acceso === 'publica') {
      return {
        rutaEfectiva: definicion.path,
        redirigirA: null,
        vista: 'ruta',
        pathnameSolicitado: normalizada,
        definicion,
      }
    }
    return {
      rutaEfectiva: '/login',
      redirigirA: '/login',
      vista: 'ruta',
      pathnameSolicitado: normalizada,
      definicion: obtenerDefinicionRuta('/login') ?? null,
    }
  }

  if (!definicion) {
    return {
      rutaEfectiva: '/',
      redirigirA: null,
      vista: 'no_encontrada',
      pathnameSolicitado: normalizada,
      definicion: null,
    }
  }

  if (definicion.acceso === 'publica') {
    return {
      rutaEfectiva: '/',
      redirigirA: '/',
      vista: 'ruta',
      pathnameSolicitado: normalizada,
      definicion: obtenerDefinicionRuta('/') ?? null,
    }
  }

  if (definicion.acceso === 'administrativa' && !esAdministrador(usuario)) {
    return {
      rutaEfectiva: definicion.path,
      redirigirA: null,
      vista: 'acceso_denegado',
      pathnameSolicitado: normalizada,
      definicion,
    }
  }

  return {
    rutaEfectiva: definicion.path,
    redirigirA: null,
    vista: 'ruta',
    pathnameSolicitado: normalizada,
    definicion,
  }
}

export function obtenerRutasNavegables(
  usuario: UsuarioAutenticado | null | undefined
): {
  readonly autenticadas: readonly DefinicionRuta[]
  readonly administrativas: readonly DefinicionRuta[]
} {
  const autenticadas = DEFINICIONES_RUTAS.filter(
    (ruta) => ruta.mostrarEnNavegacion && ruta.acceso === 'autenticada'
  )
  const administrativas = esAdministrador(usuario)
    ? DEFINICIONES_RUTAS.filter(
        (ruta) => ruta.mostrarEnNavegacion && ruta.acceso === 'administrativa'
      )
    : []

  return { autenticadas, administrativas }
}

const routeListeners = new Set<() => void>()
let popstateBound = false

function notifyRouteListeners(): void {
  for (const listener of routeListeners) {
    listener()
  }
}

export function getBrowserPathname(): string {
  if (typeof window === 'undefined') {
    return '/login'
  }
  return window.location.pathname || '/'
}

export function getBrowserSearch(): string {
  if (typeof window === 'undefined') {
    return ''
  }
  return window.location.search || ''
}

export function subscribeBrowserPathname(listener: () => void): () => void {
  if (typeof window !== 'undefined' && !popstateBound) {
    window.addEventListener('popstate', notifyRouteListeners)
    popstateBound = true
  }
  routeListeners.add(listener)
  return () => {
    routeListeners.delete(listener)
  }
}

export function navigateTo(
  path: string,
  options: { replace?: boolean; search?: string } = {}
): void {
  if (typeof window === 'undefined') {
    return
  }
  const [rawPath, inlineSearch] = path.split('?', 2)
  const targetPath = normalizarPathname(rawPath ?? '/')
  const rawSearch =
    options.search !== undefined
      ? options.search
      : inlineSearch !== undefined
        ? `?${inlineSearch}`
        : ''
  const targetSearch =
    rawSearch === '' || rawSearch === '?'
      ? ''
      : rawSearch.startsWith('?')
        ? rawSearch
        : `?${rawSearch}`
  const targetUrl = `${targetPath}${targetSearch}`
  const currentUrl = `${window.location.pathname}${window.location.search}`

  if (currentUrl !== targetUrl) {
    if (options.replace) {
      window.history.replaceState(null, '', targetUrl)
    } else {
      window.history.pushState(null, '', targetUrl)
    }
  }
  notifyRouteListeners()
}
