import { ApiError } from '../../shared/api/apiError.ts'
import {
  clearSessionTokenIfMatches,
  getSessionToken,
  httpRequest,
  onSessionInvalidated,
  setSessionToken,
} from '../../shared/api/httpClient.ts'
import type { ApiConfig } from '../../shared/config/env.ts'
import {
  clasificarErrorActivacion,
  clasificarErrorCambioContrasenaPropia,
  clasificarErrorRestablecimientoContrasena,
  clasificarErrorSolicitudRecuperacion,
  extraerMensajeRespuestaPublica,
  validarCredencialSesion,
  validarUsuarioAutenticado,
  type CambiarContrasenaPropiaRequest,
  type ErrorActivacionClasificado,
  type ErrorCambioContrasenaPropiaClasificado,
  type ErrorRestablecimientoContrasenaClasificado,
  type ErrorSolicitudRecuperacionClasificado,
  type EstadoSesion,
  type IniciarSesionRequest,
  type ReenviarActivacionRequest,
  type RegistrarUsuarioRequest,
  type RegistrarUsuarioResultado,
  type RestablecerContrasenaRequest,
  type ResultadoCierreSesion,
  type ResultadoOperacionPublica,
  type SolicitarRecuperacionContrasenaRequest,
  type UsuarioAutenticado,
} from './types/auth.ts'

export interface SessionOperationOptions {
  readonly fetchImpl?: typeof fetch
  readonly config?: ApiConfig
  readonly signal?: AbortSignal
}

const INITIAL_STATE: EstadoSesion = {
  status: 'anonymous',
  usuario: null,
  vencimiento: null,
  motivoInvalidez: null,
  avisoCierre: null,
  confirmacionLogin: null,
}

let currentState: EstadoSesion = INITIAL_STATE
let sessionEpoch = 0
const listeners = new Set<() => void>()

function updateState(next: EstadoSesion): void {
  currentState = next
  for (const listener of listeners) {
    listener()
  }
}

onSessionInvalidated(() => {
  sessionEpoch += 1
  updateState({
    status: 'anonymous',
    usuario: null,
    vencimiento: null,
    motivoInvalidez: 'sesion_expirada',
    avisoCierre: null,
    confirmacionLogin: null,
  })
})

