import { ApiError } from '../../shared/api/apiError.ts'
import {
  getSessionToken,
  httpRequest,
  httpRequestBinary,
} from '../../shared/api/httpClient.ts'
import type { ApiConfig } from '../../shared/config/env.ts'
import { getSessionSnapshot } from '../auth/sessionStore.ts'
import {
  CAMPO_FORM_ARCHIVO_DOCUMENTO,
  clasificarErrorConsultaDocumentos,
  clasificarErrorDescargarDocumento,
  clasificarErrorEliminarDocumento,
  clasificarErrorSubirDocumento,
  resolverNombreSeguroDescarga,
  validarDocumentoItem,
  validarListaDocumentos,
  type DocumentoItem,
  type ErrorDocumentosClasificado,
  type ResultadoDescargaDocumento,
  type ResultadoEliminacionDocumento,
  type ResultadoSubidaDocumento,
} from './types/documentos.ts'

export interface DocumentosOperationOptions {
  readonly fetchImpl?: typeof fetch
  readonly config?: ApiConfig
  readonly signal?: AbortSignal
}

export interface ContextoOperacionDocumentos {
  readonly sigueActivo: () => boolean
}

function capturarIdentidadSesionActiva(): {
  readonly token: string | null
  readonly usuarioId: string | null
} {
  return {
    token: getSessionToken(),
    usuarioId: getSessionSnapshot().usuario?.id ?? null,
  }
}

function sigueMismaSesionActiva(origen: {
  readonly token: string | null
  readonly usuarioId: string | null
}): boolean {
  if (!origen.token) {
    return false
  }
  const actualToken = getSessionToken()
  if (!actualToken || actualToken !== origen.token) {
    return false
  }
  const actualUsuarioId = getSessionSnapshot().usuario?.id ?? null
  return origen.usuarioId === actualUsuarioId
}

/**
 * Consulta los documentos activos visibles para el usuario autenticado (RF-DOC-02, RD-06).
 * - Invoca `GET /api/documentos` con `auth: true`.
 * - El servidor devuelve documentos propios para `Estandar` y de todos los usuarios para `Administrador`.
 */
export async function consultarDocumentosVisibles(
  options: DocumentosOperationOptions = {}
): Promise<readonly DocumentoItem[]> {
  const raw = await httpRequest<unknown>('/api/documentos', {
    method: 'GET',
    auth: true,
    expectedStatus: 200,
    fetchImpl: options.fetchImpl,
    config: options.config,
    signal: options.signal,
  })

  return validarListaDocumentos(raw)
}

/**
 * Sube un documento mediante `POST /api/documentos` como `multipart/form-data`
 * con el campo `archivo` (RF-DOC-01, RD-06, RD-07).
 * - No serializa el archivo como JSON ni fija manualmente `Content-Type`.
 * - Nunca envía `usuarioId`, `tamanoBytes`, `fechaSubidaUtc` ni `contenidoId` como autoridad.
 */
export async function subirDocumento(
  archivo: File | Blob,
  nombreArchivo?: string,
  options: DocumentosOperationOptions = {}
): Promise<ResultadoSubidaDocumento> {
  const formData = new FormData()
  if (nombreArchivo !== undefined) {
    formData.append(CAMPO_FORM_ARCHIVO_DOCUMENTO, archivo, nombreArchivo)
  } else {
    formData.append(CAMPO_FORM_ARCHIVO_DOCUMENTO, archivo)
  }

  const raw = await httpRequest<unknown>('/api/documentos', {
    method: 'POST',
    auth: true,
    expectedStatus: 201,
    body: formData,
    fetchImpl: options.fetchImpl,
    config: options.config,
    signal: options.signal,
  })

  return {
    documento: validarDocumentoItem(raw),
  }
}

/**
 * Descarga el contenido binario de un documento mediante `GET /api/documentos/{id}/contenido`
 * con `auth: true` (RF-DOC-03, RD-06, RD-08).
 * - Los errores HTTP (`401`, `403`, `404`, `5xx`) se procesan antes de convertir la respuesta en `Blob`.
 * - Resuelve un nombre seguro a partir de `Content-Disposition`, `nombreOriginal` del contrato o un respaldo.
 */
