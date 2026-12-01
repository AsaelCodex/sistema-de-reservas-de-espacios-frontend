import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from 'react'
import { navigateTo } from '../../../app/router.ts'
import { useAuth } from '../../auth/AuthContext.ts'
import { formatearInstanteSantoDomingo } from '../../permisos/types/permisos.ts'
import { ejecutarCrearReserva } from '../reservasService.ts'
import {
  formatearFechaCalendario,
  formatearHoraCalendario,
  LONGITUD_MAXIMA_ESPACIO_RESERVA,
  validarFormularioCrearReserva,
  type ErrorReservasClasificado,
  type ReservaItem,
} from '../types/reservas.ts'

interface ConfirmacionReservaCreada {
  readonly mensaje: string
  readonly reserva: ReservaItem | null
  readonly datosEnviados: {
    readonly espacio: string
    readonly fecha: string
    readonly horaInicio: string
    readonly horaFin: string
  }
}

function obtenerErrorCampoServidor(
  fieldErrors: Record<string, string[]>,
  candidatos: readonly string[]
): string | null {
  for (const [key, messages] of Object.entries(fieldErrors)) {
    if (candidatos.includes(key.toLowerCase()) && messages.length > 0) {
      return messages[0] ?? null
    }
  }
  return null
}

export function NewReservationView() {
  const { usuario } = useAuth()

  const [espacio, setEspacio] = useState('')
  const [fecha, setFecha] = useState('')
  const [horaInicio, setHoraInicio] = useState('')
  const [horaFin, setHoraFin] = useState('')

  const [erroresLocales, setErroresLocales] = useState<{
    readonly espacio?: string
    readonly fecha?: string
    readonly horaInicio?: string
    readonly horaFin?: string
  }>({})

  const [enviando, setEnviando] = useState(false)
  const [errorCreacion, setErrorCreacion] =
    useState<ErrorReservasClasificado | null>(null)
  const [confirmacionCreada, setConfirmacionCreada] =
    useState<ConfirmacionReservaCreada | null>(null)

  const creacionOpIdRef = useRef(0)
  const enviandoRef = useRef(false)
  const montadoRef = useRef(true)
  const espacioRef = useRef<HTMLInputElement>(null)
  const fechaRef = useRef<HTMLInputElement>(null)
  const horaInicioRef = useRef<HTMLInputElement>(null)
  const horaFinRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    montadoRef.current = true
    return () => {
      montadoRef.current = false
      creacionOpIdRef.current += 1
      enviandoRef.current = false
    }
  }, [])

  if (!usuario) {
    return null
  }

  function handleNavegarInterno(
    event: MouseEvent<HTMLAnchorElement>,
    destino: string
  ) {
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
    navigateTo(destino)
  }

  async function handleSubmitCrearReserva(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (enviandoRef.current) {
      return
    }

    setErrorCreacion(null)
    setConfirmacionCreada(null)

    const validacion = validarFormularioCrearReserva({
      espacio,
      fecha,
      horaInicio,
      horaFin,
    })

    if (!validacion.valido || !validacion.payload) {
      setErroresLocales(validacion.erroresCampos)
      if (validacion.erroresCampos.espacio) {
        espacioRef.current?.focus()
      } else if (validacion.erroresCampos.fecha) {
        fechaRef.current?.focus()
      } else if (validacion.erroresCampos.horaInicio) {
        horaInicioRef.current?.focus()
      } else if (validacion.erroresCampos.horaFin) {
        horaFinRef.current?.focus()
      }
      return
    }

    setErroresLocales({})

    creacionOpIdRef.current += 1
    const opId = creacionOpIdRef.current
    enviandoRef.current = true
    setEnviando(true)

    const payloadEnviado = validacion.payload

    const respuesta = await ejecutarCrearReserva(payloadEnviado, {
      sigueActivo: () =>
        montadoRef.current && creacionOpIdRef.current === opId,
    })

    if (
      !montadoRef.current ||
      creacionOpIdRef.current !== opId ||
      respuesta === null
    ) {
      return
    }

    enviandoRef.current = false
    setEnviando(false)

    if (respuesta.resultado) {
      setConfirmacionCreada({
        mensaje:
          'Tu solicitud quedó registrada en estado Solicitada y pendiente de confirmación por un administrador.',
        reserva: respuesta.resultado.reserva,
        datosEnviados: payloadEnviado,
      })
      setEspacio('')
      setFecha('')
      setHoraInicio('')
      setHoraFin('')
      return
    }

    if (respuesta.errorAccion) {
      setErrorCreacion(respuesta.errorAccion)
      const errEsp = obtenerErrorCampoServidor(
        respuesta.errorAccion.fieldErrors,
        ['espacio', 'space']
      )
      const errFec = obtenerErrorCampoServidor(
        respuesta.errorAccion.fieldErrors,
        ['fecha', 'date']
      )
      const errIni = obtenerErrorCampoServidor(
        respuesta.errorAccion.fieldErrors,
        ['horainicio', 'starttime']
      )
      const errFin = obtenerErrorCampoServidor(
        respuesta.errorAccion.fieldErrors,
        ['horafin', 'endtime']
      )
      if (errEsp) espacioRef.current?.focus()
      else if (errFec) fechaRef.current?.focus()
      else if (errIni) horaInicioRef.current?.focus()
      else if (errFin) horaFinRef.current?.focus()
    }
  }

  const errorEspacioServidor = errorCreacion
    ? obtenerErrorCampoServidor(errorCreacion.fieldErrors, ['espacio', 'space'])
    : null
  const errorFechaServidor = errorCreacion
    ? obtenerErrorCampoServidor(errorCreacion.fieldErrors, ['fecha', 'date'])
    : null
  const errorHoraInicioServidor = errorCreacion
    ? obtenerErrorCampoServidor(errorCreacion.fieldErrors, [
        'horainicio',
        'starttime',
      ])
    : null
  const errorHoraFinServidor = errorCreacion
    ? obtenerErrorCampoServidor(errorCreacion.fieldErrors, [
        'horafin',
        'endtime',
      ])
    : null

  const errorCampoEspacio = erroresLocales.espacio ?? errorEspacioServidor
  const errorCampoFecha = erroresLocales.fecha ?? errorFechaServidor
  const errorCampoHoraInicio =
    erroresLocales.horaInicio ?? errorHoraInicioServidor
  const errorCampoHoraFin = erroresLocales.horaFin ?? errorHoraFinServidor

  return (
    <div className="page-stack" aria-labelledby="nueva-reserva-titulo">
      <header className="page-intro">
        <h1 id="nueva-reserva-titulo">Nueva reserva</h1>
        <p className="page-subtitle">
          Indica el espacio, la fecha y el horario que necesitas. La solicitud
          se registra en estado Solicitada hasta su confirmación.
        </p>
      </header>

      <section className="surface-panel" aria-label="Formulario de nueva reserva">
        {confirmacionCreada && (
          <div
            className="alert alert-success"
            role="status"
            data-testid="alerta-exito-crear-reserva"
          >
            <strong>Reserva registrada:</strong> {confirmacionCreada.mensaje}
            <dl
              className="created-reservation-summary"
              data-testid="resumen-reserva-creada"
            >
              <div className="created-reservation-row">
                <dt>Espacio</dt>
                <dd>
                  <strong>
                    {confirmacionCreada.reserva?.espacio ??
                      confirmacionCreada.datosEnviados.espacio}
                  </strong>
                </dd>
              </div>
              <div className="created-reservation-row">
                <dt>Fecha</dt>
                <dd>
                  {formatearFechaCalendario(
                    confirmacionCreada.reserva?.fecha ??
                      confirmacionCreada.datosEnviados.fecha
                  )}
                </dd>
              </div>
              <div className="created-reservation-row">
                <dt>Horario</dt>
                <dd>
                  {formatearHoraCalendario(
                    confirmacionCreada.reserva?.horaInicio ??
                      confirmacionCreada.datosEnviados.horaInicio
                  )}{' '}
                  –{' '}
                  {formatearHoraCalendario(
                    confirmacionCreada.reserva?.horaFin ??
                      confirmacionCreada.datosEnviados.horaFin
                  )}
                </dd>
              </div>
              <div className="created-reservation-row">
                <dt>Estado</dt>
                <dd>
                  <span
                    className="status-badge status-badge-warning"
                    data-testid="estado-reserva-creada"
                  >
                    {confirmacionCreada.reserva?.estado ?? 'Solicitada'}
                  </span>
                </dd>
              </div>
              {confirmacionCreada.reserva && (
                <div className="created-reservation-row">
                  <dt>Registrada</dt>
                  <dd>
                    <time dateTime={confirmacionCreada.reserva.creadaEn}>
                      {formatearInstanteSantoDomingo(
                        confirmacionCreada.reserva.creadaEn
                      )}
                    </time>
                  </dd>
                </div>
              )}
            </dl>
            <div className="page-actions">
              <a
                href="/reservas"
                className="btn-primary btn-inline"
                onClick={(event) => handleNavegarInterno(event, '/reservas')}
                data-testid="enlace-volver-listado-exito"
              >
                Volver a mis reservas
              </a>
            </div>
          </div>
        )}

        {errorCreacion && (
          <div
            className="alert alert-error"
            role="alert"
            data-testid="alerta-error-crear-reserva"
            data-error-category={errorCreacion.categoria}
          >
            <strong>{errorCreacion.titulo}:</strong> {errorCreacion.mensaje}
            {errorCreacion.ofrecerSolicitarPermiso && (
              <div className="permission-fallback-actions">
                <p className="permission-fallback-note">
                  Puedes solicitar autorización o revisar tus solicitudes en Mis
                  permisos. Ten en cuenta que el historial de solicitudes no
                  confirma por sí solo que el acceso siga vigente. Los datos del
                  formulario se conservaron.
                </p>
                <a
                  href="/permisos"
                  className="btn-secondary btn-inline btn-sm"
                  onClick={(event) => handleNavegarInterno(event, '/permisos')}
                  data-testid="enlace-ir-permisos-desde-reserva"
                >
                  Ir a Mis permisos
                </a>
              </div>
            )}
          </div>
        )}

        <form
          className="reservation-form"
          onSubmit={handleSubmitCrearReserva}
          noValidate
          aria-busy={enviando}
          data-testid="form-crear-reserva"
        >
          <div className="form-field">
            <label htmlFor="reserva-espacio-input">Espacio o equipo</label>
            <input
              ref={espacioRef}
              id="reserva-espacio-input"
              name="espacio"
              type="text"
              required
              maxLength={LONGITUD_MAXIMA_ESPACIO_RESERVA}
              disabled={enviando}
              placeholder="Ej. Laboratorio de Redes A-101"
              value={espacio}
              onChange={(event) => {
                setEspacio(event.target.value)
                if (erroresLocales.espacio) {
                  setErroresLocales((prev) => ({ ...prev, espacio: undefined }))
                }
              }}
              aria-invalid={Boolean(errorCampoEspacio)}
              aria-describedby={
                errorCampoEspacio
                  ? 'reserva-espacio-ayuda reserva-espacio-error'
                  : 'reserva-espacio-ayuda'
              }
              data-testid="input-reserva-espacio"
            />
            <p id="reserva-espacio-ayuda" className="field-hint">
              Texto libre (máximo {LONGITUD_MAXIMA_ESPACIO_RESERVA} caracteres).
              La disponibilidad se valida al enviar la solicitud.
            </p>
            {errorCampoEspacio && (
              <p
                id="reserva-espacio-error"
                className="field-error"
                role="alert"
                data-testid="error-reserva-espacio"
              >
                {errorCampoEspacio}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="reserva-fecha-input">Fecha</label>
            <input
              ref={fechaRef}
              id="reserva-fecha-input"
              name="fecha"
              type="date"
              required
              disabled={enviando}
              value={fecha}
              onChange={(event) => {
                setFecha(event.target.value)
                if (erroresLocales.fecha) {
                  setErroresLocales((prev) => ({ ...prev, fecha: undefined }))
                }
              }}
              aria-invalid={Boolean(errorCampoFecha)}
              aria-describedby={
                errorCampoFecha
                  ? 'reserva-fecha-ayuda reserva-fecha-error'
                  : 'reserva-fecha-ayuda'
              }
              data-testid="input-reserva-fecha"
            />
            <p id="reserva-fecha-ayuda" className="field-hint">
              Fecha de calendario de la reserva.
            </p>
            {errorCampoFecha && (
              <p
                id="reserva-fecha-error"
                className="field-error"
                role="alert"
                data-testid="error-reserva-fecha"
              >
                {errorCampoFecha}
              </p>
            )}
          </div>

          <div className="reservation-time-grid">
            <div className="form-field">
              <label htmlFor="reserva-hora-inicio-input">Hora de inicio</label>
              <input
                ref={horaInicioRef}
                id="reserva-hora-inicio-input"
                name="horaInicio"
                type="time"
                step={60}
                required
                disabled={enviando}
                value={horaInicio}
                onChange={(event) => {
                  setHoraInicio(event.target.value)
                  if (erroresLocales.horaInicio || erroresLocales.horaFin) {
                    setErroresLocales((prev) => ({
                      ...prev,
                      horaInicio: undefined,
                      horaFin: undefined,
                    }))
                  }
                }}
                aria-invalid={Boolean(errorCampoHoraInicio)}
                aria-describedby={
                  errorCampoHoraInicio
                    ? 'reserva-hora-inicio-ayuda reserva-hora-inicio-error'
                    : 'reserva-hora-inicio-ayuda'
                }
                data-testid="input-reserva-hora-inicio"
              />
              <p id="reserva-hora-inicio-ayuda" className="field-hint">
                Hora de inicio dentro del mismo día.
              </p>
              {errorCampoHoraInicio && (
                <p
                  id="reserva-hora-inicio-error"
                  className="field-error"
                  role="alert"
                  data-testid="error-reserva-hora-inicio"
                >
                  {errorCampoHoraInicio}
                </p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="reserva-hora-fin-input">Hora de fin</label>
              <input
                ref={horaFinRef}
                id="reserva-hora-fin-input"
                name="horaFin"
                type="time"
                step={60}
                required
                disabled={enviando}
                value={horaFin}
                onChange={(event) => {
                  setHoraFin(event.target.value)
                  if (erroresLocales.horaFin) {
                    setErroresLocales((prev) => ({
                      ...prev,
                      horaFin: undefined,
                    }))
                  }
                }}
                aria-invalid={Boolean(errorCampoHoraFin)}
                aria-describedby={
                  errorCampoHoraFin
                    ? 'reserva-hora-fin-ayuda reserva-hora-fin-error'
                    : 'reserva-hora-fin-ayuda'
                }
                data-testid="input-reserva-hora-fin"
              />
              <p id="reserva-hora-fin-ayuda" className="field-hint">
                Debe ser posterior a la hora de inicio.
              </p>
              {errorCampoHoraFin && (
                <p
                  id="reserva-hora-fin-error"
                  className="field-error"
                  role="alert"
                  data-testid="error-reserva-hora-fin"
                >
                  {errorCampoHoraFin}
                </p>
              )}
            </div>
          </div>

          <div className="page-actions">
            <button
              type="submit"
              className="btn-primary btn-inline"
              disabled={enviando}
              data-testid="btn-enviar-crear-reserva"
            >
              {enviando ? 'Registrando reserva...' : 'Solicitar reserva'}
            </button>
            <a
              href="/reservas"
              className="btn-secondary btn-inline"
              onClick={(event) => handleNavegarInterno(event, '/reservas')}
              data-testid="enlace-volver-mis-reservas"
            >
              Volver a mis reservas
            </a>
          </div>
        </form>
      </section>
    </div>
  )
}
