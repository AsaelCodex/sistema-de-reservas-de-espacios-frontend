import { crearOperacionesSesion } from '../notificaciones/operacionesSesion.ts'
import { consultarReporte, type RangoReporte, type Reporte, type TipoReporte } from './reportesService.ts'

export type EstadoReporte =
  | { estado: 'inicial' }
  | { estado: 'cargando'; rango: RangoReporte }
  | { estado: 'error'; rango: RangoReporte; error: unknown }
  | { estado: 'lista'; datos: Reporte }

export function crearConsultaReportes(
  publicar: (estado: EstadoReporte) => void,
  peticion = consultarReporte,
  identidad?: Parameters<typeof crearOperacionesSesion>[0],
) {
  const operaciones = crearOperacionesSesion(identidad)
  let enVuelo: { tipo: TipoReporte; rango: RangoReporte } | undefined

  return {
    consultar(tipo: TipoReporte, rango: RangoReporte) {
      if (enVuelo?.tipo === tipo && enVuelo.rango.desde === rango.desde &&
          enVuelo.rango.hasta === rango.hasta) return

      const aplicado = { ...rango }
      const actual = { tipo, rango: aplicado }
      enVuelo = actual
      publicar({ estado: 'cargando', rango: aplicado })
      return operaciones.consultar(
        (signal) => peticion(tipo, aplicado, { signal }),
        (datos) => publicar({ estado: 'lista', datos }),
        (error) => publicar({ estado: 'error', rango: aplicado, error }),
      ).finally(() => {
        if (enVuelo === actual) enVuelo = undefined
      })
    },
    cancelar() {
      enVuelo = undefined
      operaciones.cancelar()
    },
  }
}
