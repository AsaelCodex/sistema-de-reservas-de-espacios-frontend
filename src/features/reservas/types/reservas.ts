import { ApiError } from '../../../shared/api/apiError.ts'
import {
  esIdentificadorUsuarioValido,
  extraerMensajeRespuestaPublica,
} from '../../auth/types/auth.ts'
import { normalizarInstanteUtcIso8601 } from '../../permisos/types/permisos.ts'

/**
 * Estados oficiales de la máquina de estados del negocio (RF-NEG-03, RF-NEG-05,
 * docs/maquina-de-estados.md). Es independiente de la máquina de Gestión de permisos (RF-NEG-09).
 */
export type EstadoReserva =
  | 'Solicitada'
  | 'Confirmada'
  | 'Rechazada'
  | 'Cancelada'
  | 'Finalizada'

/**
 * Estados desde los cuales el propietario (o un Administrador) puede cancelar
 * una reserva (docs/maquina-de-estados.md).
 */
export const ESTADOS_RESERVA_CANCELABLES: readonly EstadoReserva[] = [
  'Solicitada',
  'Confirmada',
]

/**
 * Estados terminales de la máquina de reservas (RF-NEG-05).
 * No tienen ninguna transición de salida.
 */
export const ESTADOS_RESERVA_TERMINALES: readonly EstadoReserva[] = [
  'Rechazada',
  'Cancelada',
  'Finalizada',
]

/**
 * Límite máximo de longitud del nombre del espacio verificado en el backend
 * (`EspacioReserva.LongitudMaxima = 200`).
 */
export const LONGITUD_MAXIMA_ESPACIO_RESERVA = 200

/**
 * Proyección real de lectura y operación devuelta por:
 * - GET /api/reservas/mias
 * - GET /api/reservas
 * - POST /api/reservas
 * - PUT /api/reservas/{id}/cancelar | confirmar | rechazar | finalizar
 */
export interface ReservaItem {
  readonly id: string
  readonly usuarioId: string
  readonly espacio: string
  readonly fecha: string
  readonly horaInicio: string
  readonly horaFin: string
  readonly estado: EstadoReserva
  readonly creadaEn: string
}

/**
 * Cuerpo comprobado de POST /api/reservas (RF-NEG-02, RF-NEG-06, RD-07).
 * Solo incluye datos del recurso solicitado; nunca envía `usuarioId`, `rol`,
 * `estado` ni `creadaEn`.
 */
export interface CrearReservaRequest {
  readonly espacio: string
  readonly fecha: string
  readonly horaInicio: string
  readonly horaFin: string
}

export interface ResultadoOperacionReserva {
  readonly mensaje: string
  readonly reserva: ReservaItem | null
}

export type CategoriaErrorReservas =
  | 'permiso_requerido'
  | 'conflicto_horario'
  | 'conflicto_estado'
  | 'indisponibilidad_temporal'
  | 'acceso_denegado'
  | 'reserva_no_encontrada'
  | 'validacion'
  | 'sesion_expirada'
  | 'conexion'
  | 'servidor'

export interface ErrorReservasClasificado {
  readonly categoria: CategoriaErrorReservas
  readonly titulo: string
  readonly mensaje: string
  readonly fieldErrors: Record<string, string[]>
  readonly ofrecerSolicitarPermiso: boolean
  readonly requiereActualizarListado: boolean
}

const FECHA_CALENDARIO_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/
const HORA_TIMESPAN_REGEX = /^(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d{1,7})?$/

export function esEstadoReserva(valor: unknown): valor is EstadoReserva {
  return (
    valor === 'Solicitada' ||
    valor === 'Confirmada' ||
    valor === 'Rechazada' ||
    valor === 'Cancelada' ||
    valor === 'Finalizada'
  )
}

export function esEstadoReservaTerminal(estado: EstadoReserva): boolean {
  return (
    estado === 'Rechazada' || estado === 'Cancelada' || estado === 'Finalizada'
  )
}

export function puedeCancelarReservaPropia(estado: EstadoReserva): boolean {
  return estado === 'Solicitada' || estado === 'Confirmada'
}

