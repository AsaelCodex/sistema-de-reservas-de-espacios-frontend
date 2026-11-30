import { useRef, useState, type FormEvent, type MouseEvent } from 'react'
import { navigateTo } from '../../../app/router.ts'
import { activarCuentaConToken, reenviarEnlaceActivacion } from '../sessionStore.ts'
import {
  clasificarErrorActivacion,
  clasificarErrorReenvioActivacion,
  extraerTokenActivacionDeQuery,
  type ErrorActivacionClasificado,
} from '../types/auth.ts'

export interface ActivationViewProps {
  readonly search?: string
}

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

export function ActivationView({ search = '' }: ActivationViewProps) {
  const tokenEnUrl = extraerTokenActivacionDeQuery(search)

  const [canjeando, setCanjeando] = useState(false)
  const [mensajeActivacionExitosa, setMensajeActivacionExitosa] = useState<string | null>(
    null
  )
  const [errorCanje, setErrorCanje] = useState<ErrorActivacionClasificado | null>(null)
  const canjeandoRef = useRef(false)

  const [correoReenvio, setCorreoReenvio] = useState('')
  const [reenviando, setReenviando] = useState(false)
  const [mensajeReenvioExitoso, setMensajeReenvioExitoso] = useState<string | null>(null)
  const [errorReenvio, setErrorReenvio] = useState<ErrorActivacionClasificado | null>(null)
  const [errorCorreoLocal, setErrorCorreoLocal] = useState<string | null>(null)
  const reenviandoRef = useRef(false)

  const errorCorreoServidor = errorReenvio
    ? obtenerErrorCampo(errorReenvio.fieldErrors, ['correo', 'email'])
    : null
  const errorCorreo = errorCorreoLocal ?? errorCorreoServidor

  async function handleConfirmarActivacion() {
    if (!tokenEnUrl || canjeandoRef.current) {
      return
    }

    canjeandoRef.current = true
    setCanjeando(true)
    setErrorCanje(null)

    try {
      const resultado = await activarCuentaConToken(tokenEnUrl)
      setMensajeActivacionExitosa(resultado.mensaje)
      // Retira el parámetro ?token de la barra de direcciones al completar el canje.
      navigateTo('/activar', { replace: true, search: '' })
    } catch (error) {
      const clasificado = clasificarErrorActivacion(error)
      setErrorCanje(clasificado)
      if (clasificado.categoria === 'token_invalido_o_vencido') {
        // Retira el token inválido/vencido/usado de la URL para evitar reintentos inútiles.
        navigateTo('/activar', { replace: true, search: '' })
      }
    } finally {
      canjeandoRef.current = false
      setCanjeando(false)
    }
  }

  async function handleReenviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (reenviandoRef.current) {
      return
    }

    setErrorReenvio(null)
    setMensajeReenvioExitoso(null)

    const correoFaltante =
      correoReenvio.trim() === '' ? 'Ingresa tu correo electrónico.' : null
    setErrorCorreoLocal(correoFaltante)

    if (correoFaltante) {
      return
    }

    reenviandoRef.current = true
    setReenviando(true)

    try {
      const resultado = await reenviarEnlaceActivacion({ correo: correoReenvio })
      setMensajeReenvioExitoso(resultado.mensaje)
    } catch (error) {
      setErrorReenvio(clasificarErrorReenvioActivacion(error))
    } finally {
      reenviandoRef.current = false
      setReenviando(false)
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
      <section className="auth-card" aria-labelledby="activar-titulo">
        <header className="auth-header">
          <p className="auth-brand">ReservaX · ITLA</p>
          <h1 id="activar-titulo">Activación de cuenta</h1>
          <p className="auth-subtitle">
            Confirma el enlace recibido en tu correo o solicita un nuevo enlace de
            activación.
          </p>
        </header>

        {mensajeActivacionExitosa && (
          <div className="auth-result" data-testid="activacion-exitosa">
            <div className="alert alert-success" role="status">
              <strong>Cuenta activada:</strong> {mensajeActivacionExitosa}
            </div>
            <div className="auth-actions-stack">
              <a
                href="/login"
                className="btn-primary btn-link-block"
                onClick={(event) => handleNav(event, '/login')}
              >
                Iniciar sesión ahora
              </a>
            </div>
          </div>
        )}

        {!mensajeActivacionExitosa && tokenEnUrl && (
          <div className="activation-confirm-box" data-testid="confirmacion-token-box">
            {errorCanje && (
              <div
                className="alert alert-error"
                role="alert"
                data-error-category={errorCanje.categoria}
              >
                <strong>{errorCanje.titulo}:</strong> {errorCanje.mensaje}
              </div>
            )}

            <div className="alert alert-info">
              <strong>Confirmación de activación:</strong> Para evitar que programas de
              inspección de enlaces consuman tu token de un solo uso automáticamente,
              confirma explícitamente la activación de tu cuenta.
            </div>

            <button
              type="button"
              className="btn-primary"
              onClick={handleConfirmarActivacion}
              disabled={canjeando}
              data-testid="btn-confirmar-activacion"
            >
              {canjeando ? 'Activando cuenta...' : 'Confirmar y activar mi cuenta'}
            </button>
          </div>
        )}

        {!mensajeActivacionExitosa && !tokenEnUrl && errorCanje && (
          <div
            className="alert alert-error"
            role="alert"
            data-error-category={errorCanje.categoria}
          >
            <strong>{errorCanje.titulo}:</strong> {errorCanje.mensaje}
          </div>
        )}

        {!mensajeActivacionExitosa && (
          <div className="activation-resend-section">
            {tokenEnUrl && <hr className="auth-divider" />}
            <h2 className="auth-section-title">Reenviar enlace de activación</h2>
            <p className="auth-section-desc">
              Si tu enlace venció o necesitas uno nuevo, ingresa tu correo registrado. El
              reenvío invalidará cualquier enlace anterior (RF-CA-17).
            </p>

            {mensajeReenvioExitoso && (
              <div
                className="alert alert-success"
                role="status"
                data-testid="reenvio-exitoso"
              >
                <strong>Solicitud procesada:</strong> {mensajeReenvioExitoso}
              </div>
            )}

            {errorReenvio && (
              <div
                className="alert alert-error"
                role="alert"
                data-error-category={errorReenvio.categoria}
              >
                <strong>{errorReenvio.titulo}:</strong> {errorReenvio.mensaje}
              </div>
            )}

            <form
              className="auth-form"
              onSubmit={handleReenviar}
              noValidate
              aria-busy={reenviando}
            >
              <div className="form-field">
                <label htmlFor="activar-correo">Correo electrónico</label>
                <input
                  id="activar-correo"
                  name="correo"
                  type="email"
                  autoComplete="email"
                  placeholder="usuario@itla.edu.do"
                  required
                  disabled={reenviando}
                  value={correoReenvio}
                  onChange={(event) => {
                    setCorreoReenvio(event.target.value)
                    if (errorCorreoLocal) {
                      setErrorCorreoLocal(null)
                    }
                  }}
                  aria-invalid={Boolean(errorCorreo)}
                  aria-describedby={errorCorreo ? 'activar-correo-error' : undefined}
                />
                {errorCorreo && (
                  <p id="activar-correo-error" className="field-error" role="alert">
                    {errorCorreo}
                  </p>
                )}
              </div>

              <button type="submit" className="btn-secondary" disabled={reenviando}>
                {reenviando ? 'Enviando solicitud...' : 'Reenviar enlace de activación'}
              </button>
            </form>
          </div>
        )}

        <footer className="auth-footer-links" aria-label="Enlaces de acceso">
          <p>
            <a href="/login" onClick={(event) => handleNav(event, '/login')}>
              Volver a iniciar sesión
            </a>
          </p>
          <p>
            ¿Aún no tienes cuenta?{' '}
            <a href="/registro" onClick={(event) => handleNav(event, '/registro')}>
              Crear cuenta
            </a>
          </p>
        </footer>
      </section>
    </main>
  )
}
