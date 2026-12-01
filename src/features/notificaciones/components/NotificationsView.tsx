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
    <div className="page-stack" aria-labelledby="notificaciones-titulo">
      <header className="page-intro">
        <h1 id="notificaciones-titulo">Notificaciones</h1>
        <p className="page-subtitle">
          Consulta los avisos de tus solicitudes y reservas. Abrir la bandeja no
          marca automáticamente las notificaciones como leídas.
        </p>
      </header>

      <section className="surface-panel" aria-label="Bandeja de notificaciones">
        <div className="section-toolbar notificaciones-toolbar">
          <div className="notificaciones-controles">
            <div className="form-field">
              <label htmlFor="notificaciones-filtro">Estado de lectura</label>
              <select
                id="notificaciones-filtro"
                value={filtro}
                onChange={(event) =>
                  actualizar(event.target.value as FiltroLectura)
                }
              >
                <option value="todas">Todas</option>
                <option value="false">No leídas</option>
                <option value="true">Leídas</option>
              </select>
            </div>
            <button
              className="btn-secondary btn-inline"
              type="button"
              onClick={() => actualizar(filtro)}
              disabled={listado.estado === 'cargando'}
            >
              {listado.estado === 'cargando' ? 'Actualizando...' : 'Actualizar'}
            </button>
          </div>
        </div>

        {aviso && (
          <div className="alert alert-success" role="status">
            {aviso}
          </div>
        )}

        {errorMarcado && (
          <div className="alert alert-error" role="alert">
            {errorMarcado}
          </div>
        )}

        {listado.estado === 'cargando' && (
          <div className="empty-state-box" role="status" aria-live="polite">
            Cargando notificaciones...
          </div>
        )}

        {listado.estado === 'error' && (
          <div className="alert alert-error" role="alert">
            {listado.mensaje}
          </div>
        )}

        {listado.estado === 'listo' &&
          (listado.items.length === 0 ? (
            <div className="empty-state-box" role="status">
              No hay notificaciones para el filtro seleccionado.
            </div>
          ) : (
            <ul className="notificaciones-lista">
              {listado.items.map((item) => {
                const fechaRecibida = formatearInstanteSantoDomingo(
                  item.fechaCreacion
                )
                return (
                  <li
                    key={item.id}
                    className={
                      item.leida
                        ? 'notificacion-item'
                        : 'notificacion-item notificacion-no-leida'
                    }
                  >
                    <div className="notificacion-item-header">
                      <h2>{titulosNotificacion[item.tipo]}</h2>
                      <span
                        className={`status-badge ${item.leida ? 'status-badge-neutral' : 'status-badge-warning'}`}
                      >
                        {item.leida ? 'Leída' : 'No leída'}
                      </span>
                    </div>
                    <p className="notificacion-mensaje">{item.mensaje}</p>
                    <div className="notificacion-footer">
                      <div className="notificacion-fechas">
                        <span>
                          Recibida el{' '}
                          <time dateTime={item.fechaCreacion}>
                            {fechaRecibida}
                          </time>
                        </span>
                        {item.leidaEn && (
                          <span>
                            Leída el{' '}
                            <time dateTime={item.leidaEn}>
                              {formatearInstanteSantoDomingo(item.leidaEn)}
                            </time>
                          </span>
                        )}
                      </div>
                      {!item.leida && (
                        <button
                          type="button"
                          className="btn-secondary btn-inline btn-sm"
                          disabled={marcando !== null}
                          onClick={() => marcar(item.id)}
                          aria-label={`Marcar como leída: ${titulosNotificacion[item.tipo]} del ${fechaRecibida}`}
                        >
                          {marcando === item.id
                            ? 'Marcando...'
                            : 'Marcar como leída'}
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          ))}

        <p className="permission-history-note">
          Las fechas se muestran en hora de Santo Domingo.
        </p>
      </section>
    </div>
  )
}
