import { ApiError } from '../../../shared/api/apiError.ts'
import {
  esAdministrador,
  esIdentificadorUsuarioValido,
  type UsuarioAutenticado,
} from '../../auth/types/auth.ts'
import { normalizarInstanteUtcIso8601 } from '../../permisos/types/permisos.ts'

/**
 * Límites y constantes verificados en el código fuente del backend:
 * - `Documento.LongitudMaximaNombreOriginal = 260`
 * - `Documento.LongitudMaximaTipo = 200`
 * - `SubirDocumentoService.LimitePredeterminadoBytes = 10 * 1024 * 1024` (10_485_760 bytes = 10 MiB),
 *   coincidente con `appsettings.json` (`Documentos:TamanioMaximoBytes = 10485760`) y `docker-compose.yml`.
 */
export const LONGITUD_MAXIMA_NOMBRE_DOCUMENTO = 260
export const LONGITUD_MAXIMA_TIPO_DOCUMENTO = 200
export const LIMITE_PREDETERMINADO_DOCUMENTO_BYTES = 10 * 1024 * 1024
export const CAMPO_FORM_ARCHIVO_DOCUMENTO = 'archivo'
export const NOMBRE_RESPALDO_DESCARGA_DOCUMENTO = 'documento.bin'

/**
 * Proyección real de lectura y subida devuelta por `DocumentosController.Proyectar`:
 * - `GET /api/documentos`
 * - `POST /api/documentos`
 *
 * El servidor no expone `contenidoId` ni `eliminadoEnUtc` en esta proyección.
 */
export interface DocumentoItem {
  readonly id: string
  readonly nombreOriginal: string
  readonly tipo: string
  readonly tamanoBytes: number
  readonly fechaSubidaUtc: string
  readonly usuarioId: string
  readonly eliminado: boolean
}

export interface ResultadoSubidaDocumento {
  readonly documento: DocumentoItem
}

export interface ResultadoDescargaDocumento {
  readonly documentoId: string
  readonly blob: Blob
  readonly nombreDescarga: string
  readonly contentType: string | null
}

export interface ResultadoEliminacionDocumento {
  readonly documentoId: string
  readonly mensaje: string
}

export type CategoriaErrorDocumentos =
  | 'tamano_excedido'
  | 'almacenamiento_no_disponible'
  | 'acceso_denegado'
  | 'documento_no_encontrado'
  | 'validacion'
  | 'sesion_expirada'
  | 'conexion'
  | 'servidor'

export interface ErrorDocumentosClasificado {
  readonly categoria: CategoriaErrorDocumentos
  readonly codigoHttp: number | null
  readonly titulo: string
  readonly mensaje: string
  readonly fieldErrors: Record<string, string[]>
  readonly requiereActualizarListado: boolean
}

function esIdDocumentoValido(valor: unknown): valor is string {
  return esIdentificadorUsuarioValido(valor) &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(valor)
}

export function tieneCaracteresDeControl(valor: string): boolean {
  for (let i = 0; i < valor.length; i += 1) {
    const code = valor.charCodeAt(i)
    if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) {
      return true
    }
  }
  return false
}

/**
 * Valida que el nombre original de un archivo cumpla las reglas confirmadas en
 * `SubirDocumentoService.ValidarNombre`:
 * - Obligatorio tras recortar bordes.
 * - Máximo 260 caracteres (`Documento.LongitudMaximaNombreOriginal`).
 * - No puede ser `.` ni `..`, ni contener separadores de ruta (`/`, `\`, `:`),
 *   caracteres inválidos de nombre de archivo ni caracteres de control.
 */
export function validarNombreArchivoDocumento(nombreOriginal: string): string | null {
  const nombre = nombreOriginal.trim()
  if (nombre.length === 0) {
    return 'El nombre del archivo es obligatorio.'
  }
  if (nombre.length > LONGITUD_MAXIMA_NOMBRE_DOCUMENTO) {
    return `El nombre del archivo no puede superar ${LONGITUD_MAXIMA_NOMBRE_DOCUMENTO} caracteres.`
  }
  if (
    nombre === '.' ||
    nombre === '..' ||
    /[/:\\]/.test(nombre) ||
    tieneCaracteresDeControl(nombre)
  ) {
    return 'El nombre del archivo no es válido.'
  }
  return null
}

