import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react'
import { useAuth } from '../../auth/AuthContext.ts'
import { getSessionToken } from '../../../shared/api/httpClient.ts'
import { formatearInstanteSantoDomingo } from '../../permisos/types/permisos.ts'
import {
  ejecutarConsultaDocumentosVisibles,
  ejecutarDescargarContenidoDocumento,
  ejecutarEliminarDocumento,
  ejecutarSubirDocumento,
  iniciarDescargaBlobConLimpieza,
} from '../documentosService.ts'
import {
  esDocumentoPropio,
  formatearTamanoBytes,
  LONGITUD_MAXIMA_NOMBRE_DOCUMENTO,
  puedeGestionarDocumento,
  validarArchivoParaSubida,
  type DocumentoItem,
  type ErrorDocumentosClasificado,
} from '../types/documentos.ts'

interface ResumenEliminacionDocumento {
  readonly id: string
  readonly nombreOriginal: string
  readonly mensaje: string
}

interface ResumenDescargaDocumento {
  readonly id: string
  readonly nombreDescarga: string
  readonly tamanoBytes: number
}

export function DocumentsView() {
  const { usuario } = useAuth()

  const [documentos, setDocumentos] = useState<readonly DocumentoItem[]>([])
  const [cargandoLista, setCargandoLista] = useState(true)
  const [actualizandoManual, setActualizandoManual] = useState(false)
  const [errorLista, setErrorLista] =
    useState<ErrorDocumentosClasificado | null>(null)
  const [mensajeLista, setMensajeLista] = useState<string | null>(null)

  const [archivoSeleccionado, setArchivoSeleccionado] = useState<File | null>(
    null
  )
  const [errorCampoArchivo, setErrorCampoArchivo] = useState<string | null>(
    null
  )
  const [subiendo, setSubiendo] = useState(false)
  const [errorSubida, setErrorSubida] =
    useState<ErrorDocumentosClasificado | null>(null)
  const [ultimoDocumentoSubido, setUltimoDocumentoSubido] =
    useState<DocumentoItem | null>(null)

  const [descargandoId, setDescargandoId] = useState<string | null>(null)
  const [errorOperacionFila, setErrorOperacionFila] =
    useState<ErrorDocumentosClasificado | null>(null)
  const [ultimaDescarga, setUltimaDescarga] =
    useState<ResumenDescargaDocumento | null>(null)

  const [documentoPorEliminar, setDocumentoPorEliminar] =
    useState<DocumentoItem | null>(null)
  const [eliminando, setEliminando] = useState(false)
  const [ultimaEliminacion, setUltimaEliminacion] =
    useState<ResumenEliminacionDocumento | null>(null)

  const cancelarEliminacionRef = useRef<HTMLButtonElement>(null)
  const idConfirmacion = documentoPorEliminar?.id
  useLayoutEffect(() => {
    if (idConfirmacion) cancelarEliminacionRef.current?.focus()
  }, [idConfirmacion])

  const inputArchivoRef = useRef<HTMLInputElement | null>(null)
  const consultaOpIdRef = useRef(0)
  const subidaOpIdRef = useRef(0)
  const subiendoRef = useRef(false)
  const descargaOpIdRef = useRef(0)
  const descargandoIdRef = useRef<string | null>(null)
  const descargaAbortRef = useRef<AbortController | null>(null)
  const liberadoresUrlRef = useRef<Set<() => void>>(new Set())
  const eliminacionOpIdRef = useRef(0)
  const eliminandoRef = useRef(false)
  const montadoRef = useRef(true)

  const liberarUrlsTemporalesPendientes = useCallback(() => {
    for (const liberar of liberadoresUrlRef.current) {
      try {
        liberar()
      } catch {
        // Ignorar errores de revocación de mejor esfuerzo al desmontar.
      }
    }
    liberadoresUrlRef.current.clear()
  }, [])

  const ejecutarCargaDocumentos = useCallback(
    async (opId: number, opciones: { manual?: boolean } = {}) => {
      const respuesta = await ejecutarConsultaDocumentosVisibles({
        sigueActivo: () =>
          montadoRef.current && consultaOpIdRef.current === opId,
      })

      if (
        !montadoRef.current ||
        consultaOpIdRef.current !== opId ||
        respuesta === null
      ) {
        return
      }

      setCargandoLista(false)
      setActualizandoManual(false)

      if (respuesta.documentos) {
        setDocumentos(respuesta.documentos)
        setDocumentoPorEliminar((actual) => {
          if (!actual) {
            return null
          }
          return (
            respuesta.documentos?.find((item) => item.id === actual.id) ?? null
          )
        })
        if (opciones.manual) {
          setMensajeLista(
            'Listado de documentos actualizado desde el servidor.'
          )
        }
        return
      }

      if (respuesta.errorConsulta) {
        setErrorLista(respuesta.errorConsulta)
      }
    },
    []
  )

  const cargarDocumentos = useCallback(
    async (
      opciones: {
        manual?: boolean
        conservarResultadosOperacion?: boolean
      } = {}
    ) => {
      consultaOpIdRef.current += 1
      const opId = consultaOpIdRef.current

      if (opciones.manual) {
        setActualizandoManual(true)
      } else {
        setCargandoLista(true)
      }
      setErrorLista(null)
      setMensajeLista(null)

      if (!opciones.conservarResultadosOperacion) {
        setUltimoDocumentoSubido(null)
        setUltimaDescarga(null)
        setUltimaEliminacion(null)
      }

      await ejecutarCargaDocumentos(opId, { manual: opciones.manual })
    },
    [ejecutarCargaDocumentos]
  )

  useLayoutEffect(() => {
    montadoRef.current = true
    consultaOpIdRef.current += 1
    const opIdInicial = consultaOpIdRef.current
    void ejecutarCargaDocumentos(opIdInicial)

    return () => {
      montadoRef.current = false
      consultaOpIdRef.current += 1
      subidaOpIdRef.current += 1
      subiendoRef.current = false
      descargaOpIdRef.current += 1
      descargandoIdRef.current = null
      if (descargaAbortRef.current) {
        descargaAbortRef.current.abort()
        descargaAbortRef.current = null
      }
      eliminacionOpIdRef.current += 1
      eliminandoRef.current = false
      liberarUrlsTemporalesPendientes()
    }
  }, [ejecutarCargaDocumentos, liberarUrlsTemporalesPendientes])

  if (!usuario) {
    return null
  }

  function handleSeleccionArchivo(event: ChangeEvent<HTMLInputElement>) {
    if (subiendoRef.current) {
      return
    }
    const file = event.target.files?.[0] ?? null
    setArchivoSeleccionado(file)
    setErrorCampoArchivo(null)
    setErrorSubida(null)
  }

  function handleLimpiarSeleccionArchivo() {
    if (subiendoRef.current) {
      return
    }
    setArchivoSeleccionado(null)
    setErrorCampoArchivo(null)
    setErrorSubida(null)
    if (inputArchivoRef.current) {
      inputArchivoRef.current.value = ''
    }
  }

  async function handleSubirDocumento(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (subiendoRef.current) {
      return
    }

    setErrorCampoArchivo(null)
    setErrorSubida(null)
    setUltimoDocumentoSubido(null)
    setMensajeLista(null)

    const validacion = validarArchivoParaSubida(archivoSeleccionado)
    if (!validacion.valido || !archivoSeleccionado) {
      setErrorCampoArchivo(
        validacion.errorArchivo ?? 'Selecciona un archivo válido para subir.'
      )
      return
    }

    subidaOpIdRef.current += 1
    const opId = subidaOpIdRef.current
    subiendoRef.current = true
    setSubiendo(true)

    const archivoObjetivo = archivoSeleccionado

    const respuesta = await ejecutarSubirDocumento(archivoObjetivo, {
      sigueActivo: () => montadoRef.current && subidaOpIdRef.current === opId,
    })

    if (
      !montadoRef.current ||
      subidaOpIdRef.current !== opId ||
      respuesta === null
    ) {
      return
    }

    subiendoRef.current = false
    setSubiendo(false)

    if (respuesta.resultado) {
      setUltimoDocumentoSubido(respuesta.resultado.documento)
      setArchivoSeleccionado(null)
      setErrorCampoArchivo(null)
      if (inputArchivoRef.current) {
        inputArchivoRef.current.value = ''
      }
      await cargarDocumentos({ conservarResultadosOperacion: true })
      return
    }

    if (respuesta.errorSubida) {
      setErrorSubida(respuesta.errorSubida)
      const fieldArchivo =
        respuesta.errorSubida.fieldErrors.archivo?.[0] ??
        respuesta.errorSubida.fieldErrors.Archivo?.[0] ??
        null
      if (fieldArchivo) {
        setErrorCampoArchivo(fieldArchivo)
      }
    }
  }

  async function handleDescargarDocumento(documento: DocumentoItem) {
    if (
      !puedeGestionarDocumento(documento, usuario) ||
      descargandoIdRef.current !== null ||
      eliminandoRef.current ||
      documentoPorEliminar?.id === documento.id
    ) {
      return
    }

    setErrorOperacionFila(null)
    setUltimaDescarga(null)
    setUltimaEliminacion(null)
    setMensajeLista(null)

    descargaOpIdRef.current += 1
    const opId = descargaOpIdRef.current
    descargandoIdRef.current = documento.id
    setDescargandoId(documento.id)

    const abortController = new AbortController()
    descargaAbortRef.current = abortController
    const tokenDescarga = getSessionToken()

    const respuesta = await ejecutarDescargarContenidoDocumento(
      documento.id,
      documento.nombreOriginal,
      {
        sigueActivo: () =>
          montadoRef.current &&
          descargaOpIdRef.current === opId &&
          descargandoIdRef.current === documento.id,
      },
      {
        signal: abortController.signal,
      }
    )

    if (
      !montadoRef.current ||
      descargaOpIdRef.current !== opId ||
      descargandoIdRef.current !== documento.id ||
      getSessionToken() !== tokenDescarga ||
      respuesta === null
    ) {
      return
    }

    descargandoIdRef.current = null
    descargaAbortRef.current = null
    setDescargandoId(null)

    if (respuesta.resultado) {
      let liberarRef: (() => void) | null = null
      const liberar = iniciarDescargaBlobConLimpieza(
        respuesta.resultado.blob,
        respuesta.resultado.nombreDescarga,
        {
          scheduleRevoke: (cb) => {
            setTimeout(() => {
              cb()
              if (liberarRef) {
                liberadoresUrlRef.current.delete(liberarRef)
              }
            }, 0)
          },
        }
      )
      liberarRef = liberar
      liberadoresUrlRef.current.add(liberar)

      setUltimaDescarga({
        id: documento.id,
        nombreDescarga: respuesta.resultado.nombreDescarga,
        tamanoBytes: respuesta.resultado.blob.size,
      })
      return
    }

    if (respuesta.errorDescarga) {
      setErrorOperacionFila(respuesta.errorDescarga)
      if (respuesta.errorDescarga.requiereActualizarListado) {
        await cargarDocumentos({ conservarResultadosOperacion: true })
      }
    }
  }

  function handleIniciarEliminacion(documento: DocumentoItem) {
    if (
      eliminandoRef.current ||
      descargandoIdRef.current === documento.id ||
      !puedeGestionarDocumento(documento, usuario)
    ) {
      return
    }
    setDocumentoPorEliminar(documento)
    setErrorOperacionFila(null)
    setUltimaEliminacion(null)
    setUltimaDescarga(null)
    setMensajeLista(null)
  }

  function handleCancelarConfirmacionEliminacion() {
    if (eliminandoRef.current) {
      return
    }
    const objetivo = documentoPorEliminar
    setDocumentoPorEliminar(null)
    if (objetivo) {
      document.getElementById(`eliminar-documento-${objetivo.id}`)?.focus()
    }
  }

  async function handleConfirmarEliminacion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (
      !documentoPorEliminar ||
      !puedeGestionarDocumento(documentoPorEliminar, usuario) ||
      eliminandoRef.current ||
      descargandoIdRef.current === documentoPorEliminar.id
    ) {
      return
    }

    setErrorOperacionFila(null)
    setUltimaEliminacion(null)
    setUltimaDescarga(null)
    setMensajeLista(null)

    eliminacionOpIdRef.current += 1
    const opId = eliminacionOpIdRef.current
    eliminandoRef.current = true
    setEliminando(true)

    const objetivo = documentoPorEliminar

    const respuesta = await ejecutarEliminarDocumento(objetivo.id, {
      sigueActivo: () =>
        montadoRef.current && eliminacionOpIdRef.current === opId,
    })

    if (
      !montadoRef.current ||
      eliminacionOpIdRef.current !== opId ||
      respuesta === null
    ) {
      return
    }

    eliminandoRef.current = false
    setEliminando(false)

    if (respuesta.resultado) {
      setDocumentoPorEliminar(null)
      setUltimaEliminacion({
        id: objetivo.id,
        nombreOriginal: objetivo.nombreOriginal,
        mensaje: respuesta.resultado.mensaje,
      })
      await cargarDocumentos({ conservarResultadosOperacion: true })
      return
    }

    if (respuesta.errorEliminacion) {
      setErrorOperacionFila(respuesta.errorEliminacion)
      if (respuesta.errorEliminacion.requiereActualizarListado) {
        setDocumentoPorEliminar(null)
        await cargarDocumentos({ conservarResultadosOperacion: true })
      }
    }
  }

  return (
    <section className="page-card" aria-labelledby="documentos-titulo">
      <header className="page-header">
        <p className="page-eyebrow">Documentos · Manejador de archivos</p>
        <h1 id="documentos-titulo">Gestión de documentos</h1>
        <p className="page-description">
          Sube documentos asociados a tu cuenta, consulta los metadatos
          registrados por el servidor, descarga su contenido íntegro y elimina
          lógicamente archivos cuando corresponda (RF-DOC-01 a RF-DOC-04).
        </p>
      </header>

      <section
        className="document-upload-section"
        aria-labelledby="subir-documento-titulo"
      >
        <h2 id="subir-documento-titulo" className="auth-section-title">
          Subir nuevo documento
        </h2>
        <p className="auth-section-desc">
          Selecciona un archivo no vacío con un nombre de hasta{' '}
          {LONGITUD_MAXIMA_NOMBRE_DOCUMENTO} caracteres.
        </p>

        {ultimoDocumentoSubido && (
          <div
            className="alert alert-success"
            role="status"
            data-testid="alerta-exito-subir-documento"
          >
            <strong>Documento subido correctamente:</strong>{' '}
            <code>{ultimoDocumentoSubido.nombreOriginal}</code> (
            {ultimoDocumentoSubido.tipo},{' '}
            {formatearTamanoBytes(ultimoDocumentoSubido.tamanoBytes)} ·{' '}
            {ultimoDocumentoSubido.tamanoBytes} bytes, ID{' '}
            <code>{ultimoDocumentoSubido.id}</code>).
          </div>
        )}

        {errorSubida && (
          <div
            className="alert alert-error"
            role="alert"
            data-testid="alerta-error-subir-documento"
            data-error-category={errorSubida.categoria}
            data-error-status={errorSubida.codigoHttp ?? ''}
          >
            <strong>{errorSubida.titulo}:</strong> {errorSubida.mensaje}
          </div>
        )}

        <form
          className="auth-form document-upload-form"
          onSubmit={handleSubirDocumento}
          noValidate
          aria-busy={subiendo}
          data-testid="form-subir-documento"
        >
          <div className="form-field">
            <label htmlFor="input-archivo-documento">Archivo a subir</label>
            <input
              ref={inputArchivoRef}
              id="input-archivo-documento"
              name="archivo"
              type="file"
              onChange={handleSeleccionArchivo}
              disabled={subiendo}
              aria-invalid={errorCampoArchivo ? 'true' : 'false'}
              aria-describedby={
                errorCampoArchivo
                  ? 'hint-archivo-documento error-archivo-documento'
                  : 'hint-archivo-documento'
              }
              data-testid="input-archivo-documento"
            />
            <p id="hint-archivo-documento" className="field-hint">
              El tamaño máximo lo determina el servidor.
            </p>
            {errorCampoArchivo && (
              <span
                id="error-archivo-documento"
                className="field-error"
                role="alert"
                data-testid="error-campo-archivo-documento"
              >
                {errorCampoArchivo}
              </span>
            )}
          </div>

          {archivoSeleccionado && (
            <dl
              className="created-reservation-summary document-selected-summary"
              data-testid="resumen-archivo-seleccionado"
            >
              <div className="created-reservation-row">
                <dt>Nombre seleccionado</dt>
                <dd data-testid="nombre-archivo-seleccionado">
                  {archivoSeleccionado.name}
                </dd>
              </div>
              <div className="created-reservation-row">
                <dt>Tipo declarado</dt>
                <dd data-testid="tipo-archivo-seleccionado">
                  <code>
                    {archivoSeleccionado.type || 'application/octet-stream'}
                  </code>
                </dd>
              </div>
              <div className="created-reservation-row">
                <dt>Tamaño local</dt>
                <dd data-testid="tamano-archivo-seleccionado">
                  {formatearTamanoBytes(archivoSeleccionado.size)} (
                  {archivoSeleccionado.size} bytes)
                </dd>
              </div>
            </dl>
          )}

          <div className="page-actions document-upload-actions">
            <button
              type="submit"
              className="btn-primary btn-inline"
              disabled={subiendo}
              data-testid="btn-subir-documento"
            >
              {subiendo ? 'Subiendo documento...' : 'Subir documento'}
            </button>
            {archivoSeleccionado && (
              <button
                type="button"
                className="btn-secondary btn-inline"
                onClick={handleLimpiarSeleccionArchivo}
                disabled={subiendo}
                data-testid="btn-limpiar-archivo-documento"
              >
                Quitar selección
              </button>
            )}
          </div>
        </form>
      </section>

      <hr className="auth-divider" />

      {ultimaDescarga && (
        <div
          className="alert alert-success"
          role="status"
          data-testid="alerta-exito-descargar-documento"
        >
          <strong>Descarga iniciada:</strong>{' '}
          <code>{ultimaDescarga.nombreDescarga}</code> (
          {formatearTamanoBytes(ultimaDescarga.tamanoBytes)} ·{' '}
          {ultimaDescarga.tamanoBytes} bytes).
        </div>
      )}

      {ultimaEliminacion && (
        <div
          className="alert alert-success"
          role="status"
          data-testid="alerta-exito-eliminar-documento"
        >
          <strong>
            Documento <code>{ultimaEliminacion.nombreOriginal}</code> eliminado:
          </strong>{' '}
          {ultimaEliminacion.mensaje}
        </div>
      )}

      {errorOperacionFila && (
        <div
          className="alert alert-error"
          role="alert"
          data-testid="alerta-error-operacion-documento"
          data-error-category={errorOperacionFila.categoria}
          data-error-status={errorOperacionFila.codigoHttp ?? ''}
        >
          <strong>{errorOperacionFila.titulo}:</strong>{' '}
          {errorOperacionFila.mensaje}
        </div>
      )}

      {documentoPorEliminar && (
        <section
          className="confirmation-panel"
          aria-labelledby="confirmar-eliminacion-documento-titulo"
          data-testid="panel-confirmacion-eliminar-documento"
        >
          <h2
            id="confirmar-eliminacion-documento-titulo"
            className="auth-section-title"
          >
            Confirmar eliminación lógica de documento
          </h2>
          <p className="auth-section-desc">
            Vas a eliminar lógicamente el documento{' '}
            <strong>{documentoPorEliminar.nombreOriginal}</strong> (ID{' '}
            <code>{documentoPorEliminar.id}</code>, tipo{' '}
            <code>{documentoPorEliminar.tipo}</code>, tamaño{' '}
            {formatearTamanoBytes(documentoPorEliminar.tamanoBytes)} ·{' '}
            {documentoPorEliminar.tamanoBytes} bytes, propietario{' '}
            <code>{documentoPorEliminar.usuarioId}</code>). Al confirmar, el
            documento dejará de aparecer en el listado y ya no podrá
            descargarse.
          </p>

          <form
            className="auth-form"
            onSubmit={handleConfirmarEliminacion}
            noValidate
            aria-busy={eliminando}
          >
            <div className="page-actions">
              <button
                type="submit"
                className="btn-primary btn-inline"
                disabled={
                  eliminando || descargandoId === documentoPorEliminar.id
                }
                data-testid="btn-confirmar-eliminar-documento"
              >
                {eliminando
                  ? 'Eliminando documento...'
                  : 'Confirmar eliminación'}
              </button>
              <button
                type="button"
                className="btn-secondary btn-inline"
                onClick={handleCancelarConfirmacionEliminacion}
                disabled={eliminando}
                ref={cancelarEliminacionRef}
                data-testid="btn-cancelar-eliminar-documento"
              >
                Volver sin eliminar
              </button>
            </div>
          </form>
        </section>
      )}

      <section aria-labelledby="documentos-listado-titulo">
        <div className="section-toolbar">
          <div>
            <h2 id="documentos-listado-titulo" className="auth-section-title">
              Documentos disponibles
            </h2>
            <p className="auth-section-desc">
              Datos consultados desde <code>GET /api/documentos</code>. La fecha
              de subida UTC se presenta en <code>America/Santo_Domingo</code>.
            </p>
          </div>

          <button
            type="button"
            className="btn-secondary btn-inline"
            onClick={() => {
              void cargarDocumentos({ manual: true })
            }}
            disabled={
              cargandoLista ||
              actualizandoManual ||
              subiendo ||
              eliminando ||
              descargandoId !== null
            }
            data-testid="btn-actualizar-documentos"
          >
            {actualizandoManual || cargandoLista
              ? 'Actualizando listado...'
              : 'Actualizar listado'}
          </button>
        </div>

        {mensajeLista && (
          <div
            className="alert alert-success"
            role="status"
            data-testid="alerta-lista-documentos"
          >
            <strong>Listado sincronizado:</strong> {mensajeLista}
          </div>
        )}

        {errorLista && (
          <div
            className="alert alert-error"
            role="alert"
            data-testid="alerta-error-lista-documentos"
            data-error-category={errorLista.categoria}
          >
            <strong>{errorLista.titulo}:</strong> {errorLista.mensaje}
          </div>
        )}

        {cargandoLista ? (
          <div
            className="empty-state-box"
            role="status"
            aria-live="polite"
            data-testid="estado-carga-documentos"
          >
            Cargando listado de documentos...
          </div>
        ) : documentos.length === 0 ? (
          <div
            className="empty-state-box"
            role="status"
            data-testid="estado-vacio-documentos"
          >
            <p className="empty-state-text">
              No hay documentos activos disponibles para mostrar en este
              momento.
            </p>
          </div>
        ) : (
          <div className="table-responsive" aria-busy={actualizandoManual}>
            <table
              className="data-table"
              aria-label="Documentos visibles del sistema"
              data-testid="tabla-documentos"
            >
              <thead>
                <tr>
                  <th scope="col">Nombre original</th>
                  <th scope="col">Tipo</th>
                  <th scope="col">Tamaño</th>
                  <th scope="col">Subido en (Santo Domingo)</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Propietario (usuarioId)</th>
                  <th scope="col">ID de documento</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {documentos.map((item) => {
                  const esPropio = esDocumentoPropio(item, usuario.id)
                  const puedeGestionar = puedeGestionarDocumento(item, usuario)
                  const descargandoEste = descargandoId === item.id
                  const otraDescargaEnCurso =
                    descargandoId !== null && descargandoId !== item.id
                  const seleccionadoParaEliminar =
                    documentoPorEliminar?.id === item.id
                  const eliminandoEste = seleccionadoParaEliminar && eliminando

                  return (
                    <tr
                      key={item.id}
                      data-testid={`fila-documento-${item.id}`}
                      data-propietario-id={item.usuarioId}
                    >
                      <td data-label="Nombre original">
                        <strong
                          data-testid={`nombre-documento-${item.id}`}
                          className="document-filename-text"
                        >
                          {item.nombreOriginal}
                        </strong>
                      </td>
                      <td data-label="Tipo">
                        <code data-testid={`tipo-documento-${item.id}`}>
                          {item.tipo}
                        </code>
                      </td>
                      <td data-label="Tamaño">
                        <span data-testid={`tamano-documento-${item.id}`}>
                          {formatearTamanoBytes(item.tamanoBytes)}
                        </span>
                        <span className="cell-subtext">
                          <code>{item.tamanoBytes} bytes</code>
                        </span>
                      </td>
                      <td data-label="Subido en (Santo Domingo)">
                        <time
                          dateTime={item.fechaSubidaUtc}
                          data-testid={`fecha-documento-${item.id}`}
                        >
                          {formatearInstanteSantoDomingo(item.fechaSubidaUtc)}
                        </time>
                      </td>
                      <td data-label="Estado">
                        <span
                          className={
                            item.eliminado
                              ? 'status-badge status-badge-error'
                              : 'status-badge status-badge-success'
                          }
                          data-testid={`estado-documento-${item.id}`}
                        >
                          {item.eliminado ? 'Eliminado' : 'Activo'}
                        </span>
                      </td>
                      <td data-label="Propietario (usuarioId)">
                        <code>{item.usuarioId}</code>
                        {esPropio && (
                          <span
                            className="own-request-badge"
                            data-testid={`etiqueta-propio-documento-${item.id}`}
                          >
                            Tu documento
                          </span>
                        )}
                      </td>
                      <td data-label="ID de documento">
                        <code>{item.id}</code>
                      </td>
                      <td data-label="Acciones">
                        {puedeGestionar ? (
                          <div className="table-actions-cell">
                            <div className="table-actions-row">
                              <button
                                type="button"
                                className="btn-secondary btn-inline btn-sm"
                                disabled={
                                  descargandoEste ||
                                  otraDescargaEnCurso ||
                                  eliminando ||
                                  seleccionadoParaEliminar
                                }
                                onClick={() => {
                                  void handleDescargarDocumento(item)
                                }}
                                data-testid={`btn-descargar-documento-${item.id}`}
                              >
                                {descargandoEste
                                  ? 'Descargando...'
                                  : 'Descargar'}
                              </button>
                              <button
                                type="button"
                                className="btn-secondary btn-inline btn-sm"
                                disabled={
                                  eliminando ||
                                  descargandoEste ||
                                  otraDescargaEnCurso
                                }
                                aria-pressed={seleccionadoParaEliminar}
                                onClick={() => handleIniciarEliminacion(item)}
                                id={`eliminar-documento-${item.id}`}
                                data-testid={`btn-eliminar-documento-${item.id}`}
                              >
                                {eliminandoEste ? 'Eliminando...' : 'Eliminar'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <span
                            className="terminal-state-note"
                            data-testid={`sin-acciones-documento-${item.id}`}
                          >
                            Solo propietario o Administrador
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  )
}
