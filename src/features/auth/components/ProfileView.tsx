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

export function ProfileView() {
  const { usuario, consultarUsuarioActual } = useAuth()

  // Estado de actualización manual de identidad desde GET /api/usuarios/yo
  const [actualizandoIdentidad, setActualizandoIdentidad] = useState(false)
  const [mensajeIdentidad, setMensajeIdentidad] = useState<string | null>(null)
  const [errorIdentidad, setErrorIdentidad] =
    useState<ErrorConsultaIdentidadClasificado | null>(null)
  const actualizandoIdentidadRef = useRef(false)
  const identidadOpIdRef = useRef(0)

  // Estado del formulario de cambio de contraseña propia (PUT /api/usuarios/yo/contrasena)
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

  if (!usuario) {
    return null
  }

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
      setMensajeIdentidad('Identidad actualizada desde el servidor.')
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

    if (actualFaltante || nuevaFaltante || confirmacionInvalida) {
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
    <section className="page-card" aria-labelledby="perfil-titulo">
      <header className="page-header">
        <p className="page-eyebrow">Mi perfil · Cuenta institucional</p>
        <h1 id="perfil-titulo">Mi perfil</h1>
        <p className="page-description">
          Consulta tu identidad verificada en la sesión activa y actualiza tu contraseña
          propia (RF-CA-07, RF-CA-22).
        </p>
      </header>

      <section aria-labelledby="perfil-identidad-titulo">
        <h2 id="perfil-identidad-titulo" className="auth-section-title">
          Identidad del usuario autenticado
        </h2>
        <p className="auth-section-desc">
          Datos obtenidos desde <code>GET /api/usuarios/yo</code>. La modificación de
          nombre o correo no está disponible en el contrato actual.
        </p>

        {mensajeIdentidad && (
          <div
            className="alert alert-success"
            role="status"
            data-alert-type="identidad_actualizada"
          >
            <strong>Identidad sincronizada:</strong> {mensajeIdentidad}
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
          className="profile-summary"
          aria-label="Identidad actual del perfil"
          aria-busy={actualizandoIdentidad}
        >
          <div className="profile-row">
            <dt>Nombre</dt>
            <dd data-testid="perfil-usuario-nombre">{usuario.nombre}</dd>
          </div>
          <div className="profile-row">
            <dt>Correo electrónico</dt>
            <dd data-testid="perfil-usuario-correo">{usuario.correo}</dd>
          </div>
          <div className="profile-row">
            <dt>Rol</dt>
            <dd data-testid="perfil-usuario-rol">
              <span className="role-badge">{usuario.rol}</span>
            </dd>
          </div>
        </dl>

        <div className="page-actions">
          <button
            type="button"
            className="btn-secondary btn-inline"
            onClick={handleActualizarIdentidad}
            disabled={actualizandoIdentidad}
            data-testid="btn-actualizar-identidad"
          >
            {actualizandoIdentidad
              ? 'Actualizando identidad...'
              : 'Actualizar identidad desde el servidor'}
          </button>
        </div>
      </section>

      <hr className="auth-divider" />

      <EmailPreference />

      <section aria-labelledby="perfil-contrasena-titulo">
        <h2 id="perfil-contrasena-titulo" className="auth-section-title">
          Cambiar contraseña propia
        </h2>
        <p className="auth-section-desc">
          Al cambiar tu contraseña, el servidor cerrará tus sesiones activas y deberás
          iniciar sesión nuevamente con la nueva contraseña (RF-CA-12, RF-CA-14,
          RF-CA-22).
        </p>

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
          className="auth-form"
          onSubmit={handleSubmitCambio}
          noValidate
          aria-busy={enviandoCambio}
        >
          <div className="form-field">
            <label htmlFor="perfil-contrasena-actual">Contraseña actual</label>
            <input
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
            <label htmlFor="perfil-contrasena-nueva">Contraseña nueva</label>
            <input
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
              Mínimo 8 caracteres, con letras y números, y distinta de la contraseña
              actual (RF-CA-14).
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
              Confirmar contraseña nueva
            </label>
            <input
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

          <button type="submit" className="btn-primary" disabled={enviandoCambio}>
            {enviandoCambio ? 'Actualizando contraseña...' : 'Cambiar contraseña'}
          </button>
        </form>
      </section>
    </section>
  )
}
