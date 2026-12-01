import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { useAuth } from '../../auth/AuthContext.ts'
import { crearOperacionesSesion } from '../../notificaciones/operacionesSesion.ts'
import { formatearInstanteSantoDomingo } from '../../permisos/types/permisos.ts'
import {
  listarUsuarios,
  type UsuarioAdministrado,
} from '../../usuarios/usuariosService.ts'
import {
  ejecutarConsultaReservasGestion,
  ejecutarEvaluacionClimaticaReserva,
  ejecutarTransicionReservaAdmin,
} from '../reservasService.ts'
import {
  esEstadoReservaTerminal,
  formatearFechaCalendario,
  formatearHoraCalendario,
  obtenerAccionesAdminReserva,
  obtenerEstadoDestinoAccionAdmin,
  type AccionTransicionReservaAdmin,
  type ErrorEvaluacionClimaticaClasificado,
  type ErrorReservasClasificado,
  type EstadoReserva,
  type EvaluacionClimaticaReserva,
  type ReservaItem,
} from '../types/reservas.ts'
import { WeatherEvaluationPanel } from './WeatherEvaluationPanel.tsx'

function obtenerClaseBadgeEstadoReserva(estado: EstadoReserva): string {
  if (estado === 'Confirmada') {
    return 'status-badge status-badge-success'
  }
  if (estado === 'Rechazada' || estado === 'Cancelada') {
    return 'status-badge status-badge-error'
  }
  if (estado === 'Finalizada') {
    return 'status-badge status-badge-neutral'
  }
  return 'status-badge status-badge-warning'
}

interface AccionPendienteReservaAdmin {
  readonly accion: AccionTransicionReservaAdmin
  readonly reserva: ReservaItem
}

interface ResumenUltimaTransicionAdmin {
  readonly reservaId: string
  readonly espacio: string
  readonly fecha: string
  readonly horario: string
  readonly accion: AccionTransicionReservaAdmin
  readonly estadoFinal: EstadoReserva
  readonly mensaje: string
}

const ETIQUETA_BOTON_ACCION: Record<AccionTransicionReservaAdmin, string> = {
  confirmar: 'Confirmar',
  rechazar: 'Rechazar',
  cancelar: 'Cancelar',
  finalizar: 'Finalizar',
}

const TITULO_CONFIRMACION_ACCION: Record<AccionTransicionReservaAdmin, string> = {
  confirmar: 'Confirmar reserva',
  rechazar: 'Rechazar reserva',
  cancelar: 'Cancelar reserva',
  finalizar: 'Finalizar reserva',
}

const BOTON_CONFIRMACION_ACCION: Record<
  AccionTransicionReservaAdmin,
  { readonly normal: string; readonly enProgreso: string }
> = {
  confirmar: {
    normal: 'Confirmar reserva',
    enProgreso: 'Confirmando reserva...',
  },
  rechazar: {
    normal: 'Confirmar rechazo',
    enProgreso: 'Rechazando reserva...',
  },
  cancelar: {
    normal: 'Confirmar cancelación',
    enProgreso: 'Cancelando reserva...',
  },
  finalizar: {
    normal: 'Confirmar finalización',
    enProgreso: 'Finalizando reserva...',
  },
}

const MENSAJE_EXITO_ACCION: Record<AccionTransicionReservaAdmin, string> = {
  confirmar:
    'La reserva pasó al estado Confirmada y ocupa el espacio en el horario reservado.',
  rechazar:
    'La reserva pasó al estado definitivo Rechazada y liberó el horario del espacio.',
  cancelar:
    'La reserva pasó al estado definitivo Cancelada y liberó el horario del espacio.',
  finalizar: 'La reserva pasó al estado definitivo Finalizada.',
}