export interface ArchivoSeleccionadoInput {
  readonly name: string
  readonly size: number
  readonly type?: string
}

export interface ValidacionArchivoSubida {
  readonly valido: boolean
  readonly errorArchivo: string | null
}

/**
 * Valida localmente el archivo seleccionado antes de enviarlo por `POST /api/documentos`,
 * aplicando únicamente las restricciones confirmadas en `SubirDocumentoService` y `Documento`:
 * - Archivo seleccionado obligatorio.
 * - Tamaño mayor que 0 bytes (`"El archivo está vacío."`).
 * - Tamaño no mayor al límite confirmado (`10 MiB = 10_485_760 bytes` por defecto; el servidor mantiene la validación definitiva).
 * - Nombre original de hasta 260 caracteres sin separadores de ruta ni caracteres de control.
 * - Tipo MIME (cuando el navegador lo informa) de hasta 200 caracteres sin caracteres de control.
 */
export function validarArchivoParaSubida(
  archivo: ArchivoSeleccionadoInput | null | undefined,
  limiteBytes?: number
): ValidacionArchivoSubida {
  if (!archivo) {
    return {
      valido: false,
      errorArchivo: 'Selecciona un archivo para subir.',
    }
  }

  const errorNombre = validarNombreArchivoDocumento(archivo.name)
  if (errorNombre) {
    return {
      valido: false,
      errorArchivo: errorNombre,
    }
  }

  if (
    typeof archivo.size !== 'number' ||
    !Number.isFinite(archivo.size) ||
    archivo.size <= 0
  ) {
    return {
      valido: false,
      errorArchivo: 'El archivo está vacío. Selecciona un archivo con contenido.',
    }
  }

  if (limiteBytes !== undefined && limiteBytes > 0 && archivo.size > limiteBytes) {
    return {
      valido: false,
      errorArchivo: `El archivo supera el tamaño máximo permitido de ${formatearTamanoBytes(limiteBytes)} (${limiteBytes} bytes).`,
    }
  }

  const tipoDeclarado = (archivo.type ?? '').trim()
  if (tipoDeclarado.length > LONGITUD_MAXIMA_TIPO_DOCUMENTO) {
    return {
      valido: false,
      errorArchivo: `El tipo del archivo no puede superar ${LONGITUD_MAXIMA_TIPO_DOCUMENTO} caracteres.`,
    }
  }
  if (tipoDeclarado.length > 0 && tieneCaracteresDeControl(tipoDeclarado)) {
    return {
      valido: false,
      errorArchivo: 'El tipo del archivo no es válido.',
    }
  }

  return {
    valido: true,
    errorArchivo: null,
  }
}

/**
 * Valida en tiempo de ejecución la proyección devuelta por `GET /api/documentos`
 * y `POST /api/documentos` (`DocumentosController.Proyectar`).
 */
export function validarDocumentoItem(data: unknown): DocumentoItem {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('El elemento de documento no es un objeto válido.')
  }

  const record = data as Record<string, unknown>

  if (!esIdDocumentoValido(record.id)) {
    throw new Error('El documento no contiene un identificador id válido.')
  }

  const nombreOriginal =
    typeof record.nombreOriginal === 'string'
      ? record.nombreOriginal.trim()
      : ''
  if (
    !nombreOriginal ||
    nombreOriginal.length > LONGITUD_MAXIMA_NOMBRE_DOCUMENTO ||
    tieneCaracteresDeControl(nombreOriginal)
  ) {
    throw new Error('El documento no contiene un nombreOriginal válido.')
  }

  const tipo = typeof record.tipo === 'string' ? record.tipo.trim() : ''
  if (
    !tipo ||
    tipo.length > LONGITUD_MAXIMA_TIPO_DOCUMENTO ||
    tieneCaracteresDeControl(tipo)
  ) {
    throw new Error('El documento no contiene un tipo válido.')
  }

  const tamanoBytes = record.tamanoBytes
  if (
    typeof tamanoBytes !== 'number' ||
    !Number.isSafeInteger(tamanoBytes) ||
    tamanoBytes <= 0
  ) {
    throw new Error(
      'El documento no contiene un tamanoBytes entero positivo válido.'
    )
  }

  const fechaSubidaRaw =
    typeof record.fechaSubidaUtc === 'string' ? record.fechaSubidaUtc : ''
  const fechaSubidaUtc = normalizarInstanteUtcIso8601(fechaSubidaRaw)
  if (!fechaSubidaUtc) {
    throw new Error(
      'El documento no contiene una fechaSubidaUtc ISO-8601 válida.'
    )
  }

  if (!esIdDocumentoValido(record.usuarioId)) {
    throw new Error(
      'El documento no contiene un identificador usuarioId válido.'
    )
  }

  if (typeof record.eliminado !== 'boolean') {
    throw new Error(
      'El documento no contiene un indicador booleano eliminado válido.'
    )
  }

  return {
    id: record.id.trim(),
    nombreOriginal,
    tipo,
    tamanoBytes,
    fechaSubidaUtc,
    usuarioId: record.usuarioId.trim(),
    eliminado: record.eliminado,
  }
}