/**
 * Valida que una cadena sea una fecha de calendario exacta `YYYY-MM-DD` real
 * sin hora ni zona horaria, evitando conversiones a instante UTC que desplacen el día.
 */
export function esFechaCalendarioValida(valor: string): boolean {
  const trimmed = valor.trim()
  const match = FECHA_CALENDARIO_REGEX.exec(trimmed)
  if (!match) {
    return false
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])

  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false
  }

  const check = new Date(Date.UTC(year, month - 1, day))
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  )
}

/**
 * Convierte una hora en formato `HH:mm` o `HH:mm:ss` (compatible con `TimeSpan`)
 * a segundos desde las `00:00:00`, validando que cumpla `00:00:00 <= hora < 24:00:00`.
 */
export function parsearSegundosHoraReserva(valor: string): number | null {
  const trimmed = valor.trim()
  const match = HORA_TIMESPAN_REGEX.exec(trimmed)
  if (!match) {
    return null
  }

  const hours = Number(match[1])
  const minutes = Number(match[2])
  const seconds = match[3] !== undefined ? Number(match[3]) : 0

  if (
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59 ||
    seconds < 0 ||
    seconds > 59
  ) {
    return null
  }

  return hours * 3600 + minutes * 60 + seconds
}

/**
 * Normaliza una hora de formulario (`HH:mm` o `HH:mm:ss`) al formato compatible con
 * `System.TimeSpan` de .NET (`HH:mm:ss`, por ejemplo `"09:00:00"`).
 */
export function normalizarHoraTimeSpan(valor: string): string | null {
  const trimmed = valor.trim()
  const match = HORA_TIMESPAN_REGEX.exec(trimmed)
  if (!match) {
    return null
  }

  const segundosTotales = parsearSegundosHoraReserva(trimmed)
  if (segundosTotales === null) {
    return null
  }

  const hh = match[1]
  const mm = match[2]
  const ss = match[3] ?? '00'
  return `${hh}:${mm}:${ss}`
}

/**
 * Formatea una hora de reserva (`HH:mm:ss` o `HH:mm`) para presentación de calendario
 * sin aplicar desplazamientos de zona horaria (muestra `HH:mm`, o `HH:mm:ss` si los segundos no son `00`).
 */
export function formatearHoraCalendario(hora: string): string {
  const normalizada = normalizarHoraTimeSpan(hora)
  if (!normalizada) {
    return hora
  }
  return normalizada.endsWith(':00') ? normalizada.slice(0, 5) : normalizada
}

/**
 * Formatea una fecha de calendario `YYYY-MM-DD` directamente por componentes
 * (`DD/MM/YYYY`) sin construir un `Date` local desde un string ISO sin zona
 * (lo cual en motores JS se interpreta como medianoche UTC y restaría un día en UTC-4).
 */
export function formatearFechaCalendario(fecha: string): string {
  const trimmed = fecha.trim()
  const match = FECHA_CALENDARIO_REGEX.exec(trimmed)
  if (!match || !esFechaCalendarioValida(trimmed)) {
    return fecha
  }
  return `${match[3]}/${match[2]}/${match[1]}`
}

export interface ValidacionFormularioCrearReserva {
  readonly valido: boolean
  readonly payload: CrearReservaRequest | null
  readonly erroresCampos: {
    readonly espacio?: string
    readonly fecha?: string
    readonly horaInicio?: string
    readonly horaFin?: string
  }
}

/**
 * Valida localmente los campos del formulario de creación de reserva conforme
 * a los límites y formatos reales del backend (`EspacioReserva`, `CrearReservaService`):
 * - `espacio`: texto obligatorio, hasta 200 caracteres tras recortar bordes.
 * - `fecha`: fecha de calendario `YYYY-MM-DD` válida (sin prohibir fechas pasadas).
 * - `horaInicio` y `horaFin`: compatibles con `TimeSpan` (`00:00:00 <= horaInicio < horaFin < 24:00:00`).
 */
