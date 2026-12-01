import { httpRequest, type HttpRequestOptions } from '../../shared/api/httpClient.ts'
import { normalizarInstanteUtcIso8601 } from '../permisos/types/permisos.ts'

export const titulosNotificacion = {
  SolicitudPermisoCreada: 'Solicitud de permiso creada',
  SolicitudPermisoAprobada: 'Solicitud de permiso aprobada',
  SolicitudPermisoRechazada: 'Solicitud de permiso rechazada',
  ReservaConfirmada: 'Reserva confirmada',
} as const

export type FiltroLectura = 'todas' | 'true' | 'false'

export interface Notificacion {
  readonly id: string
  readonly tipo: keyof typeof titulosNotificacion
  readonly mensaje: string
  readonly leida: boolean
  readonly fechaCreacion: string
  readonly leidaEn: string | null
}

type Opciones = Pick<HttpRequestOptions, 'signal' | 'fetchImpl' | 'config'>

const bandeja = '/api/notificaciones'
const preferencia = '/api/usuarios/yo/notificaciones-correo'
const guid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

function respuestaInvalida(): never {
  throw new Error('El servidor devolvió una respuesta inesperada.')
}

function objeto(raw: unknown): Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    respuestaInvalida()
  }
  return raw as Record<string, unknown>
}

function instante(raw: unknown): string {
  if (typeof raw !== 'string') respuestaInvalida()
  const normalizado = normalizarInstanteUtcIso8601(raw)
  return normalizado ?? respuestaInvalida()
}

function validarNotificacion(raw: unknown): Notificacion {
  const { id, tipo, mensaje, leida, fechaCreacion, leidaEn } = objeto(raw)
  if (typeof id !== 'string' || !guid.test(id) ||
      typeof tipo !== 'string' || !Object.hasOwn(titulosNotificacion, tipo) ||
      typeof mensaje !== 'string' || typeof leida !== 'boolean' ||
      leida !== (leidaEn !== null)) {
    respuestaInvalida()
  }

  return {
    id,
    tipo: tipo as Notificacion['tipo'],
    mensaje,
    leida,
    fechaCreacion: instante(fechaCreacion),
    leidaEn: leidaEn === null ? null : instante(leidaEn),
  }
}

export async function consultarNotificaciones(filtro: FiltroLectura, opciones: Opciones = {}) {
  const ruta = filtro === 'todas' ? bandeja : `${bandeja}?leida=${filtro}`
  const raw = await httpRequest(ruta, { ...opciones, auth: true, expectedStatus: 200 })
  if (!Array.isArray(raw)) respuestaInvalida()
  const notificaciones = raw.map(validarNotificacion)
  if (filtro !== 'todas' && notificaciones.some((item) => item.leida !== (filtro === 'true'))) {
    respuestaInvalida()
  }
  return notificaciones
}

export async function marcarNotificacionLeida(id: string, opciones: Opciones = {}) {
  const ruta = `${bandeja}/${encodeURIComponent(id)}/leida`
  const raw = await httpRequest(ruta, {
    ...opciones, method: 'PUT', auth: true, expectedStatus: 200,
  })
  const item = validarNotificacion(raw)
  if (item.id !== id || !item.leida) respuestaInvalida()
  return item
}

function leerPreferencia(raw: unknown): boolean {
  const { habilitado } = objeto(raw)
  if (typeof habilitado !== 'boolean') respuestaInvalida()
  return habilitado
}

export async function consultarPreferenciaCorreo(opciones: Opciones = {}) {
  const raw = await httpRequest(preferencia, { ...opciones, auth: true, expectedStatus: 200 })
  return leerPreferencia(raw)
}

export async function guardarPreferenciaCorreo(habilitado: boolean, opciones: Opciones = {}) {
  const raw = await httpRequest(preferencia, {
    ...opciones, method: 'PUT', body: { habilitado }, auth: true, expectedStatus: 200,
  })
  return leerPreferencia(raw)
}
