import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import { navigateTo } from '../../../app/router.ts'
import { ejecutarSolicitudRecuperacionContrasena } from '../sessionStore.ts'
import type { ErrorSolicitudRecuperacionClasificado } from '../types/auth.ts'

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

export function RecoverPasswordView() {
  const [correo, setCorreo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [mensajeExitoso, setMensajeExitoso] = useState<string | null>(null)
  const [errorSolicitud, setErrorSolicitud] =
    useState<ErrorSolicitudRecuperacionClasificado | null>(null)
  const [errorCorreoLocal, setErrorCorreoLocal] = useState<string | null>(null)

  const enviandoRef = useRef(false)
  const montadoRef = useRef(true)
  const operacionIdRef = useRef(0)
  const correoInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    montadoRef.current = true
    return () => {
      montadoRef.current = false
      operacionIdRef.current += 1
      enviandoRef.current = false
    }
  }, [])

  const errorCorreoServidor = errorSolicitud
    ? obtenerErrorCampo(errorSolicitud.fieldErrors, ['correo', 'email'])
    : null
  const errorCorreo = errorCorreoLocal ?? errorCorreoServidor

  useEffect(() => {
    if (!enviando && errorSolicitud && errorCorreoServidor) {
      correoInputRef.current?.focus()
    }
  }, [enviando, errorSolicitud, errorCorreoServidor])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (enviandoRef.current) {
      return
    }

    setErrorSolicitud(null)
    setMensajeExitoso(null)

    const correoFaltante =
      correo.trim() === '' ? 'Ingresa tu correo electrónico.' : null
    setErrorCorreoLocal(correoFaltante)

    if (correoFaltante) {
      correoInputRef.current?.focus()
      return
    }

    operacionIdRef.current += 1
    const opId = operacionIdRef.current
    enviandoRef.current = true
    setEnviando(true)

    const resultado = await ejecutarSolicitudRecuperacionContrasena(
      { correo },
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
      setMensajeExitoso(resultado.mensajeExito)
    } else if (resultado.errorSolicitud) {
      setErrorSolicitud(resultado.errorSolicitud)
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
      <section className="auth-card" aria-labelledby="recuperar-titulo">
        <header className="auth-header">
          <p className="auth-brand">ReservaX · ITLA</p>
          <h1 id="recuperar-titulo">Recuperar contraseña</h1>
          <p className="auth-subtitle">
            Ingresa tu correo electrónico para recibir un código de recuperación.
          </p>
        </header>

        {mensajeExitoso && (
          <div className="auth-result" data-testid="recuperacion-solicitada">
            <div className="alert alert-success" role="status">
              <strong>Solicitud procesada:</strong> {mensajeExitoso}
            </div>

            <div className="auth-step-box">
              <strong>Siguiente paso:</strong> Si el correo corresponde a una cuenta
              registrada, recibirás un código de 6 dígitos. Úsalo en el siguiente paso para
              definir tu nueva contraseña.
            </div>

            <div className="auth-actions-stack">
              <a
                href="/restablecer-contrasena"
                className="btn-primary btn-link-block"
                onClick={(event) => handleNav(event, '/restablecer-contrasena')}
              >
                Ingresar código y restablecer contraseña
              </a>
            </div>
            <hr className="auth-divider" />
          </div>
        )}

        {errorSolicitud && (
          <div
            className="alert alert-error"
            role="alert"
            data-error-category={errorSolicitud.categoria}
          >
            <strong>{errorSolicitud.titulo}:</strong> {errorSolicitud.mensaje}
          </div>
        )}

        <form
          className="auth-form"
          onSubmit={handleSubmit}
          noValidate
          aria-busy={enviando}
        >
          <div className="form-field">
            <label htmlFor="recuperar-correo">Correo electrónico</label>
            <input
              ref={correoInputRef}
              id="recuperar-correo"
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
              aria-describedby={errorCorreo ? 'recuperar-correo-error' : undefined}
            />
            {errorCorreo && (
              <p id="recuperar-correo-error" className="field-error" role="alert">
                {errorCorreo}
              </p>
            )}
          </div>

          <button
            type="submit"
            className={mensajeExitoso ? 'btn-secondary' : 'btn-primary'}
            disabled={enviando}
          >
            {enviando ? 'Enviando solicitud...' : 'Solicitar código de recuperación'}
          </button>
        </form>

        <footer className="auth-footer-links" aria-label="Enlaces de acceso">
          <p>
            ¿Ya tienes un código de recuperación?{' '}
            <a
              href="/restablecer-contrasena"
              onClick={(event) => handleNav(event, '/restablecer-contrasena')}
            >
              Ingresar código y restablecer contraseña
            </a>
          </p>
          <p>
            <a href="/login" onClick={(event) => handleNav(event, '/login')}>
              Volver a iniciar sesión
            </a>
          </p>
        </footer>
      </section>
    </main>
  )
}
