import { ApiError } from '../../../shared/api/apiError.ts'

/**
 * Roles oficiales del sistema (RF-CA-04).
 * AGENTS.md §6: el valor técnico serializado para Estándar puede ser "Estandar" o "Estándar".
 */
export type RolUsuario = 'Administrador' | 'Estandar' | 'Estándar'

/**
 * Cuerpo comprobado de POST /api/sesiones (AGENTS.md §6).
 * Incluye la clave exacta `contraseña` con `ñ`. No se debe recortar ni transformar la contraseña.
 */
export interface IniciarSesionRequest {
  readonly correo: string
  readonly contraseña: string
}

/**
 * Respuesta comprobada de POST /api/sesiones (AGENTS.md §6).
 * El token es opaco; no se asume formato JWT.
 */
export interface CredencialSesionResponse {
  readonly token: string
  readonly vencimiento: string
}

/**
 * Identidad y rol devueltos por GET /api/usuarios/yo (RF-CA-07, docs/contrato-api-frontend.md §2).
 * `id`, `nombre`, `correo` y `rol` están confirmados; `id` se valida para acciones de propietario
 * y restricciones sobre el propio usuario.
 */
export interface UsuarioAutenticado {
  readonly id: string
  readonly nombre: string
  readonly correo: string
  readonly rol: RolUsuario
}

export type EstadoAutenticacion = 'anonymous' | 'loading' | 'authenticated'

export type MotivoInvalidezSesion = 'sesion_expirada' | null

export interface EstadoSesion {
  readonly status: EstadoAutenticacion
  readonly usuario: UsuarioAutenticado | null
  readonly vencimiento: string | null
  readonly motivoInvalidez: MotivoInvalidezSesion
  readonly avisoCierre: string | null
  readonly confirmacionLogin: string | null
}

export interface ResultadoCierreSesion {
  readonly revocadaEnServidor: boolean
  readonly error?: ApiError
}

export type CategoriaErrorLogin =
  | 'credenciales_invalidas'
  | 'cuenta_inactiva'
  | 'cuenta_bloqueada'
  | 'acceso_denegado'
  | 'validacion'
  | 'conexion'
  | 'servidor'

export interface ErrorLoginClasificado {
  readonly categoria: CategoriaErrorLogin
  readonly titulo: string
  readonly mensaje: string
  readonly fieldErrors: Record<string, string[]>
}

/**
 * Cuerpo comprobado de POST /api/usuarios (RF-CA-01, RF-CA-14, RF-CA-15).
 * Incluye la clave exacta `contraseña` con `ñ`. No se recorta ni transforma la contraseña.
 */
export interface RegistrarUsuarioRequest {
  readonly nombre: string
  readonly correo: string
  readonly contraseña: string
}

export interface RegistrarUsuarioResultado {
  readonly correo: string
  readonly mensaje: string
}

/**
 * Cuerpo comprobado de POST /api/activaciones/reenviar (RF-CA-17).
 */
export interface ReenviarActivacionRequest {
  readonly correo: string
}

export interface ResultadoOperacionPublica {
  readonly mensaje: string
}

export type CategoriaErrorRegistro =
  | 'correo_duplicado'
  | 'validacion'
  | 'conexion'
  | 'servidor'

export interface ErrorRegistroClasificado {
  readonly categoria: CategoriaErrorRegistro
  readonly titulo: string
  readonly mensaje: string
  readonly fieldErrors: Record<string, string[]>
}

export type CategoriaErrorActivacion =
  | 'token_invalido_o_vencido'
  | 'validacion'
  | 'conexion'
  | 'servidor'

export interface ErrorActivacionClasificado {
  readonly categoria: CategoriaErrorActivacion
  readonly titulo: string
  readonly mensaje: string
  readonly fieldErrors: Record<string, string[]>
}

/**
 * Cuerpo comprobado de POST /api/recuperacion-contrasena (RF-CA-09, RF-CA-10).
 */
export interface SolicitarRecuperacionContrasenaRequest {
  readonly correo: string
}

/**
 * Cuerpo comprobado de POST /api/recuperacion-contrasena/cambio (RF-CA-10, RF-CA-11, RF-CA-12, RF-CA-14).
 * Respeta la clave exacta `contrasenaNueva` SIN `ñ`.
 * `codigo` se trata como texto para conservar posibles ceros iniciales (`"012345"`).
 * No se recorta ni transforma `contrasenaNueva`.
 */
