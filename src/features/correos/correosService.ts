import { ApiError } from '../../shared/api/apiError.ts'
import { httpRequest, type HttpRequestOptions } from '../../shared/api/httpClient.ts'
import { normalizarInstanteUtcIso8601 } from '../permisos/types/permisos.ts'

export const descripcionEstadoCorreo = {
  Pendiente: 'En cola para un intento inicial o un reintento automático.',
  Enviado: 'El servidor completó el envío. La salida puede ser un archivo .eml y este estado no confirma la recepción en el buzón.',
  Fallido: 'Se agotaron los intentos automáticos.',
} as const

export interface CorreoEnCola {
  readonly id: string
  readonly destinatario: string
  readonly asunto: string
  readonly estado: keyof typeof descripcionEstadoCorreo
  readonly intentos: number
  readonly fechaCreacion: string
  readonly fechaEnvio: string | null
  readonly ultimoError: string | null
}

type Opciones = Pick<HttpRequestOptions, 'signal' | 'fetchImpl' | 'config'>
const ruta = '/api/correos'
const guid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const errorPublico = 'No se pudo enviar el correo.'

function respuestaInvalida(): never {
  throw new Error('La respuesta de la cola de correos tiene un formato inesperado.')
}

function instante(raw: unknown): string {
  if (typeof raw !== 'string') respuestaInvalida()
  return normalizarInstanteUtcIso8601(raw) ?? respuestaInvalida()
}

function validarCorreo(raw: unknown): CorreoEnCola {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) respuestaInvalida()
  const { id, destinatario, asunto, estado, intentos, fechaCreacion, fechaEnvio, ultimoError } =
    raw as Record<string, unknown>
  if (typeof id !== 'string' || !guid.test(id) ||
      typeof destinatario !== 'string' || typeof asunto !== 'string' ||
      (estado !== 'Pendiente' && estado !== 'Enviado' && estado !== 'Fallido') ||
      typeof intentos !== 'number' || !Number.isInteger(intentos) || intentos < 0 ||
      (ultimoError != null && typeof ultimoError !== 'string')) respuestaInvalida()

  return {
    id: id.toLowerCase(), destinatario, asunto, estado, intentos,
    fechaCreacion: instante(fechaCreacion),
    fechaEnvio: fechaEnvio == null ? null : instante(fechaEnvio),
    ultimoError: ultimoError === errorPublico ? errorPublico : null,
  }
}

export async function listarCorreos(opciones: Opciones = {}) {
  const raw = await httpRequest(ruta, { ...opciones, auth: true, expectedStatus: 200 })
  if (!Array.isArray(raw)) respuestaInvalida()
  const correos = raw.map(validarCorreo)
  if (new Set(correos.map(({ id }) => id)).size !== correos.length) respuestaInvalida()
  return correos
}

export async function consultarCorreo(id: string, opciones: Opciones = {}) {
  if (!guid.test(id)) respuestaInvalida()
  const raw = await httpRequest(`${ruta}/${id}`, { ...opciones, auth: true, expectedStatus: 200 })
  const correo = validarCorreo(raw)
  if (correo.id !== id.toLowerCase()) respuestaInvalida()
  return correo
}

export function mensajeConsultaCorreo(error: unknown, detalle: boolean): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'No tienes permiso para consultar la cola de correos.'
    if (detalle && error.status === 404) return 'El correo solicitado no existe.'
    if (error.kind === 'network' || (error.status ?? 0) >= 500) return error.message
  }
  return detalle ? 'No se pudo consultar el correo.' : 'No se pudo cargar la cola de correos.'
}
