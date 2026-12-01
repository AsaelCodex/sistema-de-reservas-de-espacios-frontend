import { ApiError } from '../../../shared/api/apiError.ts'
import {
  esFechaIso8601ConZona,
  esIdentificadorUsuarioValido,
  extraerMensajeRespuestaPublica,
} from '../../auth/types/auth.ts'

/**
 * Catálogo vigente de permisos del Core (D-GP-01, RF-GP-01, RF-GP-05).
 * No se inventan otros permisos fuera del contrato actual.
 */
export type PermisoCodigo = 'CrearReserva'

export const PERMISO_CREAR_RESERVA: PermisoCodigo = 'CrearReserva'

/**
 * Etiqueta legible para presentación en interfaz.
 * Conserva el código técnico (`CrearReserva`) intacto en el contrato HTTP.
 */
export function formatearNombrePermisoVisible(permiso: PermisoCodigo): string {
  if (permiso === PERMISO_CREAR_RESERVA) {
    return 'Crear reservas'
  }
  return permiso
}

/**
 * Estados reales de una solicitud de permiso (D-GP-06, RF-GP-01 a RF-GP-06).
 * `Aprobada` es un estado transitorio atravesado dentro de la operación de aprobación;
 * el servidor persiste el estado final `Aplicada`. Se admite `Aprobada` en validación
 * por completitud con la tabla oficial de estados de la máquina del Core.
 */
export type EstadoSolicitudPermiso =
  | 'Pendiente'
  | 'Aprobada'
  | 'Aplicada'
  | 'Rechazada'

/**
 * Proyección real de lectura devuelta por:
 * - GET /api/solicitudes-permisos/mias
 * - GET /api/solicitudes-permisos/pendientes
 *
 * Limitación registrada del contrato: las listas NO incluyen `motivoRechazo`,
 * `aprobadorId` ni `resueltaEn`. No se inventan ni se rellenan como vacíos definitivos.
 */
export interface SolicitudPermisoItem {
  readonly id: string
  readonly solicitanteId: string
  readonly permiso: PermisoCodigo
  readonly estado: EstadoSolicitudPermiso
  readonly creadaEn: string
}

/**
 * Cuerpo comprobado de POST /api/solicitudes-permisos (RF-GP-01).
 */
export interface CrearSolicitudPermisoRequest {
  readonly permiso: PermisoCodigo
}

/**
 * Cuerpo comprobado de PUT /api/solicitudes-permisos/{id}/rechazar (RF-GP-04).
 */
export interface RechazarSolicitudPermisoRequest {
  readonly motivo: string
}

export interface ResultadoOperacionPermiso {
  readonly mensaje: string
  readonly solicitud: SolicitudPermisoItem | null
}

export type CategoriaErrorPermisos =
  | 'permiso_ya_otorgado'
  | 'solicitud_pendiente_duplicada'
  | 'conflicto_estado'
  | 'auto_resolucion_prohibida'
  | 'acceso_denegado'
  | 'solicitud_no_encontrada'
  | 'validacion'
  | 'sesion_expirada'
  | 'conexion'
  | 'servidor'

export interface ErrorPermisosClasificado {
  readonly categoria: CategoriaErrorPermisos
  readonly titulo: string
  readonly mensaje: string
  readonly fieldErrors: Record<string, string[]>
  readonly requiereActualizarListado: boolean
}

const ISO_8601_WITHOUT_TZ_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?$/

/**
 * Normaliza un instante UTC ISO-8601 devuelto por ASP.NET Core / EF Core (`DateTime` UTC
 * serializado con o sin sufijo `Z`) a formato ISO-8601 con zona explícita (`Z` u offset).
 */
export function normalizarInstanteUtcIso8601(valor: string): string | null {
  const trimmed = valor.trim()
  if (!trimmed) {
    return null
  }
  if (esFechaIso8601ConZona(trimmed)) {
    return trimmed
  }
  if (ISO_8601_WITHOUT_TZ_REGEX.test(trimmed)) {
    const withZ = `${trimmed}Z`
    if (esFechaIso8601ConZona(withZ)) {
      return withZ
    }
  }
  return null
}

export function esPermisoCodigo(valor: unknown): valor is PermisoCodigo {
  return valor === 'CrearReserva'
}

export function esEstadoSolicitudPermiso(
  valor: unknown
): valor is EstadoSolicitudPermiso {
  return (
    valor === 'Pendiente' ||
    valor === 'Aprobada' ||
    valor === 'Aplicada' ||
    valor === 'Rechazada'
  )
}

