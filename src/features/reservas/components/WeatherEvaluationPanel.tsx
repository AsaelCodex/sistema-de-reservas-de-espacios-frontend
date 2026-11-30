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

  return (
    <section
      className="confirmation-panel weather-evaluation-panel"
      aria-labelledby={`${prefijoTestId}-titulo`}
      aria-busy={cargando}
      data-testid={prefijoTestId}
      data-reserva-id={reserva.id}
    >
      <div className="section-toolbar weather-panel-header">
        <div>
          <p className="page-eyebrow">
            Evaluación climática · Orientación para actividades al aire libre
          </p>
          <h2 id={`${prefijoTestId}-titulo`} className="auth-section-title">
            Pronóstico para <code>{reserva.espacio}</code>
          </h2>
          <p className="auth-section-desc">
            Reserva <code>{reserva.id}</code> · Fecha{' '}
            <strong>{formatearFechaCalendario(reserva.fecha)}</strong> (
            <code>{reserva.fecha}</code>) · Horario{' '}
            <strong>
              {formatearHoraCalendario(reserva.horaInicio)} –{' '}
              {formatearHoraCalendario(reserva.horaFin)}
            </strong>{' '}
            (
            <code>
              {reserva.horaInicio} - {reserva.horaFin}
            </code>
            ) · Estado actual: <code>{reserva.estado}</code>.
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
            {cargando ? 'Consultando pronóstico...' : 'Actualizar pronóstico'}
          </button>
          <button
            type="button"
            className="btn-secondary btn-inline btn-sm"
            onClick={onCerrar}
            data-testid="btn-cerrar-clima-reserva"
          >
            Cerrar evaluación
          </button>
        </div>
      </div>

      <p
        className="field-hint weather-panel-note"
        data-testid="nota-orientacion-clima"
      >
        Esta consulta se realiza bajo demanda sobre{' '}
        <code>GET /api/reservas/{'{id}'}/evaluacion-climatica</code> con la
        ubicación y configuración definidas en el servidor. Es una orientación
        para actividades al aire libre y no modifica el estado ni el horario de
        la reserva.
      </p>

      {cargando && (
        <div
          className="empty-state-box"
          role="status"
          aria-live="polite"
          data-testid="estado-carga-clima-reserva"
        >
          Consultando la evaluación climática de la reserva{' '}
          <code>{reserva.id}</code>...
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
              <strong>{evaluacionActiva.orientacion}</strong> ·{' '}
              <span
                className={
                  evaluacionActiva.advertenciaLluvia
                    ? 'status-badge status-badge-warning'
                    : 'status-badge status-badge-success'
                }
                data-testid="badge-advertencia-lluvia"
              >
                {evaluacionActiva.advertenciaLluvia
                  ? 'Advertencia de lluvia activa'
                  : 'Sin advertencia por umbral'}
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
            className="created-reservation-summary weather-metadata-grid"
            data-testid="resumen-datos-clima-reserva"
          >
            <div className="created-reservation-row">
              <dt>Reserva evaluada</dt>
              <dd data-testid="clima-reserva-id">
                <code>{evaluacionActiva.reservaId}</code>
              </dd>
            </div>
            <div className="created-reservation-row">
              <dt>Fecha y horario evaluados</dt>
              <dd data-testid="clima-fecha-horario">
                <strong>
                  {formatearFechaCalendario(evaluacionActiva.fecha)}
                </strong>{' '}
                (<code>{evaluacionActiva.fecha}</code>) ·{' '}
                <strong>
                  {formatearHoraCalendario(evaluacionActiva.horaInicio)} –{' '}
                  {formatearHoraCalendario(evaluacionActiva.horaFin)}
                </strong>{' '}
                (
                <code>
                  {evaluacionActiva.horaInicio} - {evaluacionActiva.horaFin}
                </code>
                )
              </dd>
            </div>
            <div className="created-reservation-row">
              <dt>Zona horaria del recinto</dt>
              <dd data-testid="clima-zona-horaria">
                <code>{evaluacionActiva.zonaHoraria}</code>
              </dd>
            </div>
            <div className="created-reservation-row">
              <dt>Ubicación utilizada por el servidor</dt>
              <dd data-testid="clima-ubicacion">
                <strong>{evaluacionActiva.ubicacion.nombre}</strong>{' '}
                <span className="cell-subtext">
                  Coordenadas:{' '}
                  <code>
                    {evaluacionActiva.ubicacion.latitud},{' '}
                    {evaluacionActiva.ubicacion.longitud}
                  </code>
                </span>
              </dd>
            </div>
            <div className="created-reservation-row">
              <dt>Probabilidad máxima de lluvia en el intervalo</dt>
              <dd data-testid="clima-probabilidad-maxima">
                <strong>{evaluacionActiva.probabilidadMaximaLluvia}%</strong>
              </dd>
            </div>
            <div className="created-reservation-row">
              <dt>Umbral configurado de advertencia</dt>
              <dd data-testid="clima-umbral-lluvia">
                <strong>{evaluacionActiva.umbralProbabilidadLluvia}%</strong>
              </dd>
            </div>
          </dl>

          <div className="weather-hours-section">
            <h3 className="weather-hours-title">
              Probabilidad de lluvia por hora en el intervalo reservado
            </h3>
            <div className="table-responsive">
              <table
                className="data-table weather-hours-table"
                aria-label="Probabilidad de lluvia por hora evaluada"
                data-testid="tabla-horas-clima-reserva"
              >
                <thead>
                  <tr>
                    <th scope="col">Hora del recinto</th>
                    <th scope="col">Probabilidad de lluvia</th>
                    <th scope="col">Comparación con umbral</th>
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
                        <td data-label="Hora del recinto">
                          <strong>{formatearHoraCalendario(item.hora)}</strong>{' '}
                          <span className="cell-subtext">
                            <code>{item.hora}</code>
                          </span>
                        </td>
                        <td data-label="Probabilidad de lluvia">
                          <strong>{item.probabilidadLluvia}%</strong>
                        </td>
                        <td data-label="Comparación con umbral">
                          <span
                            className={
                              alcanzaUmbral
                                ? 'status-badge status-badge-warning'
                                : 'status-badge status-badge-neutral'
                            }
                          >
                            {alcanzaUmbral
                              ? `Alcanza umbral (${evaluacionActiva.umbralProbabilidadLluvia}%)`
                              : `Bajo umbral (${evaluacionActiva.umbralProbabilidadLluvia}%)`}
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