export function validarFormularioCrearReserva(entrada: {
  readonly espacio: string
  readonly fecha: string
  readonly horaInicio: string
  readonly horaFin: string
}): ValidacionFormularioCrearReserva {
  const erroresCampos: {
    espacio?: string
    fecha?: string
    horaInicio?: string
    horaFin?: string
  } = {}

  const espacioLimpio = entrada.espacio.trim()
  if (!espacioLimpio) {
    erroresCampos.espacio = 'El espacio es obligatorio.'
  } else if (espacioLimpio.length > LONGITUD_MAXIMA_ESPACIO_RESERVA) {
    erroresCampos.espacio = `El espacio no puede superar ${LONGITUD_MAXIMA_ESPACIO_RESERVA} caracteres.`
  }

  const fechaLimpia = entrada.fecha.trim()
  if (!fechaLimpia) {
    erroresCampos.fecha = 'La fecha de la reserva es obligatoria.'
  } else if (!esFechaCalendarioValida(fechaLimpia)) {
    erroresCampos.fecha =
      'Ingresa una fecha de calendario válida en formato AAAA-MM-DD.'
  }

  const horaInicioRaw = entrada.horaInicio.trim()
  const horaFinRaw = entrada.horaFin.trim()

  const horaInicioTimeSpan = horaInicioRaw
    ? normalizarHoraTimeSpan(horaInicioRaw)
    : null
  const horaFinTimeSpan = horaFinRaw ? normalizarHoraTimeSpan(horaFinRaw) : null

  const segundosInicio = horaInicioRaw
    ? parsearSegundosHoraReserva(horaInicioRaw)
    : null
  const segundosFin = horaFinRaw ? parsearSegundosHoraReserva(horaFinRaw) : null

  if (!horaInicioRaw) {
    erroresCampos.horaInicio = 'La hora de inicio es obligatoria.'
  } else if (horaInicioTimeSpan === null || segundosInicio === null) {
    erroresCampos.horaInicio =
      'Ingresa una hora de inicio válida entre 00:00 y 23:59.'
  }

  if (!horaFinRaw) {
    erroresCampos.horaFin = 'La hora de fin es obligatoria.'
  } else if (horaFinTimeSpan === null || segundosFin === null) {
    erroresCampos.horaFin =
      'Ingresa una hora de fin válida entre 00:00 y 23:59.'
  }

  if (
    segundosInicio !== null &&
    segundosFin !== null &&
    segundosInicio >= segundosFin
  ) {
    erroresCampos.horaFin =
      'La hora de inicio debe ser menor que la hora de fin en el mismo día (00:00 <= HoraInicio < HoraFin < 24:00).'
  }

  if (Object.keys(erroresCampos).length > 0) {
    return {
      valido: false,
      payload: null,
      erroresCampos,
    }
  }

  return {
    valido: true,
    payload: {
      espacio: espacioLimpio,
      fecha: fechaLimpia,
      horaInicio: horaInicioTimeSpan!,
      horaFin: horaFinTimeSpan!,
    },
    erroresCampos: {},
  }
}

