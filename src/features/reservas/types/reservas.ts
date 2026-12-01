import { ApiError } from '../../../shared/api/apiError.ts'
import { esIdentificadorUsuarioValido } from '../../auth/types/auth.ts'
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
 * Acciones administrativas de transición expuestas por `ReservasController`:
 * - `PUT /api/reservas/{id}/confirmar` (`Solicitada -> Confirmada`)
 * - `PUT /api/reservas/{id}/rechazar` (`Solicitada -> Rechazada`)
 * - `PUT /api/reservas/{id}/cancelar` (`Solicitada | Confirmada -> Cancelada`)
 * - `PUT /api/reservas/{id}/finalizar` (`Confirmada -> Finalizada`)
 */
export type AccionTransicionReservaAdmin =
  | 'confirmar'
  | 'rechazar'
  | 'cancelar'
  | 'finalizar'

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

/** POST /api/reservas (201) y PUT /api/reservas/{id}/cancelar (200) devuelven la reserva directamente. */
export interface ResultadoOperacionReserva {
  readonly reserva: ReservaItem
}

/**
 * Ubicación del recinto utilizada por el backend al evaluar el pronóstico
 * (`ReservasController.ProyectarEvaluacion`, `UbicacionClima.cs`).
 */
export interface UbicacionEvaluacionClimatica {
  readonly nombre: string
  readonly latitud: number
  readonly longitud: number
}

/**
 * Probabilidad de lluvia para una hora completa que intersecta el intervalo
 * `[horaInicio, horaFin)` de la reserva (`HoraEvaluadaClimatica`).
 */
export interface HoraEvaluadaClimatica {
  readonly hora: string
  readonly probabilidadLluvia: number
}

/**
 * Proyección comprobada de `GET /api/reservas/{id}/evaluacion-climatica`
 * (`ReservasController.ProyectarEvaluacion`).
 */
export interface EvaluacionClimaticaReserva {
  readonly reservaId: string
  readonly fecha: string
  readonly horaInicio: string
  readonly horaFin: string
  readonly zonaHoraria: string
  readonly ubicacion: UbicacionEvaluacionClimatica
  readonly probabilidadMaximaLluvia: number
  readonly umbralProbabilidadLluvia: number
  readonly advertenciaLluvia: boolean
  readonly horasEvaluadas: readonly HoraEvaluadaClimatica[]
  readonly orientacion: string
  readonly mensaje: string
}

export type CategoriaErrorEvaluacionClimatica =
  | 'no_evaluable'
  | 'proveedor_no_disponible'
  | 'acceso_denegado'
  | 'reserva_no_encontrada'
  | 'validacion'
  | 'sesion_expirada'
  | 'conexion'
  | 'servidor'

export interface ErrorEvaluacionClimaticaClasificado {
  readonly categoria: CategoriaErrorEvaluacionClimatica
  readonly codigoHttp: number | null
  readonly titulo: string
  readonly mensaje: string
  readonly requiereActualizarListado: boolean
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

const FECHA_RESPUESTA_REGEX = /^(\d{4}-\d{2}-\d{2})T00:00:00$/
const HORA_RESPUESTA_REGEX = /^\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?$/
const FECHA_CALENDARIO_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/
const HORA_TIMESPAN_REGEX = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,7}))?)?$/

/**
 * 1 segundo = 10_000_000 ticks de 100 nanosegundos en System.TimeSpan de .NET.
 */
const TICKS_POR_SEGUNDO = 10_000_000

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
 * Devuelve las acciones administrativas disponibles para una reserva según su
 * estado actual (docs/maquina-de-estados.md). La interfaz solo presenta las
 * opciones pertinentes; el backend evalúa la decisión definitiva en cada petición (RD-04, RD-06).
 */
export function obtenerAccionesAdminReserva(
  estado: EstadoReserva
): readonly AccionTransicionReservaAdmin[] {
  if (estado === 'Solicitada') {
    return ['confirmar', 'rechazar', 'cancelar']
  }
  if (estado === 'Confirmada') {
    return ['finalizar', 'cancelar']
  }
  return []
}

