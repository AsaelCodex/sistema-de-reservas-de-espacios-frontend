import { ApiError } from '../../shared/api/apiError.ts'
import { httpRequest, type HttpRequestOptions } from '../../shared/api/httpClient.ts'
import { normalizarInstanteUtcIso8601 } from '../permisos/types/permisos.ts'
import { esFechaCalendarioValida } from '../reservas/types/reservas.ts'

export const ENTIDADES_AUDITORIA = [
  'Documento',
  'SolicitudPermiso',
  'Usuario',
] as const

export type EntidadAuditoria = (typeof ENTIDADES_AUDITORIA)[number]

export interface FiltrosAuditoria {
  readonly usuarioId: string
  readonly entidad: string
  readonly desde: string
  readonly hasta: string
}

export const FILTROS_AUDITORIA_VACIOS: FiltrosAuditoria = {
  usuarioId: '',
  entidad: '',
  desde: '',
  hasta: '',
}

export interface ErroresFiltrosAuditoria {
  readonly usuarioId?: string
  readonly entidad?: string
  readonly desde?: string
  readonly hasta?: string
}

export interface RegistroAuditoria {
  readonly id: string
  readonly usuarioId: string
  readonly accion: string
  readonly tipoEntidad: string
  readonly entidadId: string
  readonly fechaUtc: string
  readonly valorAnterior: string
  readonly valorNuevo: string
}

const RUTA_AUDITORIA = '/api/auditoria'
const GUID_CON_GUIONES =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const GUID_VACIO = '00000000-0000-0000-0000-000000000000'
const MENSAJE_RESPUESTA_INVALIDA =
  'El servidor devolvió registros de auditoría con un formato inesperado.'

export const ETIQUETAS_ENTIDAD_AUDITORIA: Readonly<Record<EntidadAuditoria, string>> = {
  Documento: 'Documento',
  SolicitudPermiso: 'Solicitud de permiso',
  Usuario: 'Usuario',
}

const ETIQUETAS_ACCION_AUDITORIA: Readonly<Record<string, string>> = {
  AprobarSolicitud: 'Aprobar solicitud',
  RechazarSolicitud: 'Rechazar solicitud',
  SubirDocumento: 'Subir documento',
  EliminarDocumento: 'Eliminar documento',
  CambiarRol: 'Cambiar rol',
  DesactivarUsuario: 'Desactivar usuario',
  ReactivarUsuario: 'Reactivar usuario',
  ForzarRestablecimiento: 'Forzar restablecimiento',
  RecuperarContrasena: 'Recuperar contraseña',
}

export function etiquetaEntidadAuditoria(tipoEntidad: string): string {
  return (
    ETIQUETAS_ENTIDAD_AUDITORIA[tipoEntidad as EntidadAuditoria] ?? tipoEntidad
  )
}

export function etiquetaAccionAuditoria(accion: string): string {
  return ETIQUETAS_ACCION_AUDITORIA[accion] ?? accion
}

export function esGuidAuditoriaValido(valor: string): boolean {
  return GUID_CON_GUIONES.test(valor) && valor.toLowerCase() !== GUID_VACIO
}

export function normalizarFiltrosAuditoria(filtros: FiltrosAuditoria): FiltrosAuditoria {
  return {
    usuarioId: filtros.usuarioId.trim(),
    entidad: filtros.entidad.trim(),
    desde: filtros.desde,
    hasta: filtros.hasta,
  }
}

export function filtrosAuditoriaIguales(
  a: FiltrosAuditoria,
  b: FiltrosAuditoria,
): boolean {
  return (
    a.usuarioId === b.usuarioId &&
    a.entidad === b.entidad &&
    a.desde === b.desde &&
    a.hasta === b.hasta
  )
}

function validarFechaOpcional(fecha: string): string | undefined {
  if (!fecha) return undefined
  if (fecha !== fecha.trim() || !esFechaCalendarioValida(fecha)) {
    return 'Introduce una fecha válida en formato AAAA-MM-DD.'
  }
  return undefined
}

export function validarFiltrosAuditoria(
  filtros: FiltrosAuditoria,
): ErroresFiltrosAuditoria {
  const usuarioId = filtros.usuarioId.trim()
  const entidad = filtros.entidad.trim()
  const errorUsuarioId =
    usuarioId && !esGuidAuditoriaValido(usuarioId)
      ? 'Introduce un identificador de usuario válido (GUID con guiones y distinto de cero).'
      : undefined
  const errorEntidad =
    entidad && !ENTIDADES_AUDITORIA.includes(entidad as EntidadAuditoria)
      ? 'Selecciona una entidad válida.'
      : undefined
  const errorDesde = validarFechaOpcional(filtros.desde)
  const errorHastaBase = validarFechaOpcional(filtros.hasta)
  const errorHasta =
    errorHastaBase ??
    (!errorDesde &&
    filtros.desde &&
    filtros.hasta &&
    filtros.desde > filtros.hasta
      ? 'La fecha Hasta debe ser igual o posterior a Desde.'
      : undefined)

  return {
    usuarioId: errorUsuarioId,
    entidad: errorEntidad,
    desde: errorDesde,
    hasta: errorHasta,
  }
}

