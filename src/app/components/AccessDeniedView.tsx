import type { MouseEvent } from 'react'
import { navigateTo, type DefinicionRuta } from '../router.ts'

export interface AccessDeniedViewProps {
  readonly rutaSolicitada: string
  readonly definicion: DefinicionRuta | null
}

export function AccessDeniedView({
  rutaSolicitada,
  definicion,
}: AccessDeniedViewProps) {
  function handleVolverInicio(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.button === 0 &&
      !event.metaKey &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.shiftKey
    ) {
      event.preventDefault()
      navigateTo('/')
    }
  }

  return (
    <div
      className="page-stack"
      aria-labelledby="acceso-denegado-titulo"
      data-testid="vista-acceso-denegado"
    >
      <header className="page-intro">
        <h1 id="acceso-denegado-titulo">Acceso denegado</h1>
        <p className="page-subtitle">
          La sección{' '}
          <strong>{definicion ? definicion.titulo : rutaSolicitada}</strong> está
          disponible únicamente para cuentas con rol <strong>Administrador</strong>.
        </p>
      </header>

      <section className="surface-panel">
        <p className="auth-section-desc">
          Tu sesión sigue activa y puedes continuar usando las secciones de tu
          espacio personal.
        </p>

        <div className="page-actions">
          <a href="/" className="btn-primary btn-inline" onClick={handleVolverInicio}>
            Volver al inicio
          </a>
        </div>
      </section>
    </div>
  )
}
