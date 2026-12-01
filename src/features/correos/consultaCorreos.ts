import { crearOperacionesSesion } from '../notificaciones/operacionesSesion.ts'

export type ResultadoConsulta<T> =
  | { estado: 'cargando' }
  | { estado: 'lista'; datos: T }
  | { estado: 'error'; error: unknown }

export function crearConsultaCorreos<Clave, Datos>(
  peticion: (clave: Clave, signal: AbortSignal) => Promise<Datos>,
  publicar: (resultado: ResultadoConsulta<Datos>) => void,
  identidad?: Parameters<typeof crearOperacionesSesion>[0],
) {
  const operaciones = crearOperacionesSesion(identidad)
  let enVuelo: { clave: Clave } | undefined

  return {
    consultar(clave: Clave) {
      if (enVuelo && enVuelo.clave === clave) return
      const actual = { clave }
      enVuelo = actual
      publicar({ estado: 'cargando' })
      return operaciones.consultar(
        (signal) => peticion(clave, signal),
        (datos) => publicar({ estado: 'lista', datos }),
        (error) => publicar({ estado: 'error', error }),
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