export function validarSolicitudPermisoItem(data: unknown): SolicitudPermisoItem {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('El elemento de solicitud de permiso no es un objeto válido.')
  }

  const record = data as Record<string, unknown>

  if (!esIdentificadorUsuarioValido(record.id)) {
    throw new Error('La solicitud de permiso no contiene un identificador id válido.')
  }

  if (!esIdentificadorUsuarioValido(record.solicitanteId)) {
    throw new Error(
      'La solicitud de permiso no contiene un identificador solicitanteId válido.'
    )
  }

  const permisoRaw =
    typeof record.permiso === 'string' ? record.permiso.trim() : record.permiso
  if (!esPermisoCodigo(permisoRaw)) {
    throw new Error('La solicitud de permiso contiene un código de permiso desconocido.')
  }

  const estadoRaw =
    typeof record.estado === 'string' ? record.estado.trim() : record.estado
  if (!esEstadoSolicitudPermiso(estadoRaw)) {
    throw new Error('La solicitud de permiso contiene un estado desconocido.')
  }

  const creadaEnRaw = typeof record.creadaEn === 'string' ? record.creadaEn : ''
  const creadaEn = normalizarInstanteUtcIso8601(creadaEnRaw)
  if (!creadaEn) {
    throw new Error(
      'La solicitud de permiso no contiene una fecha creadaEn ISO-8601 válida.'
    )
  }

  return {
    id: record.id.trim(),
    solicitanteId: record.solicitanteId.trim(),
    permiso: permisoRaw,
    estado: estadoRaw,
    creadaEn,
  }
}

export function validarListaSolicitudesPermiso(
  data: unknown
): readonly SolicitudPermisoItem[] {
  if (!Array.isArray(data)) {
    throw new Error('La respuesta del listado de solicitudes de permiso no es un arreglo.')
  }

  return data.map((item) => validarSolicitudPermisoItem(item))
}

/**
 * Extrae el mensaje y, si la respuesta incluye la solicitud creada o actualizada
 * (directamente o bajo la propiedad `solicitud`), la valida sin exigirla cuando el
 * endpoint devuelve solo `{ mensaje }` o un cuerpo vacío.
 */
export function extraerResultadoOperacionPermiso(
  data: unknown,
  fallbackMensaje: string
): ResultadoOperacionPermiso {
  let solicitud: SolicitudPermisoItem | null = null

  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const record = data as Record<string, unknown>
    if (record.solicitud && typeof record.solicitud === 'object') {
      try {
        solicitud = validarSolicitudPermisoItem(record.solicitud)
      } catch {
        solicitud = null
      }
    } else if ('id' in record && 'permiso' in record && 'estado' in record) {
      try {
        solicitud = validarSolicitudPermisoItem(record)
      } catch {
        solicitud = null
      }
    }
  }

  const mensaje = extraerMensajeRespuestaPublica(data, fallbackMensaje)

  return {
    mensaje,
    solicitud,
  }
}

/**
 * Determina si una solicitud pertenece al usuario actualmente autenticado (RF-GP-07).
 * Compara identificadores normalizados en minúsculas para cubrir serializaciones GUID.
 */
export function esSolicitudPropia(
  solicitud: Pick<SolicitudPermisoItem, 'solicitanteId'>,
  usuarioIdActual: string | null | undefined
): boolean {
  if (!usuarioIdActual) {
    return false
  }
  const actualNormalizado = usuarioIdActual.trim().toLowerCase()
  const solicitanteNormalizado = solicitud.solicitanteId.trim().toLowerCase()
  return actualNormalizado !== '' && actualNormalizado === solicitanteNormalizado
}

/**
 * Formatea un instante UTC ISO-8601 en la zona horaria America/Santo_Domingo (AGENTS.md §10).
 */
