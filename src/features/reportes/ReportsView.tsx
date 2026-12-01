import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthContext.ts'
import { crearConsultaReportes, type EstadoReporte } from './consultaReportes.ts'
import {
  mensajeErrorReporte, validarRangoReporte, type RangoReporte, type Reporte, type TipoReporte,
} from './reportesService.ts'
import './reportes.css'

const titulos = {
  'solicitudes-por-estado': 'Solicitudes de permisos por estado',
  'reservas-por-espacio': 'Reservas por espacio',
}
const horas = new Intl.NumberFormat('es-DO', { maximumFractionDigits: 2 })
const fechas = ['desde', 'hasta'] as const
const etiquetas = { desde: 'Desde', hasta: 'Hasta' }

function Periodo({ desde, hasta }: RangoReporte) {
  return <><time dateTime={desde}>{desde}</time> al <time dateTime={hasta}>{hasta}</time></>
}

function TablaReporte({ datos }: { datos: Reporte }) {
  const reservas = datos.tipo === 'reservas-por-espacio'
  return (
    <div
      className="reporte-tabla"
      tabIndex={0}
      role="region"
      aria-labelledby="reporte-caption"
    >
      <table className="data-table reporte-data-table">
        <caption id="reporte-caption">
          {titulos[datos.tipo]} del <Periodo {...datos} />
        </caption>
        <thead>
          <tr>
            <th scope="col">{reservas ? 'Espacio' : 'Estado'}</th>
            <th scope="col">
              {reservas ? 'Cantidad de reservas' : 'Cantidad de solicitudes'}
            </th>
            {reservas && <th scope="col">Horas totales (h)</th>}
            {reservas && <th scope="col">Duración promedio (h)</th>}
          </tr>
        </thead>
        <tbody>
          {reservas
            ? datos.grupos.map((fila) => (
                <tr key={fila.espacio}>
                  <th scope="row" data-label="Espacio">
                    {fila.espacio}
                  </th>
                  <td data-label="Cantidad de reservas">
                    {fila.cantidadReservas}
                  </td>
                  <td data-label="Horas totales (h)">
                    {horas.format(fila.horasTotales)} h
                  </td>
                  <td data-label="Duración promedio (h)">
                    {horas.format(fila.duracionPromedioHoras)} h
                  </td>
                </tr>
              ))
            : datos.grupos.map((fila) => (
                <tr key={fila.estado}>
                  <th scope="row" data-label="Estado">
                    {fila.estado}
                  </th>
                  <td data-label="Cantidad de solicitudes">{fila.cantidad}</td>
                </tr>
              ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" data-label="Resumen">
              Total
            </th>
            <td
              data-label={
                reservas ? 'Total de reservas' : 'Total de solicitudes'
              }
            >
              {reservas ? datos.totalReservas : datos.total}
            </td>
            {reservas && (
              <td data-label="Total de horas (h)">
                {horas.format(datos.totalHoras)} h
              </td>
            )}
            {reservas && (
              <td data-label="Duración promedio global">
                <span aria-label="Sin promedio global">—</span>
              </td>
            )}
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

export function ReportsView() {
  const { esAdministrador } = useAuth()
  const [tipo, setTipo] = useState<TipoReporte>('solicitudes-por-estado')
  const [rango, setRango] = useState<RangoReporte>({ desde: '', hasta: '' })
  const [validacionVisible, setValidacionVisible] = useState(false)
  const [estado, setEstado] = useState<EstadoReporte>({ estado: 'inicial' })
  const [consulta] = useState(() => crearConsultaReportes(setEstado))
  const desdeRef = useRef<HTMLInputElement>(null)
  const hastaRef = useRef<HTMLInputElement>(null)
  const errores = validarRangoReporte(rango)
  const aplicado = estado.estado === 'lista' ? estado.datos : estado.estado === 'inicial' ? null : estado.rango
  const rangoEditado = aplicado && (rango.desde !== aplicado.desde || rango.hasta !== aplicado.hasta)
  const reservas = tipo === 'reservas-por-espacio'

  useEffect(() => () => consulta.cancelar(), [consulta])

  function cambiarReporte(nuevo: TipoReporte) {
    consulta.cancelar()
    setTipo(nuevo)
    setValidacionVisible(false)
    setEstado({ estado: 'inicial' })
  }

  function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setValidacionVisible(true)
    if (errores.desde || errores.hasta) {
      const campo = errores.desde ? desdeRef : hastaRef
      campo.current?.focus()
      return
    }
    void consulta.consultar(tipo, rango)
  }

  return (
    <div className="page-stack reportes" aria-labelledby="reportes-titulo">
      <header className="page-intro">
        <h1 id="reportes-titulo">Reportes</h1>
        <p className="page-subtitle">
          {esAdministrador
            ? 'Alcance global: incluye los registros de todos los usuarios.'
            : 'Alcance personal: incluye únicamente tus registros.'}
        </p>
      </header>

      <section className="surface-panel" aria-labelledby="reportes-filtro-titulo">
        <h2 id="reportes-filtro-titulo" className="auth-section-title">
          Parámetros del reporte
        </h2>
        <p id="reporte-base" className="auth-section-desc">
          {reservas
            ? 'Incluye reservas confirmadas y finalizadas según la fecha de calendario de cada reserva.'
            : 'Agrupa las solicitudes por su estado actual y filtra por su fecha de creación en días UTC.'}
          {' Las fechas Desde y Hasta son inclusivas.'}
        </p>

        <form
          className="auth-form"
          onSubmit={enviar}
          noValidate
          aria-describedby="reporte-base"
        >
          <div className="form-field">
            <label htmlFor="reporte-tipo">Tipo de reporte</label>
            <select
              id="reporte-tipo"
              value={tipo}
              onChange={(event) =>
                cambiarReporte(event.currentTarget.value as TipoReporte)
              }
            >
              <option value="solicitudes-por-estado">
                {titulos['solicitudes-por-estado']}
              </option>
              <option value="reservas-por-espacio">
                {titulos['reservas-por-espacio']}
              </option>
            </select>
          </div>

          <div className="reporte-fechas">
            {fechas.map((campo) => {
              const error = validacionVisible ? errores[campo] : undefined
              return (
                <div className="form-field" key={campo}>
                  <label htmlFor={`reporte-${campo}`}>{etiquetas[campo]}</label>
                  <input
                    id={`reporte-${campo}`}
                    ref={campo === 'desde' ? desdeRef : hastaRef}
                    name={campo}
                    type="date"
                    required
                    value={rango[campo]}
                    aria-invalid={Boolean(error)}
                    aria-describedby={
                      error ? `reporte-error-${campo}` : undefined
                    }
                    onChange={(event) =>
                      setRango({ ...rango, [campo]: event.currentTarget.value })
                    }
                  />
                  {error && (
                    <span
                      id={`reporte-error-${campo}`}
                      className="field-error"
                      role="alert"
                    >
                      {error}
                    </span>
                  )}
                </div>
              )
            })}
          </div>

          <div className="page-actions reporte-acciones">
            <button
              className="btn-primary btn-inline"
              type="submit"
              aria-disabled={estado.estado === 'cargando' && !rangoEditado}
            >
              {estado.estado === 'lista' && !rangoEditado
                ? 'Actualizar reporte'
                : 'Consultar reporte'}
            </button>
          </div>
        </form>

        {rangoEditado && (
          <p className="field-hint reporte-rango-pendiente" role="status">
            Las fechas editadas se aplican al consultar. El resultado actual
            corresponde al período <Periodo {...aplicado} />.
          </p>
        )}
      </section>

      <section
        className="surface-panel"
        aria-labelledby="reportes-resultado-titulo"
      >
        <h2 id="reportes-resultado-titulo" className="auth-section-title">
          Resultado
        </h2>

        {estado.estado === 'inicial' && (
          <div className="empty-state-box">
            Selecciona el tipo de reporte y un rango de fechas para consultar.
          </div>
        )}

        {estado.estado === 'cargando' && (
          <div className="empty-state-box" role="status" aria-live="polite">
            Consultando del <Periodo {...estado.rango} />...
          </div>
        )}

        {estado.estado === 'error' && (
          <div className="alert alert-error" role="alert">
            {mensajeErrorReporte(estado.error)} Período del{' '}
            <Periodo {...estado.rango} />.
          </div>
        )}

        {estado.estado === 'lista' && (
          <>
            {estado.datos.grupos.length === 0 && (
              <div className="alert alert-info" role="status">
                No hay registros en el período consultado (
                <Periodo {...estado.datos} />).
              </div>
            )}
            <TablaReporte datos={estado.datos} />
          </>
        )}
      </section>
    </div>
  )
}
