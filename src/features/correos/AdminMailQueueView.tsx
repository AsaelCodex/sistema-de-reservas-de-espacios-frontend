import { useEffect, useRef, useState } from 'react'
import { formatearInstanteSantoDomingo } from '../permisos/types/permisos.ts'
import { crearConsultaCorreos, type ResultadoConsulta } from './consultaCorreos.ts'
import {
  consultarCorreo, descripcionEstadoCorreo, listarCorreos, mensajeConsultaCorreo,
  type CorreoEnCola,
} from './correosService.ts'

function FechaCorreo({ fecha }: { fecha: string | null }) {
  return fecha
    ? <time dateTime={fecha}>{formatearInstanteSantoDomingo(fecha)}</time>
    : 'Sin fecha de envío'
}

function MetadatosCorreo({ correo }: { correo: CorreoEnCola }) {
  return (
    <dl className="correos-metadatos">
      <div><dt>Destinatario</dt><dd>{correo.destinatario}</dd></div>
      <div><dt>Asunto</dt><dd>{correo.asunto}</dd></div>
      <div><dt>Estado</dt><dd>{correo.estado}</dd></div>
      <div><dt>Intentos fallidos</dt><dd>{correo.intentos}</dd></div>
      <div><dt>Creación</dt><dd><FechaCorreo fecha={correo.fechaCreacion} /></dd></div>
      <div><dt>Envío</dt><dd><FechaCorreo fecha={correo.fechaEnvio} /></dd></div>
      {correo.ultimoError && <div><dt>Último error</dt><dd>{correo.ultimoError}</dd></div>}
    </dl>
  )
}

export function AdminMailQueueView() {
  const [listado, setListado] = useState<ResultadoConsulta<CorreoEnCola[]>>({ estado: 'cargando' })
  const [detalle, setDetalle] = useState<ResultadoConsulta<CorreoEnCola>>({ estado: 'cargando' })
  const [seleccion, setSeleccion] = useState<string | null>(null)
  const [consultaListado] = useState(() => crearConsultaCorreos(
    (_: null, signal) => listarCorreos({ signal }), setListado,
  ))
  const [consultaDetalle] = useState(() => crearConsultaCorreos(
    (id: string, signal) => consultarCorreo(id, { signal }), setDetalle,
  ))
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
    <section className="page-card correos-cola" aria-labelledby="correos-titulo">
      <h1 id="correos-titulo">Cola de correos</h1>
      <p>Hasta 200 correos recientes. Fechas y horas de Santo Domingo.</p>
      <details>
        <summary>Qué significa cada estado</summary>
        <dl className="correos-metadatos">
          {Object.entries(descripcionEstadoCorreo).map(([estado, descripcion]) => (
            <div key={estado}><dt>{estado}</dt><dd>{descripcion}</dd></div>
          ))}
        </dl>
      </details>
      <button ref={botonListado} type="button" className="btn-secondary"
        aria-disabled={listado.estado === 'cargando'}
        onClick={() => void consultaListado.consultar(null)}>
        Actualizar listado
      </button>
      {seleccion && (
        <section id="correo-detalle" className="correo-detalle" aria-labelledby="correo-detalle-titulo"
          onKeyDown={(event) => {
            if (event.key === 'Escape') cerrarDetalle()
          }}>
          <h2 id="correo-detalle-titulo" ref={tituloDetalle} tabIndex={-1}>Detalle del correo</h2>
          <div className="correos-acciones">
            <button type="button" className="btn-secondary" aria-disabled={detalle.estado === 'cargando'}
              onClick={() => void consultaDetalle.consultar(seleccion)}>Actualizar detalle</button>
            <button type="button" className="btn-secondary" onClick={cerrarDetalle}>Cerrar detalle</button>
          </div>
          {detalle.estado === 'cargando' && <p role="status">Cargando detalle…</p>}
          {detalle.estado === 'error' && <p role="alert">{mensajeConsultaCorreo(detalle.error, true)}</p>}
          {detalle.estado === 'lista' && <MetadatosCorreo correo={detalle.datos} />}
        </section>
      )}
      {listado.estado === 'cargando' && <p role="status">Cargando correos…</p>}
      {listado.estado === 'error' && <p role="alert">{mensajeConsultaCorreo(listado.error, false)}</p>}
      {listado.estado === 'lista' && (listado.datos.length === 0
        ? <p role="status">No hay correos en la cola.</p>
        : <ul className="correos-lista">
            {listado.datos.map((correo) => (
              <li key={correo.id}>
                <MetadatosCorreo correo={correo} />
                <button type="button" className="btn-secondary"
                  aria-label={`Ver detalle de ${correo.asunto} para ${correo.destinatario}`}
                  aria-expanded={seleccion === correo.id}
                  aria-controls={seleccion === correo.id ? 'correo-detalle' : undefined}
                  onClick={(event) => {
                    disparadorDetalle.current = event.currentTarget
                    setSeleccion(correo.id)
                    if (seleccion === correo.id) tituloDetalle.current?.focus()
                    else void consultaDetalle.consultar(correo.id)
                  }}>
                  Ver detalle
                </button>
              </li>
            ))}
          </ul>)}
    </section>
  )
}