export function getSessionSnapshot(): EstadoSesion {
  return currentState
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function limpiarSesionEnMemoria(): void {
  sessionEpoch += 1
  setSessionToken(null)
  updateState(INITIAL_STATE)
}

/**
 * Envía `POST /api/sesiones` como petición pública con las claves exactas
 * `{ correo, contraseña }` (sin recortar ni transformar la contraseña) y,
 * al recibir la credencial, la pasa a `establecerSesion`.
 *
 * Política de concurrencia ante intentos de login simultáneos o reemplazados:
 * - Un `POST /api/sesiones` público no invalida una sesión ya autenticada si falla
 *   con 401/403/red, pero sí reemplaza cualquier intento previo cuya identidad
 *   (`GET /api/usuarios/yo`) aún estaba pendiente (`loading`), descartando esa
 *   credencial incompleta para que nunca quede `loading` ni un token huérfano.
 */
export async function iniciarSesion(
  credenciales: IniciarSesionRequest,
  options: SessionOperationOptions = {}
): Promise<UsuarioAutenticado> {
  sessionEpoch += 1
  const loginEpoch = sessionEpoch

  if (currentState.status === 'loading') {
    setSessionToken(null)
    updateState(INITIAL_STATE)
  }

  const credencialRaw = await httpRequest<unknown>('/api/sesiones', {
    method: 'POST',
    auth: false,
    body: {
      correo: credenciales.correo.trim(),
      contraseña: credenciales.contraseña,
    },
    fetchImpl: options.fetchImpl,
    config: options.config,
    signal: options.signal,
  })

  if (sessionEpoch !== loginEpoch) {
    throw new ApiError({
      kind: 'aborted',
      status: null,
      message: 'El intento de inicio de sesión fue reemplazado por una operación más reciente.',
    })
  }

  return establecerSesion(credencialRaw, options)
}

/**
 * Activa una sesión exclusivamente en memoria a partir de `{ token, vencimiento }`
 * devueltos por `POST /api/sesiones` y consulta `/api/usuarios/yo` para obtener
 * la identidad y el rol reales desde el servidor.
 */
export async function establecerSesion(
  credencialRaw: unknown,
  options: SessionOperationOptions = {}
): Promise<UsuarioAutenticado> {
  const { token, vencimiento } = validarCredencialSesion(credencialRaw)

  sessionEpoch += 1
  const activeEpoch = sessionEpoch

  setSessionToken(token)
  updateState({
    status: 'loading',
    usuario: null,
    vencimiento,
    motivoInvalidez: null,
    avisoCierre: null,
    confirmacionLogin: null,
  })

  try {
    const rawUser = await httpRequest<unknown>('/api/usuarios/yo', {
      method: 'GET',
      auth: true,
      fetchImpl: options.fetchImpl,
      config: options.config,
      signal: options.signal,
    })

    const usuario = validarUsuarioAutenticado(rawUser)

    if (sessionEpoch !== activeEpoch || getSessionToken() !== token) {
      if (getSessionToken() === token) {
        setSessionToken(null)
        updateState(INITIAL_STATE)
      }
      throw new ApiError({
        kind: 'aborted',
        status: null,
        message: 'La verificación de identidad fue reemplazada por una operación más reciente.',
      })
    }

    updateState({
      status: 'authenticated',
      usuario,
      vencimiento,
      motivoInvalidez: null,
      avisoCierre: null,
      confirmacionLogin: null,
    })

    return usuario
  } catch (error) {
    if (getSessionToken() === token) {
      clearSessionTokenIfMatches(token)
      updateState(INITIAL_STATE)
    }
    throw error
  }
}

export async function consultarUsuarioActual(
  options: SessionOperationOptions = {}
): Promise<UsuarioAutenticado> {
  const activeToken = getSessionToken()
  const activeEpoch = sessionEpoch
  const rawUser = await httpRequest<unknown>('/api/usuarios/yo', {
    method: 'GET',
    auth: true,
    fetchImpl: options.fetchImpl,
    config: options.config,
    signal: options.signal,
  })

  const usuario = validarUsuarioAutenticado(rawUser)

  if (
    options.signal?.aborted ||
    !activeToken ||
    sessionEpoch !== activeEpoch ||
    getSessionToken() !== activeToken
  ) {
    throw new ApiError({
      kind: 'aborted',
      status: null,
      message: 'La consulta de identidad fue reemplazada por una operación de sesión más reciente.',
    })
  }

  updateState({
    status: 'authenticated',
    usuario,
    vencimiento: currentState.vencimiento,
    motivoInvalidez: null,
    avisoCierre: null,
    confirmacionLogin: null,
  })

  return usuario
}

/**
 * Limpia siempre el estado sensible en memoria e invoca `DELETE /api/sesiones`.
 * El resultado y el aviso de fallo quedan asociados a la sesión que se cerró:
 * si ya comenzó una sesión nueva mientras el DELETE seguía en curso, no altera
 * el estado, el token ni la ruta de la sesión nueva.
 */
export async function cerrarSesion(
  options: SessionOperationOptions = {}
): Promise<ResultadoCierreSesion> {
  const tokenToRevoke = getSessionToken()
  limpiarSesionEnMemoria()
  const closedSessionEpoch = sessionEpoch

  if (!tokenToRevoke) {
    return { revocadaEnServidor: false }
  }

  try {
    await httpRequest<unknown>('/api/sesiones', {
      method: 'DELETE',
      auth: false,
      headers: {
        Authorization: `Bearer ${tokenToRevoke}`,
      },
      fetchImpl: options.fetchImpl,
      config: options.config,
      signal: options.signal,
    })
    return { revocadaEnServidor: true }
  } catch (error) {
    const apiError =
      error instanceof ApiError
        ? error
        : new ApiError({
            kind: 'http',
            status: null,
            message: 'No se pudo confirmar el cierre de sesión en el servidor.',
          })

    if (sessionEpoch === closedSessionEpoch && getSessionToken() === null) {
      updateState({
        ...INITIAL_STATE,
        avisoCierre: `La sesión se cerró en este navegador, pero no se pudo revocar en el servidor: ${apiError.message}`,
      })
    }

    return {
      revocadaEnServidor: false,
      error: apiError,
    }
  }
}

/**
 * Registra un nuevo usuario en estado inactivo (RF-CA-01, RF-CA-14, RF-CA-15).
 * - Invoca `POST /api/usuarios` con `auth: false` y claves `{ nombre, correo, contraseña }`.
 * - No recorta ni transforma la contraseña.
 * - No inicia sesión automáticamente ni altera el estado de sesión en memoria.
 */
export async function registrarUsuario(
  datos: RegistrarUsuarioRequest,
  options: SessionOperationOptions = {}
): Promise<RegistrarUsuarioResultado> {
  const correoNormalizado = datos.correo.trim()
  const respuestaRaw = await httpRequest<unknown>('/api/usuarios', {
    method: 'POST',
    auth: false,
    body: {
      nombre: datos.nombre.trim(),
      correo: correoNormalizado,
      contraseña: datos.contraseña,
    },
    fetchImpl: options.fetchImpl,
    config: options.config,
    signal: options.signal,
  })

  const mensaje = extraerMensajeRespuestaPublica(
    respuestaRaw,
    'Cuenta registrada. Revisa tu correo electrónico para activar tu cuenta antes de iniciar sesión.'
  )

  return {
    correo: correoNormalizado,
    mensaje,
  }
}

/**
 * Canjea un token de activación de un solo uso mediante confirmación explícita (RF-CA-16).
 * - Invoca `GET /api/activaciones?token=...` con `auth: false` usando el proxy `/api`.
 * - No almacena ni registra el token de activación ni abre sesión automáticamente.
 */
export async function activarCuentaConToken(
  token: string,
  options: SessionOperationOptions = {}
): Promise<ResultadoOperacionPublica> {
  const tokenLimpio = token.trim()
  const query = new URLSearchParams({ token: tokenLimpio }).toString()
  const respuestaRaw = await httpRequest<unknown>(`/api/activaciones?${query}`, {
    method: 'GET',
    auth: false,
    fetchImpl: options.fetchImpl,
    config: options.config,
    signal: options.signal,
  })

  return {
    mensaje: extraerMensajeRespuestaPublica(
      respuestaRaw,
      'Tu cuenta ha sido activada correctamente. Ya puedes iniciar sesión.'
    ),
  }
}

export interface EstadoResultadoCanjeToken {
  readonly tokenCanjeado: string
  readonly mensajeExito: string | null
  readonly errorCanje: ErrorActivacionClasificado | null
}

/**
 * Ejecuta el canje explícito de un token de activación con protección frente a
 * respuestas tardías (cambio de pantalla o cambio a otro token mientras la
 * petición seguía en vuelo):
 * - Si al terminar la petición el usuario ya no permanece en `/activar` o el token
 *   activo en pantalla cambió a otro distinto, ignora la respuesta tardía: no
 *   navega, no limpia la URL actual ni pisa el estado de la vista nueva.
 * - Si el contexto sigue vigente para ese mismo token, devuelve el resultado y
 *   retira `?token` de la URL con `replace: true` cuando el canje tuvo éxito o
 *   cuando el servidor rechazó el token por inválido/vencido/usado.
 */
export async function ejecutarCanjeTokenActivacion(
  tokenSolicitado: string,
  contexto: {
    readonly sigueActivoParaToken: (token: string) => boolean
    readonly retirarTokenDeUrl: () => void
  },
  options: SessionOperationOptions = {}
): Promise<EstadoResultadoCanjeToken | null> {
  try {
    const resultado = await activarCuentaConToken(tokenSolicitado, options)
    if (!contexto.sigueActivoParaToken(tokenSolicitado)) {
      return null
    }
    contexto.retirarTokenDeUrl()
    return {
      tokenCanjeado: tokenSolicitado,
      mensajeExito: resultado.mensaje,
      errorCanje: null,
    }
  } catch (error) {
    if (!contexto.sigueActivoParaToken(tokenSolicitado)) {
      return null
    }
    const clasificado = clasificarErrorActivacion(error)
    if (clasificado.categoria === 'token_invalido_o_vencido') {
      contexto.retirarTokenDeUrl()
    }
    return {
      tokenCanjeado: tokenSolicitado,
      mensajeExito: null,
      errorCanje: clasificado,
    }
  }
}

/**
 * Solicita el reenvío del enlace de activación (RF-CA-17).
 * - Invoca `POST /api/activaciones/reenviar` con `auth: false` y `{ correo }`.
 * - Mantiene respuesta pública neutral exista o no el correo e invalida el enlace anterior.
 */
export async function reenviarEnlaceActivacion(
  datos: ReenviarActivacionRequest,
  options: SessionOperationOptions = {}
): Promise<ResultadoOperacionPublica> {
  const respuestaRaw = await httpRequest<unknown>('/api/activaciones/reenviar', {
    method: 'POST',
    auth: false,
    body: {
      correo: datos.correo.trim(),
    },
    fetchImpl: options.fetchImpl,
    config: options.config,
    signal: options.signal,
  })

  return {
    mensaje: extraerMensajeRespuestaPublica(
      respuestaRaw,
      'Si el correo corresponde a una cuenta pendiente de activación, se enviará un nuevo enlace.'
    ),
  }
}

/**
 * Solicita un código de recuperación de contraseña (RF-CA-09, RF-CA-10).
 * - Invoca `POST /api/recuperacion-contrasena` con `auth: false` y `{ correo }`.
 * - Mantiene respuesta pública neutral exista o no la cuenta registrada.
 */
export async function solicitarRecuperacionContrasena(
  datos: SolicitarRecuperacionContrasenaRequest,
  options: SessionOperationOptions = {}
): Promise<ResultadoOperacionPublica> {
  const respuestaRaw = await httpRequest<unknown>('/api/recuperacion-contrasena', {
    method: 'POST',
    auth: false,
    body: {
      correo: datos.correo.trim(),
    },
    fetchImpl: options.fetchImpl,
    config: options.config,
    signal: options.signal,
  })

  return {
    mensaje: extraerMensajeRespuestaPublica(
      respuestaRaw,
      'Si el correo está registrado, recibirás un mensaje para recuperar tu contraseña.'
    ),
  }
}

/**
 * Canjea un código de recuperación y establece una nueva contraseña (RF-CA-10, RF-CA-11, RF-CA-12, RF-CA-14).
 * - Invoca `POST /api/recuperacion-contrasena/cambio` con `auth: false` y las claves exactas
 *   `{ correo, codigo, contrasenaNueva }` (clave `contrasenaNueva` SIN `ñ`).
 * - Trata `codigo` como texto (`String(datos.codigo).trim()`), conservando ceros iniciales (`"012345"`).
 * - No recorta ni transforma `contrasenaNueva`.
 * - No inicia sesión automáticamente.
 */
export async function restablecerContrasenaConCodigo(
  datos: RestablecerContrasenaRequest,
  options: SessionOperationOptions = {}
): Promise<ResultadoOperacionPublica> {
  const respuestaRaw = await httpRequest<unknown>('/api/recuperacion-contrasena/cambio', {
    method: 'POST',
    auth: false,
    body: {
      correo: datos.correo.trim(),
      codigo: String(datos.codigo).trim(),
      contrasenaNueva: datos.contrasenaNueva,
    },
    fetchImpl: options.fetchImpl,
    config: options.config,
    signal: options.signal,
  })

  return {
    mensaje: extraerMensajeRespuestaPublica(
      respuestaRaw,
      'La contraseña fue actualizada.'
    ),
  }
}

export interface EstadoResultadoSolicitudRecuperacion {
  readonly mensajeExito: string | null
  readonly errorSolicitud: ErrorSolicitudRecuperacionClasificado | null
}

/**
 * Ejecuta la solicitud de recuperación de contraseña con protección ante respuestas tardías:
 * si el usuario abandona `/recuperar-contrasena` o la operación deja de estar vigente antes
 * de que el servidor responda, devuelve `null` para no alterar ni navegar desde otra pantalla.
 */
export async function ejecutarSolicitudRecuperacionContrasena(
  datos: SolicitarRecuperacionContrasenaRequest,
  contexto: {
    readonly sigueActivo: () => boolean
  },
  options: SessionOperationOptions = {}
): Promise<EstadoResultadoSolicitudRecuperacion | null> {
  try {
    const resultado = await solicitarRecuperacionContrasena(datos, options)
    if (!contexto.sigueActivo()) {
      return null
    }
    return {
      mensajeExito: resultado.mensaje,
      errorSolicitud: null,
    }
  } catch (error) {
    if (!contexto.sigueActivo()) {
      return null
    }
    return {
      mensajeExito: null,
      errorSolicitud: clasificarErrorSolicitudRecuperacion(error),
    }
  }
}

export interface EstadoResultadoRestablecimientoContrasena {
  readonly mensajeExito: string | null
  readonly errorRestablecimiento: ErrorRestablecimientoContrasenaClasificado | null
}

/**
 * Ejecuta el canje del código de recuperación con protección ante respuestas tardías:
 * si el usuario abandona `/restablecer-contrasena` o la operación deja de estar vigente antes
 * de que el servidor responda, devuelve `null` para no modificar el estado ni navegar en otra vista.
 */
export async function ejecutarRestablecimientoContrasena(
  datos: RestablecerContrasenaRequest,
  contexto: {
    readonly sigueActivo: () => boolean
  },
  options: SessionOperationOptions = {}
): Promise<EstadoResultadoRestablecimientoContrasena | null> {
  try {
    const resultado = await restablecerContrasenaConCodigo(datos, options)
    if (!contexto.sigueActivo()) {
      return null
    }
    return {
      mensajeExito: resultado.mensaje,
      errorRestablecimiento: null,
    }
  } catch (error) {
    if (!contexto.sigueActivo()) {
      return null
    }
    return {
      mensajeExito: null,
      errorRestablecimiento: clasificarErrorRestablecimientoContrasena(error),
    }
  }
}

/**
 * Cambia la contraseña propia del usuario autenticado (RF-CA-22, RF-CA-14, RF-CA-12).
 * - Invoca `PUT /api/usuarios/yo/contrasena` con `auth: true` y el cuerpo exacto
 *   `{ contraseñaActual, contraseñaNueva }` (ambas claves CON `ñ`).
 * - No recorta ni transforma las contraseñas, y no envía campo de confirmación.
 * - Ante éxito, el backend invalida las sesiones del usuario: se limpia únicamente la
 *   sesión local correspondiente a la petición (incluso si el usuario abandonó `/perfil`
 *   hacia otra vista autenticada mientras respondía el servidor) y se registra una
 *   confirmación comprensible para `/login`.
 * - No invoca `DELETE /api/sesiones` (la sesión ya fue invalidada por el cambio) ni
 *   inicia sesión automáticamente.
 * - Si mientras respondía el cambio la sesión ya fue cerrada o reemplazada por una
 *   sesión nueva, la respuesta tardía nunca borra, sobrescribe ni redirige la sesión nueva.
 */
export async function cambiarContrasenaPropia(
  datos: CambiarContrasenaPropiaRequest,
  options: SessionOperationOptions = {}
): Promise<ResultadoOperacionPublica> {
  const activeToken = getSessionToken()
  const activeEpoch = sessionEpoch

  const respuestaRaw = await httpRequest<unknown>('/api/usuarios/yo/contrasena', {
    method: 'PUT',
    auth: true,
    body: {
      contraseñaActual: datos.contraseñaActual,
      contraseñaNueva: datos.contraseñaNueva,
    },
    fetchImpl: options.fetchImpl,
    config: options.config,
    signal: options.signal,
  })

  const mensaje = extraerMensajeRespuestaPublica(
    respuestaRaw,
    'Tu contraseña se actualizó correctamente. Inicia sesión con tu nueva contraseña.'
  )

  if (
    activeToken !== null &&
    sessionEpoch === activeEpoch &&
    getSessionToken() === activeToken
  ) {
    sessionEpoch += 1
    setSessionToken(null)
    updateState({
      ...INITIAL_STATE,
      confirmacionLogin: mensaje,
    })
  }

  return { mensaje }
}

export interface EstadoResultadoCambioContrasenaPropia {
  readonly mensajeExito: string | null
  readonly errorCambio: ErrorCambioContrasenaPropiaClasificado | null
}

/**
 * Ejecuta el cambio de contraseña propia con protección frente a respuestas tardías:
 * - Si el servidor responde con éxito mientras sigue activa la misma sesión que originó
 *   la petición, `cambiarContrasenaPropia` invalida la sesión local correspondiente
 *   aunque la vista `/perfil` ya se haya desmontado.
 * - Si al terminar la petición la sesión ya cambió o la vista `/perfil` dejó de estar
 *   activa, devuelve `null` para no alterar la vista actual ni una sesión nueva.
 */
export async function ejecutarCambioContrasenaPropia(
  datos: CambiarContrasenaPropiaRequest,
  contexto: {
    readonly sigueActivo: () => boolean
  },
  options: SessionOperationOptions = {}
): Promise<EstadoResultadoCambioContrasenaPropia | null> {
  const originToken = getSessionToken()
  const originEpoch = sessionEpoch

  try {
    const resultado = await cambiarContrasenaPropia(datos, options)
    if (!contexto.sigueActivo()) {
      return null
    }
    return {
      mensajeExito: resultado.mensaje,
      errorCambio: null,
    }
  } catch (error) {
    const sigueMismaSesion =
      originToken !== null &&
      sessionEpoch === originEpoch &&
      getSessionToken() === originToken

    if (!sigueMismaSesion || !contexto.sigueActivo()) {
      return null
    }

    return {
      mensajeExito: null,
      errorCambio: clasificarErrorCambioContrasenaPropia(error),
    }
  }
}
