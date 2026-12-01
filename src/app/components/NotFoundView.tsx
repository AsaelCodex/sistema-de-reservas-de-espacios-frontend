import type { MouseEvent } from 'react'
import { navigateTo } from '../router.ts'

export interface NotFoundViewProps {
  readonly rutaSolicitada: string
}

export function NotFoundView({ rutaSolicitada }: NotFoundViewProps) {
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
      aria-labelledby="ruta-inexistente-titulo"
      data-testid="vista-no-encontrada"
    >
      <header className="page-intro">
        <h1 id="ruta-inexistente-titulo">Página no encontrada</h1>
        <p className="page-subtitle">
          No encontramos la dirección <code>{rutaSolicitada}</code> en ReservaX.
        </p>
      </header>

      <section className="surface-panel">
        <p className="auth-section-desc">
          Verifica la dirección o vuelve al inicio para continuar navegando.
        </p>

        <div className="page-actions">
          <a href="/" className="btn-primary btn-inline" onClick={handleVolverInicio}>
            Ir al inicio
          </a>
        </div>
      </section>
    </div>
  )
}
