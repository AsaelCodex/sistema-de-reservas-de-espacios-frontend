import { ApiError } from '../../shared/api/apiError.ts'
import { getSessionToken, httpRequest } from '../../shared/api/httpClient.ts'
import type { ApiConfig } from '../../shared/config/env.ts'
import { getSessionSnapshot } from '../auth/sessionStore.ts'
import {
  clasificarErrorCancelarReserva,
  clasificarErrorConsultaReservas,
  clasificarErrorCrearReserva,
  extraerResultadoOperacionReserva,
  normalizarHoraTimeSpan,
  validarListaReservas,
  type CrearReservaRequest,
  type ErrorReservasClasificado,
  type ReservaItem,
  type ResultadoOperacionReserva,
} from './types/reservas.ts'

export interface ReservasOperationOptions {
  readonly fetchImpl?: typeof fetch
  readonly config?: ApiConfig
  readonly signal?: AbortSignal
}

export interface ContextoOperacionReservas {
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
  if (
    origen.usuarioId &&
    actualUsuarioId &&
    origen.usuarioId !== actualUsuarioId
  ) {
    return false
  }
  return true
}

/**
 * Consulta las reservas propias del usuario autenticado (RF-NEG-02, RF-NEG-06).
 * - Invoca `GET /api/reservas/mias` con `auth: true`.
 */
export async function consultarReservasPropias(
  options: ReservasOperationOptions = {}
): Promise<readonly ReservaItem[]> {
  const raw = await httpRequest<unknown>('/api/reservas/mias', {
    method: 'GET',
    auth: true,
    fetchImpl: options.fetchImpl,
    config: options.config,
    signal: options.signal,
  })

  return validarListaReservas(raw)
}

/**
 * Crea una reserva para el usuario autenticado (RF-NEG-02, RF-NEG-06, RD-07).
 * - Invoca `POST /api/reservas` con `auth: true` y `{ espacio, fecha, horaInicio, horaFin }`.
 * - Nunca envía `usuarioId`, `rol`, `estado` ni `creadaEn`.
 */
export async function crearReserva(
  datos: CrearReservaRequest,
  options: ReservasOperationOptions = {}
): Promise<ResultadoOperacionReserva> {
  const horaInicio =
    normalizarHoraTimeSpan(datos.horaInicio) ?? datos.horaInicio.trim()
  const horaFin = normalizarHoraTimeSpan(datos.horaFin) ?? datos.horaFin.trim()

  const payload: CrearReservaRequest = {
    espacio: datos.espacio.trim(),
    fecha: datos.fecha.trim(),
    horaInicio,
    horaFin,
  }

  const raw = await httpRequest<unknown>('/api/reservas', {
    method: 'POST',
    auth: true,
    body: payload,
    fetchImpl: options.fetchImpl,
    config: options.config,
    signal: options.signal,
  })

  return extraerResultadoOperacionReserva(
    raw,
    'La reserva fue creada con estado Solicitada.'
  )
}

/**
 * Cancela una reserva propia (o como Administrador) (RF-NEG-02, RF-NEG-04, RF-NEG-05, RF-NEG-06).
 * - Invoca `PUT /api/reservas/{id}/cancelar` con `auth: true`.
 */
export async function cancelarReserva(
  reservaId: string,
  options: ReservasOperationOptions = {}
): Promise<ResultadoOperacionReserva> {
  const idLimpio = encodeURIComponent(reservaId.trim())
  const raw = await httpRequest<unknown>(
    `/api/reservas/${idLimpio}/cancelar`,
    {
      method: 'PUT',
      auth: true,
      fetchImpl: options.fetchImpl,
      config: options.config,
      signal: options.signal,
    }
  )

  return extraerResultadoOperacionReserva(
    raw,
    'La reserva fue cancelada correctamente.'
  )
}

export interface ResultadoConsultaReservasCoordinada {
  readonly reservas: readonly ReservaItem[] | null
  readonly errorConsulta: ErrorReservasClasificado | null
}

/**
 * Ejecuta la consulta de reservas propias protegida contra:
 * - respuestas tardías de consultas anteriores (`contexto.sigueActivo() === false`), y
 * - cambios de sesión o cierre de sesión mientras la petición estaba en vuelo.
 */
export async function ejecutarConsultaReservasPropias(
  contexto: ContextoOperacionReservas,
  options: ReservasOperationOptions = {}
): Promise<ResultadoConsultaReservasCoordinada | null> {
  const sesionOrigen = capturarIdentidadSesionActiva()

  try {
    const reservas = await consultarReservasPropias(options)

    if (!sigueMismaSesionActiva(sesionOrigen) || !contexto.sigueActivo()) {
      return null
    }

    return {
      reservas,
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
      reservas: null,
      errorConsulta: clasificarErrorConsultaReservas(error),
    }
  }
}

export interface ResultadoAccionReservasCoordinada {
  readonly resultado: ResultadoOperacionReserva | null
  readonly errorAccion: ErrorReservasClasificado | null
}

/**
 * Ejecuta la creación de una reserva protegida contra respuestas tardías
 * o cambio/cierre de sesión. No reintenta escrituras automáticamente.
 */
export async function ejecutarCrearReserva(
  datos: CrearReservaRequest,
  contexto: ContextoOperacionReservas,
  options: ReservasOperationOptions = {}
): Promise<ResultadoAccionReservasCoordinada | null> {
  const sesionOrigen = capturarIdentidadSesionActiva()

  try {
    const resultado = await crearReserva(datos, options)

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
      errorAccion: clasificarErrorCrearReserva(error),
    }
  }
}

/**
 * Ejecuta la cancelación de una reserva propia protegida contra respuestas tardías
 * o cambio/cierre de sesión. No reintenta escrituras automáticamente.
 */
export async function ejecutarCancelarReserva(
  reservaId: string,
  contexto: ContextoOperacionReservas,
  options: ReservasOperationOptions = {}
): Promise<ResultadoAccionReservasCoordinada | null> {
  const sesionOrigen = capturarIdentidadSesionActiva()

  try {
    const resultado = await cancelarReserva(reservaId, options)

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
      errorAccion: clasificarErrorCancelarReserva(error),
    }
  }
}