export function validarListaDocumentos(data: unknown): readonly DocumentoItem[] {
  if (!Array.isArray(data)) {
    throw new Error('La respuesta del listado de documentos no es un arreglo.')
  }

  return data.map((item) => validarDocumentoItem(item))
}

/**
 * Determina si un documento pertenece al usuario autenticado actual.
 */
export function esDocumentoPropio(
  documento: Pick<DocumentoItem, 'usuarioId'>,
  usuarioIdActual: string | null | undefined
): boolean {
  if (!usuarioIdActual) {
    return false
  }
  const actual = usuarioIdActual.trim().toLowerCase()
  const propietario = documento.usuarioId.trim().toLowerCase()
  return actual !== '' && actual === propietario
}

/**
 * Determina si el usuario en sesión puede descargar y eliminar un documento
 * según el contrato (`ActorDocumento.PuedeGestionar`: propietario o `Administrador`).
 * La autorización definitiva siempre la aplica el backend (RD-06).
 */
export function puedeGestionarDocumento(
  documento: Pick<DocumentoItem, 'usuarioId' | 'eliminado'>,
  usuario: UsuarioAutenticado | null | undefined
): boolean {
  if (!usuario || documento.eliminado) {
    return false
  }
  return esAdministrador(usuario) || esDocumentoPropio(documento, usuario.id)
}

/**
 * Formatea un tamaño en bytes a una representación legible en español (`B`, `KiB`, `MiB`),
 * útil para acompañar el valor exacto en bytes devuelto por la API (`tamanoBytes`).
 */
export function formatearTamanoBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '0 B'
  }
  if (bytes < 1024) {
    return `${bytes} B`
  }
  const kib = bytes / 1024
  if (kib < 1024) {
    return `${kib.toFixed(kib >= 100 ? 0 : 1)} KiB`
  }
  const mib = kib / 1024
  return `${mib.toFixed(mib >= 100 ? 0 : 2)} MiB`
}

/**
 * Extrae el nombre de archivo sugerido en la cabecera `Content-Disposition`
 * (soportando `filename*=UTF-8''...` según RFC 5987 y `filename="..."`).
 */