export interface RestablecerContrasenaRequest {
  readonly correo: string
  readonly codigo: string
  readonly contrasenaNueva: string
}

export type CategoriaErrorSolicitudRecuperacion =
  | 'validacion'
  | 'conexion'
  | 'servidor'

export interface ErrorSolicitudRecuperacionClasificado {
  readonly categoria: CategoriaErrorSolicitudRecuperacion
  readonly titulo: string
  readonly mensaje: string
  readonly fieldErrors: Record<string, string[]>
}

export type CategoriaErrorRestablecimientoContrasena =
  | 'codigo_invalido'
  | 'codigo_vencido'
  | 'codigo_reutilizado'
  | 'codigo_agotado'
  | 'validacion'
  | 'conexion'
  | 'servidor'

export interface ErrorRestablecimientoContrasenaClasificado {
  readonly categoria: CategoriaErrorRestablecimientoContrasena
  readonly titulo: string
  readonly mensaje: string
  readonly fieldErrors: Record<string, string[]>
}

/**
 * Cuerpo comprobado de PUT /api/usuarios/yo/contrasena (RF-CA-22, RF-CA-14, RF-CA-12).
 * Respeta ambas claves CON `ñ`: `{ contraseñaActual, contraseñaNueva }`.
 * No se recorta ni transforma ninguna contraseña, y no se envía campo de confirmación.
 */
export interface CambiarContrasenaPropiaRequest {
  readonly contraseñaActual: string
  readonly contraseñaNueva: string
}

export type CategoriaErrorCambioContrasenaPropia =
  | 'contrasena_actual_incorrecta'
  | 'validacion'
  | 'sesion_expirada'
  | 'conexion'
  | 'servidor'

export interface ErrorCambioContrasenaPropiaClasificado {
  readonly categoria: CategoriaErrorCambioContrasenaPropia
  readonly titulo: string
  readonly mensaje: string
  readonly fieldErrors: Record<string, string[]>
}

export type CategoriaErrorConsultaIdentidad =
  | 'sesion_expirada'
  | 'conexion'
  | 'servidor'

export interface ErrorConsultaIdentidadClasificado {
  readonly categoria: CategoriaErrorConsultaIdentidad
  readonly titulo: string
  readonly mensaje: string
}

const ISO_8601_WITH_TZ_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|[+-](\d{2}):(\d{2}))$/

export function esFechaIso8601ConZona(valor: string): boolean {
  const match = ISO_8601_WITH_TZ_REGEX.exec(valor)
  if (!match) {
    return false
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = Number(match[4])
  const minute = Number(match[5])
  const second = Number(match[6])
  const tzOffsetHour = match[8] !== undefined ? Number(match[8]) : 0
  const tzOffsetMinute = match[9] !== undefined ? Number(match[9]) : 0

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    hour > 23 ||
    minute > 59 ||
    second > 59 ||
    tzOffsetHour > 23 ||
    tzOffsetMinute > 59
  ) {
    return false
  }

  const dateCheck = new Date(Date.UTC(year, month - 1, day))
  if (
    dateCheck.getUTCFullYear() !== year ||
    dateCheck.getUTCMonth() !== month - 1 ||
    dateCheck.getUTCDate() !== day
  ) {
    return false
  }

  return !Number.isNaN(Date.parse(valor))
}

export function esRolUsuario(valor: unknown): valor is RolUsuario {
  return valor === 'Administrador' || valor === 'Estandar' || valor === 'Estándar'
}

export function esAdministrador(usuario: UsuarioAutenticado | null | undefined): boolean {
  return usuario?.rol === 'Administrador'
}

export function validarCredencialSesion(data: unknown): CredencialSesionResponse {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('La respuesta de sesión no tiene un formato válido.')
  }
  const record = data as Record<string, unknown>
  const token = typeof record.token === 'string' ? record.token.trim() : ''
  const vencimiento = typeof record.vencimiento === 'string' ? record.vencimiento.trim() : ''

  if (!token || !vencimiento) {
    throw new Error('La respuesta de sesión no incluye token y vencimiento válidos.')
  }

  if (!esFechaIso8601ConZona(vencimiento)) {
    throw new Error(
      'El campo vencimiento debe ser una fecha ISO-8601 válida con zona horaria explícita.'
    )
  }

  return { token, vencimiento }
}

export function esIdentificadorUsuarioValido(valor: unknown): valor is string {
  if (typeof valor !== 'string') {
    return false
  }
  const trimmed = valor.trim()
  if (!trimmed) {
    return false
  }
  // Rechaza Guid.Empty ("00000000-0000-0000-0000-000000000000") según docs/contrato-negocio.md
  return !/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(trimmed)
}

