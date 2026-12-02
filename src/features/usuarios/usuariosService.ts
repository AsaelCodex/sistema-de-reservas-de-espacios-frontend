import { ApiError } from '../../shared/api/apiError.ts'
import {
  clearSessionTokenIfMatches, getSessionToken, httpRequest, type HttpRequestOptions,
} from '../../shared/api/httpClient.ts'
import { consultarUsuarioActual } from '../auth/sessionStore.ts'
import { validarUsuarioAutenticado, type UsuarioAutenticado } from '../auth/types/auth.ts'

type Opciones = Pick<HttpRequestOptions, 'signal' | 'config' | 'fetchImpl'>
type RolAdministrable = Exclude<UsuarioAutenticado['rol'], 'Estándar'>
export type UsuarioAdministrado = UsuarioAutenticado & { activo: boolean }
export type CambioUsuario =
  | { tipo: 'rol'; rol: RolAdministrable }
  | { tipo: 'estado'; activo: boolean }
  | { tipo: 'contrasena' }
export type ResultadoCambioUsuario = { id: string; mensaje: string }

const ruta = '/api/usuarios'
const guid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const respuestaInvalida = () => new Error('La API devolvió datos de usuarios inválidos.')

export function cambioPermitido(usuario: UsuarioAdministrado, actorId: string, cambio: CambioUsuario) {
  switch (cambio.tipo) {
    case 'rol': return (usuario.rol === 'Estándar' ? 'Estandar' : usuario.rol) !== cambio.rol
    case 'estado': return usuario.activo !== cambio.activo &&
      (cambio.activo || usuario.id.toLowerCase() !== actorId.toLowerCase())
    case 'contrasena': return true
  }
}

export async function listarUsuarios(opciones: Opciones = {}): Promise<UsuarioAdministrado[]> {
  const datos = await httpRequest(ruta, { ...opciones, auth: true, expectedStatus: 200 })
  if (!Array.isArray(datos)) throw respuestaInvalida()
  return datos.map((dato: unknown) => {
    const usuario = validarUsuarioAutenticado(dato)
    const { activo } = dato as Record<string, unknown>
    if (!guid.test(usuario.id) || typeof activo !== 'boolean') throw respuestaInvalida()
    return { ...usuario, activo }
  })
}

export async function modificarUsuario(
  usuario: UsuarioAdministrado, actorId: string, cambio: CambioUsuario, opciones: Opciones = {},
): Promise<ResultadoCambioUsuario> {
  const { id } = usuario
  if (!guid.test(id) || !cambioPermitido(usuario, actorId, cambio)) {
    throw new Error('El cambio solicitado no está disponible.')
  }

  const token = getSessionToken()
  const reconciliar = id.toLowerCase() === actorId.toLowerCase() && cambio.tipo !== 'estado'
  const body = cambio.tipo === 'rol' ? { rol: cambio.rol }
    : cambio.tipo === 'estado' ? { activo: cambio.activo } : undefined
  let verificarIdentidad = reconciliar

  async function sincronizarIdentidad() {
    if (!token || getSessionToken() !== token) return
    try {
      await consultarUsuarioActual({ config: opciones.config, fetchImpl: opciones.fetchImpl })
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 403)) clearSessionTokenIfMatches(token)
      throw error
    }
  }

  try {
    const datos = await httpRequest(`${ruta}/${id}/${cambio.tipo}`, {
      ...opciones, method: 'PUT', body, auth: true, expectedStatus: 200,
      // La cuenta actual puede cambiar en el servidor aunque se abandone la vista.
      signal: reconciliar ? undefined : opciones.signal,
    })
    if (!datos || typeof datos !== 'object' || Array.isArray(datos)) throw respuestaInvalida()
    const respuesta = datos as Record<string, unknown>
    if (
      typeof respuesta.id !== 'string' || respuesta.id.toLowerCase() !== id.toLowerCase() ||
      typeof respuesta.mensaje !== 'string' || !respuesta.mensaje.trim() ||
      (cambio.tipo === 'rol' && respuesta.rol !== cambio.rol) ||
      (cambio.tipo === 'estado' && respuesta.activo !== cambio.activo)
    ) throw respuestaInvalida()
    return { id: respuesta.id, mensaje: respuesta.mensaje.trim() }
  } catch (error) {
    if (error instanceof ApiError && [400, 401, 403, 404].includes(error.status ?? 0)) {
      verificarIdentidad = false
    }
    throw error
  } finally {
    if (verificarIdentidad) await sincronizarIdentidad()
  }
}

export function avisoResultadoCambioUsuario(
  destino: Pick<UsuarioAdministrado, 'nombre' | 'correo'>,
  cambio: CambioUsuario,
  resultado: ResultadoCambioUsuario,
): string {
  if (cambio.tipo === 'contrasena') {
    return `${destino.correo}: ${resultado.mensaje}`
  }
  return `Se actualizó la cuenta de ${destino.nombre}.`
}

export function mensajeErrorUsuarios(error: unknown, alternativa: string) {
  if (!(error instanceof ApiError)) return alternativa
  switch (error.status) {
    case 400: return 'El servidor rechazó los datos del cambio.'
    case 403: return 'El servidor no autorizó esta operación.'
    case 404: return 'El usuario ya no está disponible. Actualiza el listado.'
    default: return error.kind === 'network' || (error.status ?? 0) >= 500
      ? error.message : alternativa
  }
}
