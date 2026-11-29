import type { MouseEvent } from 'react'
import { navigateTo, type DefinicionRuta } from '../router.ts'

export interface PendingRouteViewProps {
  readonly definicion: DefinicionRuta
}

export function PendingRouteView({ definicion }: PendingRouteViewProps) {
  const destinoRegreso = definicion.acceso === 'publica' ? '/login' : '/'
  const textoRegreso =
    definicion.acceso === 'publica' ? 'Volver a iniciar sesión' : 'Volver al inicio'

  function handleRegreso(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.button === 0 &&
      !event.metaKey &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.shiftKey
    ) {
      event.preventDefault()
      navigateTo(destinoRegreso)
    }
  }

  const contenido = (
    <section
      className="page-card"
      aria-labelledby="ruta-pendiente-titulo"
      data-testid="vista-ruta-pendiente"
    >
      <header className="page-header">
        <p className="page-eyebrow">
          Ruta declarada · {definicion.bloquePlan}
        </p>
        <h1 id="ruta-pendiente-titulo">{definicion.titulo}</h1>
        <p className="page-description">{definicion.descripcion}</p>
      </header>

      <div className="alert alert-info" role="status">
        <strong>Módulo pendiente de implementación:</strong> Esta ruta (
        <code>{definicion.path}</code>) está declarada en el esquema de navegación y
        sus contratos HTTP están consolidados en{' '}
        <code>docs/contrato-api-frontend.md</code>. Su interfaz e integración con la
        API corresponden al <strong>{definicion.bloquePlan}</strong> del plan.
      </div>

      <div className="page-actions">
        <a
          href={destinoRegreso}
          className="btn-secondary btn-inline"
          onClick={handleRegreso}
        >
          {textoRegreso}
        </a>
      </div>
    </section>
  )

  if (definicion.acceso === 'publica') {
    return <main className="auth-layout">{contenido}</main>
  }

  return contenido
}
