import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { useAuth } from '../../auth/AuthContext.ts'
import { crearOperacionesSesion } from '../../notificaciones/operacionesSesion.ts'
import {
  listarUsuarios,
  type UsuarioAdministrado,
} from '../../usuarios/usuariosService.ts'
import {
  ejecutarConsultaSolicitudesPermiso,
  ejecutarResolverSolicitudPermiso,
} from '../permisosService.ts'
import {
  esSolicitudPropia,
  formatearInstanteSantoDomingo,
  formatearNombrePermisoVisible,
  type ErrorPermisosClasificado,
  type SolicitudPermisoItem,
} from '../types/permisos.ts'

interface AccionPendienteResolucion {
  readonly tipo: 'aprobar' | 'rechazar'
  readonly solicitud: SolicitudPermisoItem
}

interface ResumenUltimaResolucion {
  readonly solicitudId: string
  readonly permisoVisible: string
  readonly tipo: 'aprobar' | 'rechazar'
  readonly estadoFinal: 'Aplicada' | 'Rechazada'
  readonly mensaje: string
  readonly motivoRechazo: string | null
}

function obtenerErrorCampoMotivo(
  fieldErrors: Record<string, string[]>
): string | null {
  for (const [key, messages] of Object.entries(fieldErrors)) {
    const lower = key.toLowerCase()
    if (
      (lower === 'motivo' || lower === 'motivorechazo' || lower === 'reason') &&
      messages.length > 0
    ) {
      return messages[0] ?? null
    }
  }
  return null
}