export async function descargarContenidoDocumento(
  documentoId: string,
  nombreContrato?: string | null,
  options: DocumentosOperationOptions = {}
): Promise<ResultadoDescargaDocumento> {
  const idNormalizado = documentoId.trim()
  const idEncoded = encodeURIComponent(idNormalizado)

  const respuesta = await httpRequestBinary(
    `/api/documentos/${idEncoded}/contenido`,
    {
      method: 'GET',
      auth: true,
      fetchImpl: options.fetchImpl,
      config: options.config,
      signal: options.signal,
    }
  )

  if (respuesta.status !== 200 || respuesta.blob.size === 0) {
    throw new Error('La respuesta no contiene el archivo esperado.')
  }

  const nombreDescarga = resolverNombreSeguroDescarga({
    nombreContrato,
    contentDisposition: respuesta.contentDisposition,
    documentoId: idNormalizado,
  })

  return {
    documentoId: idNormalizado,
    blob: respuesta.blob,
    nombreDescarga,
    contentType: respuesta.contentType,
  }
}

/**
 * Elimina lógicamente un documento mediante `DELETE /api/documentos/{id}` con `auth: true` (RF-DOC-04, RD-04, RD-06).
 * - El servidor devuelve `204 No Content`.
 */
export async function eliminarDocumento(
  documentoId: string,
  options: DocumentosOperationOptions = {}
): Promise<ResultadoEliminacionDocumento> {
  const idNormalizado = documentoId.trim()
  const idEncoded = encodeURIComponent(idNormalizado)

  await httpRequest<undefined>(`/api/documentos/${idEncoded}`, {
    method: 'DELETE',
    auth: true,
    expectedStatus: 204,
    fetchImpl: options.fetchImpl,
    config: options.config,
    signal: options.signal,
  })

  return {
    documentoId: idNormalizado,
    mensaje: 'El documento fue eliminado y ya no está disponible.',
  }
}

export interface EntornoDescargaNavegador {
  readonly createObjectURL: (blob: Blob) => string
  readonly revokeObjectURL: (url: string) => void
  readonly scheduleRevoke?: (callback: () => void) => void
  readonly triggerDownloadAnchor?: (url: string, fileName: string) => void
}

function dispararEnlaceDescargaDom(objectUrl: string, nombreArchivo: string): void {
  if (typeof document === 'undefined' || !document.body) {
    return
  }
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = nombreArchivo
  anchor.rel = 'noopener'
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  try {
    anchor.click()
  } finally {
    anchor.remove()
  }
}

/**
 * Inicia la descarga de un `Blob` en el navegador mediante una URL temporal de objeto
 * y garantiza la liberación (`revokeObjectURL`) tanto después de iniciar la descarga
 * como si se solicita limpieza anticipada al desmontar la vista o cambiar de sesión.
 * Nunca renderiza el contenido del documento como HTML dentro de la aplicación.
 */
export function iniciarDescargaBlobConLimpieza(
  blob: Blob,
  nombreSugerido: string,
  entorno?: Partial<EntornoDescargaNavegador>
): () => void {
  const createUrl =
    entorno?.createObjectURL ??
    ((b: Blob) => URL.createObjectURL(b))
  const revokeUrl =
    entorno?.revokeObjectURL ??
    ((u: string) => URL.revokeObjectURL(u))
  const triggerAnchor =
    entorno?.triggerDownloadAnchor ?? dispararEnlaceDescargaDom
  const schedule =
    entorno?.scheduleRevoke ??
    ((cb: () => void) => {
      setTimeout(cb, 0)
    })

  const nombreSeguro = resolverNombreSeguroDescarga({
    nombreContrato: nombreSugerido,
  })
  const objectUrl = createUrl(blob)
  let revocada = false

  const liberar = () => {
    if (revocada) {
      return
    }
    revocada = true
    revokeUrl(objectUrl)
  }

  try {
    triggerAnchor(objectUrl, nombreSeguro)
    schedule(liberar)
  } catch (error) {
    liberar()
    throw error
  }

  return liberar
}

export interface ResultadoConsultaDocumentosCoordinada {
  readonly documentos: readonly DocumentoItem[] | null
  readonly errorConsulta: ErrorDocumentosClasificado | null
}

/**
 * Ejecuta la consulta de documentos visibles (`GET /api/documentos`) protegida contra
 * respuestas obsoletas o cambios/cierre de sesión.
 */
export async function ejecutarConsultaDocumentosVisibles(
  contexto: ContextoOperacionDocumentos,
  options: DocumentosOperationOptions = {}
): Promise<ResultadoConsultaDocumentosCoordinada | null> {
  const sesionOrigen = capturarIdentidadSesionActiva()

  try {
    const documentos = await consultarDocumentosVisibles(options)

    if (!sigueMismaSesionActiva(sesionOrigen) || !contexto.sigueActivo()) {
      return null
    }

    return {
      documentos,
      errorConsulta: null,
    }
  } catch (error) {
    if (error instanceof ApiError && error.kind === 'aborted') {
      return null
    }

    if (!sigueMismaSesionActiva(sesionOrigen) || !contexto.sigueActivo()) {
      return null
    }

    return {
      documentos: null,
      errorConsulta: clasificarErrorConsultaDocumentos(error),
    }
  }
}

