import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/AuthContext.ts'
import {
  ejecutarConsultaSolicitudesPermiso,
  ejecutarResolverSolicitudPermiso,
} from '../permisosService.ts'
import {
  esSolicitudPropia,
  formatearInstanteSantoDomingo,
  type ErrorPermisosClasificado,
  type SolicitudPermisoItem,
} from '../types/permisos.ts'

interface AccionPendienteResolucion {
  readonly tipo: 'aprobar' | 'rechazar'
  readonly solicitud: SolicitudPermisoItem
}

interface ResumenUltimaResolucion {
  readonly solicitudId: string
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

  const [accionSeleccionada, setAccionSeleccionada] =
    useState<AccionPendienteResolucion | null>(null)
  const [motivoRechazo, setMotivoRechazo] = useState('')
  const [errorMotivoLocal, setErrorMotivoLocal] = useState<string | null>(null)
  const [resolviendo, setResolviendo] = useState(false)
  const [errorResolucion, setErrorResolucion] =
    useState<ErrorPermisosClasificado | null>(null)
  const [ultimaResolucion, setUltimaResolucion] =
    useState<ResumenUltimaResolucion | null>(null)

  const consultaOpIdRef = useRef(0)
  const resolucionOpIdRef = useRef(0)
  const resolviendoRef = useRef(false)
  const montadoRef = useRef(true)

  const ejecutarCargaSolicitudesPendientes = useCallback(
    async (
      opId: number,
      opciones: { manual?: boolean } = {}
    ) => {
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
          setMensajeLista('Listado de solicitudes pendientes actualizado.')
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
    async (opciones: { manual?: boolean; conservarResultadoResolucion?: boolean } = {}) => {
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

    return () => {
      montadoRef.current = false
      consultaOpIdRef.current += 1
      resolucionOpIdRef.current += 1
      resolviendoRef.current = false
    }
  }, [ejecutarCargaSolicitudesPendientes])

  if (!usuario) {
    return null
  }

  function handleIniciarResolucion(
    tipo: 'aprobar' | 'rechazar',
    solicitud: SolicitudPermisoItem
  ) {
    if (resolviendoRef.current) {
      return
    }
    if (esSolicitudPropia(solicitud, usuario?.id)) {
      return
    }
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
  }

  async function handleConfirmarResolucion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!accionSeleccionada || resolviendoRef.current) {
      return
    }

