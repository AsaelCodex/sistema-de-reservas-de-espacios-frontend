import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ApiError } from '../../../shared/api/apiError.ts'
import { EmailPreference } from '../../notificaciones/components/EmailPreference.tsx'
import { useAuth } from '../AuthContext.ts'
import { ejecutarCambioContrasenaPropia } from '../sessionStore.ts'
import {
  clasificarErrorConsultaIdentidad,
  type ErrorCambioContrasenaPropiaClasificado,
  type ErrorConsultaIdentidadClasificado,
} from '../types/auth.ts'

function obtenerErrorCampo(
  fieldErrors: Record<string, string[]>,
  claves: readonly string[]
): string | null {
  for (const [key, messages] of Object.entries(fieldErrors)) {
    if (claves.includes(key.toLowerCase()) && messages.length > 0) {
      return messages[0] ?? null
    }
  }
  return null
}

function formatearRolVisible(rol: string): string {
  return rol === 'Estandar' ? 'Estándar' : rol
}

export function ProfileView() {
  const { usuario, consultarUsuarioActual } = useAuth()

  // Estado de actualización manual de identidad
  const [actualizandoIdentidad, setActualizandoIdentidad] = useState(false)
  const [mensajeIdentidad, setMensajeIdentidad] = useState<string | null>(null)
  const [errorIdentidad, setErrorIdentidad] =
    useState<ErrorConsultaIdentidadClasificado | null>(null)
  const actualizandoIdentidadRef = useRef(false)
  const identidadOpIdRef = useRef(0)

  // Estado del formulario de cambio de contraseña propia
  const [contraseñaActual, setContraseñaActual] = useState('')
  const [contraseñaNueva, setContraseñaNueva] = useState('')
  const [confirmacionContraseña, setConfirmacionContraseña] = useState('')
  const [enviandoCambio, setEnviandoCambio] = useState(false)
  const [errorCambio, setErrorCambio] =
    useState<ErrorCambioContrasenaPropiaClasificado | null>(null)
  const [errorActualLocal, setErrorActualLocal] = useState<string | null>(null)
  const [errorNuevaLocal, setErrorNuevaLocal] = useState<string | null>(null)
  const [errorConfirmacionLocal, setErrorConfirmacionLocal] = useState<string | null>(
    null
  )
  const enviandoCambioRef = useRef(false)
  const cambioOpIdRef = useRef(0)
  const montadoRef = useRef(true)

  const actualInputRef = useRef<HTMLInputElement | null>(null)
  const nuevaInputRef = useRef<HTMLInputElement | null>(null)
  const confirmacionInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    montadoRef.current = true
    return () => {
      montadoRef.current = false
      identidadOpIdRef.current += 1
      cambioOpIdRef.current += 1
      actualizandoIdentidadRef.current = false
      enviandoCambioRef.current = false
      setContraseñaActual('')
      setContraseñaNueva('')
      setConfirmacionContraseña('')
    }
  }, [])

  const errorActualServidor = errorCambio
    ? obtenerErrorCampo(errorCambio.fieldErrors, [
        'contraseñaactual',
        'contrasenaactual',
        'currentpassword',
      ])
    : null
  const errorNuevaServidor = errorCambio
    ? obtenerErrorCampo(errorCambio.fieldErrors, [
        'contraseñanueva',
        'contrasenanueva',
        'newpassword',
        'contraseña',
        'contrasena',
        'password',
      ])
    : null

  const errorCampoActual = errorActualLocal ?? errorActualServidor
  const errorCampoNueva = errorNuevaLocal ?? errorNuevaServidor
  const errorCampoConfirmacion = errorConfirmacionLocal

  useEffect(() => {
    if (enviandoCambio || !errorCambio) {
      return
    }
    if (errorActualServidor || errorCambio.categoria === 'contrasena_actual_incorrecta') {
      actualInputRef.current?.focus()
    } else if (errorNuevaServidor) {
      nuevaInputRef.current?.focus()
    }
  }, [enviandoCambio, errorCambio, errorActualServidor, errorNuevaServidor])

  if (!usuario) {
    return null
  }

  async function handleActualizarIdentidad() {
    if (actualizandoIdentidadRef.current) {
      return
    }

    identidadOpIdRef.current += 1
    const opId = identidadOpIdRef.current
    actualizandoIdentidadRef.current = true
    setActualizandoIdentidad(true)
    setMensajeIdentidad(null)
    setErrorIdentidad(null)

    try {
      await consultarUsuarioActual()
      if (!montadoRef.current || identidadOpIdRef.current !== opId) {
        return
      }
      setMensajeIdentidad('Los datos de tu cuenta están actualizados.')
    } catch (error) {
      if (!montadoRef.current || identidadOpIdRef.current !== opId) {
        return
      }
      if (error instanceof ApiError && error.kind === 'aborted') {
        return
      }
      setErrorIdentidad(clasificarErrorConsultaIdentidad(error))
    } finally {
      if (montadoRef.current && identidadOpIdRef.current === opId) {
        actualizandoIdentidadRef.current = false
        setActualizandoIdentidad(false)
      }
    }
  }

  async function handleSubmitCambio(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (enviandoCambioRef.current) {
      return
    }

    setErrorCambio(null)

    // No se recortan ni transforman las contraseñas; se valida presencia y confirmación localmente.
    const actualFaltante =
      contraseñaActual.length === 0 ? 'Ingresa tu contraseña actual.' : null
    const nuevaFaltante =
      contraseñaNueva.length === 0 ? 'Ingresa tu nueva contraseña.' : null
    const confirmacionInvalida =
      confirmacionContraseña.length === 0
        ? 'Confirma tu nueva contraseña.'
        : confirmacionContraseña !== contraseñaNueva
          ? 'La confirmación no coincide con la contraseña nueva.'
          : null

    setErrorActualLocal(actualFaltante)
    setErrorNuevaLocal(nuevaFaltante)
    setErrorConfirmacionLocal(confirmacionInvalida)

    if (actualFaltante) {
      actualInputRef.current?.focus()
      return
    }

    if (nuevaFaltante) {
      nuevaInputRef.current?.focus()
      return
    }

    if (confirmacionInvalida) {
      confirmacionInputRef.current?.focus()
      return
    }

    cambioOpIdRef.current += 1
    const opId = cambioOpIdRef.current
    enviandoCambioRef.current = true
    setEnviandoCambio(true)

    const resultado = await ejecutarCambioContrasenaPropia(
      {
        contraseñaActual,
        contraseñaNueva,
      },
      {
        sigueActivo: () => montadoRef.current && cambioOpIdRef.current === opId,
      }
    )

    if (!montadoRef.current || cambioOpIdRef.current !== opId || resultado === null) {
      return
    }

    enviandoCambioRef.current = false
    setEnviandoCambio(false)

    if (resultado.mensajeExito) {
      setContraseñaActual('')
      setContraseñaNueva('')
      setConfirmacionContraseña('')
      return
    }

    if (resultado.errorCambio) {
      setErrorCambio(resultado.errorCambio)
    }
  }

  return (
    <div className="page-stack">
      <header className="page-intro">
        <h1 id="perfil-titulo">Mi perfil</h1>
        <p className="page-subtitle">
          Consulta los datos de tu cuenta, administra tus avisos por correo y actualiza tu
          contraseña.
        </p>
      </header>

      <section className="surface-panel" aria-labelledby="perfil-identidad-titulo">
        <div className="profile-panel-header">
          <div className="profile-panel-copy">
            <h2 id="perfil-identidad-titulo">Datos de la cuenta</h2>
            <p className="profile-panel-desc">
              Información de solo lectura. El nombre y el correo electrónico no pueden
              modificarse desde la plataforma actualmente.
            </p>
          </div>

          <button
            type="button"
            className="btn-secondary btn-inline"
            onClick={handleActualizarIdentidad}
            disabled={actualizandoIdentidad}
            data-testid="btn-actualizar-identidad"
          >
            {actualizandoIdentidad ? 'Actualizando...' : 'Actualizar datos'}
          </button>
        </div>

        {mensajeIdentidad && (
          <div
            className="alert alert-success"
            role="status"
            data-alert-type="identidad_actualizada"
          >
            <strong>Datos actualizados:</strong> {mensajeIdentidad}
          </div>
        )}

        {errorIdentidad && (
          <div
            className="alert alert-error"
            role="alert"
            data-error-category={errorIdentidad.categoria}
          >
            <strong>{errorIdentidad.titulo}:</strong> {errorIdentidad.mensaje}
          </div>
        )}

        <dl
          className="profile-details"
          aria-label="Datos de la cuenta"
          aria-busy={actualizandoIdentidad}
        >
          <div className="profile-detail-row">
            <dt>Nombre</dt>
            <dd data-testid="perfil-usuario-nombre">{usuario.nombre}</dd>
          </div>
          <div className="profile-detail-row">
            <dt>Correo electrónico</dt>
            <dd data-testid="perfil-usuario-correo">{usuario.correo}</dd>
          </div>
          <div className="profile-detail-row">
            <dt>Rol</dt>
            <dd data-testid="perfil-usuario-rol">
              <span className="role-badge">{formatearRolVisible(usuario.rol)}</span>
            </dd>
          </div>
        </dl>
      </section>

      <EmailPreference />

      <section className="surface-panel" aria-labelledby="perfil-contrasena-titulo">
        <div className="profile-panel-header">
          <div className="profile-panel-copy">
            <h2 id="perfil-contrasena-titulo">Cambiar contraseña</h2>
            <p className="profile-panel-desc">
              Al guardar una nueva contraseña se cerrarán tus sesiones activas y deberás
              iniciar sesión nuevamente.
            </p>
          </div>
        </div>

        {errorCambio && (
          <div
            className="alert alert-error"
            role="alert"
            data-error-category={errorCambio.categoria}
          >
            <strong>{errorCambio.titulo}:</strong> {errorCambio.mensaje}
          </div>
        )}

        <form
          className="auth-form profile-form"
          onSubmit={handleSubmitCambio}
          noValidate
          aria-busy={enviandoCambio}
        >
          <div className="form-field">
            <label htmlFor="perfil-contrasena-actual">Contraseña actual</label>
            <input
              ref={actualInputRef}
              id="perfil-contrasena-actual"
              name="contraseñaActual"
              type="password"
              autoComplete="current-password"
              required
              disabled={enviandoCambio}
              value={contraseñaActual}
              onChange={(event) => {
                setContraseñaActual(event.target.value)
                if (errorActualLocal) {
                  setErrorActualLocal(null)
                }
              }}
              aria-invalid={Boolean(errorCampoActual)}
              aria-describedby={
                errorCampoActual ? 'perfil-contrasena-actual-error' : undefined
              }
            />
            {errorCampoActual && (
              <p
                id="perfil-contrasena-actual-error"
                className="field-error"
                role="alert"
              >
                {errorCampoActual}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="perfil-contrasena-nueva">Nueva contraseña</label>
            <input
              ref={nuevaInputRef}
              id="perfil-contrasena-nueva"
              name="contraseñaNueva"
              type="password"
              autoComplete="new-password"
              required
              disabled={enviandoCambio}
              value={contraseñaNueva}
              onChange={(event) => {
                setContraseñaNueva(event.target.value)
                if (errorNuevaLocal) {
                  setErrorNuevaLocal(null)
                }
              }}
              aria-invalid={Boolean(errorCampoNueva)}
              aria-describedby={
                errorCampoNueva
                  ? 'perfil-contrasena-nueva-ayuda perfil-contrasena-nueva-error'
                  : 'perfil-contrasena-nueva-ayuda'
              }
            />
            <p id="perfil-contrasena-nueva-ayuda" className="field-hint">
              Debe tener al menos 8 caracteres, incluir letras y números, y ser distinta de
              tu contraseña actual.
            </p>
            {errorCampoNueva && (
              <p
                id="perfil-contrasena-nueva-error"
                className="field-error"
                role="alert"
              >
                {errorCampoNueva}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="perfil-confirmacion-contrasena">
              Confirmar nueva contraseña
            </label>
            <input
              ref={confirmacionInputRef}
              id="perfil-confirmacion-contrasena"
              name="confirmacionContraseña"
              type="password"
              autoComplete="new-password"
              required
              disabled={enviandoCambio}
              value={confirmacionContraseña}
              onChange={(event) => {
                setConfirmacionContraseña(event.target.value)
                if (errorConfirmacionLocal) {
                  setErrorConfirmacionLocal(null)
                }
              }}
              aria-invalid={Boolean(errorCampoConfirmacion)}
              aria-describedby={
                errorCampoConfirmacion
                  ? 'perfil-confirmacion-contrasena-error'
                  : undefined
              }
            />
            {errorCampoConfirmacion && (
              <p
                id="perfil-confirmacion-contrasena-error"
                className="field-error"
                role="alert"
              >
                {errorCampoConfirmacion}
              </p>
            )}
          </div>

          <div className="profile-form-actions">
            <button
              type="submit"
              className="btn-primary btn-inline"
              disabled={enviandoCambio}
            >
              {enviandoCambio ? 'Guardando contraseña...' : 'Cambiar contraseña'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
