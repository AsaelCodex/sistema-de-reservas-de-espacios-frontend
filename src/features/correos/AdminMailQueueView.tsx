import { useEffect, useRef, useState } from 'react'
import { formatearInstanteSantoDomingo } from '../permisos/types/permisos.ts'
import { crearConsultaCorreos, type ResultadoConsulta } from './consultaCorreos.ts'
import {
  consultarCorreo,
  descripcionEstadoCorreo,
  listarCorreos,
  mensajeConsultaCorreo,
  type CorreoEnCola,
} from './correosService.ts'

function claseEstadoCorreo(estado: CorreoEnCola['estado']): string {
  if (estado === 'Enviado') return 'status-badge status-badge-success'
  if (estado === 'Fallido') return 'status-badge status-badge-error'
  return 'status-badge status-badge-warning'
}

function FechaCorreo({ fecha }: { fecha: string | null }) {
  return fecha ? (
    <time dateTime={fecha}>{formatearInstanteSantoDomingo(fecha)}</time>
  ) : (
    <span className="terminal-state-note">Sin fecha de envío</span>
  )
}

function DetalleCorreoMetadatos({ correo }: { correo: CorreoEnCola }) {
  return (
    <dl className="correos-metadatos">
      <div>
        <dt>Destinatario</dt>
        <dd>{correo.destinatario}</dd>
      </div>
      <div>
        <dt>Asunto</dt>
        <dd>{correo.asunto}</dd>
      </div>
      <div>
        <dt>Estado</dt>
        <dd>
          <span className={claseEstadoCorreo(correo.estado)}>{correo.estado}</span>
        </dd>
      </div>
      <div>
        <dt>Intentos fallidos</dt>
        <dd>{correo.intentos}</dd>
      </div>
      <div>
        <dt>Creación (Santo Domingo)</dt>
        <dd>
          <FechaCorreo fecha={correo.fechaCreacion} />
        </dd>
      </div>
      <div>
        <dt>Envío (Santo Domingo)</dt>
        <dd>
          <FechaCorreo fecha={correo.fechaEnvio} />
        </dd>
      </div>
      <div>
        <dt>ID de correo</dt>
        <dd>
          <code>{correo.id}</code>
        </dd>
      </div>
      {correo.ultimoError && (
        <div>
          <dt>Último error</dt>
          <dd>{correo.ultimoError}</dd>
        </div>
      )}
    </dl>
  )
}