export function tieneErroresFiltrosAuditoria(
  errores: ErroresFiltrosAuditoria,
): boolean {
  return Boolean(
    errores.usuarioId || errores.entidad || errores.desde || errores.hasta,
  )
}

export function construirRutaAuditoria(filtros: FiltrosAuditoria): string {
  const normalizados = normalizarFiltrosAuditoria(filtros)
  const params = new URLSearchParams()
  if (normalizados.usuarioId) params.set('usuarioId', normalizados.usuarioId)
  if (normalizados.entidad) params.set('entidad', normalizados.entidad)
  if (normalizados.desde) params.set('desde', normalizados.desde)
  if (normalizados.hasta) params.set('hasta', normalizados.hasta)
  const query = params.toString()
  return query ? `${RUTA_AUDITORIA}?${query}` : RUTA_AUDITORIA
}

function respuestaInvalida(): never {
  throw new Error(MENSAJE_RESPUESTA_INVALIDA)
}

function validarRegistroAuditoria(raw: unknown): RegistroAuditoria {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    respuestaInvalida()
  }
  const dato = raw as Record<string, unknown>
  if (
    typeof dato.id !== 'string' ||
    !esGuidAuditoriaValido(dato.id) ||
    typeof dato.usuarioId !== 'string' ||
    !esGuidAuditoriaValido(dato.usuarioId) ||
    typeof dato.accion !== 'string' ||
    !dato.accion.trim() ||
    typeof dato.tipoEntidad !== 'string' ||
    !dato.tipoEntidad.trim() ||
    typeof dato.entidadId !== 'string' ||
    !esGuidAuditoriaValido(dato.entidadId) ||
    typeof dato.fechaUtc !== 'string' ||
    typeof dato.valorAnterior !== 'string' ||
    typeof dato.valorNuevo !== 'string'
  ) {
    respuestaInvalida()
  }

  const fechaUtc = normalizarInstanteUtcIso8601(dato.fechaUtc)
  if (!fechaUtc) {
    respuestaInvalida()
  }

  return {
    id: dato.id,
    usuarioId: dato.usuarioId,
    accion: dato.accion.trim(),
    tipoEntidad: dato.tipoEntidad.trim(),
    entidadId: dato.entidadId,
    fechaUtc,
    valorAnterior: dato.valorAnterior,
    valorNuevo: dato.valorNuevo,
  }
}

export function formatearValorAuditoriaTexto(valor: string): string {
  if (!valor.trim()) {
    return 'Sin valor registrado'
  }
  try {
    const parsed: unknown = JSON.parse(valor)
    return JSON.stringify(parsed, null, 2)
  } catch {
    return valor
  }
}

type Opciones = Pick<HttpRequestOptions, 'signal' | 'fetchImpl' | 'config'>

export async function consultarAuditoria(
  filtros: FiltrosAuditoria = FILTROS_AUDITORIA_VACIOS,
  opciones: Opciones = {},
): Promise<RegistroAuditoria[]> {
  const errores = validarFiltrosAuditoria(filtros)
  if (tieneErroresFiltrosAuditoria(errores)) {
    throw new Error('Los filtros de auditoría no son válidos.')
  }

  const ruta = construirRutaAuditoria(filtros)
  const raw = await httpRequest(ruta, {
    ...opciones,
    method: 'GET',
    auth: true,
    expectedStatus: 200,
  })

  if (!Array.isArray(raw)) {
    respuestaInvalida()
  }

  return raw.map((item) => validarRegistroAuditoria(item))
}

export function mensajeErrorAuditoria(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 400) {
      return 'El servidor rechazó los filtros de consulta.'
    }
    if (error.status === 401) {
      return 'Tu sesión venció. Inicia sesión de nuevo.'
    }
    if (error.status === 403) {
      return 'No tienes permiso para consultar el historial de auditoría.'
    }
    if (error.kind === 'network' || (error.status ?? 0) >= 500) {
      return error.message
    }
  }
  if (error instanceof Error && error.message === MENSAJE_RESPUESTA_INVALIDA) {
    return MENSAJE_RESPUESTA_INVALIDA
  }
  return 'No se pudo consultar el historial de auditoría.'
}
