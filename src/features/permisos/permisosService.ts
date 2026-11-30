import { ApiError } from '../../shared/api/apiError.ts'
import { getSessionToken, httpRequest } from '../../shared/api/httpClient.ts'
import type { ApiConfig } from '../../shared/config/env.ts'
import { getSessionSnapshot } from '../auth/sessionStore.ts'
import {
  clasificarErrorConsultaSolicitudes,
  clasificarErrorCrearSolicitudPermiso,
  clasificarErrorResolverSolicitudPermiso,
  extraerResultadoOperacionPermiso,
  PERMISO_CREAR_RESERVA,
  validarListaSolicitudesPermiso,
  type CrearSolicitudPermisoRequest,
  type ErrorPermisosClasificado,
  type RechazarSolicitudPermisoRequest,
  type ResultadoOperacionPermiso,
  type SolicitudPermisoItem,
} from './types/permisos.ts'

export interface PermisosOperationOptions {
  readonly fetchImpl?: typeof fetch
  readonly config?: ApiConfig
  readonly signal?: AbortSignal
}

export interface ContextoOperacionPermisos {
  readonly sigueActivo: () => boolean
}

function capturarIdentidadSesionActiva(): {
  readonly token: string | null
  readonly usuarioId: string | null
} {
  return {
    token: getSessionToken(),
    usuarioId: getSessionSnapshot().usuario?.id ?? null,
  }
}

function sigueMismaSesionActiva(origen: {
  readonly token: string | null
  readonly usuarioId: string | null
}): boolean {
  if (!origen.token) {
    return false
  }
  const actualToken = getSessionToken()
  if (!actualToken || actualToken !== origen.token) {
    return false
  }
  const actualUsuarioId = getSessionSnapshot().usuario?.id ?? null
  if (origen.usuarioId && actualUsuarioId && origen.usuarioId !== actualUsuarioId) {
    return false
  }
  return true
}

/**
 * Consulta las solicitudes de permiso del usuario autenticado (RF-GP-02, D-GP-04).
 * - Invoca `GET /api/solicitudes-permisos/mias` con `auth: true`.
 */
export async function consultarSolicitudesPermisoPropias(
  options: PermisosOperationOptions = {}
): Promise<readonly SolicitudPermisoItem[]> {
  const raw = await httpRequest<unknown>('/api/solicitudes-permisos/mias', {
    method: 'GET',
    auth: true,
    fetchImpl: options.fetchImpl,
    config: options.config,
    signal: options.signal,
  })

  return validarListaSolicitudesPermiso(raw)
}

/**
 * Crea una solicitud de permiso para el usuario autenticado (RF-GP-01).
 * - Invoca `POST /api/solicitudes-permisos` con `auth: true` y `{ permiso: "CrearReserva" }`.
 */
export async function crearSolicitudPermiso(
  datos: CrearSolicitudPermisoRequest = { permiso: PERMISO_CREAR_RESERVA },
  options: PermisosOperationOptions = {}
): Promise<ResultadoOperacionPermiso> {
  const raw = await httpRequest<unknown>('/api/solicitudes-permisos', {
    method: 'POST',
    auth: true,
    body: {
      permiso: datos.permiso,
    },
    fetchImpl: options.fetchImpl,
    config: options.config,
    signal: options.signal,
  })

  return extraerResultadoOperacionPermiso(
    raw,
    'Solicitud del permiso CrearReserva registrada en estado Pendiente.'
  )
}

/**
 * Consulta las solicitudes de permiso en estado `Pendiente` para gestión administrativa (RF-GP-02).
 * - Invoca `GET /api/solicitudes-permisos/pendientes` con `auth: true`.
 */
export async function consultarSolicitudesPermisoPendientes(
  options: PermisosOperationOptions = {}
): Promise<readonly SolicitudPermisoItem[]> {
  const raw = await httpRequest<unknown>('/api/solicitudes-permisos/pendientes', {
    method: 'GET',
    auth: true,
    fetchImpl: options.fetchImpl,
    config: options.config,
    signal: options.signal,
  })

  return validarListaSolicitudesPermiso(raw)
}

/**
 * Aprueba una solicitud de permiso pendiente (RF-GP-03, RF-GP-05, RF-GP-06, RF-GP-07).
 * - Invoca `PUT /api/solicitudes-permisos/{id}/aprobar` con `auth: true`.
 * - El servidor aplica el permiso de inmediato y persiste el estado final `Aplicada`.
 */
export async function aprobarSolicitudPermiso(
  solicitudId: string,
  options: PermisosOperationOptions = {}
): Promise<ResultadoOperacionPermiso> {
  const idLimpio = encodeURIComponent(solicitudId.trim())
  const raw = await httpRequest<unknown>(
    `/api/solicitudes-permisos/${idLimpio}/aprobar`,
    {
      method: 'PUT',
      auth: true,
      fetchImpl: options.fetchImpl,
      config: options.config,
      signal: options.signal,
    }
  )

  return extraerResultadoOperacionPermiso(
    raw,
    'La solicitud fue aprobada y el permiso quedó aplicado (estado Aplicada).'
  )
}

