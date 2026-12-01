import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import { navigateTo } from '../../../app/router.ts'
import { registrarUsuario } from '../sessionStore.ts'
import {
  clasificarErrorRegistro,
  type ErrorRegistroClasificado,
  type RegistrarUsuarioResultado,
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

function esEnlaceNormal(event: MouseEvent<HTMLAnchorElement>): boolean {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.shiftKey
  )
}

export function RegisterView() {
  const [nombre, setNombre] = useState('')
  const [correo, setCorreo] = useState('')
  const [contraseña, setContraseña] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [errorRegistro, setErrorRegistro] = useState<ErrorRegistroClasificado | null>(null)
  const [resultadoRegistro, setResultadoRegistro] =
    useState<RegistrarUsuarioResultado | null>(null)

  const [errorNombreLocal, setErrorNombreLocal] = useState<string | null>(null)
  const [errorCorreoLocal, setErrorCorreoLocal] = useState<string | null>(null)
  const [errorContraseñaLocal, setErrorContraseñaLocal] = useState<string | null>(null)

  const enviandoRef = useRef(false)
  const nombreInputRef = useRef<HTMLInputElement | null>(null)
  const correoInputRef = useRef<HTMLInputElement | null>(null)
  const contraseñaInputRef = useRef<HTMLInputElement | null>(null)

  const errorNombreServidor = errorRegistro
    ? obtenerErrorCampo(errorRegistro.fieldErrors, ['nombre', 'name'])
    : null
  const errorCorreoServidor = errorRegistro
    ? obtenerErrorCampo(errorRegistro.fieldErrors, ['correo', 'email'])
    : null
  const errorContraseñaServidor = errorRegistro
    ? obtenerErrorCampo(errorRegistro.fieldErrors, ['contraseña', 'contrasena', 'password'])
    : null

  const errorNombre = errorNombreLocal ?? errorNombreServidor
  const errorCorreo = errorCorreoLocal ?? errorCorreoServidor
  const errorContraseña = errorContraseñaLocal ?? errorContraseñaServidor

  useEffect(() => {
    if (enviando || !errorRegistro) {
      return
    }
    if (errorNombreServidor) {
      nombreInputRef.current?.focus()
    } else if (errorCorreoServidor) {
      correoInputRef.current?.focus()
    } else if (errorContraseñaServidor) {
      contraseñaInputRef.current?.focus()
    }
  }, [
    enviando,
    errorRegistro,
    errorNombreServidor,
    errorCorreoServidor,
    errorContraseñaServidor,
  ])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (enviandoRef.current) {
      return
    }

    setErrorRegistro(null)
    const nombreFaltante = nombre.trim() === '' ? 'Ingresa tu nombre completo.' : null
    const correoFaltante = correo.trim() === '' ? 'Ingresa tu correo electrónico.' : null
    // No se recorta ni transforma la contraseña; el servidor valida la política completa.
    const contraseñaFaltante =
      contraseña.length === 0 ? 'Ingresa una contraseña para tu cuenta.' : null

    setErrorNombreLocal(nombreFaltante)
    setErrorCorreoLocal(correoFaltante)
    setErrorContraseñaLocal(contraseñaFaltante)

    if (nombreFaltante) {
      nombreInputRef.current?.focus()
      return
    }

    if (correoFaltante) {
      correoInputRef.current?.focus()
      return
    }

    if (contraseñaFaltante) {
      contraseñaInputRef.current?.focus()
      return
    }

    enviandoRef.current = true
    setEnviando(true)

    try {
      const resultado = await registrarUsuario({
        nombre,
        correo,
        contraseña,
      })
      setContraseña('')
      setResultadoRegistro(resultado)
    } catch (error) {
      setErrorRegistro(clasificarErrorRegistro(error))
    } finally {
      enviandoRef.current = false
      setEnviando(false)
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
      <section className="auth-card" aria-labelledby="registro-titulo">
        <header className="auth-header">
          <p className="auth-brand">ReservaX · ITLA</p>
          <h1 id="registro-titulo">Crear cuenta</h1>
          <p className="auth-subtitle">
            Completa tus datos para registrarte. Después recibirás un correo para activar tu
            cuenta antes de iniciar sesión.
          </p>
        </header>

        {resultadoRegistro ? (
          <div className="auth-result" data-testid="registro-exitoso">
            <div className="alert alert-success" role="status">
              <strong>Cuenta creada:</strong> {resultadoRegistro.mensaje}
            </div>

            <div className="auth-step-box">
              <strong>Siguiente paso:</strong> Revisa el correo enviado a{' '}
              <strong>{resultadoRegistro.correo}</strong> y abre el enlace para activar tu
              cuenta antes de iniciar sesión. No se inició sesión automáticamente.
            </div>

            <div className="auth-actions-stack">
              <a
                href="/login"
                className="btn-primary btn-link-block"
                onClick={(event) => handleNav(event, '/login')}
              >
                Ir a iniciar sesión
              </a>
              <a
                href="/activar"
                className="btn-secondary btn-link-block"
                onClick={(event) => handleNav(event, '/activar')}
              >
                Solicitar otro enlace de activación
              </a>
            </div>
          </div>
        ) : (
          <>
            {errorRegistro && (
              <div
                className="alert alert-error"
                role="alert"
                data-error-category={errorRegistro.categoria}
              >
                <strong>{errorRegistro.titulo}:</strong> {errorRegistro.mensaje}
              </div>
            )}

            <form
              className="auth-form"
              onSubmit={handleSubmit}
              noValidate
              aria-busy={enviando}
            >
              <div className="form-field">
                <label htmlFor="registro-nombre">Nombre completo</label>
                <input
                  ref={nombreInputRef}
                  id="registro-nombre"
                  name="nombre"
                  type="text"
                  autoComplete="name"
                  placeholder="Nombre y apellidos"
                  required
                  disabled={enviando}
                  value={nombre}
                  onChange={(event) => {
                    setNombre(event.target.value)
                    if (errorNombreLocal) {
                      setErrorNombreLocal(null)
                    }
                  }}
                  aria-invalid={Boolean(errorNombre)}
                  aria-describedby={errorNombre ? 'registro-nombre-error' : undefined}
                />
                {errorNombre && (
                  <p id="registro-nombre-error" className="field-error" role="alert">
                    {errorNombre}
                  </p>
                )}
              </div>

              <div className="form-field">
                <label htmlFor="registro-correo">Correo electrónico</label>
                <input
                  ref={correoInputRef}
                  id="registro-correo"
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
                  aria-describedby={errorCorreo ? 'registro-correo-error' : undefined}
                />
                {errorCorreo && (
                  <p id="registro-correo-error" className="field-error" role="alert">
                    {errorCorreo}
                  </p>
                )}
              </div>

              <div className="form-field">
                <label htmlFor="registro-contrasena">Contraseña</label>
                <input
                  ref={contraseñaInputRef}
                  id="registro-contrasena"
                  name="contraseña"
                  type="password"
                  autoComplete="new-password"
                  required
                  disabled={enviando}
                  value={contraseña}
                  onChange={(event) => {
                    setContraseña(event.target.value)
                    if (errorContraseñaLocal) {
                      setErrorContraseñaLocal(null)
                    }
                  }}
                  aria-invalid={Boolean(errorContraseña)}
                  aria-describedby={
                    errorContraseña
                      ? 'registro-contrasena-ayuda registro-contrasena-error'
                      : 'registro-contrasena-ayuda'
                  }
                />
                <p id="registro-contrasena-ayuda" className="field-hint">
                  Debe tener al menos 8 caracteres e incluir letras y números.
                </p>
                {errorContraseña && (
                  <p id="registro-contrasena-error" className="field-error" role="alert">
                    {errorContraseña}
                  </p>
                )}
              </div>

              <button type="submit" className="btn-primary" disabled={enviando}>
                {enviando ? 'Creando cuenta...' : 'Crear cuenta'}
              </button>
            </form>

            <footer className="auth-footer-links" aria-label="Enlaces de acceso">
              <p>
                ¿Ya tienes cuenta?{' '}
                <a href="/login" onClick={(event) => handleNav(event, '/login')}>
                  Iniciar sesión
                </a>
              </p>
              <p>
                ¿Tienes una cuenta pendiente de activar?{' '}
                <a href="/activar" onClick={(event) => handleNav(event, '/activar')}>
                  Activar o reenviar enlace
                </a>
              </p>
            </footer>
          </>
        )}
      </section>
    </main>
  )
}
