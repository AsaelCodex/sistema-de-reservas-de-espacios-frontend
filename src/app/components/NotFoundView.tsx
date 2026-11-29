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
    <section
      className="page-card"
      aria-labelledby="ruta-inexistente-titulo"
      data-testid="vista-no-encontrada"
    >
      <header className="page-header">
        <p className="page-eyebrow">404 · Ruta inexistente</p>
        <h1 id="ruta-inexistente-titulo">Página no encontrada</h1>
        <p className="page-description">
          La ruta <code>{rutaSolicitada}</code> no corresponde a una pantalla
          declarada en ReservaX.
        </p>
      </header>

      <div className="page-actions">
        <a href="/" className="btn-primary btn-inline" onClick={handleVolverInicio}>
          Ir al inicio
        </a>
      </div>
    </section>
  )
}