export function formatearInstanteSantoDomingo(isoUtc: string): string {
  const normalizado = normalizarInstanteUtcIso8601(isoUtc) ?? isoUtc
  const timestamp = Date.parse(normalizado)
  if (Number.isNaN(timestamp)) {
    return isoUtc
  }

  return new Intl.DateTimeFormat('es-DO', {
    timeZone: 'America/Santo_Domingo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(new Date(timestamp))
}

export function clasificarErrorConsultaSolicitudes(
  error: unknown
): ErrorPermisosClasificado {
  if (error instanceof ApiError) {
    if (error.kind === 'unauthorized') {
      return {
        categoria: 'sesion_expirada',
        titulo: 'Sesión expirada',
        mensaje: error.message,
        fieldErrors: {},
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'forbidden') {
      return {
        categoria: 'acceso_denegado',
        titulo: 'Acceso denegado',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'network' || error.kind === 'service_unavailable') {
      return {
        categoria: 'conexion',
        titulo: 'Error de conexión',
        mensaje: error.message,
        fieldErrors: {},
        requiereActualizarListado: false,
      }
    }

    return {
      categoria: 'servidor',
      titulo: 'No se pudieron cargar las solicitudes',
      mensaje: error.message,
      fieldErrors: {},
      requiereActualizarListado: false,
    }
  }

  return {
    categoria: 'servidor',
    titulo: 'No se pudieron cargar las solicitudes',
    mensaje: 'La respuesta del servidor no tiene el formato esperado para el listado.',
    fieldErrors: {},
    requiereActualizarListado: false,
  }
}

export function clasificarErrorCrearSolicitudPermiso(
  error: unknown
): ErrorPermisosClasificado {
  if (error instanceof ApiError) {
    if (error.kind === 'unauthorized') {
      return {
        categoria: 'sesion_expirada',
        titulo: 'Sesión expirada',
        mensaje: error.message,
        fieldErrors: {},
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'forbidden') {
      return {
        categoria: 'acceso_denegado',
        titulo: 'Operación no permitida',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'conflict') {
      const normalized = error.message.toLowerCase()
      if (
        normalized.includes('otorgad') ||
        normalized.includes('concedid') ||
        normalized.includes('ya tiene') ||
        normalized.includes('ya posee') ||
        normalized.includes('ya cuenta')
      ) {
        return {
          categoria: 'permiso_ya_otorgado',
          titulo: 'Permiso ya otorgado',
          mensaje: error.message,
          fieldErrors: error.fieldErrors,
          requiereActualizarListado: true,
        }
      }

      return {
        categoria: 'solicitud_pendiente_duplicada',
        titulo: 'Solicitud pendiente existente',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        requiereActualizarListado: true,
      }
    }

    if (error.kind === 'validation') {
      const normalized = error.message.toLowerCase()
      if (
        normalized.includes('otorgad') ||
        normalized.includes('concedid') ||
        normalized.includes('ya tiene') ||
        normalized.includes('ya posee') ||
        normalized.includes('ya cuenta')
      ) {
        return {
          categoria: 'permiso_ya_otorgado',
          titulo: 'Permiso ya otorgado',
          mensaje: error.message,
          fieldErrors: error.fieldErrors,
          requiereActualizarListado: true,
        }
      }

      if (normalized.includes('pendiente')) {
        return {
          categoria: 'solicitud_pendiente_duplicada',
          titulo: 'Solicitud pendiente existente',
          mensaje: error.message,
          fieldErrors: error.fieldErrors,
          requiereActualizarListado: true,
        }
      }

      return {
        categoria: 'validacion',
        titulo: 'No se pudo registrar la solicitud',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'network' || error.kind === 'service_unavailable') {
      return {
        categoria: 'conexion',
        titulo: 'Error de conexión',
        mensaje: error.message,
        fieldErrors: {},
        requiereActualizarListado: false,
      }
    }

    return {
      categoria: 'servidor',
      titulo: 'No se pudo crear la solicitud de permiso',
      mensaje: error.message,
      fieldErrors: {},
      requiereActualizarListado: false,
    }
  }

  return {
    categoria: 'servidor',
    titulo: 'No se pudo crear la solicitud de permiso',
    mensaje: 'Ocurrió un error inesperado al procesar la solicitud de permiso.',
    fieldErrors: {},
    requiereActualizarListado: false,
  }
}

export function clasificarErrorResolverSolicitudPermiso(
  error: unknown
): ErrorPermisosClasificado {
  if (error instanceof ApiError) {
    if (error.kind === 'unauthorized') {
      return {
        categoria: 'sesion_expirada',
        titulo: 'Sesión expirada',
        mensaje: error.message,
        fieldErrors: {},
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'forbidden') {
      const normalized = error.message.toLowerCase()
      if (
        normalized.includes('propia') ||
        normalized.includes('mismo') ||
        normalized.includes('solicitante')
      ) {
        return {
          categoria: 'auto_resolucion_prohibida',
          titulo: 'No puedes resolver tu propia solicitud',
          mensaje: error.message,
          fieldErrors: error.fieldErrors,
          requiereActualizarListado: false,
        }
      }

      return {
        categoria: 'acceso_denegado',
        titulo: 'Operación no autorizada',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'not_found') {
      return {
        categoria: 'solicitud_no_encontrada',
        titulo: 'Solicitud no encontrada',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        requiereActualizarListado: true,
      }
    }

    if (error.kind === 'conflict') {
      return {
        categoria: 'conflicto_estado',
        titulo: 'La solicitud ya fue resuelta o cambió de estado',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        requiereActualizarListado: true,
      }
    }

    if (error.kind === 'validation') {
      return {
        categoria: 'validacion',
        titulo: 'Datos de resolución inválidos',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'network' || error.kind === 'service_unavailable') {
      return {
        categoria: 'conexion',
        titulo: 'Error de conexión',
        mensaje: error.message,
        fieldErrors: {},
        requiereActualizarListado: false,
      }
    }

    return {
      categoria: 'servidor',
      titulo: 'No se pudo resolver la solicitud',
      mensaje: error.message,
      fieldErrors: {},
      requiereActualizarListado: false,
    }
  }

  return {
    categoria: 'servidor',
    titulo: 'No se pudo resolver la solicitud',
    mensaje: 'Ocurrió un error inesperado al procesar la resolución.',
    fieldErrors: {},
    requiereActualizarListado: false,
  }
}