export function obtenerEstadoDestinoAccionAdmin(
  accion: AccionTransicionReservaAdmin
): EstadoReserva {
  switch (accion) {
    case 'confirmar':
      return 'Confirmada'
    case 'rechazar':
      return 'Rechazada'
    case 'cancelar':
      return 'Cancelada'
    case 'finalizar':
      return 'Finalizada'
  }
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

  const check = new Date(0)
  check.setUTCFullYear(year, month - 1, day)
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  )
}

/**
 * Convierte una hora en formato `HH:mm`, `HH:mm:ss` o `HH:mm:ss.fffffff`
 * (compatible con `System.TimeSpan` de .NET, con hasta 7 dígitos de fracción)
 * a ticks enteros de 100 ns desde las `00:00:00`, validando `00:00:00 <= hora < 24:00:00`
 * sin pérdida de precisión por punto flotante.
 */
export function parsearTicksHoraReserva(valor: string): number | null {
  const trimmed = valor.trim()
  const match = HORA_TIMESPAN_REGEX.exec(trimmed)
  if (!match) {
    return null
  }

  const hours = Number(match[1])
  const minutes = Number(match[2])
  const seconds = match[3] !== undefined ? Number(match[3]) : 0
  const fractionDigits = match[4] ?? ''
  const fractionTicks =
    fractionDigits !== '' ? Number(fractionDigits.padEnd(7, '0')) : 0

  if (
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59 ||
    seconds < 0 ||
    seconds > 59 ||
    fractionTicks < 0 ||
    fractionTicks >= TICKS_POR_SEGUNDO
  ) {
    return null
  }

  return (hours * 3600 + minutes * 60 + seconds) * TICKS_POR_SEGUNDO + fractionTicks
}

/**
 * Convierte una hora compatible con `TimeSpan` a segundos desde las `00:00:00`,
 * conservando la fracción de hasta 7 dígitos cuando está presente.
 */
export function parsearSegundosHoraReserva(valor: string): number | null {
  const ticks = parsearTicksHoraReserva(valor)
  if (ticks === null) {
    return null
  }
  return ticks / TICKS_POR_SEGUNDO
}

/**
 * Normaliza una hora (`HH:mm`, `HH:mm:ss` o `HH:mm:ss.fffffff`) al formato
 * compatible con `System.TimeSpan` de .NET (`HH:mm:ss` o `HH:mm:ss.fffffff`),
 * conservando íntegramente cualquier fracción de hasta 7 dígitos sin truncarla.
 */