export function AdminMailQueueView() {
  const [listado, setListado] = useState<ResultadoConsulta<CorreoEnCola[]>>({
    estado: 'cargando',
  })
  const [detalle, setDetalle] = useState<ResultadoConsulta<CorreoEnCola>>({
    estado: 'cargando',
  })
  const [seleccion, setSeleccion] = useState<string | null>(null)
  const [consultaListado] = useState(() =>
    crearConsultaCorreos((_: null, signal) => listarCorreos({ signal }), setListado)
  )
  const [consultaDetalle] = useState(() =>
    crearConsultaCorreos(
      (id: string, signal) => consultarCorreo(id, { signal }),
      setDetalle
    )
  )
  const tituloDetalle = useRef<HTMLHeadingElement>(null)
  const disparadorDetalle = useRef<HTMLButtonElement | null>(null)
  const botonListado = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    // StrictMode puede limpiar el primer montaje antes de iniciar la consulta.
    let activo = true
    queueMicrotask(() => {
      if (activo) void consultaListado.consultar(null)
    })
    return () => {
      activo = false
      consultaListado.cancelar()
      consultaDetalle.cancelar()
    }
  }, [consultaListado, consultaDetalle])

  useEffect(() => {
    if (seleccion) tituloDetalle.current?.focus()
  }, [seleccion])

  function cerrarDetalle() {
    consultaDetalle.cancelar()
    setSeleccion(null)
    setDetalle({ estado: 'cargando' })
    const disparador = disparadorDetalle.current
    if (disparador?.isConnected) disparador.focus()
    else botonListado.current?.focus()
  }

  return (
    <div className="page-stack correos-cola" aria-labelledby="correos-titulo">
      <header className="page-intro">
        <h1 id="correos-titulo">Cola de correos</h1>
        <p className="page-subtitle">
          Consulta hasta 200 correos recientes procesados por el servidor y revisa el
          estado de transporte de cada registro.
        </p>
      </header>

      {seleccion && (
        <section
          id="correo-detalle"
          className="surface-panel workspace-confirm-panel"
          aria-labelledby="correo-detalle-titulo"
          data-testid="panel-detalle-correo"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              cerrarDetalle()
            }
          }}
        >
          <div className="section-toolbar">
            <div>
              <h2
                id="correo-detalle-titulo"
                ref={tituloDetalle}
                tabIndex={-1}
                className="auth-section-title"
              >
                Detalle del correo
              </h2>
              <p className="auth-section-desc">
                Consulta individual en solo lectura con los metadatos registrados.
              </p>
            </div>
            <div className="correos-acciones">
              <button
                type="button"
                className="btn-secondary btn-inline btn-sm"
                aria-disabled={detalle.estado === 'cargando'}
                onClick={() => void consultaDetalle.consultar(seleccion)}
                data-testid="btn-actualizar-detalle-correo"
              >
                {detalle.estado === 'cargando'
                  ? 'Actualizando detalle...'
                  : 'Actualizar detalle'}
              </button>
              <button
                type="button"
                className="btn-secondary btn-inline btn-sm"
                onClick={cerrarDetalle}
                data-testid="btn-cerrar-detalle-correo"
              >
                Cerrar detalle
              </button>
            </div>
          </div>

          {detalle.estado === 'cargando' && (
            <div className="empty-state-box" role="status" aria-live="polite">
              Cargando detalle del correo...
            </div>
          )}
          {detalle.estado === 'error' && (
            <div className="alert alert-error" role="alert">
              {mensajeConsultaCorreo(detalle.error, true)}
            </div>
          )}
          {detalle.estado === 'lista' && (
            <DetalleCorreoMetadatos correo={detalle.datos} />
          )}
        </section>
      )}

      <section className="surface-panel" aria-labelledby="correos-listado-titulo">
        <div className="section-toolbar">
          <div>
            <h2 id="correos-listado-titulo" className="auth-section-title">
              Correos recientes
            </h2>
            <p className="auth-section-desc">
              Fechas y horas en horario de Santo Domingo. El contador de intentos
              refleja los intentos fallidos registrados.
            </p>
          </div>

          <button
            ref={botonListado}
            type="button"
            className="btn-secondary btn-inline"
            aria-disabled={listado.estado === 'cargando'}
            onClick={() => void consultaListado.consultar(null)}
            data-testid="btn-actualizar-correos"
          >
            {listado.estado === 'cargando'
              ? 'Actualizando...'
              : 'Actualizar listado'}
          </button>
        </div>

        <details className="correos-leyenda">
          <summary>Qué significa cada estado</summary>
          <dl className="correos-metadatos">
            {Object.entries(descripcionEstadoCorreo).map(([estado, descripcion]) => (
              <div key={estado}>
                <dt>{estado}</dt>
                <dd>{descripcion}</dd>
              </div>
            ))}
          </dl>
        </details>

        {listado.estado === 'cargando' && (
          <div
            className="empty-state-box"
            role="status"
            aria-live="polite"
            data-testid="estado-carga-correos"
          >
            Cargando correos...
          </div>
        )}

        {listado.estado === 'error' && (
          <div
            className="alert alert-error"
            role="alert"
            data-testid="alerta-error-correos"
          >
            {mensajeConsultaCorreo(listado.error, false)}
          </div>
        )}

        {listado.estado === 'lista' &&
          (listado.datos.length === 0 ? (
            <div
              className="empty-state-box"
              role="status"
              data-testid="estado-vacio-correos"
            >
              No hay correos registrados en la cola.
            </div>
          ) : (
            <div className="table-responsive">
              <table
                className="data-table workspace-table"
                aria-label="Correos recientes en cola"
                data-testid="tabla-correos"
              >
                <thead>
                  <tr>
                    <th scope="col">Destinatario</th>
                    <th scope="col">Asunto</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Intentos fallidos</th>
                    <th scope="col">Creación (Santo Domingo)</th>
                    <th scope="col">Envío (Santo Domingo)</th>
                    <th scope="col">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {listado.datos.map((correo) => (
                    <tr key={correo.id} data-testid={`fila-correo-${correo.id}`}>
                      <td data-label="Destinatario" className="workspace-cell-primary">
                        <strong>{correo.destinatario}</strong>
                      </td>
                      <td data-label="Asunto" className="workspace-cell-primary">
                        <span>{correo.asunto}</span>
                        {correo.ultimoError && (
                          <span className="cell-subtext">{correo.ultimoError}</span>
                        )}
                      </td>
                      <td data-label="Estado">
                        <span className={claseEstadoCorreo(correo.estado)}>
                          {correo.estado}
                        </span>
                      </td>
                      <td data-label="Intentos fallidos">{correo.intentos}</td>
                      <td data-label="Creación (Santo Domingo)">
                        <FechaCorreo fecha={correo.fechaCreacion} />
                      </td>
                      <td data-label="Envío (Santo Domingo)">
                        <FechaCorreo fecha={correo.fechaEnvio} />
                      </td>
                      <td data-label="Acciones">
                        <button
                          type="button"
                          className="btn-secondary btn-inline btn-sm"
                          aria-label={`Ver detalle de ${correo.asunto} para ${correo.destinatario}`}
                          aria-expanded={seleccion === correo.id}
                          aria-controls={
                            seleccion === correo.id ? 'correo-detalle' : undefined
                          }
                          onClick={(event) => {
                            disparadorDetalle.current = event.currentTarget
                            setSeleccion(correo.id)
                            if (seleccion === correo.id) {
                              tituloDetalle.current?.focus()
                            } else {
                              void consultaDetalle.consultar(correo.id)
                            }
                          }}
                        >
                          Ver detalle
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
      </section>
    </div>
  )
}
