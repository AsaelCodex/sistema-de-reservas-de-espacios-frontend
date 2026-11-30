import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { useAuth } from '../../auth/AuthContext.ts'
import { formatearInstanteSantoDomingo } from '../../permisos/types/permisos.ts'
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

const TITULO_CONFIRMACION_ACCION: Record<AccionTransicionReservaAdmin, string> =
  {
    confirmar: 'Confirmar reserva de espacio',
    rechazar: 'Confirmar rechazo de reserva',
    cancelar: 'Confirmar cancelación administrativa de reserva',
    finalizar: 'Confirmar finalización de reserva',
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
    'La reserva pasó al estado terminal Rechazada y liberó el horario del espacio.',
  cancelar:
    'La reserva pasó al estado terminal Cancelada y liberó el horario del espacio.',
  finalizar: 'La reserva pasó al estado terminal Finalizada.',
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

  const consultaOpIdRef = useRef(0)
  const transicionOpIdRef = useRef(0)
  const procesandoAccionRef = useRef(false)
  const climaOpIdRef = useRef(0)
  const climaReservaIdRef = useRef<string | null>(null)
  const climaEnVueloIdRef = useRef<string | null>(null)
  const montadoRef = useRef(true)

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
          setMensajeLista(
            'Listado administrativo de reservas actualizado desde el servidor.'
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

    return () => {
      montadoRef.current = false
      consultaOpIdRef.current += 1
      transicionOpIdRef.current += 1
      procesandoAccionRef.current = false
      climaOpIdRef.current += 1
      climaReservaIdRef.current = null
      climaEnVueloIdRef.current = null
    }
  }, [ejecutarCargaReservasGestion])

  if (!usuario) {
    return null
  }

  function handleIniciarAccion(
    accion: AccionTransicionReservaAdmin,
    reserva: ReservaItem
  ) {
    if (procesandoAccionRef.current) {
      return
    }
    const permitidas = obtenerAccionesAdminReserva(reserva.estado)
    if (!permitidas.includes(accion)) {
      return
    }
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
        horario: `${formatearHoraCalendario(objetivo.horaInicio)} - ${formatearHoraCalendario(objetivo.horaFin)}`,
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

  return (
    <section className="page-card" aria-labelledby="admin-reservas-titulo">
      <header className="page-header">
        <p className="page-eyebrow">
          Administración · Gestión de reservas del negocio
        </p>
        <h1 id="admin-reservas-titulo">Gestión administrativa de reservas</h1>
        <p className="page-description">
          Consulta todas las reservas registradas en el sistema y administra sus
          transiciones de estado según la máquina de estados del negocio
          (RF-NEG-02, RF-NEG-03, RF-NEG-04, RF-NEG-05, RF-NEG-06).
        </p>
      </header>

      <div
        className="alert alert-info"
        role="note"
        data-testid="aviso-reglas-admin-reservas"
      >
        <strong>Transiciones de reserva y contrato vigente:</strong> Las
        reservas en estado <code>Solicitada</code> pueden pasar a{' '}
        <code>Confirmada</code>, <code>Rechazada</code> o <code>Cancelada</code>.
        Las reservas en estado <code>Confirmada</code> pueden pasar a{' '}
        <code>Finalizada</code> o <code>Cancelada</code>. Los estados{' '}
        <code>Rechazada</code>, <code>Cancelada</code> y <code>Finalizada</code>{' '}
        son terminales y no tienen acciones de salida. El servidor valida
        definitivamente cada transición (RD-04, RD-06).
      </div>

      {ultimaTransicion && (
        <div
          className="alert alert-success"
          role="status"
          data-testid="alerta-exito-transicion-admin-reserva"
          data-estado-final={ultimaTransicion.estadoFinal}
        >
          <strong>
            Reserva de <code>{ultimaTransicion.espacio}</code> (
            {ultimaTransicion.fecha}, {ultimaTransicion.horario}) actualizada a{' '}
            <code>{ultimaTransicion.estadoFinal}</code>:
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
          className="confirmation-panel"
          aria-labelledby="confirmar-transicion-admin-reserva-titulo"
          data-testid="panel-confirmacion-transicion-admin-reserva"
          data-accion-pendiente={accionSeleccionada.accion}
        >
          <h2
            id="confirmar-transicion-admin-reserva-titulo"
            className="auth-section-title"
          >
            {TITULO_CONFIRMACION_ACCION[accionSeleccionada.accion]}
          </h2>
          <p className="auth-section-desc">
            Vas a <strong>{accionSeleccionada.accion}</strong> la reserva{' '}
            <code>{accionSeleccionada.reserva.id}</code> del usuario{' '}
            <code>{accionSeleccionada.reserva.usuarioId}</code> para el espacio{' '}
            <strong>{accionSeleccionada.reserva.espacio}</strong> el{' '}
            <strong>
              {formatearFechaCalendario(accionSeleccionada.reserva.fecha)}
            </strong>{' '}
            en horario{' '}
            <strong>
              {formatearHoraCalendario(accionSeleccionada.reserva.horaInicio)} –{' '}
              {formatearHoraCalendario(accionSeleccionada.reserva.horaFin)}
            </strong>
            . El estado cambiará de{' '}
            <code>{accionSeleccionada.reserva.estado}</code> a{' '}
            <code>
              {obtenerEstadoDestinoAccionAdmin(accionSeleccionada.accion)}
            </code>
            .
          </p>

          <form
            className="auth-form"
            onSubmit={handleConfirmarAccion}
            noValidate
            aria-busy={procesandoAccion}
          >
            <div className="page-actions">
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
              <button
                type="button"
                className="btn-secondary btn-inline"
                onClick={handleCerrarConfirmacion}
                disabled={procesandoAccion}
                data-testid="btn-descartar-transicion-admin-reserva"
              >
                Volver sin cambios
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

      <section aria-labelledby="admin-reservas-listado-titulo">
        <div className="section-toolbar">
          <div>
            <h2
              id="admin-reservas-listado-titulo"
              className="auth-section-title"
            >
              Listado general de reservas
            </h2>
            <p className="auth-section-desc">
              Datos obtenidos desde <code>GET /api/reservas</code>. La fecha y
              el horario se muestran como valores de calendario sin
              desplazamiento de zona horaria; la fecha de creación UTC se
              presenta en <code>America/Santo_Domingo</code>.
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
            {actualizandoManual || cargandoLista
              ? 'Actualizando reservas...'
              : 'Actualizar listado'}
          </button>
        </div>

        {mensajeLista && (
          <div
            className="alert alert-success"
            role="status"
            data-testid="alerta-lista-admin-reservas"
          >
            <strong>Listado sincronizado:</strong> {mensajeLista}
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
            Cargando listado general de reservas...
          </div>
        ) : reservas.length === 0 ? (
          <div
            className="empty-state-box"
            role="status"
            data-testid="estado-vacio-admin-reservas"
          >
            No hay reservas registradas en el sistema en este momento.
          </div>
        ) : (
          <div className="table-responsive" aria-busy={actualizandoManual}>
            <table
              className="data-table"
              aria-label="Reservas de espacio para gestión administrativa"
              data-testid="tabla-admin-reservas"
            >
              <thead>
                <tr>
                  <th scope="col">Espacio</th>
                  <th scope="col">Fecha</th>
                  <th scope="col">Horario</th>
                  <th scope="col">Estado</th>
                  <th scope="col">ID de usuario</th>
                  <th scope="col">Creada en (Santo Domingo)</th>
                  <th scope="col">ID de reserva</th>
                  <th scope="col">Acciones administrativas</th>
                </tr>
              </thead>
              <tbody>
                {reservas.map((item) => {
                  const acciones = obtenerAccionesAdminReserva(item.estado)
                  const esTerminal = esEstadoReservaTerminal(item.estado)
                  const esPropia = item.usuarioId === usuario.id
                  const filaSeleccionada =
                    accionSeleccionada?.reserva.id === item.id
                  const climaSeleccionado =
                    reservaClimaSeleccionada?.id === item.id
                  const consultandoClimaFila =
                    climaSeleccionado && cargandoClima

                  return (
                    <tr
                      key={item.id}
                      data-testid={`fila-admin-reserva-${item.id}`}
                      data-estado-reserva={item.estado}
                    >
                      <td data-label="Espacio">
                        <strong>{item.espacio}</strong>
                      </td>
                      <td data-label="Fecha">
                        <span data-testid={`fecha-admin-reserva-${item.id}`}>
                          {formatearFechaCalendario(item.fecha)}
                        </span>
                        <span className="cell-subtext">
                          <code>{item.fecha}</code>
                        </span>
                      </td>
                      <td data-label="Horario">
                        <span data-testid={`horario-admin-reserva-${item.id}`}>
                          {formatearHoraCalendario(item.horaInicio)} –{' '}
                          {formatearHoraCalendario(item.horaFin)}
                        </span>
                        <span className="cell-subtext">
                          <code>
                            {item.horaInicio} - {item.horaFin}
                          </code>
                        </span>
                      </td>
                      <td data-label="Estado">
                        <span
                          className={obtenerClaseBadgeEstadoReserva(item.estado)}
                          data-testid={`estado-admin-reserva-${item.id}`}
                        >
                          {item.estado}
                        </span>
                      </td>
                      <td data-label="ID de usuario">
                        <code>{item.usuarioId}</code>
                        {esPropia && (
                          <span
                            className="own-request-badge"
                            data-testid={`etiqueta-propia-reserva-${item.id}`}
                          >
                            Tu reserva
                          </span>
                        )}
                      </td>
                      <td data-label="Creada en (Santo Domingo)">
                        <time dateTime={item.creadaEn}>
                          {formatearInstanteSantoDomingo(item.creadaEn)}
                        </time>
                      </td>
                      <td data-label="ID de reserva">
                        <code>{item.id}</code>
                      </td>
                      <td data-label="Acciones administrativas">
                        <div className="table-actions-cell">
                          <div className="table-actions-row">
                            <button
                              type="button"
                              className="btn-secondary btn-inline btn-sm"
                              disabled={consultandoClimaFila}
                              onClick={() => {
                                void handleConsultarClimaReserva(item)
                              }}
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
                                  onClick={() =>
                                    handleIniciarAccion(accion, item)
                                  }
                                  aria-pressed={activa}
                                  data-testid={`btn-${accion}-reserva-${item.id}`}
                                >
                                  {ETIQUETA_BOTON_ACCION[accion]}
                                </button>
                              )
                            })}
                          </div>
                          {acciones.length === 0 && (
                            <span
                              className="terminal-state-note"
                              data-testid={`estado-terminal-admin-nota-${item.id}`}
                            >
                              {esTerminal
                                ? 'Estado terminal (sin acciones)'
                                : 'Sin acciones disponibles'}
                            </span>
                          )}
                        </div>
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
