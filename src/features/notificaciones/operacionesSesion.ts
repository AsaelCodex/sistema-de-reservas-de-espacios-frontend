import { ApiError } from '../../shared/api/apiError.ts'
import { getSessionToken } from '../../shared/api/httpClient.ts'
import { getSessionSnapshot } from '../auth/sessionStore.ts'

export function mensajeError(error: unknown, alternativa: string): string {
  if (!(error instanceof ApiError)) return alternativa
  switch (error.status) {
    case 400: return 'El servidor rechazó los datos de la solicitud.'
    case 403: return 'No tienes permiso para realizar esta operación.'
    case 404: return 'La notificación ya no está disponible. Actualiza la bandeja.'
    default:
      return error.kind === 'network' || (error.status ?? 0) >= 500
        ? error.message
        : alternativa
  }
}

type GestionarResultado<T> = (resultado: T) => void
type Peticion<T> = (signal: AbortSignal) => Promise<T>

/** Cada vista admite una consulta reemplazable y una escritura exclusiva. */
export function crearOperacionesSesion(
  identidad = () => ({
    token: getSessionToken(),
    usuarioId: getSessionSnapshot().usuario?.id,
  }),
) {
  let consulta: AbortController | undefined
  let escritura: AbortController | undefined

  async function ejecutar<T>(
    control: AbortController,
    peticion: Peticion<T>,
    exito: GestionarResultado<T>,
    fallo: GestionarResultado<unknown>,
  ) {
    const origen = identidad()
    const vigente = () => {
      const actual = identidad()
      return !control.signal.aborted && origen.token !== null &&
        actual.token === origen.token && actual.usuarioId === origen.usuarioId
    }
    let resultado: T
    try {
      resultado = await peticion(control.signal)
    } catch (error) {
      if (vigente()) fallo(error)
      return
    }
    if (vigente()) exito(resultado)
  }

  return {
    consultar<T>(peticion: Peticion<T>, exito: GestionarResultado<T>, fallo: GestionarResultado<unknown>) {
      consulta?.abort()
      consulta = new AbortController()
      return ejecutar(consulta, peticion, exito, fallo)
    },

    escribir<T>(
      peticion: Peticion<T>,
      exito: GestionarResultado<T>,
      fallo: GestionarResultado<unknown>,
    ): Promise<void> | undefined {
      if (escritura) return
      const control = new AbortController()
      escritura = control
      return ejecutar(control, peticion, exito, fallo).finally(() => {
        if (escritura === control) escritura = undefined
      })
    },

    cancelar() {
      consulta?.abort()
      escritura?.abort()
      consulta = undefined
      escritura = undefined
    },
  }
}
