import type { MouseEvent } from 'react'
import {
  DEFINICIONES_RUTAS,
  navigateTo,
  type AppRoute,
} from '../../../app/router.ts'
import { useAuth } from '../AuthContext.ts'

export function HomeView() {
  const { usuario, esAdministrador } = useAuth()

  if (!usuario) {
    return null
  }

  const rutasDisponibles = DEFINICIONES_RUTAS.filter(
    (ruta) =>
      ruta.path !== '/' &&
      (ruta.acceso === 'autenticada' ||
        (ruta.acceso === 'administrativa' && esAdministrador))
  )

  function handleIrRuta(event: MouseEvent<HTMLAnchorElement>, path: AppRoute) {
    if (
      event.button === 0 &&
      !event.metaKey &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.shiftKey
    ) {
      event.preventDefault()
      navigateTo(path)
    }
  }

  return (
    <section className="page-card" aria-labelledby="panel-titulo">
      <header className="page-header">
        <p className="page-eyebrow">Inicio · Identidad verificada</p>
        <h1 id="panel-titulo">Panel principal</h1>
        <p className="page-description">
          Identidad y rol confirmados por <code>GET /api/usuarios/yo</code> para la
          sesión activa en memoria.
        </p>
      </header>

      <dl className="profile-summary" aria-label="Datos del usuario autenticado">
        <div className="profile-row">
          <dt>Identificador</dt>
          <dd data-testid="panel-usuario-id">
            <code>{usuario.id}</code>
          </dd>
        </div>
        <div className="profile-row">
          <dt>Nombre</dt>
          <dd data-testid="panel-usuario-nombre">{usuario.nombre}</dd>
        </div>
        <div className="profile-row">
          <dt>Correo</dt>
          <dd data-testid="panel-usuario-correo">{usuario.correo}</dd>
        </div>
        <div className="profile-row">
          <dt>Rol</dt>
          <dd data-testid="panel-usuario-rol">
            <span className="role-badge">{usuario.rol}</span>
          </dd>
        </div>
      </dl>

      <div className="module-grid-section">
        <h2 className="section-title">Secciones declaradas</h2>
        <div className="module-grid">
          {rutasDisponibles.map((ruta) => (
            <article key={ruta.path} className="module-card">
              <div className="module-card-header">
                <h3>
                  <a
                    href={ruta.path}
                    className="module-card-link"
                    onClick={(event) => handleIrRuta(event, ruta.path)}
                  >
                    {ruta.titulo}
                  </a>
                </h3>
                <span className="module-badge">{ruta.bloquePlan}</span>
              </div>
              <p className="module-card-desc">{ruta.descripcion}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
