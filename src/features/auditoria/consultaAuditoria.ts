import { crearOperacionesSesion } from '../notificaciones/operacionesSesion.ts'
import {
  consultarAuditoria,
  filtrosAuditoriaIguales,
  normalizarFiltrosAuditoria,
  type FiltrosAuditoria,
  type RegistroAuditoria,
} from './auditoriaService.ts'

export type EstadoAuditoria =
  | { readonly estado: 'inicial' }
  | { readonly estado: 'cargando'; readonly filtros: FiltrosAuditoria }
  | {
      readonly estado: 'error'
      readonly filtros: FiltrosAuditoria
      readonly error: unknown
    }
  | {
      readonly estado: 'lista'
      readonly filtros: FiltrosAuditoria
      readonly registros: readonly RegistroAuditoria[]
    }

export function crearConsultaAuditoria(
  publicar: (estado: EstadoAuditoria) => void,
  peticion: (
    filtros: FiltrosAuditoria,
    opciones?: { signal?: AbortSignal },
  ) => Promise<RegistroAuditoria[]> = consultarAuditoria,
  identidad?: Parameters<typeof crearOperacionesSesion>[0],
) {
  const operaciones = crearOperacionesSesion(identidad)
  let enVuelo: FiltrosAuditoria | undefined

  return {
    consultar(filtros: FiltrosAuditoria) {
      const aplicado = normalizarFiltrosAuditoria(filtros)
      if (enVuelo && filtrosAuditoriaIguales(enVuelo, aplicado)) {
        return
      }

      enVuelo = aplicado
      publicar({ estado: 'cargando', filtros: aplicado })
      return operaciones
        .consultar(
          (signal) => peticion(aplicado, { signal }),
          (registros) =>
            publicar({ estado: 'lista', filtros: aplicado, registros }),
          (error) => publicar({ estado: 'error', filtros: aplicado, error }),
        )
        .finally(() => {
          if (enVuelo === aplicado) {
            enVuelo = undefined
          }
        })
    },
    cancelar() {
      enVuelo = undefined
      operaciones.cancelar()
    },
    limpiar() {
      enVuelo = undefined
      operaciones.cancelar()
      publicar({ estado: 'inicial' })
    },
  }
}