export function validarUsuarioAutenticado(data: unknown): UsuarioAutenticado {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('La respuesta de identidad del usuario no es un objeto válido.')
  }
  const record = data as Record<string, unknown>
  if (!esIdentificadorUsuarioValido(record.id)) {
    throw new Error('La respuesta de /api/usuarios/yo no contiene un identificador de usuario válido.')
  }
  const id = record.id.trim()
  const nombre = typeof record.nombre === 'string' ? record.nombre.trim() : ''
  if (!nombre) {
    throw new Error('La respuesta de /api/usuarios/yo no contiene un nombre válido.')
  }
  const correo = typeof record.correo === 'string' ? record.correo.trim() : ''
  if (!correo) {
    throw new Error('La respuesta de /api/usuarios/yo no contiene un correo válido.')
  }
  if (!esRolUsuario(record.rol)) {
    throw new Error('La respuesta de /api/usuarios/yo no contiene un rol válido.')
  }

  return {
    id,
    nombre,
    correo,
    rol: record.rol,
  }
}

export function clasificarErrorLogin(error: unknown): ErrorLoginClasificado {
  if (error instanceof ApiError) {
    if (error.kind === 'invalid_credentials') {
      return {
        categoria: 'credenciales_invalidas',
        titulo: 'Credenciales incorrectas',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
      }
    }

    if (error.kind === 'forbidden') {
      const normalized = error.message.toLowerCase()
      if (
        normalized.includes('bloquead') ||
        normalized.includes('intentos') ||
        normalized.includes('15 minutos')
      ) {
        return {
          categoria: 'cuenta_bloqueada',
          titulo: 'Cuenta bloqueada temporalmente',
          mensaje: error.message,
          fieldErrors: error.fieldErrors,
        }
      }

      if (
        normalized.includes('inactiv') ||
        normalized.includes('no está activa') ||
        normalized.includes('no esta activa') ||
        normalized.includes('activ')
      ) {
        return {
          categoria: 'cuenta_inactiva',
          titulo: 'Cuenta pendiente de activación',
          mensaje: error.message,
          fieldErrors: error.fieldErrors,
        }
      }

      return {
        categoria: 'acceso_denegado',
        titulo: 'Acceso denegado',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
      }
    }

    if (error.kind === 'validation') {
      return {
        categoria: 'validacion',
        titulo: 'Datos de acceso inválidos',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
      }
    }

    if (error.kind === 'network' || error.kind === 'service_unavailable') {
      return {
        categoria: 'conexion',
        titulo: 'Error de conexión',
        mensaje: error.message,
        fieldErrors: {},
      }
    }

    return {
      categoria: 'servidor',
      titulo: 'No se pudo iniciar sesión',
      mensaje: error.message,
      fieldErrors: {},
    }
  }

  return {
    categoria: 'servidor',
    titulo: 'No se pudo iniciar sesión',
    mensaje: 'La respuesta del servidor no permitió completar el inicio de sesión.',
    fieldErrors: {},
  }
}

export function extraerMensajeRespuestaPublica(
  data: unknown,
  fallback: string
): string {
  if (typeof data === 'string' && data.trim() !== '') {
    return data.trim()
  }
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const record = data as Record<string, unknown>
    const candidate =
      typeof record.mensaje === 'string'
        ? record.mensaje.trim()
        : typeof record.message === 'string'
          ? record.message.trim()
          : ''
    if (candidate !== '') {
      return candidate
    }
  }
  return fallback
}

export function extraerTokenActivacionDeQuery(search: string): string | null {
  if (!search) {
    return null
  }
  const params = new URLSearchParams(search)
  const raw = params.get('token')
  if (raw === null) {
    return null
  }
  const trimmed = raw.trim()
  return trimmed !== '' ? trimmed : null
}

export function clasificarErrorRegistro(error: unknown): ErrorRegistroClasificado {
  if (error instanceof ApiError) {
    if (error.kind === 'conflict') {
      return {
        categoria: 'correo_duplicado',
        titulo: 'Correo ya registrado',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
      }
    }

    if (error.kind === 'validation') {
      return {
        categoria: 'validacion',
        titulo: 'Datos de registro inválidos',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
      }
    }

    if (error.kind === 'network' || error.kind === 'service_unavailable') {
      return {
        categoria: 'conexion',
        titulo: 'Error de conexión',
        mensaje: error.message,
        fieldErrors: {},
      }
    }

    return {
      categoria: 'servidor',
      titulo: 'No se pudo completar el registro',
      mensaje: error.message,
      fieldErrors: {},
    }
  }

  return {
    categoria: 'servidor',
    titulo: 'No se pudo completar el registro',
    mensaje: 'Ocurrió un error al procesar el registro de la cuenta.',
    fieldErrors: {},
  }
}

