import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/AuthContext.ts'
import {
  ejecutarConsultaSolicitudesPermiso,
  ejecutarCrearSolicitudPermiso,
} from '../permisosService.ts'
import {
  formatearInstanteSantoDomingo,
  formatearNombrePermisoVisible,
  PERMISO_CREAR_RESERVA,
  type ErrorPermisosClasificado,
  type EstadoSolicitudPermiso,
  type SolicitudPermisoItem,
} from '../types/permisos.ts'

function obtenerClaseBadgeEstado(estado: EstadoSolicitudPermiso): string {
  if (estado === 'Aplicada') {
    return 'status-badge status-badge-success'
  }
  if (estado === 'Rechazada') {
    return 'status-badge status-badge-error'
  }
  return 'status-badge status-badge-warning'
}

export function MyPermissionsView() {
  const { usuario } = useAuth()

  const [solicitudes, setSolicitudes] = useState<readonly SolicitudPermisoItem[]>([])
  const [cargandoLista, setCargandoLista] = useState(true)
  const [actualizandoManual, setActualizandoManual] = useState(false)
  const [errorLista, setErrorLista] = useState<ErrorPermisosClasificado | null>(null)
  const [mensajeLista, setMensajeLista] = useState<string | null>(null)

  const [enviandoCreacion, setEnviandoCreacion] = useState(false)
  const [mensajeCreacion, setMensajeCreacion] = useState<string | null>(null)
  const [errorCreacion, setErrorCreacion] = useState<ErrorPermisosClasificado | null>(
    null
  )

  const consultaOpIdRef = useRef(0)
  const creacionOpIdRef = useRef(0)
  const enviandoCreacionRef = useRef(false)
  const montadoRef = useRef(true)

  const ejecutarCargaSolicitudesPropias = useCallback(
    async (
      opId: number,
      opciones: { manual?: boolean } = {}
    ) => {
      const respuesta = await ejecutarConsultaSolicitudesPermiso('mias', {
        sigueActivo: () => montadoRef.current && consultaOpIdRef.current === opId,
      })

      if (!montadoRef.current || consultaOpIdRef.current !== opId || respuesta === null) {
        return
      }

      setCargandoLista(false)
      setActualizandoManual(false)

      if (respuesta.solicitudes) {
        setSolicitudes(respuesta.solicitudes)
        if (opciones.manual) {
          setMensajeLista('Listado actualizado.')
        }
        return
      }

      if (respuesta.errorConsulta) {
        setErrorLista(respuesta.errorConsulta)
      }
    },
    []
  )

  const cargarSolicitudesPropias = useCallback(
    async (opciones: { manual?: boolean; conservarMensajeCreacion?: boolean } = {}) => {
      consultaOpIdRef.current += 1
      const opId = consultaOpIdRef.current

      if (opciones.manual) {
        setActualizandoManual(true)
      } else {
        setCargandoLista(true)
      }
      setErrorLista(null)
      setMensajeLista(null)
      if (!opciones.conservarMensajeCreacion) {
        setMensajeCreacion(null)
      }

      await ejecutarCargaSolicitudesPropias(opId, { manual: opciones.manual })
    },
    [ejecutarCargaSolicitudesPropias]
  )

  useEffect(() => {
    montadoRef.current = true
    consultaOpIdRef.current += 1
    const opIdInicial = consultaOpIdRef.current
    void ejecutarCargaSolicitudesPropias(opIdInicial)

    return () => {
      montadoRef.current = false
      consultaOpIdRef.current += 1
      creacionOpIdRef.current += 1
      enviandoCreacionRef.current = false
    }
  }, [ejecutarCargaSolicitudesPropias])

  if (!usuario) {
    return null
  }

  async function handleSubmitCrearSolicitud(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (enviandoCreacionRef.current) {
      return
    }

    creacionOpIdRef.current += 1
    const opId = creacionOpIdRef.current
    enviandoCreacionRef.current = true
    setEnviandoCreacion(true)
    setErrorCreacion(null)
    setMensajeCreacion(null)
    setMensajeLista(null)

    const resultado = await ejecutarCrearSolicitudPermiso(
      { permiso: PERMISO_CREAR_RESERVA },
      {
        sigueActivo: () => montadoRef.current && creacionOpIdRef.current === opId,
      }
    )

    if (!montadoRef.current || creacionOpIdRef.current !== opId || resultado === null) {
      return
    }

    enviandoCreacionRef.current = false
    setEnviandoCreacion(false)

    if (resultado.resultado) {
      setMensajeCreacion(resultado.resultado.mensaje)
      await cargarSolicitudesPropias({ conservarMensajeCreacion: true })
      return
    }

    if (resultado.errorAccion) {
      setErrorCreacion(resultado.errorAccion)
      if (resultado.errorAccion.requiereActualizarListado) {
        await cargarSolicitudesPropias({ conservarMensajeCreacion: true })
      }
    }
  }

  return (
    <div className="page-stack" aria-labelledby="permisos-titulo">
      <header className="page-intro">
        <h1 id="permisos-titulo">Solicitudes para crear reservas</h1>
        <p className="page-subtitle">
          Solicita autorización para reservar espacios y consulta tus solicitudes.
        </p>
      </header>

      <section
        className="surface-panel"
        aria-labelledby="permisos-solicitar-titulo"
      >
        {mensajeCreacion && (
          <div
            className="alert alert-success"
            role="status"
            data-testid="alerta-exito-crear-permiso"
          >
            <strong>Solicitud enviada:</strong> {mensajeCreacion}
          </div>
        )}

        {errorCreacion && (
          <div
            className="alert alert-error"
            role="alert"
            data-testid="alerta-error-crear-permiso"
            data-error-category={errorCreacion.categoria}
          >
            <strong>{errorCreacion.titulo}:</strong> {errorCreacion.mensaje}
          </div>
        )}

        <form
          className="permission-cta-box"
          onSubmit={handleSubmitCrearSolicitud}
          noValidate
          aria-busy={enviandoCreacion}
        >
          <div className="permission-cta-copy">
            <h2 id="permisos-solicitar-titulo" className="auth-section-title">
              Autorización para crear reservas
            </h2>
            <p className="page-description">
              Si necesitas reservar espacios, envía una solicitud para que un
              administrador la revise.
            </p>
          </div>

          <button
            type="submit"
            className="btn-primary btn-inline"
            disabled={enviandoCreacion}
            data-testid="btn-solicitar-crear-reserva"
          >
            {enviandoCreacion ? 'Enviando solicitud...' : 'Solicitar autorización'}
          </button>
        </form>
      </section>

      <section
        className="surface-panel"
        aria-labelledby="permisos-listado-titulo"
      >
        <div className="section-toolbar">
          <div>
            <h2 id="permisos-listado-titulo" className="auth-section-title">
              Mis solicitudes
            </h2>
            <p className="auth-section-desc">
              Historial de tus solicitudes registradas.
            </p>
          </div>

          <button
            type="button"
            className="btn-secondary btn-inline"
            onClick={() => {
              void cargarSolicitudesPropias({ manual: true })
            }}
            disabled={cargandoLista || actualizandoManual}
            data-testid="btn-actualizar-mis-permisos"
          >
            {actualizandoManual || cargandoLista
              ? 'Actualizando...'
              : 'Actualizar'}
          </button>
        </div>

        {mensajeLista && (
          <div
            className="alert alert-success"
            role="status"
            data-testid="alerta-lista-mis-permisos"
          >
            {mensajeLista}
          </div>
        )}

        {errorLista && (
          <div
            className="alert alert-error"
            role="alert"
            data-testid="alerta-error-lista-mis-permisos"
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
            data-testid="estado-carga-mis-permisos"
          >
            Cargando tus solicitudes...
          </div>
        ) : solicitudes.length === 0 ? (
          <div
            className="empty-state-box"
            role="status"
            data-testid="estado-vacio-mis-permisos"
          >
            Aún no has enviado solicitudes de autorización.
          </div>
        ) : (
          <div className="table-responsive" aria-busy={actualizandoManual}>
            <table
              className="data-table"
              aria-label="Mis solicitudes"
              data-testid="tabla-mis-permisos"
            >
              <thead>
                <tr>
                  <th scope="col">Permiso</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Fecha de solicitud</th>
                </tr>
              </thead>
              <tbody>
                {solicitudes.map((item) => (
                  <tr key={item.id} data-testid={`fila-mi-solicitud-${item.id}`}>
                    <td data-label="Permiso">
                      {formatearNombrePermisoVisible(item.permiso)}
                    </td>
                    <td data-label="Estado">
                      <span
                        className={obtenerClaseBadgeEstado(item.estado)}
                        data-testid={`estado-mi-solicitud-${item.id}`}
                      >
                        {item.estado}
                      </span>
                    </td>
                    <td data-label="Fecha de solicitud">
                      <time dateTime={item.creadaEn}>
                        {formatearInstanteSantoDomingo(item.creadaEn)}
                      </time>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p
          className="permission-history-note"
          data-testid="aviso-alcance-permisos"
        >
          Este historial muestra únicamente tus solicitudes enviadas. Que una
          solicitud aparezca como aplicada no garantiza por sí sola que el
          permiso siga vigente; el sistema confirma tu acceso al crear cada
          reserva.
        </p>
      </section>
    </div>
  )
}