export function validarReservaItem(data: unknown): ReservaItem {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('El elemento de reserva no es un objeto válido.')
  }

  const record = data as Record<string, unknown>

  if (!esIdentificadorUsuarioValido(record.id)) {
    throw new Error('La reserva no contiene un identificador id válido.')
  }

  if (!esIdentificadorUsuarioValido(record.usuarioId)) {
    throw new Error('La reserva no contiene un identificador usuarioId válido.')
  }

  const espacio =
    typeof record.espacio === 'string' ? record.espacio.trim() : ''
  if (!espacio) {
    throw new Error('La reserva no contiene un nombre de espacio válido.')
  }

  const fecha = typeof record.fecha === 'string' ? record.fecha.trim() : ''
  if (!esFechaCalendarioValida(fecha)) {
    throw new Error(
      'La reserva no contiene una fecha de calendario YYYY-MM-DD válida.'
    )
  }

  const horaInicioRaw =
    typeof record.horaInicio === 'string' ? record.horaInicio.trim() : ''
  const horaFinRaw =
    typeof record.horaFin === 'string' ? record.horaFin.trim() : ''

  const horaInicio = normalizarHoraTimeSpan(horaInicioRaw)
  const horaFin = normalizarHoraTimeSpan(horaFinRaw)
  const segInicio = parsearSegundosHoraReserva(horaInicioRaw)
  const segFin = parsearSegundosHoraReserva(horaFinRaw)

  if (
    !horaInicio ||
    !horaFin ||
    segInicio === null ||
    segFin === null ||
    segInicio >= segFin
  ) {
    throw new Error('La reserva no contiene un horario válido.')
  }

  const estadoRaw =
    typeof record.estado === 'string' ? record.estado.trim() : record.estado
  if (!esEstadoReserva(estadoRaw)) {
    throw new Error('La reserva contiene un estado desconocido.')
  }

  const creadaEnRaw = typeof record.creadaEn === 'string' ? record.creadaEn : ''
  const creadaEn = normalizarInstanteUtcIso8601(creadaEnRaw)
  if (!creadaEn) {
    throw new Error('La reserva no contiene una fecha creadaEn ISO-8601 válida.')
  }

  return {
    id: record.id.trim(),
    usuarioId: record.usuarioId.trim(),
    espacio,
    fecha,
    horaInicio,
    horaFin,
    estado: estadoRaw,
    creadaEn,
  }
}

export function validarListaReservas(data: unknown): readonly ReservaItem[] {
  if (!Array.isArray(data)) {
    throw new Error('La respuesta del listado de reservas no es un arreglo.')
  }

  return data.map((item) => validarReservaItem(item))
}

export function extraerResultadoOperacionReserva(
  data: unknown,
  fallbackMensaje: string
): ResultadoOperacionReserva {
  let reserva: ReservaItem | null = null

  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const record = data as Record<string, unknown>
    if (record.reserva && typeof record.reserva === 'object') {
      try {
        reserva = validarReservaItem(record.reserva)
      } catch {
        reserva = null
      }
    } else if (
      'id' in record &&
      'espacio' in record &&
      'fecha' in record &&
      'estado' in record
    ) {
      try {
        reserva = validarReservaItem(record)
      } catch {
        reserva = null
      }
    }
  }

  const mensaje = extraerMensajeRespuestaPublica(data, fallbackMensaje)

  return {
    mensaje,
    reserva,
  }
}