export interface ResultadoSubidaDocumentoCoordinada {
  readonly resultado: ResultadoSubidaDocumento | null
  readonly errorSubida: ErrorDocumentosClasificado | null
}

/**
 * Ejecuta la subida de un documento (`POST /api/documentos`) protegida contra respuestas
 * obsoletas o cambio/cierre de sesión. No reintenta automáticamente escrituras.
 */
export async function ejecutarSubirDocumento(
  archivo: File | Blob,
  contexto: ContextoOperacionDocumentos,
  options: DocumentosOperationOptions & { readonly nombreArchivo?: string } = {}
): Promise<ResultadoSubidaDocumentoCoordinada | null> {
  const sesionOrigen = capturarIdentidadSesionActiva()

  try {
    const resultado = await subirDocumento(
      archivo,
      options.nombreArchivo,
      options
    )

    if (!sigueMismaSesionActiva(sesionOrigen) || !contexto.sigueActivo()) {
      return null
    }

    return {
      resultado,
      errorSubida: null,
    }
  } catch (error) {
    if (error instanceof ApiError && error.kind === 'aborted') {
      return null
    }

    if (!sigueMismaSesionActiva(sesionOrigen) || !contexto.sigueActivo()) {
      return null
    }

    return {
      resultado: null,
      errorSubida: clasificarErrorSubirDocumento(error),
    }
  }
}

export interface ResultadoDescargaDocumentoCoordinada {
  readonly resultado: ResultadoDescargaDocumento | null
  readonly errorDescarga: ErrorDocumentosClasificado | null
}

/**
 * Ejecuta la descarga autenticada de un documento (`GET /api/documentos/{id}/contenido`)
 * protegida contra respuestas tardías tras cambio/cierre de sesión o desmontaje.
 * Si la sesión cambia o la vista se desmonta mientras se descargaba, devuelve `null`
 * sin iniciar ninguna descarga en el navegador.
 */
export async function ejecutarDescargarContenidoDocumento(
  documentoId: string,
  nombreContrato: string | null | undefined,
  contexto: ContextoOperacionDocumentos,
  options: DocumentosOperationOptions = {}
): Promise<ResultadoDescargaDocumentoCoordinada | null> {
  const sesionOrigen = capturarIdentidadSesionActiva()

  try {
    const resultado = await descargarContenidoDocumento(
      documentoId,
      nombreContrato,
      options
    )

    if (!sigueMismaSesionActiva(sesionOrigen) || !contexto.sigueActivo()) {
      return null
    }

    return {
      resultado,
      errorDescarga: null,
    }
  } catch (error) {
    if (error instanceof ApiError && error.kind === 'aborted') {
      return null
    }

    if (!sigueMismaSesionActiva(sesionOrigen) || !contexto.sigueActivo()) {
      return null
    }

    return {
      resultado: null,
      errorDescarga: clasificarErrorDescargarDocumento(error),
    }
  }
}

export interface ResultadoEliminacionDocumentoCoordinada {
  readonly resultado: ResultadoEliminacionDocumento | null
  readonly errorEliminacion: ErrorDocumentosClasificado | null
}

/**
 * Ejecuta la eliminación lógica de un documento (`DELETE /api/documentos/{id}`)
 * protegida contra respuestas tardías o cambio/cierre de sesión. No reintenta automáticamente.
 */
export async function ejecutarEliminarDocumento(
  documentoId: string,
  contexto: ContextoOperacionDocumentos,
  options: DocumentosOperationOptions = {}
): Promise<ResultadoEliminacionDocumentoCoordinada | null> {
  const sesionOrigen = capturarIdentidadSesionActiva()

  try {
    const resultado = await eliminarDocumento(documentoId, options)

    if (!sigueMismaSesionActiva(sesionOrigen) || !contexto.sigueActivo()) {
      return null
    }

    return {
      resultado,
      errorEliminacion: null,
    }
  } catch (error) {
    if (error instanceof ApiError && error.kind === 'aborted') {
      return null
    }

    if (!sigueMismaSesionActiva(sesionOrigen) || !contexto.sigueActivo()) {
      return null
    }

    return {
      resultado: null,
      errorEliminacion: clasificarErrorEliminarDocumento(error),
    }
  }
}
