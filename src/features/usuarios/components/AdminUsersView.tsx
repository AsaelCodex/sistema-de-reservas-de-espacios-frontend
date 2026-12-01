import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../../../shared/api/apiError.ts'
import { useAuth } from '../../auth/AuthContext.ts'
import { consultarUsuarioActual, getSessionSnapshot } from '../../auth/sessionStore.ts'
import { crearOperacionesSesion } from '../../notificaciones/operacionesSesion.ts'
import {
  cambioPermitido,
  listarUsuarios,
  mensajeErrorUsuarios,
  modificarUsuario,
  type CambioUsuario,
  type UsuarioAdministrado,
} from '../usuariosService.ts'

type Listado =
  | { estado: 'cargando' }
  | { estado: 'error'; mensaje: string }
  | { estado: 'listo'; items: UsuarioAdministrado[] }

type Confirmacion = { usuario: UsuarioAdministrado; cambio: CambioUsuario }

const tituloRol = (rol: UsuarioAdministrado['rol']) =>
  rol === 'Administrador' ? 'Administrador' : 'Estándar'

function etiquetaCambio(cambio: CambioUsuario): string {
  switch (cambio.tipo) {
    case 'rol':
      return `Cambiar rol a ${tituloRol(cambio.rol)}`
    case 'estado':
      return cambio.activo ? 'Activar cuenta' : 'Desactivar cuenta'
    case 'contrasena':
      return 'Solicitar restablecimiento'
  }
}

function tituloConfirmacionCambio(cambio: CambioUsuario): string {
  switch (cambio.tipo) {
    case 'rol':
      return `Confirmar cambio de rol a ${tituloRol(cambio.rol)}`
    case 'estado':
      return cambio.activo
        ? 'Confirmar activación de cuenta'
        : 'Confirmar desactivación de cuenta'
    case 'contrasena':
      return 'Confirmar solicitud de restablecimiento de contraseña'
  }
}

function describirConsecuenciasCambio(
  confirmacion: Confirmacion,
  actorId: string
): string {
  const { usuario, cambio } = confirmacion
  const esPropiaCuenta = usuario.id.toLowerCase() === actorId.toLowerCase()

  if (cambio.tipo === 'rol') {
    if (cambio.rol === 'Administrador') {
      return 'Esta cuenta obtendrá acceso a las secciones de administración del sistema.'
    }
    if (esPropiaCuenta) {
      return 'Estás cambiando el rol de tu propia cuenta a Estándar. Al confirmar, se actualizará tu sesión y perderás de inmediato el acceso a las secciones administrativas.'
    }
    return 'Esta cuenta dejará de tener acceso a las secciones administrativas y conservará únicamente su espacio personal.'
  }

  if (cambio.tipo === 'estado') {
    return cambio.activo
      ? 'La cuenta volverá a estar activa y podrá iniciar sesión nuevamente.'
      : 'La cuenta quedará inactiva, se cerrarán sus sesiones activas y no podrá iniciar sesión hasta que vuelva a activarse.'
  }

  return 'Se cerrarán las sesiones activas de la cuenta y quedará bloqueado el acceso con la contraseña actual hasta que se defina una nueva. Se pondrá en cola un correo con instrucciones y un código de restablecimiento (el envío en cola no garantiza la recepción en el buzón).'
}