/**
 * Rechaza una solicitud de permiso pendiente con motivo obligatorio (RF-GP-04, RF-GP-06, RF-GP-07).
 * - Invoca `PUT /api/solicitudes-permisos/{id}/rechazar` con `auth: true` y `{ motivo }`.
 */
export async function rechazarSolicitudPermiso(
  solicitudId: string,
  datos: RechazarSolicitudPermisoRequest,
  options: PermisosOperationOptions = {}
): Promise<ResultadoOperacionPermiso> {
  const idLimpio = encodeURIComponent(solicitudId.trim())
  const raw = await httpRequest<unknown>(
    `/api/solicitudes-permisos/${idLimpio}/rechazar`,
    {
      method: 'PUT',
      auth: true,
      body: {
        motivo: datos.motivo.trim(),
      },
      fetchImpl: options.fetchImpl,
      config: options.config,
      signal: options.signal,
    }
  )

  return extraerResultadoOperacionPermiso(
    raw,
    'La solicitud de permiso fue rechazada.'
  )
}

export interface ResultadoConsultaSolicitudesCoordinada {
  readonly solicitudes: readonly SolicitudPermisoItem[] | null
  readonly errorConsulta: ErrorPermisosClasificado | null
}

/**
 * Ejecuta una consulta de solicitudes (`mias` o `pendientes`) protegida contra:
 * - respuestas tardías de consultas anteriores (`contexto.sigueActivo() === false`), y
 * - cambios de sesión o cierre de sesión mientras la petición estaba en vuelo.
 */
export async function ejecutarConsultaSolicitudesPermiso(
  tipo: 'mias' | 'pendientes',
  contexto: ContextoOperacionPermisos,
  options: PermisosOperationOptions = {}
): Promise<ResultadoConsultaSolicitudesCoordinada | null> {
  const sesionOrigen = capturarIdentidadSesionActiva()

  try {
    const solicitudes =
      tipo === 'mias'
        ? await consultarSolicitudesPermisoPropias(options)
        : await consultarSolicitudesPermisoPendientes(options)

    if (!sigueMismaSesionActiva(sesionOrigen) || !contexto.sigueActivo()) {
      return null
    }

    return {
      solicitudes,
      errorConsulta: null,
    }
  } catch (error) {
    if (error instanceof ApiError && error.kind === 'aborted') {
      return null
    }

    if (!sigueMismaSesionActiva(sesionOrigen) || !contexto.sigueActivo()) {
      return null
    }

    return {
      solicitudes: null,
      errorConsulta: clasificarErrorConsultaSolicitudes(error),
    }
  }
}

export interface ResultadoAccionPermisosCoordinada {
  readonly resultado: ResultadoOperacionPermiso | null
  readonly errorAccion: ErrorPermisosClasificado | null
}

/**
 * Ejecuta la creación de una solicitud `CrearReserva` protegida contra respuestas tardías
 * o cambio/cierre de sesión. No reintenta automáticamente escrituras.
 */
export async function ejecutarCrearSolicitudPermiso(
  datos: CrearSolicitudPermisoRequest,
  contexto: ContextoOperacionPermisos,
  options: PermisosOperationOptions = {}
): Promise<ResultadoAccionPermisosCoordinada | null> {
  const sesionOrigen = capturarIdentidadSesionActiva()

  try {
    const resultado = await crearSolicitudPermiso(datos, options)
    if (!sigueMismaSesionActiva(sesionOrigen) || !contexto.sigueActivo()) {
      return null
    }
    return {
      resultado,
      errorAccion: null,
    }
  } catch (error) {
    if (error instanceof ApiError && error.kind === 'aborted') {
      return null
    }
    if (!sigueMismaSesionActiva(sesionOrigen) || !contexto.sigueActivo()) {
      return null
    }
    return {
      resultado: null,
      errorAccion: clasificarErrorCrearSolicitudPermiso(error),
    }
  }
}

/**
 * Ejecuta la resolución administrativa (aprobar o rechazar) protegida contra respuestas
 * tardías o cambio/cierre de sesión. No reintenta automáticamente escrituras.
 */
export async function ejecutarResolverSolicitudPermiso(
  operacion:
    | { readonly tipo: 'aprobar'; readonly solicitudId: string }
    | {
        readonly tipo: 'rechazar'
        readonly solicitudId: string
        readonly motivo: string
      },
  contexto: ContextoOperacionPermisos,
  options: PermisosOperationOptions = {}
): Promise<ResultadoAccionPermisosCoordinada | null> {
  const sesionOrigen = capturarIdentidadSesionActiva()

  try {
    const resultado =
      operacion.tipo === 'aprobar'
        ? await aprobarSolicitudPermiso(operacion.solicitudId, options)
        : await rechazarSolicitudPermiso(
            operacion.solicitudId,
            { motivo: operacion.motivo },
            options
          )

    if (!sigueMismaSesionActiva(sesionOrigen) || !contexto.sigueActivo()) {
      return null
    }

    return {
      resultado,
      errorAccion: null,
    }
  } catch (error) {
    if (error instanceof ApiError && error.kind === 'aborted') {
      return null
    }
    if (!sigueMismaSesionActiva(sesionOrigen) || !contexto.sigueActivo()) {
      return null
    }
    return {
      resultado: null,
      errorAccion: clasificarErrorResolverSolicitudPermiso(error),
    }
  }
}
