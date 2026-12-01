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
    <div className="reporte-tabla" tabIndex={0} role="region" aria-labelledby="reporte-caption">
      <table>
        <caption id="reporte-caption">{titulos[datos.tipo]} del <Periodo {...datos} /></caption>
        <thead>
          <tr>
            <th scope="col">{reservas ? 'Espacio' : 'Estado'}</th>
            <th scope="col">{reservas ? 'Reservas' : 'Solicitudes'}</th>
            {reservas && <th scope="col">Horas totales</th>}
            {reservas && <th scope="col">Duración promedio (h)</th>}
          </tr>
        </thead>
        <tbody>
          {reservas
            ? datos.grupos.map((fila) => (
              <tr key={fila.espacio}>
                <th scope="row">{fila.espacio}</th>
                <td>{fila.cantidadReservas}</td>
                <td>{horas.format(fila.horasTotales)}</td>
                <td>{horas.format(fila.duracionPromedioHoras)}</td>
              </tr>
            ))
            : datos.grupos.map((fila) => (
              <tr key={fila.estado}><th scope="row">{fila.estado}</th><td>{fila.cantidad}</td></tr>
            ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td>{reservas ? datos.totalReservas : datos.total}</td>
            {reservas && <td>{horas.format(datos.totalHoras)}</td>}
            {reservas && <td><span aria-label="Sin promedio global">—</span></td>}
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
    <section className="page-card reportes" aria-labelledby="reportes-titulo">
      <h1 id="reportes-titulo">Reportes</h1>
      <p>{esAdministrador ? 'Alcance global · Todos los usuarios' : 'Alcance personal · Solo tus datos'}</p>
      <div className="form-field">
        <label htmlFor="reporte-tipo">Tipo de reporte</label>
        <select id="reporte-tipo" value={tipo}
          onChange={(event) => cambiarReporte(event.currentTarget.value as TipoReporte)}>
          <option value="solicitudes-por-estado">{titulos['solicitudes-por-estado']}</option>
          <option value="reservas-por-espacio">{titulos['reservas-por-espacio']}</option>
        </select>
      </div>
      <p id="reporte-base">
        {reservas
          ? 'Incluye reservas confirmadas y finalizadas según la fecha de calendario de la reserva.'
          : 'Agrupa las solicitudes por su estado actual y filtra por su fecha de creación en días UTC.'}
        {' Las fechas Desde y Hasta están incluidas.'}
      </p>
      <form onSubmit={enviar} noValidate aria-describedby="reporte-base">
        <div className="reporte-fechas">
          {fechas.map((campo) => {
            const error = validacionVisible ? errores[campo] : undefined
            return (
              <div className="form-field" key={campo}>
                <label htmlFor={`reporte-${campo}`}>{etiquetas[campo]}</label>
                <input id={`reporte-${campo}`} ref={campo === 'desde' ? desdeRef : hastaRef}
                  name={campo} type="date" required value={rango[campo]}
                  aria-invalid={Boolean(error)} aria-describedby={error ? `reporte-error-${campo}` : undefined}
                  onChange={(event) => setRango({ ...rango, [campo]: event.currentTarget.value })} />
                {error && <span id={`reporte-error-${campo}`} className="field-error" role="alert">{error}</span>}
              </div>
            )
          })}
        </div>
        <button className="btn-primary" type="submit" aria-disabled={estado.estado === 'cargando' && !rangoEditado}>
          {estado.estado === 'lista' && !rangoEditado ? 'Actualizar reporte' : 'Consultar reporte'}
        </button>
      </form>
      {rangoEditado && <p>Las fechas editadas se aplican al consultar.</p>}
      {estado.estado === 'inicial' && <p>Selecciona un rango para consultar el reporte.</p>}
      {estado.estado === 'cargando' && <p role="status">Consultando del <Periodo {...estado.rango} />…</p>}
      {estado.estado === 'error' && (
        <p role="alert">{mensajeErrorReporte(estado.error)} Período del <Periodo {...estado.rango} />.</p>
      )}
      {estado.estado === 'lista' && (
        <>
          {estado.datos.grupos.length === 0 && <p role="status">No hay datos en el período consultado.</p>}
          <TablaReporte datos={estado.datos} />
        </>
      )}
    </section>
  )
}