export function clasificarErrorActivacion(error: unknown): ErrorActivacionClasificado {
  if (error instanceof ApiError) {
    if (
      error.kind === 'validation' ||
      error.kind === 'not_found' ||
      error.kind === 'conflict' ||
      error.kind === 'forbidden' ||
      error.kind === 'invalid_credentials'
    ) {
      return {
        categoria: 'token_invalido_o_vencido',
        titulo: 'No se pudo activar la cuenta',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
      }
    }

    if (error.kind === 'network' || error.kind === 'service_unavailable') {
      return {
        categoria: 'conexion',
        titulo: 'Error de conexión',
        mensaje: error.message,
        fieldErrors: {},
      }
    }

    return {
      categoria: 'servidor',
      titulo: 'No se pudo activar la cuenta',
      mensaje: error.message,
      fieldErrors: {},
    }
  }

  return {
    categoria: 'servidor',
    titulo: 'No se pudo activar la cuenta',
    mensaje: 'Ocurrió un error al procesar la solicitud de activación.',
    fieldErrors: {},
  }
}

export function clasificarErrorReenvioActivacion(
  error: unknown
): ErrorActivacionClasificado {
  if (error instanceof ApiError) {
    if (error.kind === 'validation') {
      return {
        categoria: 'validacion',
        titulo: 'Correo inválido',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
      }
    }

    if (error.kind === 'network' || error.kind === 'service_unavailable') {
      return {
        categoria: 'conexion',
        titulo: 'Error de conexión',
        mensaje: error.message,
        fieldErrors: {},
      }
    }

    return {
      categoria: 'servidor',
      titulo: 'No se pudo solicitar el reenvío',
      mensaje: error.message,
      fieldErrors: {},
    }
  }

  return {
    categoria: 'servidor',
    titulo: 'No se pudo solicitar el reenvío',
    mensaje: 'Ocurrió un error al procesar el reenvío del enlace de activación.',
    fieldErrors: {},
  }
}

export function clasificarErrorSolicitudRecuperacion(
  error: unknown
): ErrorSolicitudRecuperacionClasificado {
  if (error instanceof ApiError) {
    if (error.kind === 'validation') {
      return {
        categoria: 'validacion',
        titulo: 'Correo inválido',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
      }
    }

    if (error.kind === 'network' || error.kind === 'service_unavailable') {
      return {
        categoria: 'conexion',
        titulo: 'Error de conexión',
        mensaje: error.message,
        fieldErrors: {},
      }
    }

    return {
      categoria: 'servidor',
      titulo: 'No se pudo solicitar la recuperación',
      mensaje: error.message,
      fieldErrors: {},
    }
  }

  return {
    categoria: 'servidor',
    titulo: 'No se pudo solicitar la recuperación',
    mensaje: 'Ocurrió un error al procesar la solicitud de recuperación de contraseña.',
    fieldErrors: {},
  }
}