export function normalizarHoraTimeSpan(valor: string): string | null {
  const trimmed = valor.trim()
  const match = HORA_TIMESPAN_REGEX.exec(trimmed)
  if (!match) {
    return null
  }

  const ticks = parsearTicksHoraReserva(trimmed)
  if (ticks === null) {
    return null
  }

  const hh = match[1]
  const mm = match[2]
  const ss = match[3] ?? '00'
  const frac = match[4]
  return frac !== undefined ? `${hh}:${mm}:${ss}.${frac}` : `${hh}:${mm}:${ss}`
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

  const ticksInicio = horaInicioRaw
    ? parsearTicksHoraReserva(horaInicioRaw)
    : null
  const ticksFin = horaFinRaw ? parsearTicksHoraReserva(horaFinRaw) : null

  if (!horaInicioRaw) {
    erroresCampos.horaInicio = 'La hora de inicio es obligatoria.'
  } else if (horaInicioTimeSpan === null || ticksInicio === null) {
    erroresCampos.horaInicio =
      'Ingresa una hora de inicio válida entre 00:00 y 23:59.'
  }

  if (!horaFinRaw) {
    erroresCampos.horaFin = 'La hora de fin es obligatoria.'
  } else if (horaFinTimeSpan === null || ticksFin === null) {
    erroresCampos.horaFin =
      'Ingresa una hora de fin válida entre 00:00 y 23:59.'
  }

  if (
    ticksInicio !== null &&
    ticksFin !== null &&
    ticksInicio >= ticksFin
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

  // Contrato comprobado en el backend: `fecha` es un DateTime serializado como
  // "YYYY-MM-DDT00:00:00" (CrearReservaService guarda `fecha.Date`). Se toma solo la parte
  // de calendario, sin construir un Date ni convertir zona horaria.
  const fechaMatch = FECHA_RESPUESTA_REGEX.exec(
    typeof record.fecha === 'string' ? record.fecha : ''
  )
  const fecha = fechaMatch?.[1] ?? ''
  if (!esFechaCalendarioValida(fecha)) {
    throw new Error(
      'La reserva no contiene una fecha con el formato YYYY-MM-DDT00:00:00 esperado.'
    )
  }

  // `horaInicio` y `horaFin` son TimeSpan serializados como hh:mm:ss o hh:mm:ss.fffffff.
  const horaInicioRaw =
    typeof record.horaInicio === 'string' ? record.horaInicio : ''
  const horaFinRaw = typeof record.horaFin === 'string' ? record.horaFin : ''
  if (
    !HORA_RESPUESTA_REGEX.test(horaInicioRaw) ||
    !HORA_RESPUESTA_REGEX.test(horaFinRaw)
  ) {
    throw new Error(
      'La reserva no contiene horas con el formato TimeSpan hh:mm:ss(.fffffff) esperado.'
    )
  }

  const horaInicio = normalizarHoraTimeSpan(horaInicioRaw)
  const horaFin = normalizarHoraTimeSpan(horaFinRaw)
  const ticksInicio = parsearTicksHoraReserva(horaInicioRaw)
  const ticksFin = parsearTicksHoraReserva(horaFinRaw)

  if (
    !horaInicio ||
    !horaFin ||
    ticksInicio === null ||
    ticksFin === null ||
    ticksInicio >= ticksFin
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

const HORA_COMPLETA_TICKS = 3600 * TICKS_POR_SEGUNDO

function extraerFechaCalendarioEvaluacion(valor: unknown): string {
  if (typeof valor !== 'string') {
    return ''
  }
  const trimmed = valor.trim()
  if (FECHA_CALENDARIO_REGEX.test(trimmed)) {
    return trimmed
  }
  const matchDateTime = FECHA_RESPUESTA_REGEX.exec(trimmed)
  return matchDateTime?.[1] ?? ''
}

export function validarHoraEvaluadaClimatica(
  data: unknown
): HoraEvaluadaClimatica {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('El elemento de hora evaluada no es un objeto válido.')
  }

  const record = data as Record<string, unknown>
  const horaRaw = typeof record.hora === 'string' ? record.hora : ''
  if (!HORA_RESPUESTA_REGEX.test(horaRaw)) {
    throw new Error(
      'La hora evaluada no tiene el formato TimeSpan hh:mm:ss(.fffffff) esperado.'
    )
  }

  const hora = normalizarHoraTimeSpan(horaRaw)
  const ticks = parsearTicksHoraReserva(horaRaw)
  if (!hora || ticks === null || ticks % HORA_COMPLETA_TICKS !== 0) {
    throw new Error('La hora evaluada debe ser una hora completa válida.')
  }

  const probabilidad = record.probabilidadLluvia
  if (
    typeof probabilidad !== 'number' ||
    !Number.isInteger(probabilidad) ||
    probabilidad < 0 ||
    probabilidad > 100
  ) {
    throw new Error(
      'La probabilidad de lluvia por hora debe ser un entero entre 0 y 100.'
    )
  }

  return {
    hora,
    probabilidadLluvia: probabilidad,
  }
}

/**
 * Valida en tiempo de ejecución la proyección devuelta por
 * `GET /api/reservas/{id}/evaluacion-climatica` (`ReservasController.ProyectarEvaluacion`).
 */
export function validarEvaluacionClimaticaReserva(
  data: unknown
): EvaluacionClimaticaReserva {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(
      'La respuesta de evaluación climática no es un objeto válido.'
    )
  }

  const record = data as Record<string, unknown>

  if (!esIdentificadorUsuarioValido(record.reservaId)) {
    throw new Error(
      'La evaluación climática no contiene un identificador reservaId válido.'
    )
  }

  const fecha = extraerFechaCalendarioEvaluacion(record.fecha)
  if (!esFechaCalendarioValida(fecha)) {
    throw new Error(
      'La evaluación climática no contiene una fecha de calendario válida.'
    )
  }

  const horaInicioRaw =
    typeof record.horaInicio === 'string' ? record.horaInicio : ''
  const horaFinRaw = typeof record.horaFin === 'string' ? record.horaFin : ''
  if (
    !HORA_RESPUESTA_REGEX.test(horaInicioRaw) ||
    !HORA_RESPUESTA_REGEX.test(horaFinRaw)
  ) {
    throw new Error(
      'La evaluación climática no contiene horas con el formato TimeSpan esperado.'
    )
  }

  const horaInicio = normalizarHoraTimeSpan(horaInicioRaw)
  const horaFin = normalizarHoraTimeSpan(horaFinRaw)
  const ticksInicio = parsearTicksHoraReserva(horaInicioRaw)
  const ticksFin = parsearTicksHoraReserva(horaFinRaw)
  if (
    !horaInicio ||
    !horaFin ||
    ticksInicio === null ||
    ticksFin === null ||
    ticksInicio >= ticksFin
  ) {
    throw new Error(
      'La evaluación climática no contiene un intervalo horario válido.'
    )
  }

  const zonaHoraria =
    typeof record.zonaHoraria === 'string' ? record.zonaHoraria.trim() : ''
  if (!zonaHoraria) {
    throw new Error(
      'La evaluación climática no contiene una zonaHoraria válida.'
    )
  }

  if (
    !record.ubicacion ||
    typeof record.ubicacion !== 'object' ||
    Array.isArray(record.ubicacion)
  ) {
    throw new Error(
      'La evaluación climática no contiene un objeto ubicacion válido.'
    )
  }

  const ubicacionRecord = record.ubicacion as Record<string, unknown>
  const nombreUbicacion =
    typeof ubicacionRecord.nombre === 'string'
      ? ubicacionRecord.nombre.trim()
      : ''
  const latitud = ubicacionRecord.latitud
  const longitud = ubicacionRecord.longitud

  if (
    !nombreUbicacion ||
    typeof latitud !== 'number' ||
    !Number.isFinite(latitud) ||
    latitud < -90 ||
    latitud > 90 ||
    typeof longitud !== 'number' ||
    !Number.isFinite(longitud) ||
    longitud < -180 ||
    longitud > 180
  ) {
    throw new Error(
      'La evaluación climática no contiene datos de ubicación válidos.'
    )
  }

  const probabilidadMaxima = record.probabilidadMaximaLluvia
  if (
    typeof probabilidadMaxima !== 'number' ||
    !Number.isInteger(probabilidadMaxima) ||
    probabilidadMaxima < 0 ||
    probabilidadMaxima > 100
  ) {
    throw new Error(
      'La evaluación climática no contiene una probabilidadMaximaLluvia entera entre 0 y 100.'
    )
  }

  const umbral = record.umbralProbabilidadLluvia
  if (
    typeof umbral !== 'number' ||
    !Number.isInteger(umbral) ||
    umbral < 0 ||
    umbral > 100
  ) {
    throw new Error(
      'La evaluación climática no contiene un umbralProbabilidadLluvia entero entre 0 y 100.'
    )
  }

  if (typeof record.advertenciaLluvia !== 'boolean') {
    throw new Error(
      'La evaluación climática no contiene un indicador booleano advertenciaLluvia.'
    )
  }

  if (
    !Array.isArray(record.horasEvaluadas) ||
    record.horasEvaluadas.length === 0
  ) {
    throw new Error(
      'La evaluación climática debe contener al menos una hora evaluada.'
    )
  }

  const horasEvaluadas = record.horasEvaluadas.map((item) =>
    validarHoraEvaluadaClimatica(item)
  )

  const orientacion =
    typeof record.orientacion === 'string' ? record.orientacion.trim() : ''
  if (!orientacion) {
    throw new Error(
      'La evaluación climática no contiene el texto de orientación esperado.'
    )
  }

  const mensaje =
    typeof record.mensaje === 'string' ? record.mensaje.trim() : ''
  if (!mensaje) {
    throw new Error(
      'La evaluación climática no contiene el mensaje público de evaluación.'
    )
  }

  return {
    reservaId: record.reservaId.trim(),
    fecha,
    horaInicio,
    horaFin,
    zonaHoraria,
    ubicacion: {
      nombre: nombreUbicacion,
      latitud,
      longitud,
    },
    probabilidadMaximaLluvia: probabilidadMaxima,
    umbralProbabilidadLluvia: umbral,
    advertenciaLluvia: record.advertenciaLluvia,
    horasEvaluadas,
    orientacion,
    mensaje,
  }
}

export function clasificarErrorEvaluacionClimatica(
  error: unknown
): ErrorEvaluacionClimaticaClasificado {
  if (error instanceof ApiError) {
    if (error.kind === 'unauthorized') {
      return {
        categoria: 'sesion_expirada',
        codigoHttp: error.status,
        titulo: 'Sesión expirada',
        mensaje: error.message,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'forbidden') {
      return {
        categoria: 'acceso_denegado',
        codigoHttp: error.status,
        titulo: 'Sin autorización para consultar esta evaluación climática',
        mensaje: error.message,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'not_found') {
      return {
        categoria: 'reserva_no_encontrada',
        codigoHttp: error.status,
        titulo: 'Reserva no encontrada',
        mensaje: error.message,
        requiereActualizarListado: true,
      }
    }

    if (error.status === 422) {
      return {
        categoria: 'no_evaluable',
        codigoHttp: 422,
        titulo: 'Fecha u horario no evaluable para pronóstico',
        mensaje: error.message,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'validation' || error.status === 400) {
      return {
        categoria: 'validacion',
        codigoHttp: error.status ?? 400,
        titulo: 'Datos de reserva inválidos para evaluación climática',
        mensaje: error.message,
        requiereActualizarListado: false,
      }
    }

    if (
      error.kind === 'service_unavailable' ||
      error.status === 502 ||
      error.status === 503 ||
      error.status === 504
    ) {
      return {
        categoria: 'proveedor_no_disponible',
        codigoHttp: error.status,
        titulo: 'Evaluación climática temporalmente no disponible',
        mensaje: error.message,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'network') {
      return {
        categoria: 'conexion',
        codigoHttp: error.status,
        titulo: 'Error de conexión al consultar la evaluación climática',
        mensaje: error.message,
        requiereActualizarListado: false,
      }
    }

    return {
      categoria: 'servidor',
      codigoHttp: error.status,
      titulo: 'No se pudo obtener la evaluación climática',
      mensaje: error.message,
      requiereActualizarListado: false,
    }
  }

  return {
    categoria: 'servidor',
    codigoHttp: null,
    titulo: 'No se pudo obtener la evaluación climática',
    mensaje:
      'La respuesta del servidor no tiene el formato esperado para la evaluación climática.',
    requiereActualizarListado: false,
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
        titulo: 'Autorización requerida para crear reservas',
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

const VERBO_ACCION_ADMIN_RESERVA: Record<
  AccionTransicionReservaAdmin,
  string
> = {
  confirmar: 'confirmar',
  rechazar: 'rechazar',
  cancelar: 'cancelar',
  finalizar: 'finalizar',
}

export function clasificarErrorTransicionReservaAdmin(
  error: unknown,
  accion: AccionTransicionReservaAdmin
): ErrorReservasClasificado {
  const verbo = VERBO_ACCION_ADMIN_RESERVA[accion]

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
        titulo: `No tienes autorización para ${verbo} esta reserva`,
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
        titulo: 'Transición no permitida o estado ya modificado',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        ofrecerSolicitarPermiso: false,
        requiereActualizarListado: true,
      }
    }

    if (error.kind === 'validation') {
      return {
        categoria: 'validacion',
        titulo: `No se pudo ${verbo} la reserva`,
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
      titulo: `No se pudo ${verbo} la reserva`,
      mensaje: error.message,
      fieldErrors: {},
      ofrecerSolicitarPermiso: false,
      requiereActualizarListado: false,
    }
  }

  return {
    categoria: 'servidor',
    titulo: `No se pudo ${verbo} la reserva`,
    mensaje: `Ocurrió un error inesperado al ${verbo} la reserva.`,
    fieldErrors: {},
    ofrecerSolicitarPermiso: false,
    requiereActualizarListado: false,
  }
}
