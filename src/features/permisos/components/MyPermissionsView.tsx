import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/AuthContext.ts'
import {
  ejecutarConsultaSolicitudesPermiso,
  ejecutarCrearSolicitudPermiso,
} from '../permisosService.ts'
import {
  formatearInstanteSantoDomingo,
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
          setMensajeLista('Listado de solicitudes actualizado desde el servidor.')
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
    <section className="page-card" aria-labelledby="permisos-titulo">
      <header className="page-header">
        <p className="page-eyebrow">Mis permisos · Gestión de permisos del Core</p>
        <h1 id="permisos-titulo">Solicitudes de permisos</h1>
        <p className="page-description">
          Solicita el permiso de negocio <code>{PERMISO_CREAR_RESERVA}</code> y consulta el
          estado de tus solicitudes registradas (RF-GP-01, RF-GP-02, RF-GP-05). Una
          solicitud de permiso es independiente de una reserva de espacio.
        </p>
      </header>

      <div
        className="alert alert-info"
        role="note"
        data-testid="aviso-alcance-permisos"
      >
        <strong>Nota sobre capacidades efectivas y contrato de lectura:</strong> La
        identidad devuelta por <code>GET /api/usuarios/yo</code> no expone el catálogo de
        permisos otorgados, por lo que este listado representa el historial de tus
        solicitudes de permiso y no sustituye la verificación de autorización que realiza
        el servidor en cada operación (RD-06). La proyección actual del listado (
        <code>id</code>, <code>solicitanteId</code>, <code>permiso</code>,{' '}
        <code>estado</code> y <code>creadaEn</code>) tampoco incluye motivo de rechazo,
        resolutor ni fecha de resolución.
      </div>

      <section aria-labelledby="permisos-solicitar-titulo">
        <h2 id="permisos-solicitar-titulo" className="auth-section-title">
          Solicitar permiso para crear reservas
        </h2>
        <p className="auth-section-desc">
          Envía una solicitud para el permiso <code>{PERMISO_CREAR_RESERVA}</code>. Toda
          solicitud nace en estado <code>Pendiente</code> hasta que un Administrador
          distinto del solicitante la resuelva.
        </p>

        {mensajeCreacion && (
          <div
            className="alert alert-success"
            role="status"
            data-testid="alerta-exito-crear-permiso"
          >
            <strong>Solicitud registrada:</strong> {mensajeCreacion}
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
          className="permission-request-form"
          onSubmit={handleSubmitCrearSolicitud}
          noValidate
          aria-busy={enviandoCreacion}
        >
          <div className="form-field">
            <label htmlFor="permiso-solicitado-input">Permiso del catálogo</label>
            <input
              id="permiso-solicitado-input"
              name="permiso"
              type="text"
              readOnly
              value={PERMISO_CREAR_RESERVA}
              aria-describedby="permiso-solicitado-ayuda"
            />
            <p id="permiso-solicitado-ayuda" className="field-hint">
              Único permiso del catálogo actual del Core: <code>CrearReserva</code>.
            </p>
          </div>

          <div className="page-actions">
            <button
              type="submit"
              className="btn-primary btn-inline"
              disabled={enviandoCreacion}
              data-testid="btn-solicitar-crear-reserva"
            >
              {enviandoCreacion
                ? 'Enviando solicitud...'
                : 'Solicitar permiso CrearReserva'}
            </button>
          </div>
        </form>
      </section>

      <hr className="auth-divider" />

      <section aria-labelledby="permisos-listado-titulo">
        <div className="section-toolbar">
          <div>
            <h2 id="permisos-listado-titulo" className="auth-section-title">
              Mis solicitudes registradas
            </h2>
            <p className="auth-section-desc">
              Datos consultados desde <code>GET /api/solicitudes-permisos/mias</code>. Las
              fechas UTC se muestran en horario de <code>America/Santo_Domingo</code>.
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
              ? 'Actualizando listado...'
              : 'Actualizar listado'}
          </button>
        </div>

        {mensajeLista && (
          <div
            className="alert alert-success"
            role="status"
            data-testid="alerta-lista-mis-permisos"
          >
            <strong>Listado sincronizado:</strong> {mensajeLista}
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
            Cargando tus solicitudes de permisos...
          </div>
        ) : solicitudes.length === 0 ? (
          <div
            className="empty-state-box"
            role="status"
            data-testid="estado-vacio-mis-permisos"
          >
            No tienes solicitudes de permisos registradas todavía.
          </div>
        ) : (
          <div className="table-responsive" aria-busy={actualizandoManual}>
            <table
              className="data-table"
              aria-label="Solicitudes de permiso propias"
              data-testid="tabla-mis-permisos"
            >
              <thead>
                <tr>
                  <th scope="col">ID de solicitud</th>
                  <th scope="col">Permiso</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Creada en (Santo Domingo)</th>
                  <th scope="col">ID de solicitante</th>
                </tr>
              </thead>
              <tbody>
                {solicitudes.map((item) => (
                  <tr key={item.id} data-testid={`fila-mi-solicitud-${item.id}`}>
                    <td data-label="ID de solicitud">
                      <code>{item.id}</code>
                    </td>
                    <td data-label="Permiso">
                      <code>{item.permiso}</code>
                    </td>
                    <td data-label="Estado">
                      <span
                        className={obtenerClaseBadgeEstado(item.estado)}
                        data-testid={`estado-mi-solicitud-${item.id}`}
                      >
                        {item.estado}
                      </span>
                    </td>
                    <td data-label="Creada en (Santo Domingo)">
                      <time dateTime={item.creadaEn}>
                        {formatearInstanteSantoDomingo(item.creadaEn)}
                      </time>
                    </td>
                    <td data-label="ID de solicitante">
                      <code>{item.solicitanteId}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  )
}
