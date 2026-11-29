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
    <section
      className="page-card"
      aria-labelledby="acceso-denegado-titulo"
      data-testid="vista-acceso-denegado"
    >
      <header className="page-header">
        <p className="page-eyebrow">403 · Acceso restringido</p>
        <h1 id="acceso-denegado-titulo">Acceso denegado</h1>
        <p className="page-description">
          La sección{' '}
          <strong>{definicion ? definicion.titulo : rutaSolicitada}</strong> (
          <code>{rutaSolicitada}</code>) requiere el rol{' '}
          <strong>Administrador</strong>. Tu sesión actual sigue activa.
        </p>
      </header>

      <div className="alert alert-warning" role="alert">
        El control visual de rutas complementa la experiencia de navegación; la
        autorización efectiva se verifica en el servidor en cada operación (RD-06).
      </div>

      <div className="page-actions">
        <a href="/" className="btn-primary btn-inline" onClick={handleVolverInicio}>
          Volver al inicio
        </a>
      </div>
    </section>
  )
}