    const motivoLimpio = motivoRechazo.trim()
    if (accionSeleccionada.tipo === 'rechazar' && motivoLimpio.length === 0) {
      setErrorMotivoLocal('Ingresa el motivo del rechazo antes de confirmar.')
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
      }
    }
  }

  const errorMotivoServidor = errorResolucion
    ? obtenerErrorCampoMotivo(errorResolucion.fieldErrors)
    : null
  const errorCampoMotivo = errorMotivoLocal ?? errorMotivoServidor

  return (
    <section className="page-card" aria-labelledby="admin-permisos-titulo">
      <header className="page-header">
        <p className="page-eyebrow">
          Administración · Gestión de permisos del Core
        </p>
        <h1 id="admin-permisos-titulo">Resolución de solicitudes de permisos</h1>
        <p className="page-description">
          Consulta las solicitudes en estado <code>Pendiente</code> y resuélvelas
          mediante aprobación o rechazo con motivo obligatorio (RF-GP-02, RF-GP-03,
          RF-GP-04, RF-GP-05, RF-GP-06, RF-GP-07).
        </p>
      </header>

      <div
        className="alert alert-info"
        role="note"
        data-testid="aviso-reglas-admin-permisos"
      >
        <strong>Reglas de resolución y contrato actual:</strong> Al aprobar una
        solicitud, el servidor aplica automáticamente el permiso y persiste el estado
        final <code>Aplicada</code> (sin paso adicional). Ningún Administrador puede
        aprobar ni rechazar su propia solicitud (<code>solicitanteId === usuario.id</code>
        , RF-GP-07). La proyección de <code>GET /api/solicitudes-permisos/pendientes</code>{' '}
        devuelve <code>id</code>, <code>solicitanteId</code>, <code>permiso</code>,{' '}
        <code>estado</code> y <code>creadaEn</code>.
      </div>

      {ultimaResolucion && (
        <div
          className="alert alert-success"
          role="status"
          data-testid="alerta-exito-resolucion-permiso"
        >
          <strong>
            Solicitud <code>{ultimaResolucion.solicitudId}</code> resuelta (
            {ultimaResolucion.estadoFinal}):
          </strong>{' '}
          {ultimaResolucion.mensaje}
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
          className="confirmation-panel"
          aria-labelledby="confirmar-resolucion-titulo"
          data-testid="panel-confirmacion-resolucion"
        >
          <h2 id="confirmar-resolucion-titulo" className="auth-section-title">
            {accionSeleccionada.tipo === 'aprobar'
              ? 'Confirmar aprobación y aplicación de permiso'
              : 'Confirmar rechazo de solicitud de permiso'}
          </h2>
          <p className="auth-section-desc">
            {accionSeleccionada.tipo === 'aprobar' ? (
              <>
                Vas a aprobar la solicitud{' '}
                <code>{accionSeleccionada.solicitud.id}</code> del solicitante{' '}
                <code>{accionSeleccionada.solicitud.solicitanteId}</code> para el permiso{' '}
                <code>{accionSeleccionada.solicitud.permiso}</code>. Esta acción otorgará
                el permiso de inmediato y dejará la solicitud en estado{' '}
                <code>Aplicada</code>.
              </>
            ) : (
              <>
                Vas a rechazar la solicitud{' '}
                <code>{accionSeleccionada.solicitud.id}</code> del solicitante{' '}
                <code>{accionSeleccionada.solicitud.solicitanteId}</code> para el permiso{' '}
                <code>{accionSeleccionada.solicitud.permiso}</code>. Debes indicar un
                motivo escrito; la solicitud pasará al estado terminal{' '}
                <code>Rechazada</code>.
              </>
            )}
          </p>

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
                  Obligatorio para completar el rechazo (RF-GP-04). Se almacena y
                  muestra como texto plano.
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
              <button
                type="button"
                className="btn-secondary btn-inline"
                onClick={handleCancelarConfirmacion}
                disabled={resolviendo}
                data-testid="btn-cancelar-confirmacion"
              >
                Cancelar
              </button>
            </div>
          </form>
        </section>
      )}

      <section aria-labelledby="admin-permisos-listado-titulo">
        <div className="section-toolbar">
          <div>
            <h2 id="admin-permisos-listado-titulo" className="auth-section-title">
              Solicitudes pendientes
            </h2>
            <p className="auth-section-desc">
              Datos obtenidos desde{' '}
              <code>GET /api/solicitudes-permisos/pendientes</code>.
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
            {actualizandoManual || cargandoLista
              ? 'Actualizando pendientes...'
              : 'Actualizar pendientes'}
          </button>
        </div>

        {mensajeLista && (
          <div
            className="alert alert-success"
            role="status"
            data-testid="alerta-lista-pendientes"
          >
            <strong>Listado sincronizado:</strong> {mensajeLista}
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
        ) : solicitudes.length === 0 ? (
          <div
            className="empty-state-box"
            role="status"
            data-testid="estado-vacio-pendientes"
          >
            No hay solicitudes de permisos pendientes por resolver en este momento.
          </div>
        ) : (
          <div className="table-responsive" aria-busy={actualizandoManual}>
            <table
              className="data-table"
              aria-label="Solicitudes de permiso pendientes"
              data-testid="tabla-solicitudes-pendientes"
            >
              <thead>
                <tr>
                  <th scope="col">ID de solicitud</th>
                  <th scope="col">ID de solicitante</th>
                  <th scope="col">Permiso</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Creada en (Santo Domingo)</th>
                  <th scope="col">Acciones de resolución</th>
                </tr>
              </thead>
              <tbody>
                {solicitudes.map((item) => {
                  const esPropia = esSolicitudPropia(item, usuario.id)
                  const seleccionada = accionSeleccionada?.solicitud.id === item.id

                  return (
                    <tr
                      key={item.id}
                      data-testid={`fila-pendiente-${item.id}`}
                      data-es-propia={esPropia ? 'true' : 'false'}
                    >
                      <td data-label="ID de solicitud">
                        <code>{item.id}</code>
                      </td>
                      <td data-label="ID de solicitante">
                        <code>{item.solicitanteId}</code>
                        {esPropia && (
                          <span
                            className="own-request-badge"
                            data-testid={`etiqueta-propia-${item.id}`}
                          >
                            Tu solicitud
                          </span>
                        )}
                      </td>
                      <td data-label="Permiso">
                        <code>{item.permiso}</code>
                      </td>
                      <td data-label="Estado">
                        <span className="status-badge status-badge-warning">
                          {item.estado}
                        </span>
                      </td>
                      <td data-label="Creada en (Santo Domingo)">
                        <time dateTime={item.creadaEn}>
                          {formatearInstanteSantoDomingo(item.creadaEn)}
                        </time>
                      </td>
                      <td data-label="Acciones de resolución">
                        {esPropia ? (
                          <div className="table-actions-cell">
                            <div className="table-actions-row">
                              <button
                                type="button"
                                className="btn-secondary btn-inline btn-sm"
                                disabled
                                aria-disabled="true"
                                data-testid={`btn-aprobar-${item.id}`}
                              >
                                Aprobar
                              </button>
                              <button
                                type="button"
                                className="btn-secondary btn-inline btn-sm"
                                disabled
                                aria-disabled="true"
                                data-testid={`btn-rechazar-${item.id}`}
                              >
                                Rechazar
                              </button>
                            </div>
                            <p
                              className="own-request-note"
                              data-testid={`nota-propia-${item.id}`}
                            >
                              No puedes resolver tu propia solicitud (RF-GP-07).
                            </p>
                          </div>
                        ) : (
                          <div className="table-actions-row">
                            <button
                              type="button"
                              className="btn-primary btn-inline btn-sm"
                              disabled={resolviendo}
                              onClick={() => handleIniciarResolucion('aprobar', item)}
                              data-testid={`btn-aprobar-${item.id}`}
                              aria-pressed={
                                seleccionada && accionSeleccionada?.tipo === 'aprobar'
                              }
                            >
                              Aprobar
                            </button>
                            <button
                              type="button"
                              className="btn-secondary btn-inline btn-sm"
                              disabled={resolviendo}
                              onClick={() => handleIniciarResolucion('rechazar', item)}
                              data-testid={`btn-rechazar-${item.id}`}
                              aria-pressed={
                                seleccionada && accionSeleccionada?.tipo === 'rechazar'
                              }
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
    </section>
  )
}
