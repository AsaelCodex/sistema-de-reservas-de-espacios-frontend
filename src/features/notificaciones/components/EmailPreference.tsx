import { useCallback, useEffect, useState } from 'react'
import { consultarPreferenciaCorreo, guardarPreferenciaCorreo } from '../notificacionesService.ts'
import { crearOperacionesSesion, mensajeError } from '../operacionesSesion.ts'

export function EmailPreference() {
  const [operaciones] = useState(crearOperacionesSesion)
  const [habilitado, setHabilitado] = useState<boolean | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [guardado, setGuardado] = useState(false)

  const consultar = useCallback(() => {
    return operaciones.consultar(
      (signal) => consultarPreferenciaCorreo({ signal }),
      setHabilitado,
      (fallo) => setError(mensajeError(fallo, 'No se pudo consultar la preferencia de correo.')),
    )
  }, [operaciones])

  useEffect(() => {
    void consultar()
    return () => operaciones.cancelar()
  }, [consultar, operaciones])

  function cambiar() {
    if (habilitado === null) return

    const pendiente = operaciones.escribir(
      (signal) => guardarPreferenciaCorreo(!habilitado, { signal }),
      (confirmado) => {
        setHabilitado(confirmado)
        setGuardando(false)
        setGuardado(true)
      },
      (fallo) => {
        setError(mensajeError(fallo, 'No se pudo guardar la preferencia de correo.'))
        setGuardando(false)
      },
    )
    if (pendiente) {
      setGuardando(true)
      setError(null)
      setGuardado(false)
    }
  }

  return (
    <section
      className="surface-panel"
      aria-labelledby="perfil-notificaciones-titulo"
      aria-busy={habilitado === null && !error ? true : guardando}
    >
      <div className="profile-panel-header">
        <div className="profile-panel-copy">
          <h2 id="perfil-notificaciones-titulo">Avisos por correo electrónico</h2>
          <p className="profile-panel-desc">
            Elige si deseas recibir avisos por correo sobre tus solicitudes y reservas. Las
            notificaciones internas dentro de la plataforma y los correos de activación o
            recuperación seguirán disponibles.
          </p>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert" data-testid="error-preferencia-correo">
          <strong>No se pudo completar la operación:</strong> {error}
        </div>
      )}

      {habilitado === null ? (
        error ? (
          <button
            className="btn-secondary btn-inline"
            type="button"
            onClick={() => {
              setError(null)
              void consultar()
            }}
          >
            Reintentar consulta
          </button>
        ) : (
          <p className="profile-panel-desc" role="status" data-testid="estado-carga-preferencia-correo">
            Consultando preferencia de correo…
          </p>
        )
      ) : (
        <>
          <div className="email-pref-bar">
            <div className="email-pref-status">
              <span className="email-pref-status-label">Estado actual:</span>
              <span
                className={`status-badge ${habilitado ? 'status-badge-success' : 'status-badge-neutral'}`}
                data-testid="estado-preferencia-correo"
              >
                {habilitado ? 'Habilitados' : 'Deshabilitados'}
              </span>
            </div>

            <button
              type="button"
              className="btn-secondary btn-inline"
              disabled={guardando}
              onClick={cambiar}
              data-testid="btn-cambiar-preferencia-correo"
            >
              {guardando
                ? 'Guardando preferencia...'
                : habilitado
                  ? 'Deshabilitar avisos por correo'
                  : 'Habilitar avisos por correo'}
            </button>
          </div>

          {guardado && (
            <div
              className="alert alert-success email-pref-feedback"
              role="status"
              data-testid="preferencia-correo-guardada"
            >
              <strong>Preferencia guardada:</strong> Los avisos por correo quedaron{' '}
              {habilitado ? 'habilitados' : 'deshabilitados'}. Las notificaciones internas
              siguen activas.
            </div>
          )}
        </>
      )}
    </section>
  )
}
