import { useCallback, useEffect, useRef, useState } from 'react'
import { formatearInstanteSantoDomingo } from '../../permisos/types/permisos.ts'
import {
  consultarNotificaciones,
  marcarNotificacionLeida,
  titulosNotificacion,
  type FiltroLectura,
  type Notificacion,
} from '../notificacionesService.ts'
import { crearOperacionesSesion, mensajeError } from '../operacionesSesion.ts'

type Listado =
  | { estado: 'cargando' }
  | { estado: 'error'; mensaje: string }
  | { estado: 'listo'; items: Notificacion[] }

export function NotificationsView() {
  const [operaciones] = useState(crearOperacionesSesion)
  const [filtro, setFiltro] = useState<FiltroLectura>('todas')
  const consultaVigente = useRef({ filtro: 'todas' as FiltroLectura })
  const [listado, setListado] = useState<Listado>({ estado: 'cargando' })
  const [marcando, setMarcando] = useState<string | null>(null)
  const [errorMarcado, setErrorMarcado] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  const consultar = useCallback((seleccion: FiltroLectura) => {
    return operaciones.consultar(
      (signal) => consultarNotificaciones(seleccion, { signal }),
      (items) => setListado({ estado: 'listo', items }),
      (error) => setListado({
        estado: 'error',
        mensaje: mensajeError(error, 'No se pudo consultar la bandeja.'),
      }),
    )
  }, [operaciones])

  useEffect(() => {
    void consultar('todas')
    return () => operaciones.cancelar()
  }, [consultar, operaciones])

  function actualizar(seleccion: FiltroLectura) {
    consultaVigente.current = { filtro: seleccion }
    setFiltro(seleccion)
    setListado({ estado: 'cargando' })
    setAviso(null)
    setErrorMarcado(null)
    void consultar(seleccion)
  }

  function marcar(id: string) {
    const consultaOrigen = consultaVigente.current
    const pendiente = operaciones.escribir(
      (signal) => marcarNotificacionLeida(id, { signal }),
      () => {
        setMarcando(null)
        setListado({ estado: 'cargando' })
        setAviso('Notificación marcada como leída.')
        void consultar(consultaVigente.current.filtro)
      },
      (error) => {
        setMarcando(null)
        if (consultaVigente.current === consultaOrigen) {
          setErrorMarcado(mensajeError(error, 'No se pudo marcar la notificación como leída.'))
        }
      },
    )
    if (pendiente) {
      setMarcando(id)
      setErrorMarcado(null)
      setAviso(null)
    }
  }

  return (
    <section className="page-card" aria-labelledby="notificaciones-titulo">
      <h1 id="notificaciones-titulo">Notificaciones</h1>
      <div className="notificaciones-controles">
        <div className="form-field">
          <label htmlFor="notificaciones-filtro">Estado de lectura</label>
          <select
            id="notificaciones-filtro"
            value={filtro}
            onChange={(event) => actualizar(event.target.value as FiltroLectura)}
          >
            <option value="todas">Todas</option>
            <option value="true">Leídas</option>
            <option value="false">No leídas</option>
          </select>
        </div>
        <button className="btn-secondary" type="button" onClick={() => actualizar(filtro)}>
          Actualizar bandeja
        </button>
      </div>
      {aviso && <p role="status">{aviso}</p>}
      {errorMarcado && <p className="field-error" role="alert">{errorMarcado}</p>}
      {listado.estado === 'cargando' && <p role="status">Cargando notificaciones…</p>}
      {listado.estado === 'error' && <p className="field-error" role="alert">{listado.mensaje}</p>}
      {listado.estado === 'listo' && (listado.items.length === 0 ? (
        <p role="status">No hay notificaciones para este filtro.</p>
      ) : (
        <ul className="notificaciones-lista">
          {listado.items.map((item) => (
            <li key={item.id} className={item.leida ? undefined : 'notificacion-no-leida'}>
              <h2>{titulosNotificacion[item.tipo]}</h2>
              <span className={`status-badge ${item.leida ? 'status-badge-neutral' : 'status-badge-warning'}`}>
                {item.leida ? 'Leída' : 'No leída'}
              </span>
              <p>{item.mensaje}</p>
              <p>
                Recibida el <time dateTime={item.fechaCreacion}>
                  {formatearInstanteSantoDomingo(item.fechaCreacion)}
                </time>
              </p>
              {item.leidaEn && (
                <p>
                  Leída el <time dateTime={item.leidaEn}>{formatearInstanteSantoDomingo(item.leidaEn)}</time>
                </p>
              )}
              {!item.leida && (
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={marcando !== null}
                  onClick={() => marcar(item.id)}
                >
                  {marcando === item.id ? 'Marcando…' : 'Marcar como leída'}
                </button>
              )}
            </li>
          ))}
        </ul>
      ))}
    </section>
  )
}
