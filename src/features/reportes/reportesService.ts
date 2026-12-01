import { ApiError } from '../../shared/api/apiError.ts'
import { httpRequest, type HttpRequestOptions } from '../../shared/api/httpClient.ts'
import { esFechaCalendarioValida } from '../reservas/types/reservas.ts'

export type TipoReporte = 'solicitudes-por-estado' | 'reservas-por-espacio'
export type RangoReporte = Readonly<{ desde: string; hasta: string }>

const estados = ['Pendiente', 'Aprobada', 'Rechazada', 'Aplicada'] as const
type EstadoSolicitud = typeof estados[number]
type GrupoSolicitud = { estado: EstadoSolicitud; cantidad: number }
type GrupoReserva = {
  espacio: string
  cantidadReservas: number
  horasTotales: number
  duracionPromedioHoras: number
}

export type Reporte = RangoReporte & (
  | { tipo: 'solicitudes-por-estado'; grupos: GrupoSolicitud[]; total: number }
  | { tipo: 'reservas-por-espacio'; grupos: GrupoReserva[]; totalReservas: number; totalHoras: number }
)

function errorFecha(fecha: string): string | undefined {
  if (!fecha) return 'Selecciona una fecha.'
  if (fecha !== fecha.trim() || !esFechaCalendarioValida(fecha)) {
    return 'Introduce una fecha válida en formato AAAA-MM-DD.'
  }
}

export function validarRangoReporte({ desde, hasta }: RangoReporte) {
  const errorDesde = errorFecha(desde)
  const errorHasta = errorFecha(hasta)
  return {
    desde: errorDesde,
    hasta: errorHasta ?? (!errorDesde && desde > hasta
      ? 'Hasta debe ser igual o posterior a Desde.'
      : undefined),
  }
}

const mensajeInvalido = 'El servidor devolvió un reporte con un formato inesperado.'

function respuestaInvalida(): never {
  throw new Error(mensajeInvalido)
}

function objeto(valor: unknown): Record<string, unknown> {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) respuestaInvalida()
  return valor as Record<string, unknown>
}

function cantidad(valor: unknown, minimo = 0): number {
  if (typeof valor !== 'number' || !Number.isSafeInteger(valor) || valor < minimo) respuestaInvalida()
  return valor
}

function horas(valor: unknown): number {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0 ||
      valor !== Number(valor.toFixed(2))) respuestaInvalida()
  return valor
}

function validarReporte(raw: unknown, tipo: TipoReporte, rango: RangoReporte): Reporte {
  const { desde, hasta, grupos, total, totalReservas, totalHoras } = objeto(raw)
  if (desde !== rango.desde || hasta !== rango.hasta || !Array.isArray(grupos)) respuestaInvalida()

  if (tipo === 'solicitudes-por-estado') {
    const filas = grupos.map((valor: unknown) => {
      const grupo = objeto(valor)
      const estado = estados.find((estado) => estado === grupo.estado)
      if (!estado) respuestaInvalida()
      return { estado, cantidad: cantidad(grupo.cantidad, 1) }
    })
    const totalSolicitudes = cantidad(total)
    if (new Set(filas.map(({ estado }) => estado)).size !== filas.length ||
        filas.reduce((suma, fila) => suma + fila.cantidad, 0) !== totalSolicitudes) respuestaInvalida()
    return { ...rango, tipo, grupos: filas, total: totalSolicitudes }
  }

  const filas = grupos.map((valor: unknown) => {
    const { espacio, cantidadReservas, horasTotales, duracionPromedioHoras } = objeto(valor)
    if (typeof espacio !== 'string' || !espacio.trim()) respuestaInvalida()
    return {
      espacio,
      cantidadReservas: cantidad(cantidadReservas, 1),
      horasTotales: horas(horasTotales),
      duracionPromedioHoras: horas(duracionPromedioHoras),
    }
  })
  const reservas = cantidad(totalReservas)
  const horasReporte = horas(totalHoras)
  if (new Set(filas.map(({ espacio }) => espacio)).size !== filas.length ||
      filas.reduce((suma, fila) => suma + fila.cantidadReservas, 0) !== reservas ||
      (reservas === 0 && horasReporte !== 0)) respuestaInvalida()
  return { ...rango, tipo, grupos: filas, totalReservas: reservas, totalHoras: horasReporte }
}

type Opciones = Pick<HttpRequestOptions, 'signal' | 'fetchImpl' | 'config'>

export async function consultarReporte(tipo: TipoReporte, rango: RangoReporte, opciones: Opciones = {}) {
  const { desde, hasta } = rango
  const errores = validarRangoReporte({ desde, hasta })
  if (errores.desde || errores.hasta) throw new Error('El rango de fechas no es válido.')

  const query = new URLSearchParams({ desde, hasta })
  const raw = await httpRequest(`/api/reportes/${tipo}?${query}`, {
    ...opciones, method: 'GET', auth: true, expectedStatus: 200,
  })
  return validarReporte(raw, tipo, { desde, hasta })
}

export function mensajeErrorReporte(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 400) return 'El servidor rechazó el rango de fechas.'
    if (error.status === 401) return 'Tu sesión venció. Inicia sesión de nuevo.'
    if (error.status === 403) return 'No tienes permiso para consultar este reporte.'
    if (error.kind === 'network' || (error.status ?? 0) >= 500) return error.message
  }
  if (error instanceof Error && error.message === mensajeInvalido) return mensajeInvalido
  return 'No se pudo consultar el reporte.'
}
