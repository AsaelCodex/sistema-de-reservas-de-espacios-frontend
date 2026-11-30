import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from 'react'
import { navigateTo } from '../../../app/router.ts'
import { useAuth } from '../../auth/AuthContext.ts'
import { formatearInstanteSantoDomingo } from '../../permisos/types/permisos.ts'
import {
  ejecutarCancelarReserva,
  ejecutarConsultaReservasPropias,
  ejecutarEvaluacionClimaticaReserva,
} from '../reservasService.ts'
import {
  esEstadoReservaTerminal,
  formatearFechaCalendario,
  formatearHoraCalendario,
  puedeCancelarReservaPropia,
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

interface ResumenCancelacionReserva {
  readonly reservaId: string
  readonly espacio: string
  readonly fecha: string
  readonly horario: string
  readonly mensaje: string
}

export function MyReservationsView() {
  const { usuario } = useAuth()

  const [reservas, setReservas] = useState<readonly ReservaItem[]>([])
  const [cargandoLista, setCargandoLista] = useState(true)
  const [actualizandoManual, setActualizandoManual] = useState(false)
  const [errorLista, setErrorLista] = useState<ErrorReservasClasificado | null>(
    null
  )
  const [mensajeLista, setMensajeLista] = useState<string | null>(null)

  const [reservaPorCancelar, setReservaPorCancelar] =
    useState<ReservaItem | null>(null)
  const [cancelando, setCancelando] = useState(false)
  const [errorCancelacion, setErrorCancelacion] =
    useState<ErrorReservasClasificado | null>(null)
  const [ultimaCancelacion, setUltimaCancelacion] =
    useState<ResumenCancelacionReserva | null>(null)

  const [reservaClimaSeleccionada, setReservaClimaSeleccionada] =
    useState<ReservaItem | null>(null)
  const [cargandoClima, setCargandoClima] = useState(false)
  const [evaluacionClima, setEvaluacionClima] =
    useState<EvaluacionClimaticaReserva | null>(null)
  const [errorClima, setErrorClima] =
    useState<ErrorEvaluacionClimaticaClasificado | null>(null)

  const consultaOpIdRef = useRef(0)
  const cancelacionOpIdRef = useRef(0)
  const cancelandoRef = useRef(false)
  const climaOpIdRef = useRef(0)
  const climaReservaIdRef = useRef<string | null>(null)
  const climaEnVueloIdRef = useRef<string | null>(null)
  const montadoRef = useRef(true)

  const ejecutarCargaReservasPropias = useCallback(
    async (opId: number, opciones: { manual?: boolean } = {}) => {
      const respuesta = await ejecutarConsultaReservasPropias({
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
          setMensajeLista('Listado de reservas actualizado desde el servidor.')
        }
        return
      }

      if (respuesta.errorConsulta) {
        setErrorLista(respuesta.errorConsulta)
      }
    },
    []
  )

  const cargarReservasPropias = useCallback(
    async (
      opciones: {
        manual?: boolean
        conservarResultadoCancelacion?: boolean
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
      if (!opciones.conservarResultadoCancelacion) {
        setUltimaCancelacion(null)
      }

      await ejecutarCargaReservasPropias(opId, { manual: opciones.manual })
    },
    [ejecutarCargaReservasPropias]
  )

  useEffect(() => {
    montadoRef.current = true
    consultaOpIdRef.current += 1
    const opIdInicial = consultaOpIdRef.current
    void ejecutarCargaReservasPropias(opIdInicial)

    return () => {
      montadoRef.current = false
      consultaOpIdRef.current += 1
      cancelacionOpIdRef.current += 1
      cancelandoRef.current = false
      climaOpIdRef.current += 1
      climaReservaIdRef.current = null
      climaEnVueloIdRef.current = null
    }
  }, [ejecutarCargaReservasPropias])

  if (!usuario) {
    return null
  }

  function handleNavegarNuevaReserva(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey
    ) {
      return
    }
    event.preventDefault()
    navigateTo('/reservas/nueva')
  }

  function handleIniciarCancelacion(reserva: ReservaItem) {
    if (cancelandoRef.current) {
      return
    }
    if (!puedeCancelarReservaPropia(reserva.estado)) {
      return
    }
    setReservaPorCancelar(reserva)
    setErrorCancelacion(null)
    setUltimaCancelacion(null)
    setMensajeLista(null)
  }

  function handleCerrarConfirmacionCancelacion() {
    if (cancelandoRef.current) {
      return
    }
    setReservaPorCancelar(null)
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
        await cargarReservasPropias({ conservarResultadoCancelacion: true })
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

  async function handleConfirmarCancelacion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!reservaPorCancelar || cancelandoRef.current) {
      return
    }

    setErrorCancelacion(null)
    setUltimaCancelacion(null)
    setMensajeLista(null)

    cancelacionOpIdRef.current += 1
    const opId = cancelacionOpIdRef.current
    cancelandoRef.current = true
    setCancelando(true)

    const objetivo = reservaPorCancelar

    const respuesta = await ejecutarCancelarReserva(objetivo.id, {
      sigueActivo: () =>
        montadoRef.current && cancelacionOpIdRef.current === opId,
    })

    if (
      !montadoRef.current ||
      cancelacionOpIdRef.current !== opId ||
      respuesta === null
    ) {
      return
    }

    cancelandoRef.current = false
    setCancelando(false)

    if (respuesta.resultado) {
      setReservaPorCancelar(null)
      setUltimaCancelacion({
        reservaId: objetivo.id,
        espacio: objetivo.espacio,
        fecha: formatearFechaCalendario(objetivo.fecha),
        horario: `${formatearHoraCalendario(objetivo.horaInicio)} - ${formatearHoraCalendario(objetivo.horaFin)}`,
        mensaje:
          'La reserva quedó en estado Cancelada y el horario ya no está ocupado por ella.',
      })
      await cargarReservasPropias({ conservarResultadoCancelacion: true })
      return
    }

    if (respuesta.errorAccion) {
      setErrorCancelacion(respuesta.errorAccion)
      if (respuesta.errorAccion.requiereActualizarListado) {
        setReservaPorCancelar(null)
        await cargarReservasPropias({ conservarResultadoCancelacion: true })
      }
    }
  }

  return (
    <section className="page-card" aria-labelledby="reservas-titulo">
      <header className="page-header">
        <p className="page-eyebrow">Mis reservas · Módulo de negocio</p>
        <h1 id="reservas-titulo">Mis reservas de espacios</h1>
        <p className="page-description">
          Consulta el estado de tus reservas registradas y solicita o cancela
          reservas propias cuando su estado lo permite (RF-NEG-02, RF-NEG-03,
          RF-NEG-04, RF-NEG-05, RF-NEG-06).
        </p>
      </header>

      <div
        className="alert alert-info"
        role="note"
        data-testid="aviso-alcance-reservas"
      >
        <strong>Nota sobre disponibilidad y estados:</strong> Este listado
        muestra únicamente tus reservas propias consultadas desde{' '}
        <code>GET /api/reservas/mias</code> y no representa un calendario de
        disponibilidad global del recinto. Las reservas en estado{' '}
        <code>Solicitada</code> o <code>Confirmada</code> pueden cancelarse; los
        estados <code>Rechazada</code>, <code>Cancelada</code> y{' '}
        <code>Finalizada</code> son terminales y no admiten transiciones de
        salida.
      </div>

      {ultimaCancelacion && (
        <div
          className="alert alert-success"
          role="status"
          data-testid="alerta-exito-cancelar-reserva"
        >
          <strong>
            Reserva de <code>{ultimaCancelacion.espacio}</code> (
            {ultimaCancelacion.fecha}, {ultimaCancelacion.horario}) cancelada:
          </strong>{' '}
          {ultimaCancelacion.mensaje}
        </div>
      )}

      {errorCancelacion && (
        <div
          className="alert alert-error"
          role="alert"
          data-testid="alerta-error-cancelar-reserva"
          data-error-category={errorCancelacion.categoria}
        >
          <strong>{errorCancelacion.titulo}:</strong> {errorCancelacion.mensaje}
        </div>
      )}

      {reservaPorCancelar && (
        <section
          className="confirmation-panel"
          aria-labelledby="confirmar-cancelacion-reserva-titulo"
          data-testid="panel-confirmacion-cancelar-reserva"
        >
          <h2
            id="confirmar-cancelacion-reserva-titulo"
            className="auth-section-title"
          >
            Confirmar cancelación de reserva
          </h2>
          <p className="auth-section-desc">
            Vas a cancelar la reserva <code>{reservaPorCancelar.id}</code> del
            espacio <strong>{reservaPorCancelar.espacio}</strong> programada
            para el{' '}
            <strong>
              {formatearFechaCalendario(reservaPorCancelar.fecha)}
            </strong>{' '}
            en horario{' '}
            <strong>
              {formatearHoraCalendario(reservaPorCancelar.horaInicio)} –{' '}
              {formatearHoraCalendario(reservaPorCancelar.horaFin)}
            </strong>{' '}
            (estado actual: <code>{reservaPorCancelar.estado}</code>). Al
            confirmar, la reserva pasará al estado terminal{' '}
            <code>Cancelada</code> y liberará el horario.
          </p>

          <form
            className="auth-form"
            onSubmit={handleConfirmarCancelacion}
            noValidate
            aria-busy={cancelando}
          >
            <div className="page-actions">
              <button
                type="submit"
                className="btn-primary btn-inline"
                disabled={cancelando}
                data-testid="btn-confirmar-cancelacion-reserva"
              >
                {cancelando
                  ? 'Cancelando reserva...'
                  : 'Confirmar cancelación'}
              </button>
              <button
                type="button"
                className="btn-secondary btn-inline"
                onClick={handleCerrarConfirmacionCancelacion}
                disabled={cancelando}
                data-testid="btn-descartar-cancelacion-reserva"
              >
                Volver sin cancelar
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
          prefijoTestId="panel-evaluacion-climatica"
        />
      )}

      <section aria-labelledby="reservas-listado-titulo">
        <div className="section-toolbar">
          <div>
            <h2 id="reservas-listado-titulo" className="auth-section-title">
              Listado de reservas propias
            </h2>
            <p className="auth-section-desc">
              La fecha y el horario de cada reserva se muestran como valores de
              calendario sin desplazamiento de zona horaria. La fecha de
              creación UTC se muestra en{' '}
              <code>America/Santo_Domingo</code>.
            </p>
          </div>

          <div className="toolbar-actions-group">
            <a
              href="/reservas/nueva"
              className="btn-primary btn-inline"
              onClick={handleNavegarNuevaReserva}
              data-testid="enlace-ir-nueva-reserva"
            >
              Nueva reserva
            </a>
            <button
              type="button"
              className="btn-secondary btn-inline"
              onClick={() => {
                void cargarReservasPropias({ manual: true })
              }}
              disabled={cargandoLista || actualizandoManual || cancelando}
              data-testid="btn-actualizar-mis-reservas"
            >
              {actualizandoManual || cargandoLista
                ? 'Actualizando listado...'
                : 'Actualizar listado'}
            </button>
          </div>
        </div>

        {mensajeLista && (
          <div
            className="alert alert-success"
            role="status"
            data-testid="alerta-lista-mis-reservas"
          >
            <strong>Listado sincronizado:</strong> {mensajeLista}
          </div>
        )}

        {errorLista && (
          <div
            className="alert alert-error"
            role="alert"
            data-testid="alerta-error-lista-mis-reservas"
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
            data-testid="estado-carga-mis-reservas"
          >
            Cargando tus reservas registradas...
          </div>
        ) : reservas.length === 0 ? (
          <div
            className="empty-state-box"
            role="status"
            data-testid="estado-vacio-mis-reservas"
          >
            <p className="empty-state-text">
              No tienes reservas registradas todavía.
            </p>
            <div className="page-actions empty-state-actions">
              <a
                href="/reservas/nueva"
                className="btn-primary btn-inline"
                onClick={handleNavegarNuevaReserva}
                data-testid="enlace-vacio-nueva-reserva"
              >
                Solicitar nueva reserva
              </a>
            </div>
          </div>
        ) : (
          <div className="table-responsive" aria-busy={actualizandoManual}>
            <table
              className="data-table"
              aria-label="Reservas de espacio propias"
              data-testid="tabla-mis-reservas"
            >
              <thead>
                <tr>
                  <th scope="col">Espacio</th>
                  <th scope="col">Fecha</th>
                  <th scope="col">Horario</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Creada en (Santo Domingo)</th>
                  <th scope="col">ID de reserva</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {reservas.map((item) => {
                  const esCancelable = puedeCancelarReservaPropia(item.estado)
                  const esTerminal = esEstadoReservaTerminal(item.estado)
                  const seleccionada = reservaPorCancelar?.id === item.id
                  const climaSeleccionado =
                    reservaClimaSeleccionada?.id === item.id
                  const consultandoClimaFila =
                    climaSeleccionado && cargandoClima

                  return (
                    <tr
                      key={item.id}
                      data-testid={`fila-mi-reserva-${item.id}`}
                      data-estado-reserva={item.estado}
                    >
                      <td data-label="Espacio">
                        <strong>{item.espacio}</strong>
                      </td>
                      <td data-label="Fecha">
                        <span data-testid={`fecha-mi-reserva-${item.id}`}>
                          {formatearFechaCalendario(item.fecha)}
                        </span>
                        <span className="cell-subtext">
                          <code>{item.fecha}</code>
                        </span>
                      </td>
                      <td data-label="Horario">
                        <span data-testid={`horario-mi-reserva-${item.id}`}>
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
                          data-testid={`estado-mi-reserva-${item.id}`}
                        >
                          {item.estado}
                        </span>
                      </td>
                      <td data-label="Creada en (Santo Domingo)">
                        <time dateTime={item.creadaEn}>
                          {formatearInstanteSantoDomingo(item.creadaEn)}
                        </time>
                      </td>
                      <td data-label="ID de reserva">
                        <code>{item.id}</code>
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
                              aria-pressed={climaSeleccionado}
                              data-testid={`btn-clima-reserva-${item.id}`}
                            >
                              {consultandoClimaFila
                                ? 'Consultando clima...'
                                : 'Evaluar clima'}
                            </button>
                            {esCancelable && (
                              <button
                                type="button"
                                className="btn-secondary btn-inline btn-sm"
                                disabled={cancelando}
                                onClick={() => handleIniciarCancelacion(item)}
                                aria-pressed={seleccionada}
                                data-testid={`btn-cancelar-reserva-${item.id}`}
                              >
                                Cancelar reserva
                              </button>
                            )}
                          </div>
                          {!esCancelable && (
                            <span
                              className="terminal-state-note"
                              data-testid={`estado-terminal-nota-${item.id}`}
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
