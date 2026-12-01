import {
  formatearFechaCalendario,
  formatearHoraCalendario,
  type ErrorEvaluacionClimaticaClasificado,
  type EvaluacionClimaticaReserva,
  type ReservaItem,
} from '../types/reservas.ts'

export interface WeatherEvaluationPanelProps {
  readonly reserva: ReservaItem
  readonly cargando: boolean
  readonly evaluacion: EvaluacionClimaticaReserva | null
  readonly errorEvaluacion: ErrorEvaluacionClimaticaClasificado | null
  readonly onReintentar: () => void
  readonly onCerrar: () => void
  readonly prefijoTestId?: string
}

export function WeatherEvaluationPanel({
  reserva,
  cargando,
  evaluacion,
  errorEvaluacion,
  onReintentar,
  onCerrar,
  prefijoTestId = 'panel-evaluacion-climatica',
}: WeatherEvaluationPanelProps) {
  const evaluacionActiva =
    evaluacion && evaluacion.reservaId === reserva.id ? evaluacion : null

  const claseAlertaError =
    errorEvaluacion?.categoria === 'no_evaluable'
      ? 'alert alert-warning'
      : 'alert alert-error'

  const fechaReserva = formatearFechaCalendario(reserva.fecha)
  const horarioReserva = `${formatearHoraCalendario(reserva.horaInicio)} – ${formatearHoraCalendario(reserva.horaFin)}`

  return (
    <section
      className="surface-panel weather-evaluation-panel"
      aria-labelledby={`${prefijoTestId}-titulo`}
      aria-busy={cargando}
      data-testid={prefijoTestId}
      data-reserva-id={reserva.id}
    >
      <div className="section-toolbar weather-panel-header">
        <div>
          <h2 id={`${prefijoTestId}-titulo`} className="auth-section-title">
            Pronóstico para {reserva.espacio}
          </h2>
          <p className="auth-section-desc">
            {fechaReserva} · {horarioReserva} · Estado: {reserva.estado}
          </p>
        </div>

        <div className="toolbar-actions-group">
          <button
            type="button"
            className="btn-secondary btn-inline btn-sm"
            onClick={onReintentar}
            disabled={cargando}
            data-testid="btn-reconsultar-clima-reserva"
          >
            {cargando ? 'Consultando...' : 'Actualizar pronóstico'}
          </button>
          <button
            type="button"
            className="btn-secondary btn-inline btn-sm"
            onClick={onCerrar}
            data-testid="btn-cerrar-clima-reserva"
          >
            Cerrar
          </button>
        </div>
      </div>

      <p
        className="field-hint weather-panel-note"
        data-testid="nota-orientacion-clima"
      >
        Consulta bajo demanda con la ubicación configurada en el sistema. Este
        pronóstico es solo orientativo y no modifica el estado ni el horario de
        la reserva.
      </p>

      {cargando && (
        <div
          className="empty-state-box"
          role="status"
          aria-live="polite"
          data-testid="estado-carga-clima-reserva"
        >
          Consultando el pronóstico para {reserva.espacio}...
        </div>
      )}

      {!cargando && errorEvaluacion && (
        <div
          className={claseAlertaError}
          role="alert"
          data-testid="alerta-error-clima-reserva"
          data-error-category={errorEvaluacion.categoria}
          data-http-status={
            errorEvaluacion.codigoHttp !== null
              ? String(errorEvaluacion.codigoHttp)
              : undefined
          }
        >
          <strong>{errorEvaluacion.titulo}:</strong> {errorEvaluacion.mensaje}
        </div>
      )}

      {!cargando && evaluacionActiva && (
        <div
          className="weather-evaluation-result"
          data-testid="resultado-clima-reserva"
          data-advertencia-lluvia={String(evaluacionActiva.advertenciaLluvia)}
        >
          <div
            className={
              evaluacionActiva.advertenciaLluvia
                ? 'alert alert-warning'
                : 'alert alert-info'
            }
            role="status"
            data-testid="alerta-orientacion-clima-reserva"
          >
            <p className="weather-guidance-heading">
              <strong>{evaluacionActiva.orientacion}</strong>
              <span
                className={
                  evaluacionActiva.advertenciaLluvia
                    ? 'status-badge status-badge-warning'
                    : 'status-badge status-badge-success'
                }
                data-testid="badge-advertencia-lluvia"
              >
                {evaluacionActiva.advertenciaLluvia
                  ? 'Advertencia de lluvia'
                  : 'Sin advertencia de lluvia'}
              </span>
            </p>
            <p
              className="weather-guidance-message"
              data-testid="mensaje-publico-clima-reserva"
            >
              {evaluacionActiva.mensaje}
            </p>
          </div>

          <dl
            className="weather-summary-grid"
            data-testid="resumen-datos-clima-reserva"
          >
            <div className="weather-summary-item">
              <dt>Probabilidad máxima de lluvia</dt>
              <dd data-testid="clima-probabilidad-maxima">
                <strong className="weather-metric-value">
                  {evaluacionActiva.probabilidadMaximaLluvia}%
                </strong>
                <span
                  className="cell-subtext"
                  data-testid="clima-umbral-lluvia"
                >
                  Umbral de advertencia:{' '}
                  {evaluacionActiva.umbralProbabilidadLluvia}%
                </span>
              </dd>
            </div>
            <div className="weather-summary-item">
              <dt>Horario evaluado</dt>
              <dd data-testid="clima-fecha-horario">
                <strong>
                  {formatearFechaCalendario(evaluacionActiva.fecha)}
                </strong>{' '}
                · {formatearHoraCalendario(evaluacionActiva.horaInicio)} –{' '}
                {formatearHoraCalendario(evaluacionActiva.horaFin)}
                <span
                  className="cell-subtext"
                  data-testid="clima-zona-horaria"
                >
                  Zona horaria: {evaluacionActiva.zonaHoraria}
                </span>
              </dd>
            </div>
            <div className="weather-summary-item">
              <dt>Ubicación</dt>
              <dd data-testid="clima-ubicacion">
                <strong>{evaluacionActiva.ubicacion.nombre}</strong>
                <span className="cell-subtext">
                  {evaluacionActiva.ubicacion.latitud},{' '}
                  {evaluacionActiva.ubicacion.longitud}
                </span>
              </dd>
            </div>
          </dl>

          <div className="weather-hours-section">
            <h3 className="weather-hours-title">
              Probabilidad de lluvia por hora
            </h3>
            <div className="table-responsive">
              <table
                className="data-table weather-hours-table"
                aria-label="Probabilidad de lluvia por hora evaluada"
                data-testid="tabla-horas-clima-reserva"
              >
                <thead>
                  <tr>
                    <th scope="col">Hora</th>
                    <th scope="col">Probabilidad de lluvia</th>
                    <th scope="col">Referencia</th>
                  </tr>
                </thead>
                <tbody>
                  {evaluacionActiva.horasEvaluadas.map((item) => {
                    const alcanzaUmbral =
                      item.probabilidadLluvia >=
                      evaluacionActiva.umbralProbabilidadLluvia

                    return (
                      <tr
                        key={item.hora}
                        data-testid={`fila-hora-clima-${item.hora}`}
                      >
                        <td data-label="Hora">
                          <strong>{formatearHoraCalendario(item.hora)}</strong>
                        </td>
                        <td data-label="Probabilidad de lluvia">
                          <strong>{item.probabilidadLluvia}%</strong>
                        </td>
                        <td data-label="Referencia">
                          <span
                            className={
                              alcanzaUmbral
                                ? 'status-badge status-badge-warning'
                                : 'status-badge status-badge-neutral'
                            }
                          >
                            {alcanzaUmbral
                              ? `Alcanza umbral (${evaluacionActiva.umbralProbabilidadLluvia}%)`
                              : `Por debajo del umbral (${evaluacionActiva.umbralProbabilidadLluvia}%)`}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