export function AdminUsersView() {
  const { usuario } = useAuth()
  const actorId = usuario?.id ?? ''
  const [operaciones] = useState(crearOperacionesSesion)
  const [listado, setListado] = useState<Listado>({ estado: 'cargando' })
  const [confirmacion, setConfirmacion] = useState<Confirmacion | null>(null)
  const seleccion = useRef<Confirmacion | null>(null)
  const [guardando, setGuardando] = useState(false)
  const bloqueo = useRef(false)
  const [aviso, setAviso] = useState('')
  const [errorCambio, setErrorCambio] = useState('')
  const dialogo = useRef<HTMLDialogElement>(null)
  const botonCancelar = useRef<HTMLButtonElement>(null)
  const actualizar = useRef<HTMLButtonElement>(null)
  const disparador = useRef<HTMLButtonElement | null>(null)

  const consultar = useCallback(
    () =>
      operaciones.consultar(
        async (signal) => {
          const identidad = await consultarUsuarioActual({ signal })
          if (signal.aborted || identidad.rol !== 'Administrador') return []
          return listarUsuarios({ signal })
        },
        (items) => setListado({ estado: 'listo', items }),
        (error) =>
          setListado({
            estado: 'error',
            mensaje: mensajeErrorUsuarios(
              error,
              'No se pudo consultar el listado de usuarios.'
            ),
          })
      ),
    [operaciones]
  )

  useEffect(() => {
    void consultar()
    return () => operaciones.cancelar()
  }, [consultar, operaciones])

  function abrir(
    item: UsuarioAdministrado,
    cambio: CambioUsuario,
    boton: HTMLButtonElement
  ) {
    if (
      bloqueo.current ||
      seleccion.current ||
      !cambioPermitido(item, actorId, cambio)
    ) {
      return
    }
    disparador.current = boton
    seleccion.current = { usuario: item, cambio }
    setConfirmacion(seleccion.current)
    dialogo.current?.showModal()
    botonCancelar.current?.focus()
  }

  function cancelar() {
    seleccion.current = null
    setConfirmacion(null)
    dialogo.current?.close()
    if (disparador.current?.isConnected) {
      disparador.current.focus()
    }
  }

  function confirmar() {
    const solicitud = seleccion.current
    const actual = getSessionSnapshot().usuario
    if (
      !solicitud ||
      bloqueo.current ||
      actual?.id !== actorId ||
      actual.rol !== 'Administrador'
    ) {
      return
    }
    const { usuario: destino, cambio } = solicitud
    bloqueo.current = true
    setGuardando(true)
    setAviso('')
    setErrorCambio('')
    cancelar()
    actualizar.current?.focus()
    void operaciones.escribir(
      (signal) => modificarUsuario(destino, actorId, cambio, { signal }),
      () => {
        bloqueo.current = false
        setGuardando(false)
        setAviso(
          cambio.tipo === 'contrasena'
            ? `Se puso en cola el correo con instrucciones y código de restablecimiento para ${destino.correo}.`
            : `Se actualizó la cuenta de ${destino.nombre}.`
        )
        setListado({ estado: 'cargando' })
        void consultar()
      },
      (error) => {
        bloqueo.current = false
        setGuardando(false)
        setErrorCambio(
          mensajeErrorUsuarios(error, 'No se pudo confirmar el cambio de usuario.')
        )
        if (error instanceof ApiError && [403, 404].includes(error.status ?? 0)) {
          setListado({ estado: 'cargando' })
          void consultar()
        }
      }
    )
  }

  return (
    <div className="page-stack" aria-labelledby="usuarios-titulo">
      <header className="page-intro">
        <h1 id="usuarios-titulo">Usuarios</h1>
        <p className="page-subtitle">
          Administra el rol, el estado de acceso y las solicitudes de
          restablecimiento de contraseña de las cuentas registradas.
        </p>
      </header>

      <section className="surface-panel" aria-labelledby="usuarios-listado-titulo">
        <div className="section-toolbar">
          <div>
            <h2 id="usuarios-listado-titulo" className="auth-section-title">
              Cuentas registradas
            </h2>
            <p className="auth-section-desc">
              Cada cambio solicita confirmación previa. Las contraseñas nunca se
              muestran ni se editan desde esta pantalla.
            </p>
          </div>

          <button
            className="btn-secondary btn-inline"
            type="button"
            ref={actualizar}
            aria-disabled={guardando || listado.estado === 'cargando'}
            disabled={guardando}
            onClick={() => {
              if (bloqueo.current || seleccion.current) return
              setListado({ estado: 'cargando' })
              setAviso('')
              setErrorCambio('')
              void consultar()
            }}
            data-testid="btn-actualizar-usuarios"
          >
            {listado.estado === 'cargando' ? 'Actualizando...' : 'Actualizar'}
          </button>
        </div>

        {aviso && (
          <div className="alert alert-success" role="status" data-testid="alerta-exito-usuarios">
            {aviso}
          </div>
        )}

        {errorCambio && (
          <div className="alert alert-error" role="alert" data-testid="alerta-error-usuarios">
            {errorCambio}
          </div>
        )}

        {guardando && (
          <div className="alert alert-info" role="status">
            Procesando cambio de cuenta...
          </div>
        )}

        {listado.estado === 'cargando' && (
          <div
            className="empty-state-box"
            role="status"
            aria-live="polite"
            data-testid="estado-carga-usuarios"
          >
            Cargando usuarios...
          </div>
        )}

        {listado.estado === 'error' && (
          <div
            className="alert alert-error"
            role="alert"
            data-testid="alerta-error-lista-usuarios"
          >
            {listado.mensaje}
          </div>
        )}

        {listado.estado === 'listo' &&
          (listado.items.length === 0 ? (
            <div
              className="empty-state-box"
              role="status"
              data-testid="estado-vacio-usuarios"
            >
              No hay usuarios registrados para mostrar.
            </div>
          ) : (
            <ul className="usuarios-lista" data-testid="lista-usuarios-admin">
              {listado.items.map((item) => {
                const esPropia = item.id.toLowerCase() === actorId.toLowerCase()
                const cambioRol: CambioUsuario = {
                  tipo: 'rol',
                  rol: item.rol === 'Administrador' ? 'Estandar' : 'Administrador',
                }
                const cambioEstado: CambioUsuario = {
                  tipo: 'estado',
                  activo: !item.activo,
                }
                const puedeCambiarEstado = cambioPermitido(
                  item,
                  actorId,
                  cambioEstado
                )

                return (
                  <li key={item.id} data-testid={`usuario-card-${item.id}`}>
                    <div className="usuario-card-header">
                      <div>
                        <h3 className="usuario-card-name">{item.nombre}</h3>
                        <p className="usuario-card-email">{item.correo}</p>
                      </div>
                      <div className="usuario-card-badges">
                        <span className="status-badge status-badge-neutral">
                          {tituloRol(item.rol)}
                        </span>
                        <span
                          className={
                            item.activo
                              ? 'status-badge status-badge-success'
                              : 'status-badge status-badge-error'
                          }
                        >
                          {item.activo ? 'Activa' : 'Inactiva'}
                        </span>
                        {esPropia && (
                          <span className="own-request-badge admin-own-badge">
                            Tu cuenta
                          </span>
                        )}
                      </div>
                    </div>

                    <dl className="usuario-card-meta">
                      <div>
                        <dt>ID de usuario</dt>
                        <dd>
                          <code>{item.id}</code>
                        </dd>
                      </div>
                    </dl>

                    <div className="usuarios-acciones">
                      {[
                        cambioRol,
                        cambioEstado,
                        { tipo: 'contrasena' } as const,
                      ].map((cambio) => (
                        <button
                          key={cambio.tipo}
                          type="button"
                          className="btn-secondary btn-inline btn-sm"
                          aria-label={`${etiquetaCambio(cambio)} para ${item.correo}`}
                          disabled={guardando || !cambioPermitido(item, actorId, cambio)}
                          onClick={(event) => abrir(item, cambio, event.currentTarget)}
                        >
                          {etiquetaCambio(cambio)}
                        </button>
                      ))}
                    </div>

                    {!puedeCambiarEstado && (
                      <p className="own-request-note">
                        No puedes desactivar tu propia cuenta.
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          ))}
      </section>

      <dialog
        ref={dialogo}
        className="usuarios-dialogo"
        aria-labelledby="usuarios-confirmar"
        aria-describedby="usuarios-destino usuarios-consecuencia"
        onCancel={(event) => {
          event.preventDefault()
          cancelar()
        }}
      >
        <h2 id="usuarios-confirmar" className="auth-section-title">
          {confirmacion
            ? tituloConfirmacionCambio(confirmacion.cambio)
            : 'Confirmar cambio'}
        </h2>
        {confirmacion && (
          <>
            <p id="usuarios-destino" className="usuario-dialogo-cuenta">
              <strong>{confirmacion.usuario.nombre}</strong> (
              {confirmacion.usuario.correo})
              <span className="cell-subtext">
                ID: <code>{confirmacion.usuario.id}</code>
              </span>
            </p>
            <p id="usuarios-consecuencia" className="auth-section-desc">
              {describirConsecuenciasCambio(confirmacion, actorId)}
            </p>
          </>
        )}
        <div className="usuarios-acciones usuario-dialogo-acciones">
          <button
            type="button"
            className="btn-secondary btn-inline"
            ref={botonCancelar}
            onClick={cancelar}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="btn-primary btn-inline"
            onClick={confirmar}
          >
            Confirmar
          </button>
        </div>
      </dialog>
    </div>
  )
}