export function clasificarErrorRestablecimientoContrasena(
  error: unknown
): ErrorRestablecimientoContrasenaClasificado {
  if (error instanceof ApiError) {
    if (error.kind === 'network' || error.kind === 'service_unavailable') {
      return {
        categoria: 'conexion',
        titulo: 'Error de conexión',
        mensaje: error.message,
        fieldErrors: {},
      }
    }

    if (
      error.kind === 'validation' ||
      error.kind === 'not_found' ||
      error.kind === 'conflict' ||
      error.kind === 'forbidden' ||
      error.kind === 'invalid_credentials'
    ) {
      const normalized = error.message.toLowerCase()

      if (normalized.includes('vencid') || normalized.includes('expir')) {
        return {
          categoria: 'codigo_vencido',
          titulo: 'Código de recuperación vencido',
          mensaje: error.message,
          fieldErrors: error.fieldErrors,
        }
      }

      if (normalized.includes('ya fue usado') || normalized.includes('reutiliz')) {
        return {
          categoria: 'codigo_reutilizado',
          titulo: 'Código de recuperación ya utilizado',
          mensaje: error.message,
          fieldErrors: error.fieldErrors,
        }
      }

      if (
        normalized.includes('límite de intentos') ||
        normalized.includes('limite de intentos') ||
        normalized.includes('intentos')
      ) {
        return {
          categoria: 'codigo_agotado',
          titulo: 'Código de recuperación bloqueado por intentos',
          mensaje: error.message,
          fieldErrors: error.fieldErrors,
        }
      }

      if (
        (normalized.includes('código') || normalized.includes('codigo')) &&
        (normalized.includes('no es válido') ||
          normalized.includes('no es valido') ||
          normalized.includes('inválido') ||
          normalized.includes('invalido'))
      ) {
        return {
          categoria: 'codigo_invalido',
          titulo: 'Código de recuperación inválido',
          mensaje: error.message,
          fieldErrors: error.fieldErrors,
        }
      }

      return {
        categoria: 'validacion',
        titulo: 'Datos de restablecimiento inválidos',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
      }
    }

    return {
      categoria: 'servidor',
      titulo: 'No se pudo restablecer la contraseña',
      mensaje: error.message,
      fieldErrors: {},
    }
  }

  return {
    categoria: 'servidor',
    titulo: 'No se pudo restablecer la contraseña',
    mensaje: 'Ocurrió un error al procesar el restablecimiento de contraseña.',
    fieldErrors: {},
  }
}

export function clasificarErrorCambioContrasenaPropia(
  error: unknown
): ErrorCambioContrasenaPropiaClasificado {
  if (error instanceof ApiError) {
    if (error.kind === 'unauthorized') {
      return {
        categoria: 'sesion_expirada',
        titulo: 'Sesión expirada',
        mensaje: error.message,
        fieldErrors: {},
      }
    }

    if (error.kind === 'network' || error.kind === 'service_unavailable') {
      return {
        categoria: 'conexion',
        titulo: 'Error de conexión',
        mensaje: error.message,
        fieldErrors: {},
      }
    }

    if (
      error.kind === 'validation' ||
      error.kind === 'invalid_credentials' ||
      error.kind === 'forbidden' ||
      error.kind === 'conflict'
    ) {
      const normalized = error.message.toLowerCase()
      const fieldErrorKeys = Object.keys(error.fieldErrors).map((k) => k.toLowerCase())
      const hasCurrentPasswordFieldError = fieldErrorKeys.some(
        (k) =>
          k === 'contraseñaactual' ||
          k === 'contrasenaactual' ||
          k === 'currentpassword'
      )

      if (
        (normalized.includes('actual') &&
          (normalized.includes('incorrect') ||
            normalized.includes('no es correct') ||
            normalized.includes('no coincide') ||
            normalized.includes('inválid') ||
            normalized.includes('invalid') ||
            normalized.includes('no es válida') ||
            normalized.includes('no es valida'))) ||
        (hasCurrentPasswordFieldError &&
          (normalized.includes('incorrect') || normalized.includes('no es correct')))
      ) {
        return {
          categoria: 'contrasena_actual_incorrecta',
          titulo: 'Contraseña actual incorrecta',
          mensaje: error.message,
          fieldErrors: error.fieldErrors,
        }
      }

      return {
        categoria: 'validacion',
        titulo: 'No se pudo cambiar la contraseña',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
      }
    }

    return {
      categoria: 'servidor',
      titulo: 'No se pudo cambiar la contraseña',
      mensaje: error.message,
      fieldErrors: {},
    }
  }

  return {
    categoria: 'servidor',
    titulo: 'No se pudo cambiar la contraseña',
    mensaje: 'Ocurrió un error al procesar el cambio de contraseña.',
    fieldErrors: {},
  }
}

export function clasificarErrorConsultaIdentidad(
  error: unknown
): ErrorConsultaIdentidadClasificado {
  if (error instanceof ApiError) {
    if (error.kind === 'unauthorized') {
      return {
        categoria: 'sesion_expirada',
        titulo: 'Sesión expirada',
        mensaje: error.message,
      }
    }

    if (error.kind === 'network' || error.kind === 'service_unavailable') {
      return {
        categoria: 'conexion',
        titulo: 'Error de conexión',
        mensaje: error.message,
      }
    }

    return {
      categoria: 'servidor',
      titulo: 'No se pudo actualizar la identidad',
      mensaje: error.message,
    }
  }

  return {
    categoria: 'servidor',
    titulo: 'No se pudo actualizar la identidad',
    mensaje: 'La respuesta del servidor no permitió actualizar los datos del perfil.',
  }
}