export function AdminPermissionsView() {
  const { usuario } = useAuth()

  const [solicitudes, setSolicitudes] = useState<readonly SolicitudPermisoItem[]>([])
  const [cargandoLista, setCargandoLista] = useState(true)
  const [actualizandoManual, setActualizandoManual] = useState(false)
  const [errorLista, setErrorLista] = useState<ErrorPermisosClasificado | null>(null)
  const [mensajeLista, setMensajeLista] = useState<string | null>(null)
  const [usuariosPorId, setUsuariosPorId] = useState<
    Readonly<Record<string, UsuarioAdministrado>>
  >({})

  const [accionSeleccionada, setAccionSeleccionada] =
    useState<AccionPendienteResolucion | null>(null)
  const [motivoRechazo, setMotivoRechazo] = useState('')
  const [errorMotivoLocal, setErrorMotivoLocal] = useState<string | null>(null)
  const [resolviendo, setResolviendo] = useState(false)
  const [errorResolucion, setErrorResolucion] =
    useState<ErrorPermisosClasificado | null>(null)
  const [ultimaResolucion, setUltimaResolucion] =
    useState<ResumenUltimaResolucion | null>(null)

  const [operacionesUsuarios] = useState(() => crearOperacionesSesion())
  const consultaOpIdRef = useRef(0)
  const resolucionOpIdRef = useRef(0)
  const resolviendoRef = useRef(false)
  const montadoRef = useRef(true)
  const cancelarConfirmacionBtnRef = useRef<HTMLButtonElement | null>(null)
  const motivoInputRef = useRef<HTMLTextAreaElement | null>(null)
  const disparadorConfirmacionRef = useRef<HTMLButtonElement | null>(null)

  const accionSeleccionadaKey = accionSeleccionada
    ? `${accionSeleccionada.tipo}:${accionSeleccionada.solicitud.id}`
    : null
  const tipoAccionSeleccionada = accionSeleccionada?.tipo ?? null

  useEffect(() => {
    if (!accionSeleccionadaKey) {
      return
    }
    if (tipoAccionSeleccionada === 'rechazar') {
      motivoInputRef.current?.focus()
    } else {
      cancelarConfirmacionBtnRef.current?.focus()
    }
  }, [accionSeleccionadaKey, tipoAccionSeleccionada])

  const ejecutarCargaSolicitudesPendientes = useCallback(
    async (opId: number, opciones: { manual?: boolean } = {}) => {
      const respuesta = await ejecutarConsultaSolicitudesPermiso('pendientes', {
        sigueActivo: () => montadoRef.current && consultaOpIdRef.current === opId,
      })

      if (!montadoRef.current || consultaOpIdRef.current !== opId || respuesta === null) {
        return
      }

      setCargandoLista(false)
      setActualizandoManual(false)

      if (respuesta.solicitudes) {
        setSolicitudes(respuesta.solicitudes)
        if (opciones.manual) {
          setMensajeLista('Listado actualizado.')
        }
        return
      }

      if (respuesta.errorConsulta) {
        setErrorLista(respuesta.errorConsulta)
      }
    },
    []
  )

  const cargarSolicitudesPendientes = useCallback(
    async (
      opciones: { manual?: boolean; conservarResultadoResolucion?: boolean } = {}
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
      if (!opciones.conservarResultadoResolucion) {
        setUltimaResolucion(null)
      }

      await ejecutarCargaSolicitudesPendientes(opId, { manual: opciones.manual })
    },
    [ejecutarCargaSolicitudesPendientes]
  )

  useEffect(() => {
    montadoRef.current = true
    consultaOpIdRef.current += 1
    const opIdInicial = consultaOpIdRef.current
    void ejecutarCargaSolicitudesPendientes(opIdInicial)

    let activo = true
    queueMicrotask(() => {
      if (!activo) return
      void operacionesUsuarios.consultar(
        (signal) => listarUsuarios({ signal }),
        (usuarios) => {
          const mapa: Record<string, UsuarioAdministrado> = {}
          for (const item of usuarios) {
            mapa[item.id.toLowerCase()] = item
          }
          setUsuariosPorId(mapa)
        },
        () => {
          // La resolución de nombres es opcional; si falla, se conservan los IDs.
        }
      )
    })

    return () => {
      activo = false
      montadoRef.current = false
      consultaOpIdRef.current += 1
      resolucionOpIdRef.current += 1
      resolviendoRef.current = false
      operacionesUsuarios.cancelar()
    }
  }, [ejecutarCargaSolicitudesPendientes, operacionesUsuarios])

  if (!usuario) {
    return null
  }

  function handleIniciarResolucion(
    tipo: 'aprobar' | 'rechazar',
    solicitud: SolicitudPermisoItem,
    boton: HTMLButtonElement
  ) {
    if (resolviendoRef.current) {
      return
    }
    if (esSolicitudPropia(solicitud, usuario?.id)) {
      return
    }
    disparadorConfirmacionRef.current = boton
    setAccionSeleccionada({ tipo, solicitud })
    setMotivoRechazo('')
    setErrorMotivoLocal(null)
    setErrorResolucion(null)
    setUltimaResolucion(null)
    setMensajeLista(null)
  }

  function handleCancelarConfirmacion() {
    if (resolviendoRef.current) {
      return
    }
    setAccionSeleccionada(null)
    setMotivoRechazo('')
    setErrorMotivoLocal(null)
    const disparador = disparadorConfirmacionRef.current
    if (disparador?.isConnected) {
      disparador.focus()
    }
  }

  function handleConfirmacionKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape' && !resolviendoRef.current) {
      event.preventDefault()
      handleCancelarConfirmacion()
    }
  }

  async function handleConfirmarResolucion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!accionSeleccionada || resolviendoRef.current) {
      return
    }

    const motivoLimpio = motivoRechazo.trim()
    if (accionSeleccionada.tipo === 'rechazar' && motivoLimpio.length === 0) {
      setErrorMotivoLocal('Ingresa el motivo del rechazo antes de confirmar.')
      motivoInputRef.current?.focus()
      return
    }

    setErrorMotivoLocal(null)
    setErrorResolucion(null)
    setUltimaResolucion(null)
    setMensajeLista(null)

    resolucionOpIdRef.current += 1
    const opId = resolucionOpIdRef.current
    resolviendoRef.current = true
    setResolviendo(true)

    const solicitudObjetivo = accionSeleccionada.solicitud
    const tipoOperacion = accionSeleccionada.tipo

    const respuesta = await ejecutarResolverSolicitudPermiso(
      tipoOperacion === 'aprobar'
        ? {
            tipo: 'aprobar',
            solicitudId: solicitudObjetivo.id,
          }
        : {
            tipo: 'rechazar',
            solicitudId: solicitudObjetivo.id,
            motivo: motivoLimpio,
          },
      {
        sigueActivo: () => montadoRef.current && resolucionOpIdRef.current === opId,
      }
    )

    if (!montadoRef.current || resolucionOpIdRef.current !== opId || respuesta === null) {
      return
    }

    resolviendoRef.current = false
    setResolviendo(false)

    if (respuesta.resultado) {
      setAccionSeleccionada(null)
      setMotivoRechazo('')
      setUltimaResolucion({
        solicitudId: solicitudObjetivo.id,
        permisoVisible: formatearNombrePermisoVisible(solicitudObjetivo.permiso),
        tipo: tipoOperacion,
        estadoFinal: tipoOperacion === 'aprobar' ? 'Aplicada' : 'Rechazada',
        mensaje: respuesta.resultado.mensaje,
        motivoRechazo: tipoOperacion === 'rechazar' ? motivoLimpio : null,
      })
      await cargarSolicitudesPendientes({ conservarResultadoResolucion: true })
      return
    }

    if (respuesta.errorAccion) {
      setErrorResolucion(respuesta.errorAccion)
      if (respuesta.errorAccion.requiereActualizarListado) {
        setAccionSeleccionada(null)
        setMotivoRechazo('')
        await cargarSolicitudesPendientes({ conservarResultadoResolucion: true })
      } else if (
        tipoOperacion === 'rechazar' &&
        obtenerErrorCampoMotivo(respuesta.errorAccion.fieldErrors)
      ) {
        motivoInputRef.current?.focus()
      }
    }
  }

  const errorMotivoServidor = errorResolucion
    ? obtenerErrorCampoMotivo(errorResolucion.fieldErrors)
    : null
  const errorCampoMotivo = errorMotivoLocal ?? errorMotivoServidor
  const solicitanteConfirmacion = accionSeleccionada
    ? usuariosPorId[accionSeleccionada.solicitud.solicitanteId.toLowerCase()]
    : undefined

  return (
    <div className="page-stack" aria-labelledby="admin-permisos-titulo">
      <header className="page-intro">
        <h1 id="admin-permisos-titulo">Gestión de permisos</h1>
        <p className="page-subtitle">
          Revisa las solicitudes pendientes de autorización y decide si aprobarlas o
          rechazarlas.
        </p>
      </header>

      {ultimaResolucion && (
        <div
          className="alert alert-success"
          role="status"
          data-testid="alerta-exito-resolucion-permiso"
        >
          <strong>
            Solicitud de {ultimaResolucion.permisoVisible} resuelta (
            {ultimaResolucion.estadoFinal}):
          </strong>{' '}
          {ultimaResolucion.mensaje}{' '}
          <span className="admin-inline-id">
            ID: <code>{ultimaResolucion.solicitudId}</code>
          </span>
          {ultimaResolucion.motivoRechazo !== null && (
            <p
              className="resolution-reason-preview"
              data-testid="motivo-rechazo-registrado"
            >
              <span>Motivo registrado:</span> {ultimaResolucion.motivoRechazo}
            </p>
          )}
        </div>
      )}

      {errorResolucion && (
        <div
          className="alert alert-error"
          role="alert"
          data-testid="alerta-error-resolucion-permiso"
          data-error-category={errorResolucion.categoria}
        >
          <strong>{errorResolucion.titulo}:</strong> {errorResolucion.mensaje}
        </div>
      )}

      {accionSeleccionada && (
        <section
          className="surface-panel workspace-confirm-panel"
          aria-labelledby="confirmar-resolucion-titulo"
          data-testid="panel-confirmacion-resolucion"
          onKeyDown={handleConfirmacionKeyDown}
        >
          <h2 id="confirmar-resolucion-titulo" className="auth-section-title">
            {accionSeleccionada.tipo === 'aprobar'
              ? 'Confirmar aprobación de permiso'
              : 'Confirmar rechazo de solicitud'}
          </h2>
          <p className="auth-section-desc">
            {accionSeleccionada.tipo === 'aprobar' ? (
              <>
                Vas a aprobar la solicitud del permiso{' '}
                <strong>
                  {formatearNombrePermisoVisible(accionSeleccionada.solicitud.permiso)}
                </strong>{' '}
                para{' '}
                {solicitanteConfirmacion ? (
                  <>
                    <strong>{solicitanteConfirmacion.nombre}</strong> (
                    {solicitanteConfirmacion.correo})
                  </>
                ) : (
                  <code>{accionSeleccionada.solicitud.solicitanteId}</code>
                )}
                . Al confirmar, se otorgará el permiso de inmediato y la solicitud pasará a
                estado <strong>Aplicada</strong>.
              </>
            ) : (
              <>
                Vas a rechazar la solicitud del permiso{' '}
                <strong>
                  {formatearNombrePermisoVisible(accionSeleccionada.solicitud.permiso)}
                </strong>{' '}
                para{' '}
                {solicitanteConfirmacion ? (
                  <>
                    <strong>{solicitanteConfirmacion.nombre}</strong> (
                    {solicitanteConfirmacion.correo})
                  </>
                ) : (
                  <code>{accionSeleccionada.solicitud.solicitanteId}</code>
                )}
                . Debes indicar un motivo; la solicitud pasará al estado definitivo{' '}
                <strong>Rechazada</strong>.
              </>
            )}
          </p>

          <dl className="admin-confirm-meta">
            <div>
              <dt>ID de solicitud</dt>
              <dd>
                <code>{accionSeleccionada.solicitud.id}</code>
              </dd>
            </div>
            <div>
              <dt>ID de solicitante</dt>
              <dd>
                <code>{accionSeleccionada.solicitud.solicitanteId}</code>
              </dd>
            </div>
          </dl>

          <form
            className="auth-form"
            onSubmit={handleConfirmarResolucion}
            noValidate
            aria-busy={resolviendo}
          >
            {accionSeleccionada.tipo === 'rechazar' && (
              <div className="form-field">
                <label htmlFor="motivo-rechazo-input">Motivo del rechazo</label>
                <textarea
                  ref={motivoInputRef}
                  id="motivo-rechazo-input"
                  name="motivo"
                  rows={3}
                  required
                  disabled={resolviendo}
                  value={motivoRechazo}
                  onChange={(event) => {
                    setMotivoRechazo(event.target.value)
                    if (errorMotivoLocal) {
                      setErrorMotivoLocal(null)
                    }
                  }}
                  aria-invalid={Boolean(errorCampoMotivo)}
                  aria-describedby={
                    errorCampoMotivo
                      ? 'motivo-rechazo-ayuda motivo-rechazo-error'
                      : 'motivo-rechazo-ayuda'
                  }
                  data-testid="input-motivo-rechazo"
                />
                <p id="motivo-rechazo-ayuda" className="field-hint">
                  Obligatorio para registrar el rechazo. Se guarda como texto plano.
                </p>
                {errorCampoMotivo && (
                  <p
                    id="motivo-rechazo-error"
                    className="field-error"
                    role="alert"
                    data-testid="error-motivo-rechazo"
                  >
                    {errorCampoMotivo}
                  </p>
                )}
              </div>
            )}

            <div className="page-actions">
              <button
                ref={cancelarConfirmacionBtnRef}
                type="button"
                className="btn-secondary btn-inline"
                onClick={handleCancelarConfirmacion}
                disabled={resolviendo}
                data-testid="btn-cancelar-confirmacion"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="btn-primary btn-inline"
                disabled={resolviendo}
                data-testid="btn-confirmar-resolucion"
              >
                {resolviendo
                  ? accionSeleccionada.tipo === 'aprobar'
                    ? 'Aprobando solicitud...'
                    : 'Rechazando solicitud...'
                  : accionSeleccionada.tipo === 'aprobar'
                    ? 'Confirmar aprobación'
                    : 'Confirmar rechazo'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="surface-panel" aria-labelledby="admin-permisos-listado-titulo">
        <div className="section-toolbar">
          <div>
            <h2 id="admin-permisos-listado-titulo" className="auth-section-title">
              Solicitudes pendientes
            </h2>
            <p className="auth-section-desc">
              Al aprobar una solicitud, el permiso se aplica de inmediato. Ningún
              administrador puede resolver su propia solicitud.
            </p>
          </div>

          <button
            type="button"
            className="btn-secondary btn-inline"
            onClick={() => {
              void cargarSolicitudesPendientes({ manual: true })
            }}
            disabled={cargandoLista || actualizandoManual || resolviendo}
            data-testid="btn-actualizar-pendientes"
          >
            {actualizandoManual || cargandoLista ? 'Actualizando...' : 'Actualizar'}
          </button>
        </div>

        {mensajeLista && (
          <div
            className="alert alert-success"
            role="status"
            data-testid="alerta-lista-pendientes"
          >
            {mensajeLista}
          </div>
        )}

        {errorLista && (
          <div
            className="alert alert-error"
            role="alert"
            data-testid="alerta-error-lista-pendientes"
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
            data-testid="estado-carga-pendientes"
          >
            Cargando solicitudes pendientes...
          </div>
        ) : errorLista && solicitudes.length === 0 ? null : solicitudes.length === 0 ? (
          <div
            className="empty-state-box"
            role="status"
            data-testid="estado-vacio-pendientes"
          >
            No hay solicitudes pendientes por resolver en este momento.
          </div>
        ) : (
          <div className="table-responsive" aria-busy={actualizandoManual}>
            <table
              className="data-table workspace-table"
              aria-label="Solicitudes de permisos pendientes"
              data-testid="tabla-solicitudes-pendientes"
            >
              <thead>
                <tr>
                  <th scope="col">Permiso</th>
                  <th scope="col">Solicitante</th>
                  <th scope="col">Fecha (Santo Domingo)</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {solicitudes.map((item) => {
                  const esPropia = esSolicitudPropia(item, usuario.id)
                  const seleccionada = accionSeleccionada?.solicitud.id === item.id
                  const permisoVisible = formatearNombrePermisoVisible(item.permiso)
                  const solicitante = usuariosPorId[item.solicitanteId.toLowerCase()]
                  const etiquetaSolicitante = solicitante
                    ? solicitante.nombre
                    : item.solicitanteId

                  return (
                    <tr
                      key={item.id}
                      data-testid={`fila-pendiente-${item.id}`}
                      data-es-propia={esPropia ? 'true' : 'false'}
                    >
                      <td data-label="Permiso" className="workspace-cell-primary">
                        <strong>{permisoVisible}</strong>
                        <span className="cell-subtext">
                          ID: <code>{item.id}</code>
                        </span>
                      </td>
                      <td data-label="Solicitante" className="workspace-cell-primary">
                        <div className="admin-actor-cell">
                          {solicitante ? (
                            <>
                              <strong>{solicitante.nombre}</strong>
                              <span className="cell-subtext">{solicitante.correo}</span>
                            </>
                          ) : null}
                          <span className="cell-subtext">
                            ID: <code>{item.solicitanteId}</code>
                          </span>
                          {esPropia && (
                            <span
                              className="own-request-badge admin-own-badge"
                              data-testid={`etiqueta-propia-${item.id}`}
                            >
                              Tu solicitud
                            </span>
                          )}
                        </div>
                      </td>
                      <td data-label="Fecha (Santo Domingo)">
                        <time dateTime={item.creadaEn}>
                          {formatearInstanteSantoDomingo(item.creadaEn)}
                        </time>
                      </td>
                      <td data-label="Estado">
                        <span className="status-badge status-badge-warning">
                          {item.estado}
                        </span>
                      </td>
                      <td data-label="Acciones">
                        {esPropia ? (
                          <div className="table-actions-cell">
                            <div className="table-actions-row">
                              <button
                                type="button"
                                className="btn-secondary btn-inline btn-sm"
                                disabled
                                aria-disabled="true"
                                aria-label={`Aprobar solicitud de ${permisoVisible} de ${etiquetaSolicitante}`}
                                data-testid={`btn-aprobar-${item.id}`}
                              >
                                Aprobar
                              </button>
                              <button
                                type="button"
                                className="btn-secondary btn-inline btn-sm"
                                disabled
                                aria-disabled="true"
                                aria-label={`Rechazar solicitud de ${permisoVisible} de ${etiquetaSolicitante}`}
                                data-testid={`btn-rechazar-${item.id}`}
                              >
                                Rechazar
                              </button>
                            </div>
                            <p
                              className="own-request-note"
                              data-testid={`nota-propia-${item.id}`}
                            >
                              No puedes resolver tu propia solicitud.
                            </p>
                          </div>
                        ) : (
                          <div className="table-actions-row">
                            <button
                              type="button"
                              className="btn-primary btn-inline btn-sm"
                              disabled={resolviendo}
                              onClick={(event) =>
                                handleIniciarResolucion('aprobar', item, event.currentTarget)
                              }
                              aria-label={`Aprobar solicitud de ${permisoVisible} de ${etiquetaSolicitante}`}
                              aria-pressed={
                                seleccionada && accionSeleccionada?.tipo === 'aprobar'
                              }
                              data-testid={`btn-aprobar-${item.id}`}
                            >
                              Aprobar
                            </button>
                            <button
                              type="button"
                              className="btn-secondary btn-inline btn-sm"
                              disabled={resolviendo}
                              onClick={(event) =>
                                handleIniciarResolucion(
                                  'rechazar',
                                  item,
                                  event.currentTarget
                                )
                              }
                              aria-label={`Rechazar solicitud de ${permisoVisible} de ${etiquetaSolicitante}`}
                              aria-pressed={
                                seleccionada && accionSeleccionada?.tipo === 'rechazar'
                              }
                              data-testid={`btn-rechazar-${item.id}`}
                            >
                              Rechazar
                            </button>
                          </div>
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
    </div>
  )
}
