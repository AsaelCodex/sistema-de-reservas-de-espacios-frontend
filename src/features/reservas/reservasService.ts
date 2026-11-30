import { ApiError } from '../../shared/api/apiError.ts'
import { getSessionToken, httpRequest } from '../../shared/api/httpClient.ts'
import type { ApiConfig } from '../../shared/config/env.ts'
import { getSessionSnapshot } from '../auth/sessionStore.ts'
import {
  clasificarErrorCancelarReserva,
  clasificarErrorConsultaReservas,
  clasificarErrorCrearReserva,
  clasificarErrorEvaluacionClimatica,
  clasificarErrorTransicionReservaAdmin,
  normalizarHoraTimeSpan,
  validarEvaluacionClimaticaReserva,
  validarListaReservas,
  validarReservaItem,
  type AccionTransicionReservaAdmin,
  type CrearReservaRequest,
  type ErrorEvaluacionClimaticaClasificado,
  type ErrorReservasClasificado,
  type EvaluacionClimaticaReserva,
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
 * Consulta todas las reservas para gestión administrativa (RF-NEG-02, RF-NEG-06, RF-CA-05).
 * - Invoca `GET /api/reservas` con `auth: true`.
 */
export async function consultarReservasGestion(
  options: ReservasOperationOptions = {}
): Promise<readonly ReservaItem[]> {
  const raw = await httpRequest<unknown>('/api/reservas', {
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

  return { reserva: validarReservaItem(raw) }
}

/**
 * Cancela una reserva propia (o como Administrador) (RF-NEG-02, RF-NEG-04, RF-NEG-05, RF-NEG-06).
 * - Invoca `PUT /api/reservas/{id}/cancelar` con `auth: true`.
 */
export async function cancelarReserva(
  reservaId: string,
  options: ReservasOperationOptions = {}
): Promise<ResultadoOperacionReserva> {
  return transicionarReservaAdmin(reservaId, 'cancelar', options)
}

/**
 * Ejecuta una acción administrativa sobre una reserva (RF-NEG-02, RF-NEG-04, RF-NEG-05, RF-NEG-06).
 * - Invoca `PUT /api/reservas/{id}/{accion}` (`confirmar`, `rechazar`, `cancelar`, `finalizar`)
 *   con `auth: true` y sin cuerpo JSON.
 */
export async function transicionarReservaAdmin(
  reservaId: string,
  accion: AccionTransicionReservaAdmin,
  options: ReservasOperationOptions = {}
): Promise<ResultadoOperacionReserva> {
  const idLimpio = encodeURIComponent(reservaId.trim())
  const raw = await httpRequest<unknown>(
    `/api/reservas/${idLimpio}/${accion}`,
    {
      method: 'PUT',
      auth: true,
      fetchImpl: options.fetchImpl,
      config: options.config,
      signal: options.signal,
    }
  )

  return { reserva: validarReservaItem(raw) }
}

/**
 * Confirma una reserva en estado `Solicitada` como Administrador (`PUT /api/reservas/{id}/confirmar`).
 */
export async function confirmarReserva(
  reservaId: string,
  options: ReservasOperationOptions = {}
): Promise<ResultadoOperacionReserva> {
  return transicionarReservaAdmin(reservaId, 'confirmar', options)
}

/**
 * Rechaza una reserva en estado `Solicitada` como Administrador (`PUT /api/reservas/{id}/rechazar`).
 */
export async function rechazarReserva(
  reservaId: string,
  options: ReservasOperationOptions = {}
): Promise<ResultadoOperacionReserva> {
  return transicionarReservaAdmin(reservaId, 'rechazar', options)
}

/**
 * Finaliza una reserva en estado `Confirmada` como Administrador (`PUT /api/reservas/{id}/finalizar`).
 */
export async function finalizarReserva(
  reservaId: string,
  options: ReservasOperationOptions = {}
): Promise<ResultadoOperacionReserva> {
  return transicionarReservaAdmin(reservaId, 'finalizar', options)
}

/**
 * Consulta la evaluación climática de una reserva persistida (P4-03, RD-06, RD-07, RD-08).
 * - Invoca `GET /api/reservas/{id}/evaluacion-climatica` con `auth: true`.
 * - La ubicación y configuración del proveedor pertenecen al backend; no envía parámetros adicionales.
 * - Es una operación de lectura: no modifica el estado de la reserva.
 */
export async function consultarEvaluacionClimaticaReserva(
  reservaId: string,
  options: ReservasOperationOptions = {}
): Promise<EvaluacionClimaticaReserva> {
  const idLimpio = encodeURIComponent(reservaId.trim())
  const raw = await httpRequest<unknown>(
    `/api/reservas/${idLimpio}/evaluacion-climatica`,
    {
      method: 'GET',
      auth: true,
      fetchImpl: options.fetchImpl,
      config: options.config,
      signal: options.signal,
    }
  )

  const evaluacion = validarEvaluacionClimaticaReserva(raw)
  if (
    evaluacion.reservaId.toLowerCase() !== reservaId.trim().toLowerCase()
  ) {
    throw new Error(
      'La evaluación climática devuelta no corresponde a la reserva solicitada.'
    )
  }

  return evaluacion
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

/**
 * Ejecuta la consulta de reservas para gestión administrativa (`GET /api/reservas`)
 * protegida contra respuestas tardías o cambios/cierre de sesión.
 */
export async function ejecutarConsultaReservasGestion(
  contexto: ContextoOperacionReservas,
  options: ReservasOperationOptions = {}
): Promise<ResultadoConsultaReservasCoordinada | null> {
  const sesionOrigen = capturarIdentidadSesionActiva()

  try {
    const reservas = await consultarReservasGestion(options)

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

/**
 * Ejecuta una transición administrativa de reserva (`confirmar`, `rechazar`, `cancelar`, `finalizar`)
 * protegida contra respuestas tardías o cambio/cierre de sesión. No reintenta escrituras automáticamente.
 */
export async function ejecutarTransicionReservaAdmin(
  reservaId: string,
  accion: AccionTransicionReservaAdmin,
  contexto: ContextoOperacionReservas,
  options: ReservasOperationOptions = {}
): Promise<ResultadoAccionReservasCoordinada | null> {
  const sesionOrigen = capturarIdentidadSesionActiva()

  try {
    const resultado = await transicionarReservaAdmin(reservaId, accion, options)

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
      errorAccion: clasificarErrorTransicionReservaAdmin(error, accion),
    }
  }
}

export interface ResultadoEvaluacionClimaticaCoordinada {
  readonly evaluacion: EvaluacionClimaticaReserva | null
  readonly errorEvaluacion: ErrorEvaluacionClimaticaClasificado | null
}

/**
 * Ejecuta la consulta de evaluación climática de una reserva (`GET /api/reservas/{id}/evaluacion-climatica`)
 * protegida contra respuestas obsoletas al cambiar de reserva seleccionada, cerrar la vista
 * o cerrar/cambiar la sesión activa.
 */
export async function ejecutarEvaluacionClimaticaReserva(
  reservaId: string,
  contexto: ContextoOperacionReservas,
  options: ReservasOperationOptions = {}
): Promise<ResultadoEvaluacionClimaticaCoordinada | null> {
  const sesionOrigen = capturarIdentidadSesionActiva()

  try {
    const evaluacion = await consultarEvaluacionClimaticaReserva(
      reservaId,
      options
    )

    if (!sigueMismaSesionActiva(sesionOrigen) || !contexto.sigueActivo()) {
      return null
    }

    return {
      evaluacion,
      errorEvaluacion: null,
    }
  } catch (error) {
    if (error instanceof ApiError && error.kind === 'aborted') {
      return null
    }

    if (!sigueMismaSesionActiva(sesionOrigen) || !contexto.sigueActivo()) {
      return null
    }

    return {
      evaluacion: null,
      errorEvaluacion: clasificarErrorEvaluacionClimatica(error),
    }
  }
}