export function extraerNombreDeContentDisposition(
  contentDisposition: string | null | undefined
): string | null {
  if (!contentDisposition || typeof contentDisposition !== 'string') {
    return null
  }

  const rfc5987Match = /filename\*\s*=\s*UTF-8''([^;\r\n]+)/i.exec(
    contentDisposition
  )
  if (rfc5987Match?.[1]) {
    const rawEncoded = rfc5987Match[1].trim().replace(/^"(.*)"$/, '$1')
    try {
      const decoded = decodeURIComponent(rawEncoded).trim()
      if (decoded) {
        return decoded
      }
    } catch {
      // Si la codificación porcentual es inválida, continúa con el parámetro filename estándar.
    }
  }

  const quotedMatch = /filename\s*=\s*"((?:\\"|[^"\r\n])+)"/i.exec(
    contentDisposition
  )
  if (quotedMatch?.[1]) {
    const unescaped = quotedMatch[1].replace(/\\"/g, '"').trim()
    if (unescaped) {
      return unescaped
    }
  }

  const unquotedMatch = /filename\s*=\s*([^;\s\r\n]+)/i.exec(contentDisposition)
  if (unquotedMatch?.[1]) {
    const trimmed = unquotedMatch[1].trim()
    if (trimmed) {
      return trimmed
    }
  }

  return null
}

/**
 * Sanitiza un nombre de archivo candidato eliminando cualquier separador de ruta,
 * caracteres de control o reservados del sistema de archivos, y devuelve null si
 * el resultado queda vacío o es `.` / `..`.
 */
export function sanitizarNombreArchivoDescarga(
  candidato: string | null | undefined
): string | null {
  if (typeof candidato !== 'string') {
    return null
  }

  let limpio = ''
  for (let i = 0; i < candidato.length; i += 1) {
    const ch = candidato[i]!
    const code = candidato.charCodeAt(i)
    if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) {
      continue
    }
    if ('/\\:<>:"|?*'.includes(ch)) {
      limpio += '_'
    } else {
      limpio += ch
    }
  }

  limpio = limpio.trim().slice(0, LONGITUD_MAXIMA_NOMBRE_DOCUMENTO).replace(/[. ]+$/, '')
  if (!limpio || limpio === '.' || limpio === '..') {
    return null
  }

  if (/^(?:CON|PRN|AUX|NUL|COM[1-9\u00b9\u00b2\u00b3]|LPT[1-9\u00b9\u00b2\u00b3])(?:\.|$)/i.test(limpio)) {
    return null
  }
  return limpio
}

/**
 * Resuelve un nombre de descarga seguro a partir de `Content-Disposition`,
 * del `nombreOriginal` del contrato o de un nombre de respaldo (`documento-<id>.bin` / `documento.bin`).
 */
export function resolverNombreSeguroDescarga(opciones: {
  readonly nombreContrato?: string | null
  readonly contentDisposition?: string | null
  readonly documentoId?: string | null
}): string {
  const desdeHeader = sanitizarNombreArchivoDescarga(
    extraerNombreDeContentDisposition(opciones.contentDisposition)
  )
  if (desdeHeader) {
    return desdeHeader
  }

  const desdeContrato = sanitizarNombreArchivoDescarga(opciones.nombreContrato)
  if (desdeContrato) {
    return desdeContrato
  }

  const idLimpio = sanitizarNombreArchivoDescarga(opciones.documentoId)
  if (idLimpio) {
    return `documento-${idLimpio}.bin`
  }

  return NOMBRE_RESPALDO_DESCARGA_DOCUMENTO
}

export function clasificarErrorConsultaDocumentos(
  error: unknown
): ErrorDocumentosClasificado {
  if (error instanceof ApiError) {
    if (error.kind === 'unauthorized') {
      return {
        categoria: 'sesion_expirada',
        codigoHttp: error.status,
        titulo: 'Sesión expirada',
        mensaje: error.message,
        fieldErrors: {},
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'forbidden') {
      return {
        categoria: 'acceso_denegado',
        codigoHttp: error.status,
        titulo: 'Acceso denegado al listado de documentos',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'network' || error.kind === 'service_unavailable') {
      return {
        categoria: 'conexion',
        codigoHttp: error.status,
        titulo: 'Error de conexión al consultar documentos',
        mensaje: error.message,
        fieldErrors: {},
        requiereActualizarListado: false,
      }
    }

    return {
      categoria: 'servidor',
      codigoHttp: error.status,
      titulo: 'No se pudieron cargar los documentos',
      mensaje: error.message,
      fieldErrors: {},
      requiereActualizarListado: false,
    }
  }

  return {
    categoria: 'servidor',
    codigoHttp: null,
    titulo: 'No se pudieron cargar los documentos',
    mensaje:
      'La respuesta del servidor no coincide con el contrato esperado de documentos.',
    fieldErrors: {},
    requiereActualizarListado: false,
  }
}

export function clasificarErrorSubirDocumento(
  error: unknown
): ErrorDocumentosClasificado {
  if (error instanceof ApiError) {
    if (error.kind === 'unauthorized') {
      return {
        categoria: 'sesion_expirada',
        codigoHttp: error.status,
        titulo: 'Sesión expirada',
        mensaje: error.message,
        fieldErrors: {},
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'payload_too_large' || error.status === 413) {
      return {
        categoria: 'tamano_excedido',
        codigoHttp: error.status ?? 413,
        titulo: 'El archivo supera el tamaño máximo permitido (413)',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'forbidden') {
      return {
        categoria: 'acceso_denegado',
        codigoHttp: error.status,
        titulo: 'Sin autorización para subir documentos',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'validation' || error.status === 400) {
      return {
        categoria: 'validacion',
        codigoHttp: error.status,
        titulo: 'Archivo o datos de subida inválidos',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'service_unavailable' || error.status === 503) {
      return {
        categoria: 'almacenamiento_no_disponible',
        codigoHttp: error.status ?? 503,
        titulo: 'Almacenamiento temporalmente no disponible (503)',
        mensaje: error.message,
        fieldErrors: {},
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'network') {
      return {
        categoria: 'conexion',
        codigoHttp: error.status,
        titulo: 'Error de conexión durante la subida',
        mensaje: error.message,
        fieldErrors: {},
        requiereActualizarListado: false,
      }
    }

    return {
      categoria: 'servidor',
      codigoHttp: error.status,
      titulo: 'No se pudo subir el documento',
      mensaje: error.message,
      fieldErrors: {},
      requiereActualizarListado: false,
    }
  }

  return {
    categoria: 'servidor',
    codigoHttp: null,
    titulo: 'No se pudo subir el documento',
    mensaje:
      'Ocurrió un error inesperado al procesar la respuesta de subida del documento.',
    fieldErrors: {},
    requiereActualizarListado: false,
  }
}

export function clasificarErrorDescargarDocumento(
  error: unknown
): ErrorDocumentosClasificado {
  if (error instanceof ApiError) {
    if (error.kind === 'unauthorized') {
      return {
        categoria: 'sesion_expirada',
        codigoHttp: error.status,
        titulo: 'Sesión expirada',
        mensaje: error.message,
        fieldErrors: {},
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'forbidden') {
      return {
        categoria: 'acceso_denegado',
        codigoHttp: error.status,
        titulo: 'Sin permisos para descargar este documento',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'not_found') {
      return {
        categoria: 'documento_no_encontrado',
        codigoHttp: error.status,
        titulo: 'Documento o contenido no disponible',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        requiereActualizarListado: true,
      }
    }

    if (error.kind === 'network' || error.kind === 'service_unavailable') {
      return {
        categoria: 'conexion',
        codigoHttp: error.status,
        titulo: 'Error de conexión al descargar el documento',
        mensaje: error.message,
        fieldErrors: {},
        requiereActualizarListado: false,
      }
    }

    return {
      categoria: 'servidor',
      codigoHttp: error.status,
      titulo: 'No se pudo descargar el documento',
      mensaje: error.message,
      fieldErrors: {},
      requiereActualizarListado: false,
    }
  }

  return {
    categoria: 'servidor',
    codigoHttp: null,
    titulo: 'No se pudo descargar el documento',
    mensaje: 'Ocurrió un error inesperado al preparar la descarga del archivo.',
    fieldErrors: {},
    requiereActualizarListado: false,
  }
}

export function clasificarErrorEliminarDocumento(
  error: unknown
): ErrorDocumentosClasificado {
  if (error instanceof ApiError) {
    if (error.kind === 'unauthorized') {
      return {
        categoria: 'sesion_expirada',
        codigoHttp: error.status,
        titulo: 'Sesión expirada',
        mensaje: error.message,
        fieldErrors: {},
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'forbidden') {
      return {
        categoria: 'acceso_denegado',
        codigoHttp: error.status,
        titulo: 'Sin permisos para eliminar este documento',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        requiereActualizarListado: false,
      }
    }

    if (error.kind === 'not_found') {
      return {
        categoria: 'documento_no_encontrado',
        codigoHttp: error.status,
        titulo: 'El documento ya no existe o fue eliminado',
        mensaje: error.message,
        fieldErrors: error.fieldErrors,
        requiereActualizarListado: true,
      }
    }

    if (error.kind === 'network' || error.kind === 'service_unavailable') {
      return {
        categoria: 'conexion',
        codigoHttp: error.status,
        titulo: 'Error de conexión al eliminar el documento',
        mensaje: error.message,
        fieldErrors: {},
        requiereActualizarListado: false,
      }
    }

    return {
      categoria: 'servidor',
      codigoHttp: error.status,
      titulo: 'No se pudo eliminar el documento',
      mensaje: error.message,
      fieldErrors: {},
      requiereActualizarListado: false,
    }
  }

  return {
    categoria: 'servidor',
    codigoHttp: null,
    titulo: 'No se pudo eliminar el documento',
    mensaje: 'Ocurrió un error inesperado al eliminar el documento.',
    fieldErrors: {},
    requiereActualizarListado: false,
  }
}
