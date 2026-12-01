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
    <section aria-labelledby="perfil-notificaciones-titulo">
      <h2 id="perfil-notificaciones-titulo" className="auth-section-title">Correos de notificación</h2>
      <p>
        Elige si quieres recibir por correo avisos de permisos y reservas.
        Seguirás recibiendo las notificaciones en la bandeja y los correos de activación y recuperación.
      </p>
      {error && <p className="field-error" role="alert">{error}</p>}
      {habilitado === null ? (
        error ? (
          <button className="btn-secondary" type="button" onClick={() => {
            setError(null)
            void consultar()
          }}>
            Reintentar consulta
          </button>
        ) : <p role="status">Consultando preferencia de correo…</p>
      ) : (
        <>
          <p>Correos de notificación {habilitado ? 'habilitados' : 'deshabilitados'}.</p>
          <button type="button" className="btn-secondary" disabled={guardando} onClick={cambiar}>
            {guardando ? 'Guardando…' : `${habilitado ? 'Deshabilitar' : 'Habilitar'} correos de notificación`}
          </button>
          {guardado && <p role="status">Preferencia guardada.</p>}
        </>
      )}
    </section>
  )
}
