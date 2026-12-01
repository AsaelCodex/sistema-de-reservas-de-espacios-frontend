import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../../../shared/api/apiError.ts'
import { useAuth } from '../../auth/AuthContext.ts'
import { consultarUsuarioActual, getSessionSnapshot } from '../../auth/sessionStore.ts'
import { crearOperacionesSesion } from '../../notificaciones/operacionesSesion.ts'
import {
  cambioPermitido, listarUsuarios, mensajeErrorUsuarios, modificarUsuario,
  type CambioUsuario, type UsuarioAdministrado,
} from '../usuariosService.ts'

type Listado =
  | { estado: 'cargando' }
  | { estado: 'error'; mensaje: string }
  | { estado: 'listo'; items: UsuarioAdministrado[] }
type Confirmacion = { usuario: UsuarioAdministrado; cambio: CambioUsuario }

const tituloRol = (rol: UsuarioAdministrado['rol']) => rol === 'Administrador' ? rol : 'Estándar'

function etiquetaCambio(cambio: CambioUsuario) {
  switch (cambio.tipo) {
    case 'rol': return `Cambiar rol a ${tituloRol(cambio.rol)}`
    case 'estado': return cambio.activo ? 'Activar cuenta' : 'Desactivar cuenta'
    case 'contrasena': return 'Enviar código de restablecimiento'
  }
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

  const consultar = useCallback(() => operaciones.consultar(
    async (signal) => {
      const identidad = await consultarUsuarioActual({ signal })
      if (signal.aborted || identidad.rol !== 'Administrador') return []
      return listarUsuarios({ signal })
    },
    (items) => setListado({ estado: 'listo', items }),
    (error) => setListado({
      estado: 'error',
      mensaje: mensajeErrorUsuarios(error, 'No se pudo consultar el listado de usuarios.'),
    }),
  ), [operaciones])

  useEffect(() => {
    void consultar()
    return () => operaciones.cancelar()
  }, [consultar, operaciones])

  function abrir(item: UsuarioAdministrado, cambio: CambioUsuario, boton: HTMLButtonElement) {
    if (bloqueo.current || seleccion.current || !cambioPermitido(item, actorId, cambio)) return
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
    disparador.current?.focus()
  }

  function confirmar() {
    const solicitud = seleccion.current
    const actual = getSessionSnapshot().usuario
    if (!solicitud || bloqueo.current || actual?.id !== actorId || actual.rol !== 'Administrador') return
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
        setAviso(cambio.tipo === 'contrasena'
          ? `El correo con el código de restablecimiento para ${destino.correo} se puso en cola.`
          : `Se actualizó la cuenta de ${destino.nombre}.`)
        setListado({ estado: 'cargando' })
        void consultar()
      },
      (error) => {
        bloqueo.current = false
        setGuardando(false)
        setErrorCambio(mensajeErrorUsuarios(error, 'No se pudo confirmar el cambio de usuario.'))
        if (error instanceof ApiError && [403, 404].includes(error.status ?? 0)) {
          setListado({ estado: 'cargando' })
          void consultar()
        }
      },
    )
  }

  return (
    <section className="page-card" aria-labelledby="usuarios-titulo">
      <h1 id="usuarios-titulo">Administración de usuarios</h1>
      <button className="btn-secondary" type="button" ref={actualizar} aria-disabled={guardando}
        onClick={() => {
          if (bloqueo.current || seleccion.current) return
          setListado({ estado: 'cargando' })
          setAviso('')
          setErrorCambio('')
          void consultar()
        }}>
        Actualizar listado
      </button>
      {aviso && <p role="status">{aviso}</p>}
      {errorCambio && <p className="field-error" role="alert">{errorCambio}</p>}
      {guardando && <p role="status">Procesando el cambio…</p>}
      {listado.estado === 'cargando' && <p role="status">Cargando usuarios…</p>}
      {listado.estado === 'error' && <p className="field-error" role="alert">{listado.mensaje}</p>}
      {listado.estado === 'listo' && (listado.items.length === 0 ? (
        <p role="status">No hay usuarios para mostrar.</p>
      ) : (
        <ul className="usuarios-lista">
          {listado.items.map((item) => {
            const cambioRol: CambioUsuario = {
              tipo: 'rol', rol: item.rol === 'Administrador' ? 'Estandar' : 'Administrador',
            }
            const cambioEstado: CambioUsuario = { tipo: 'estado', activo: !item.activo }
            const puedeCambiarEstado = cambioPermitido(item, actorId, cambioEstado)
            return (
              <li key={item.id}>
                <h2>{item.nombre}</h2>
                <dl>
                  <div><dt>Correo</dt><dd>{item.correo}</dd></div>
                  <div><dt>Identificador</dt><dd>{item.id}</dd></div>
                  <div><dt>Rol</dt><dd>{tituloRol(item.rol)}</dd></div>
                  <div><dt>Estado</dt><dd>{item.activo ? 'Activa' : 'Inactiva'}</dd></div>
                </dl>
                <div className="usuarios-acciones">
                  {[cambioRol, cambioEstado, { tipo: 'contrasena' } as const].map((cambio) => (
                    <button key={cambio.tipo} type="button" className="btn-secondary"
                      aria-label={`${etiquetaCambio(cambio)} para ${item.correo}`}
                      disabled={guardando || !cambioPermitido(item, actorId, cambio)}
                      onClick={(event) => abrir(item, cambio, event.currentTarget)}>
                      {etiquetaCambio(cambio)}
                    </button>
                  ))}
                </div>
                {!puedeCambiarEstado && <p>Tu propia cuenta debe permanecer activa.</p>}
              </li>
            )
          })}
        </ul>
      ))}
      <dialog ref={dialogo} className="usuarios-dialogo" aria-labelledby="usuarios-confirmar"
        aria-describedby="usuarios-destino"
        onCancel={(event) => { event.preventDefault(); cancelar() }}>
        <h2 id="usuarios-confirmar">
          {confirmacion ? etiquetaCambio(confirmacion.cambio) : 'Confirmar cambio'}
        </h2>
        <p id="usuarios-destino">{confirmacion?.usuario.nombre} ({confirmacion?.usuario.correo})</p>
        {confirmacion?.cambio.tipo === 'contrasena' &&
          <p>Se cerrarán las sesiones de la cuenta. Para volver a iniciar sesión deberá
            restablecer su contraseña. El correo con el código se pondrá en cola.</p>}
        <div className="usuarios-acciones">
          <button type="button" className="btn-secondary" ref={botonCancelar} onClick={cancelar}>Cancelar</button>
          <button type="button" className="btn-primary" onClick={confirmar}>Confirmar</button>
        </div>
      </dialog>
    </section>
  )
}