export function AdminReservationsView() {
  const { usuario } = useAuth()

  const [reservas, setReservas] = useState<readonly ReservaItem[]>([])
  const [cargandoLista, setCargandoLista] = useState(true)
  const [actualizandoManual, setActualizandoManual] = useState(false)
  const [errorLista, setErrorLista] = useState<ErrorReservasClasificado | null>(
    null
  )
  const [mensajeLista, setMensajeLista] = useState<string | null>(null)
  const [usuariosPorId, setUsuariosPorId] = useState<
    Readonly<Record<string, UsuarioAdministrado>>
  >({})

  const [accionSeleccionada, setAccionSeleccionada] =
    useState<AccionPendienteReservaAdmin | null>(null)
  const [procesandoAccion, setProcesandoAccion] = useState(false)
  const [errorAccion, setErrorAccion] =
    useState<ErrorReservasClasificado | null>(null)
  const [ultimaTransicion, setUltimaTransicion] =
    useState<ResumenUltimaTransicionAdmin | null>(null)

  const [reservaClimaSeleccionada, setReservaClimaSeleccionada] =
    useState<ReservaItem | null>(null)
  const [cargandoClima, setCargandoClima] = useState(false)
  const [evaluacionClima, setEvaluacionClima] =
    useState<EvaluacionClimaticaReserva | null>(null)
  const [errorClima, setErrorClima] =
    useState<ErrorEvaluacionClimaticaClasificado | null>(null)
  const [expandidosIds, setExpandidosIds] = useState<
    Readonly<Record<string, boolean>>
  >({})

  const [operacionesUsuarios] = useState(() => crearOperacionesSesion())
  const consultaOpIdRef = useRef(0)
  const transicionOpIdRef = useRef(0)
  const procesandoAccionRef = useRef(false)
  const climaOpIdRef = useRef(0)
  const climaReservaIdRef = useRef<string | null>(null)
  const climaEnVueloIdRef = useRef<string | null>(null)
  const cancelarConfirmacionBtnRef = useRef<HTMLButtonElement | null>(null)
  const disparadorConfirmacionRef = useRef<HTMLButtonElement | null>(null)
  const montadoRef = useRef(true)

  const accionSeleccionadaKey = accionSeleccionada
    ? `${accionSeleccionada.accion}:${accionSeleccionada.reserva.id}`
    : null

  useEffect(() => {
    if (accionSeleccionadaKey) {
      cancelarConfirmacionBtnRef.current?.focus()
    }
  }, [accionSeleccionadaKey])

  const ejecutarCargaReservasGestion = useCallback(
    async (opId: number, opciones: { manual?: boolean } = {}) => {
      const respuesta = await ejecutarConsultaReservasGestion({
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

      if (respuesta.reservas) {
        setReservas(respuesta.reservas)
        setReservaClimaSeleccionada((actual) => {
          if (!actual) {
            return null
          }
          const actualizada =
            respuesta.reservas?.find((item) => item.id === actual.id) ?? null
          if (!actualizada) {
            climaOpIdRef.current += 1
            climaReservaIdRef.current = null
            climaEnVueloIdRef.current = null
            setCargandoClima(false)
            setEvaluacionClima(null)
            setErrorClima(null)
          }
          return actualizada
        })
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

  const cargarReservasGestion = useCallback(
    async (
      opciones: {
        manual?: boolean
        conservarResultadoTransicion?: boolean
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
      if (!opciones.conservarResultadoTransicion) {
        setUltimaTransicion(null)
      }

      await ejecutarCargaReservasGestion(opId, { manual: opciones.manual })
    },
    [ejecutarCargaReservasGestion]
  )

  useEffect(() => {
    montadoRef.current = true
    consultaOpIdRef.current += 1
    const opIdInicial = consultaOpIdRef.current
    void ejecutarCargaReservasGestion(opIdInicial)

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
      transicionOpIdRef.current += 1
      procesandoAccionRef.current = false
      climaOpIdRef.current += 1
      climaReservaIdRef.current = null
      climaEnVueloIdRef.current = null
      operacionesUsuarios.cancelar()
    }
  }, [ejecutarCargaReservasGestion, operacionesUsuarios])

  if (!usuario) {
    return null
  }

  function handleIniciarAccion(
    accion: AccionTransicionReservaAdmin,
    reserva: ReservaItem,
    boton: HTMLButtonElement
  ) {
    if (procesandoAccionRef.current) {
      return
    }
    const permitidas = obtenerAccionesAdminReserva(reserva.estado)
    if (!permitidas.includes(accion)) {
      return
    }
    disparadorConfirmacionRef.current = boton
    setAccionSeleccionada({ accion, reserva })
    setErrorAccion(null)
    setUltimaTransicion(null)
    setMensajeLista(null)
  }

  function handleCerrarConfirmacion() {
    if (procesandoAccionRef.current) {
      return
    }
    setAccionSeleccionada(null)
    const disparador = disparadorConfirmacionRef.current
    if (disparador?.isConnected) {
      disparador.focus()
    }
  }

  function handleConfirmacionKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape' && !procesandoAccionRef.current) {
      event.preventDefault()
      handleCerrarConfirmacion()
    }
  }

  async function handleConsultarClimaReserva(reserva: ReservaItem) {
    if (climaEnVueloIdRef.current === reserva.id) {
      return
    }

    climaOpIdRef.current += 1
    const opId = climaOpIdRef.current
    climaReservaIdRef.current = reserva.id
    climaEnVueloIdRef.current = reserva.id

    setReservaClimaSeleccionada(reserva)
    setCargandoClima(true)
    setEvaluacionClima(null)
    setErrorClima(null)

    const respuesta = await ejecutarEvaluacionClimaticaReserva(reserva.id, {
      sigueActivo: () =>
        montadoRef.current &&
        climaOpIdRef.current === opId &&
        climaReservaIdRef.current === reserva.id,
    })

    if (
      !montadoRef.current ||
      climaOpIdRef.current !== opId ||
      climaReservaIdRef.current !== reserva.id ||
      respuesta === null
    ) {
      return
    }

    climaEnVueloIdRef.current = null
    setCargandoClima(false)

    if (respuesta.evaluacion) {
      setEvaluacionClima(respuesta.evaluacion)
      return
    }

    if (respuesta.errorEvaluacion) {
      setErrorClima(respuesta.errorEvaluacion)
      if (respuesta.errorEvaluacion.requiereActualizarListado) {
        await cargarReservasGestion({ conservarResultadoTransicion: true })
      }
    }
  }

  function handleCerrarPanelClima() {
    climaOpIdRef.current += 1
    climaReservaIdRef.current = null
    climaEnVueloIdRef.current = null
    setReservaClimaSeleccionada(null)
    setCargandoClima(false)
    setEvaluacionClima(null)
    setErrorClima(null)
  }

  function alternarIdsReserva(id: string) {
    setExpandidosIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  async function handleConfirmarAccion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!accionSeleccionada || procesandoAccionRef.current) {
      return
    }

    setErrorAccion(null)
    setUltimaTransicion(null)
    setMensajeLista(null)

    transicionOpIdRef.current += 1
    const opId = transicionOpIdRef.current
    procesandoAccionRef.current = true
    setProcesandoAccion(true)

    const { accion, reserva: objetivo } = accionSeleccionada

    const respuesta = await ejecutarTransicionReservaAdmin(
      objetivo.id,
      accion,
      {
        sigueActivo: () =>
          montadoRef.current && transicionOpIdRef.current === opId,
      }
    )

    if (
      !montadoRef.current ||
      transicionOpIdRef.current !== opId ||
      respuesta === null
    ) {
      return
    }

    procesandoAccionRef.current = false
    setProcesandoAccion(false)

    if (respuesta.resultado) {
      setAccionSeleccionada(null)
      setUltimaTransicion({
        reservaId: objetivo.id,
        espacio: objetivo.espacio,
        fecha: formatearFechaCalendario(objetivo.fecha),
        horario: `${formatearHoraCalendario(objetivo.horaInicio)} – ${formatearHoraCalendario(objetivo.horaFin)}`,
        accion,
        estadoFinal: respuesta.resultado.reserva.estado,
        mensaje: MENSAJE_EXITO_ACCION[accion],
      })
      await cargarReservasGestion({ conservarResultadoTransicion: true })
      return
    }

    if (respuesta.errorAccion) {
      setErrorAccion(respuesta.errorAccion)
      if (respuesta.errorAccion.requiereActualizarListado) {
        setAccionSeleccionada(null)
        await cargarReservasGestion({ conservarResultadoTransicion: true })
      }
    }
  }

  const solicitanteConfirmacion = accionSeleccionada
    ? usuariosPorId[accionSeleccionada.reserva.usuarioId.toLowerCase()]
    : undefined

  return (
    <div className="page-stack" aria-labelledby="admin-reservas-titulo">
      <header className="page-intro">
        <h1 id="admin-reservas-titulo">Gestión de reservas</h1>
        <p className="page-subtitle">
          Consulta todas las reservas registradas, revisa el pronóstico climático
          cuando lo necesites y actualiza su estado.
        </p>
      </header>

      {ultimaTransicion && (
        <div
          className="alert alert-success"
          role="status"
          data-testid="alerta-exito-transicion-admin-reserva"
          data-estado-final={ultimaTransicion.estadoFinal}
        >
          <strong>
            Reserva de {ultimaTransicion.espacio} ({ultimaTransicion.fecha},{' '}
            {ultimaTransicion.horario}) actualizada a {ultimaTransicion.estadoFinal}:
          </strong>{' '}
          {ultimaTransicion.mensaje}
        </div>
      )}

      {errorAccion && (
        <div
          className="alert alert-error"
          role="alert"
          data-testid="alerta-error-transicion-admin-reserva"
          data-error-category={errorAccion.categoria}
        >
          <strong>{errorAccion.titulo}:</strong> {errorAccion.mensaje}
        </div>
      )}

      {accionSeleccionada && (
        <section
          className="surface-panel workspace-confirm-panel"
          aria-labelledby="confirmar-transicion-admin-reserva-titulo"
          data-testid="panel-confirmacion-transicion-admin-reserva"
          data-accion-pendiente={accionSeleccionada.accion}
          onKeyDown={handleConfirmacionKeyDown}
        >
          <h2
            id="confirmar-transicion-admin-reserva-titulo"
            className="auth-section-title"
          >
            {TITULO_CONFIRMACION_ACCION[accionSeleccionada.accion]}
          </h2>
          <p className="auth-section-desc">
            Vas a <strong>{accionSeleccionada.accion}</strong> la reserva de{' '}
            <strong>{accionSeleccionada.reserva.espacio}</strong> para el{' '}
            <strong>
              {formatearFechaCalendario(accionSeleccionada.reserva.fecha)}
            </strong>{' '}
            en horario{' '}
            <strong>
              {formatearHoraCalendario(accionSeleccionada.reserva.horaInicio)} –{' '}
              {formatearHoraCalendario(accionSeleccionada.reserva.horaFin)}
            </strong>
            . El estado cambiará de{' '}
            <strong>{accionSeleccionada.reserva.estado}</strong> a{' '}
            <strong>
              {obtenerEstadoDestinoAccionAdmin(accionSeleccionada.accion)}
            </strong>
            .
          </p>

          <dl className="admin-confirm-meta">
            <div>
              <dt>Solicitante</dt>
              <dd>
                {solicitanteConfirmacion ? (
                  <>
                    <strong>{solicitanteConfirmacion.nombre}</strong> (
                    {solicitanteConfirmacion.correo}) ·{' '}
                  </>
                ) : null}
                <code>{accionSeleccionada.reserva.usuarioId}</code>
              </dd>
            </div>
            <div>
              <dt>ID de reserva</dt>
              <dd>
                <code>{accionSeleccionada.reserva.id}</code>
              </dd>
            </div>
          </dl>

          <form
            className="auth-form"
            onSubmit={handleConfirmarAccion}
            noValidate
            aria-busy={procesandoAccion}
          >
            <div className="page-actions">
              <button
                ref={cancelarConfirmacionBtnRef}
                type="button"
                className="btn-secondary btn-inline"
                onClick={handleCerrarConfirmacion}
                disabled={procesandoAccion}
                data-testid="btn-descartar-transicion-admin-reserva"
              >
                Volver sin cambios
              </button>
              <button
                type="submit"
                className="btn-primary btn-inline"
                disabled={procesandoAccion}
                data-testid="btn-confirmar-transicion-admin-reserva"
              >
                {procesandoAccion
                  ? BOTON_CONFIRMACION_ACCION[accionSeleccionada.accion]
                      .enProgreso
                  : BOTON_CONFIRMACION_ACCION[accionSeleccionada.accion].normal}
              </button>
            </div>
          </form>
        </section>
      )}

      {reservaClimaSeleccionada && (
        <WeatherEvaluationPanel
          reserva={reservaClimaSeleccionada}
          cargando={cargandoClima}
          evaluacion={evaluacionClima}
          errorEvaluacion={errorClima}
          onReintentar={() => {
            void handleConsultarClimaReserva(reservaClimaSeleccionada)
          }}
          onCerrar={handleCerrarPanelClima}
          prefijoTestId="panel-evaluacion-climatica-admin"
        />
      )}

      <section className="surface-panel" aria-labelledby="admin-reservas-listado-titulo">
        <div className="section-toolbar">
          <div>
            <h2
              id="admin-reservas-listado-titulo"
              className="auth-section-title"
            >
              Todas las reservas
            </h2>
            <p className="auth-section-desc">
              Las reservas solicitadas pueden confirmarse, rechazarse o cancelarse;
              las confirmadas pueden finalizarse o cancelarse.
            </p>
          </div>

          <button
            type="button"
            className="btn-secondary btn-inline"
            onClick={() => {
              void cargarReservasGestion({ manual: true })
            }}
            disabled={cargandoLista || actualizandoManual || procesandoAccion}
            data-testid="btn-actualizar-admin-reservas"
          >
            {actualizandoManual || cargandoLista ? 'Actualizando...' : 'Actualizar'}
          </button>
        </div>

        {mensajeLista && (
          <div
            className="alert alert-success"
            role="status"
            data-testid="alerta-lista-admin-reservas"
          >
            {mensajeLista}
          </div>
        )}

        {errorLista && (
          <div
            className="alert alert-error"
            role="alert"
            data-testid="alerta-error-lista-admin-reservas"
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
            data-testid="estado-carga-admin-reservas"
          >
            Cargando reservas...
          </div>
        ) : errorLista && reservas.length === 0 ? null : reservas.length === 0 ? (
          <div
            className="empty-state-box"
            role="status"
            data-testid="estado-vacio-admin-reservas"
          >
            No hay reservas registradas en este momento.
          </div>
        ) : (
          <div
            className="table-responsive"
            tabIndex={0}
            role="region"
            aria-label="Listado general de reservas"
            aria-busy={actualizandoManual}
          >
            <table
              className="data-table workspace-table admin-reservas-table"
              aria-label="Listado general de reservas"
              data-testid="tabla-admin-reservas"
            >
              <thead>
                <tr>
                  <th scope="col">Espacio</th>
                  <th scope="col">Fecha</th>
                  <th scope="col">Horario</th>
                  <th scope="col">Solicitante</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Creada (Santo Domingo)</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {reservas.map((item) => {
                  const acciones = obtenerAccionesAdminReserva(item.estado)
                  const esTerminal = esEstadoReservaTerminal(item.estado)
                  const esPropia = item.usuarioId === usuario.id
                  const solicitante = usuariosPorId[item.usuarioId.toLowerCase()]
                  const fechaVisible = formatearFechaCalendario(item.fecha)
                  const horaInicioVisible = formatearHoraCalendario(item.horaInicio)
                  const horaFinVisible = formatearHoraCalendario(item.horaFin)
                  const filaSeleccionada =
                    accionSeleccionada?.reserva.id === item.id
                  const climaSeleccionado =
                    reservaClimaSeleccionada?.id === item.id
                  const consultandoClimaFila =
                    climaSeleccionado && cargandoClima
                  const idsExpandidos = Boolean(expandidosIds[item.id])
                  const detalleIdsId = `admin-reserva-ids-${item.id}`

                  return (
                    <Fragment key={item.id}>
                      <tr
                        data-testid={`fila-admin-reserva-${item.id}`}
                        data-estado-reserva={item.estado}
                      >
                        <td data-label="Espacio" className="workspace-cell-primary">
                          <strong>{item.espacio}</strong>
                        </td>
                        <td data-label="Fecha" className="workspace-nowrap">
                          <span data-testid={`fecha-admin-reserva-${item.id}`}>
                            {fechaVisible}
                          </span>
                        </td>
                        <td data-label="Horario">
                          <div
                            className="admin-reserva-horario"
                            data-testid={`horario-admin-reserva-${item.id}`}
                          >
                            <span className="admin-reserva-hora">
                              {horaInicioVisible}
                            </span>
                            <span className="admin-reserva-hora admin-reserva-hora-fin">
                              a {horaFinVisible}
                            </span>
                          </div>
                        </td>
                        <td data-label="Solicitante" className="workspace-cell-primary">
                          <div className="admin-actor-cell">
                            {solicitante ? (
                              <>
                                <strong>{solicitante.nombre}</strong>
                                <span className="cell-subtext">{solicitante.correo}</span>
                              </>
                            ) : (
                              <code>{item.usuarioId}</code>
                            )}
                            {esPropia && (
                              <span
                                className="own-request-badge admin-own-badge"
                                data-testid={`etiqueta-propia-reserva-${item.id}`}
                              >
                                Tu reserva
                              </span>
                            )}
                          </div>
                        </td>
                        <td data-label="Estado">
                          <span
                            className={obtenerClaseBadgeEstadoReserva(item.estado)}
                            data-testid={`estado-admin-reserva-${item.id}`}
                          >
                            {item.estado}
                          </span>
                        </td>
                        <td data-label="Creada (Santo Domingo)">
                          <time dateTime={item.creadaEn}>
                            {formatearInstanteSantoDomingo(item.creadaEn)}
                          </time>
                        </td>
                        <td data-label="Acciones">
                          <div className="table-actions-cell">
                            <div className="table-actions-row">
                              <button
                                type="button"
                                className="btn-secondary btn-inline btn-sm"
                                disabled={consultandoClimaFila}
                                onClick={() => {
                                  void handleConsultarClimaReserva(item)
                                }}
                                aria-label={`Evaluar clima para ${item.espacio} el ${fechaVisible}`}
                                aria-pressed={climaSeleccionado}
                                data-testid={`btn-clima-admin-reserva-${item.id}`}
                              >
                                {consultandoClimaFila
                                  ? 'Consultando clima...'
                                  : 'Evaluar clima'}
                              </button>
                              {acciones.map((accion) => {
                                const botonPrimario =
                                  accion === 'confirmar' || accion === 'finalizar'
                                const activa =
                                  filaSeleccionada &&
                                  accionSeleccionada?.accion === accion

                                return (
                                  <button
                                    key={accion}
                                    type="button"
                                    className={
                                      botonPrimario
                                        ? 'btn-primary btn-inline btn-sm'
                                        : 'btn-secondary btn-inline btn-sm'
                                    }
                                    disabled={procesandoAccion}
                                    onClick={(event) =>
                                      handleIniciarAccion(
                                        accion,
                                        item,
                                        event.currentTarget
                                      )
                                    }
                                    aria-label={`${ETIQUETA_BOTON_ACCION[accion]} reserva de ${item.espacio} el ${fechaVisible}`}
                                    aria-pressed={activa}
                                    data-testid={`btn-${accion}-reserva-${item.id}`}
                                  >
                                    {ETIQUETA_BOTON_ACCION[accion]}
                                  </button>
                                )
                              })}
                              <button
                                type="button"
                                className="btn-secondary btn-inline btn-sm"
                                aria-expanded={idsExpandidos}
                                aria-controls={detalleIdsId}
                                aria-label={`${idsExpandidos ? 'Ocultar' : 'Ver'} identificadores de la reserva de ${item.espacio} el ${fechaVisible}`}
                                onClick={() => alternarIdsReserva(item.id)}
                                data-testid={`btn-ids-admin-reserva-${item.id}`}
                              >
                                {idsExpandidos ? 'Ocultar IDs' : 'Ver IDs'}
                              </button>
                            </div>
                            {acciones.length === 0 && (
                              <span
                                className="terminal-state-note"
                                data-testid={`estado-terminal-admin-nota-${item.id}`}
                              >
                                {esTerminal
                                  ? 'Estado definitivo'
                                  : 'Sin acciones disponibles'}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                      {idsExpandidos && (
                        <tr
                          id={detalleIdsId}
                          className="admin-detalle-ids-fila"
                          data-testid={`detalle-ids-admin-reserva-${item.id}`}
                        >
                          <td colSpan={7}>
                            <dl className="admin-detalle-ids-lista">
                              <div>
                                <dt>ID de reserva:</dt>
                                <dd>
                                  <code>{item.id}</code>
                                </dd>
                              </div>
                              <div>
                                <dt>ID de solicitante:</dt>
                                <dd>
                                  <code>{item.usuarioId}</code>
                                </dd>
                              </div>
                            </dl>
                          </td>
                        </tr>
                      )}
                    </Fragment>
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
