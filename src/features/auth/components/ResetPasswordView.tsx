import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import { navigateTo } from '../../../app/router.ts'
import { ejecutarRestablecimientoContrasena } from '../sessionStore.ts'
import type { ErrorRestablecimientoContrasenaClasificado } from '../types/auth.ts'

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

function esEnlaceNormal(event: MouseEvent<HTMLAnchorElement>): boolean {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.shiftKey
  )
}

export function ResetPasswordView() {
  const [correo, setCorreo] = useState('')
  const [codigo, setCodigo] = useState('')
  const [contrasenaNueva, setContrasenaNueva] = useState('')
  const [confirmacionContrasena, setConfirmacionContrasena] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [mensajeExitoso, setMensajeExitoso] = useState<string | null>(null)
  const [errorRestablecimiento, setErrorRestablecimiento] =
    useState<ErrorRestablecimientoContrasenaClasificado | null>(null)

  const [errorCorreoLocal, setErrorCorreoLocal] = useState<string | null>(null)
  const [errorCodigoLocal, setErrorCodigoLocal] = useState<string | null>(null)
  const [errorContrasenaLocal, setErrorContrasenaLocal] = useState<string | null>(null)
  const [errorConfirmacionLocal, setErrorConfirmacionLocal] = useState<string | null>(null)

  const enviandoRef = useRef(false)
  const montadoRef = useRef(true)
  const operacionIdRef = useRef(0)

  const correoInputRef = useRef<HTMLInputElement | null>(null)
  const codigoInputRef = useRef<HTMLInputElement | null>(null)
  const contrasenaInputRef = useRef<HTMLInputElement | null>(null)
  const confirmacionInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    montadoRef.current = true
    return () => {
      montadoRef.current = false
      operacionIdRef.current += 1
      enviandoRef.current = false
    }
  }, [])

  const errorCorreoServidor = errorRestablecimiento
    ? obtenerErrorCampo(errorRestablecimiento.fieldErrors, ['correo', 'email'])
    : null
  const errorCodigoServidor = errorRestablecimiento
    ? obtenerErrorCampo(errorRestablecimiento.fieldErrors, ['codigo', 'code'])
    : null
  const errorContrasenaServidor = errorRestablecimiento
    ? obtenerErrorCampo(errorRestablecimiento.fieldErrors, [
        'contrasenanueva',
        'contraseñanueva',
        'contrasena',
        'contraseña',
        'password',
      ])
    : null

  const errorCorreo = errorCorreoLocal ?? errorCorreoServidor
  const errorCodigo = errorCodigoLocal ?? errorCodigoServidor
  const errorContrasena = errorContrasenaLocal ?? errorContrasenaServidor
  const errorConfirmacion = errorConfirmacionLocal

  useEffect(() => {
    if (enviando || !errorRestablecimiento) {
      return
    }
    if (errorCorreoServidor) {
      correoInputRef.current?.focus()
    } else if (errorCodigoServidor) {
      codigoInputRef.current?.focus()
    } else if (errorContrasenaServidor) {
      contrasenaInputRef.current?.focus()
    }
  }, [
    enviando,
    errorRestablecimiento,
    errorCorreoServidor,
    errorCodigoServidor,
    errorContrasenaServidor,
  ])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (enviandoRef.current) {
      return
    }

    setErrorRestablecimiento(null)

    const correoFaltante =
      correo.trim() === '' ? 'Ingresa tu correo electrónico.' : null
    // Se trata el código como texto, conservando posibles ceros iniciales.
    const codigoFaltante =
      codigo.trim() === '' ? 'Ingresa el código de recuperación recibido.' : null
    // No se recortan ni transforman las contraseñas.
    const contrasenaFaltante =
      contrasenaNueva.length === 0 ? 'Ingresa tu nueva contraseña.' : null
    const confirmacionInvalida =
      confirmacionContrasena.length === 0
        ? 'Confirma tu nueva contraseña.'
        : confirmacionContrasena !== contrasenaNueva
          ? 'La confirmación no coincide con la contraseña nueva.'
          : null

    setErrorCorreoLocal(correoFaltante)
    setErrorCodigoLocal(codigoFaltante)
    setErrorContrasenaLocal(contrasenaFaltante)
    setErrorConfirmacionLocal(confirmacionInvalida)

    if (correoFaltante) {
      correoInputRef.current?.focus()
      return
    }

    if (codigoFaltante) {
      codigoInputRef.current?.focus()
      return
    }

    if (contrasenaFaltante) {
      contrasenaInputRef.current?.focus()
      return
    }

    if (confirmacionInvalida) {
      confirmacionInputRef.current?.focus()
      return
    }

    operacionIdRef.current += 1
    const opId = operacionIdRef.current
    enviandoRef.current = true
    setEnviando(true)

    const resultado = await ejecutarRestablecimientoContrasena(
      {
        correo,
        codigo,
        contrasenaNueva,
      },
      {
        sigueActivo: () => montadoRef.current && operacionIdRef.current === opId,
      }
    )

    if (!montadoRef.current || operacionIdRef.current !== opId || resultado === null) {
      return
    }

    enviandoRef.current = false
    setEnviando(false)

    if (resultado.mensajeExito) {
      // Limpia campos sensibles tras éxito y no inicia sesión automáticamente.
      setCodigo('')
      setContrasenaNueva('')
      setConfirmacionContrasena('')
      setMensajeExitoso(resultado.mensajeExito)
    } else if (resultado.errorRestablecimiento) {
      setErrorRestablecimiento(resultado.errorRestablecimiento)
    }
  }

  function handleNav(event: MouseEvent<HTMLAnchorElement>, path: string) {
    if (!esEnlaceNormal(event)) {
      return
    }
    event.preventDefault()
    navigateTo(path)
  }

  return (
    <main className="auth-layout">
      <section className="auth-card" aria-labelledby="restablecer-titulo">
        <header className="auth-header">
          <p className="auth-brand">ReservaX · ITLA</p>
          <h1 id="restablecer-titulo">Restablecer contraseña</h1>
          <p className="auth-subtitle">
            Ingresa tu correo electrónico, el código recibido y define tu nueva contraseña.
          </p>
        </header>

        {mensajeExitoso ? (
          <div className="auth-result" data-testid="restablecimiento-exitoso">
            <div className="alert alert-success" role="status">
              <strong>Contraseña actualizada:</strong> {mensajeExitoso}
            </div>

            <div className="auth-step-box">
              <strong>Siguiente paso:</strong> Tus sesiones anteriores fueron cerradas por
              seguridad. Inicia sesión con tu nueva contraseña.
            </div>

            <div className="auth-actions-stack">
              <a
                href="/login"
                className="btn-primary btn-link-block"
                onClick={(event) => handleNav(event, '/login')}
              >
                Ir a iniciar sesión
              </a>
            </div>
          </div>
        ) : (
          <>
            {errorRestablecimiento && (
              <div
                className="alert alert-error"
                role="alert"
                data-error-category={errorRestablecimiento.categoria}
              >
                <strong>{errorRestablecimiento.titulo}:</strong>{' '}
                {errorRestablecimiento.mensaje}
              </div>
            )}

            <form
              className="auth-form"
              onSubmit={handleSubmit}
              noValidate
              aria-busy={enviando}
            >
              <div className="form-field">
                <label htmlFor="restablecer-correo">Correo electrónico</label>
                <input
                  ref={correoInputRef}
                  id="restablecer-correo"
                  name="correo"
                  type="email"
                  autoComplete="email"
                  placeholder="usuario@itla.edu.do"
                  required
                  disabled={enviando}
                  value={correo}
                  onChange={(event) => {
                    setCorreo(event.target.value)
                    if (errorCorreoLocal) {
                      setErrorCorreoLocal(null)
                    }
                  }}
                  aria-invalid={Boolean(errorCorreo)}
                  aria-describedby={errorCorreo ? 'restablecer-correo-error' : undefined}
                />
                {errorCorreo && (
                  <p id="restablecer-correo-error" className="field-error" role="alert">
                    {errorCorreo}
                  </p>
                )}
              </div>

              <div className="form-field">
                <label htmlFor="restablecer-codigo">Código de recuperación</label>
                <input
                  ref={codigoInputRef}
                  id="restablecer-codigo"
                  name="codigo"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  maxLength={6}
                  required
                  disabled={enviando}
                  value={codigo}
                  onChange={(event) => {
                    setCodigo(event.target.value)
                    if (errorCodigoLocal) {
                      setErrorCodigoLocal(null)
                    }
                  }}
                  aria-invalid={Boolean(errorCodigo)}
                  aria-describedby={
                    errorCodigo
                      ? 'restablecer-codigo-ayuda restablecer-codigo-error'
                      : 'restablecer-codigo-ayuda'
                  }
                />
                <p id="restablecer-codigo-ayuda" className="field-hint">
                  Código de 6 dígitos recibido por correo. Escríbelo tal como aparece,
                  incluidos ceros iniciales.
                </p>
                {errorCodigo && (
                  <p id="restablecer-codigo-error" className="field-error" role="alert">
                    {errorCodigo}
                  </p>
                )}
              </div>

              <div className="form-field">
                <label htmlFor="restablecer-contrasena-nueva">Nueva contraseña</label>
                <input
                  ref={contrasenaInputRef}
                  id="restablecer-contrasena-nueva"
                  name="contrasenaNueva"
                  type="password"
                  autoComplete="new-password"
                  required
                  disabled={enviando}
                  value={contrasenaNueva}
                  onChange={(event) => {
                    setContrasenaNueva(event.target.value)
                    if (errorContrasenaLocal) {
                      setErrorContrasenaLocal(null)
                    }
                  }}
                  aria-invalid={Boolean(errorContrasena)}
                  aria-describedby={
                    errorContrasena
                      ? 'restablecer-contrasena-ayuda restablecer-contrasena-error'
                      : 'restablecer-contrasena-ayuda'
                  }
                />
                <p id="restablecer-contrasena-ayuda" className="field-hint">
                  Debe tener al menos 8 caracteres, incluir letras y números, y ser distinta
                  de la anterior.
                </p>
                {errorContrasena && (
                  <p
                    id="restablecer-contrasena-error"
                    className="field-error"
                    role="alert"
                  >
                    {errorContrasena}
                  </p>
                )}
              </div>

              <div className="form-field">
                <label htmlFor="restablecer-confirmacion">
                  Confirmar nueva contraseña
                </label>
                <input
                  ref={confirmacionInputRef}
                  id="restablecer-confirmacion"
                  name="confirmacionContrasena"
                  type="password"
                  autoComplete="new-password"
                  required
                  disabled={enviando}
                  value={confirmacionContrasena}
                  onChange={(event) => {
                    setConfirmacionContrasena(event.target.value)
                    if (errorConfirmacionLocal) {
                      setErrorConfirmacionLocal(null)
                    }
                  }}
                  aria-invalid={Boolean(errorConfirmacion)}
                  aria-describedby={
                    errorConfirmacion ? 'restablecer-confirmacion-error' : undefined
                  }
                />
                {errorConfirmacion && (
                  <p
                    id="restablecer-confirmacion-error"
                    className="field-error"
                    role="alert"
                  >
                    {errorConfirmacion}
                  </p>
                )}
              </div>

              <button type="submit" className="btn-primary" disabled={enviando}>
                {enviando ? 'Guardando contraseña...' : 'Restablecer contraseña'}
              </button>
            </form>

            <footer className="auth-footer-links" aria-label="Enlaces de acceso">
              <p>
                ¿No tienes un código vigente?{' '}
                <a
                  href="/recuperar-contrasena"
                  onClick={(event) => handleNav(event, '/recuperar-contrasena')}
                >
                  Solicitar nuevo código
                </a>
              </p>
              <p>
                <a href="/login" onClick={(event) => handleNav(event, '/login')}>
                  Volver a iniciar sesión
                </a>
              </p>
            </footer>
          </>
        )}
      </section>
    </main>
  )
}