export function clasificarErrorConsultaReservas(
  error: unknown
): ErrorReservasClasificado {
  if (error instanceof ApiError) {
    if (error.kind === 'unauthorized') {
      return {
        categoria: 'sesion_expirada',
        titulo: 'Sesión expirada',
        mensaje: error.message,
        fieldErrors: {},
        ofrecerSolicitarPermiso: false,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'forbidden') {
      return {
        categoria: 'acceso_denegado',
        titulo: 'Acceso denegado',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        ofrecerSolicitarPermiso: false,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'service_unavailable') {
      return {
        categoria: 'indisponibilidad_temporal',
        titulo: 'Servicio temporalmente ocupado',
        mensaje: error.message,
        fieldErrors: {},
        ofrecerSolicitarPermiso: false,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'network') {
      return {
        categoria: 'conexion',
        titulo: 'Error de conexión',
        mensaje: error.message,
        fieldErrors: {},
        ofrecerSolicitarPermiso: false,
        requiereActualizarListado: false,
      }
    }

    return {
      categoria: 'servidor',
      titulo: 'No se pudieron cargar tus reservas',
      mensaje: error.message,
      fieldErrors: {},
      ofrecerSolicitarPermiso: false,
      requiereActualizarListado: false,
    }
  }

  return {
    categoria: 'servidor',
    titulo: 'No se pudieron cargar tus reservas',
    mensaje:
      'La respuesta del servidor no tiene el formato esperado para el listado de reservas.',
    fieldErrors: {},
    ofrecerSolicitarPermiso: false,
    requiereActualizarListado: false,
  }
}

export function clasificarErrorCrearReserva(
  error: unknown
): ErrorReservasClasificado {
  if (error instanceof ApiError) {
    if (error.kind === 'unauthorized') {
      return {
        categoria: 'sesion_expirada',
        titulo: 'Sesión expirada',
        mensaje: error.message,
        fieldErrors: {},
        ofrecerSolicitarPermiso: false,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'forbidden') {
      return {
        categoria: 'permiso_requerido',
        titulo: 'Permiso CrearReserva requerido',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        ofrecerSolicitarPermiso: true,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'conflict') {
      return {
        categoria: 'conflicto_horario',
        titulo: 'Conflicto de horario en el espacio',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        ofrecerSolicitarPermiso: false,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'service_unavailable') {
      return {
        categoria: 'indisponibilidad_temporal',
        titulo: 'Disponibilidad en verificación concurrente',
        mensaje: error.message,
        fieldErrors: {},
        ofrecerSolicitarPermiso: false,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'not_found') {
      return {
        categoria: 'reserva_no_encontrada',
        titulo: 'Recurso no encontrado',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        ofrecerSolicitarPermiso: false,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'validation') {
      return {
        categoria: 'validacion',
        titulo: 'Datos de reserva inválidos',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        ofrecerSolicitarPermiso: false,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'network') {
      return {
        categoria: 'conexion',
        titulo: 'Error de conexión',
        mensaje: error.message,
        fieldErrors: {},
        ofrecerSolicitarPermiso: false,
        requiereActualizarListado: false,
      }
    }

    return {
      categoria: 'servidor',
      titulo: 'No se pudo registrar la reserva',
      mensaje: error.message,
      fieldErrors: {},
      ofrecerSolicitarPermiso: false,
      requiereActualizarListado: false,
    }
  }

  return {
    categoria: 'servidor',
    titulo: 'No se pudo registrar la reserva',
    mensaje: 'Ocurrió un error inesperado al procesar la solicitud de reserva.',
    fieldErrors: {},
    ofrecerSolicitarPermiso: false,
    requiereActualizarListado: false,
  }
}

export function clasificarErrorCancelarReserva(
  error: unknown
): ErrorReservasClasificado {
  if (error instanceof ApiError) {
    if (error.kind === 'unauthorized') {
      return {
        categoria: 'sesion_expirada',
        titulo: 'Sesión expirada',
        mensaje: error.message,
        fieldErrors: {},
        ofrecerSolicitarPermiso: false,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'forbidden') {
      return {
        categoria: 'acceso_denegado',
        titulo: 'No tienes autorización para cancelar esta reserva',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        ofrecerSolicitarPermiso: false,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'not_found') {
      return {
        categoria: 'reserva_no_encontrada',
        titulo: 'Reserva no encontrada',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        ofrecerSolicitarPermiso: false,
        requiereActualizarListado: true,
      }
    }

    if (error.kind === 'conflict') {
      return {
        categoria: 'conflicto_estado',
        titulo: 'La reserva ya cambió de estado',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        ofrecerSolicitarPermiso: false,
        requiereActualizarListado: true,
      }
    }

    if (error.kind === 'validation') {
      return {
        categoria: 'validacion',
        titulo: 'No se pudo cancelar la reserva',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        ofrecerSolicitarPermiso: false,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'service_unavailable') {
      return {
        categoria: 'indisponibilidad_temporal',
        titulo: 'Servicio temporalmente ocupado',
        mensaje: error.message,
        fieldErrors: {},
        ofrecerSolicitarPermiso: false,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'network') {
      return {
        categoria: 'conexion',
        titulo: 'Error de conexión',
        mensaje: error.message,
        fieldErrors: {},
        ofrecerSolicitarPermiso: false,
        requiereActualizarListado: false,
      }
    }

    return {
      categoria: 'servidor',
      titulo: 'No se pudo cancelar la reserva',
      mensaje: error.message,
      fieldErrors: {},
      ofrecerSolicitarPermiso: false,
      requiereActualizarListado: false,
    }
  }

  return {
    categoria: 'servidor',
    titulo: 'No se pudo cancelar la reserva',
    mensaje: 'Ocurrió un error inesperado al cancelar la reserva.',
    fieldErrors: {},
    ofrecerSolicitarPermiso: false,
    requiereActualizarListado: false,
  }
}
