import type { MouseEvent } from 'react'
import { navigateTo, type AppRoute } from '../../../app/router.ts'
import { useAuth } from '../AuthContext.ts'

interface AccesoInicio {
  readonly path: AppRoute
  readonly titulo: string
  readonly descripcion: string
  readonly accion: string
  readonly destacado?: boolean
}

const ACCESOS_PERSONALES: readonly AccesoInicio[] = [
  {
    path: '/reservas/nueva',
    titulo: 'Nueva reserva',
    descripcion: 'Solicita un espacio indicando fecha y horario.',
    accion: 'Crear reserva',
    destacado: true,
  },
  {
    path: '/reservas',
    titulo: 'Mis reservas',
    descripcion: 'Consulta el estado de tus reservas o cancélalas cuando corresponda.',
    accion: 'Ver reservas',
  },
  {
    path: '/permisos',
    titulo: 'Mis solicitudes',
    descripcion: 'Solicita autorización para crear reservas y revisa tu historial.',
    accion: 'Ir a solicitudes',
  },
  {
    path: '/documentos',
    titulo: 'Documentos',
    descripcion: 'Sube, descarga y administra tus archivos adjuntos.',
    accion: 'Abrir documentos',
  },
  {
    path: '/notificaciones',
    titulo: 'Notificaciones',
    descripcion: 'Revisa los avisos sobre tus solicitudes y reservas.',
    accion: 'Ver avisos',
  },
]

const ACCESOS_ADMINISTRACION: readonly AccesoInicio[] = [
  {
    path: '/admin/reservas',
    titulo: 'Gestión de reservas',
    descripcion: 'Confirma, rechaza, cancela o finaliza reservas registradas.',
    accion: 'Gestionar reservas',
  },
  {
    path: '/admin/permisos',
    titulo: 'Gestión de permisos',
    descripcion: 'Revisa y resuelve solicitudes pendientes de autorización.',
    accion: 'Revisar solicitudes',
  },
  {
    path: '/admin/usuarios',
    titulo: 'Usuarios',
    descripcion: 'Administra roles, estado de cuentas y restablecimientos.',
    accion: 'Administrar usuarios',
  },
  {
    path: '/admin/correos',
    titulo: 'Cola de correos',
    descripcion: 'Supervisa el estado de envío de los correos del sistema.',
    accion: 'Consultar cola',
  },
  {
    path: '/admin/auditoria',
    titulo: 'Auditoría',
    descripcion: 'Consulta el historial de eventos administrativos registrados.',
    accion: 'Ver auditoría',
  },
]

function esEnlaceNormal(event: MouseEvent<HTMLAnchorElement>): boolean {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.shiftKey
  )
}

export function HomeView() {
  const { usuario, esAdministrador } = useAuth()

  if (!usuario) {
    return null
  }

  function handleIrRuta(event: MouseEvent<HTMLAnchorElement>, path: AppRoute) {
    if (esEnlaceNormal(event)) {
      event.preventDefault()
      navigateTo(path)
    }
  }

  function renderAcceso(acceso: AccesoInicio) {
    return (
      <a
        key={acceso.path}
        href={acceso.path}
        className={`quick-link-card${acceso.destacado ? ' quick-link-card-featured' : ''}`}
        onClick={(event) => handleIrRuta(event, acceso.path)}
      >
        <span className="quick-link-title">{acceso.titulo}</span>
        <span className="quick-link-desc">{acceso.descripcion}</span>
        <span className="quick-link-cta" aria-hidden="true">
          {acceso.accion} →
        </span>
      </a>
    )
  }

  return (
    <div className="page-stack" aria-labelledby="panel-titulo">
      <header className="page-intro">
        <div className="page-intro-row">
          <h1 id="panel-titulo" data-testid="panel-usuario-nombre">
            Hola, {usuario.nombre}
          </h1>
          <span className="role-badge" data-testid="panel-usuario-rol">
            {usuario.rol === 'Estandar' ? 'Estándar' : usuario.rol}
          </span>
        </div>
        <p className="page-subtitle">
          {esAdministrador
            ? 'Accede rápidamente a tus reservas y a las herramientas de administración.'
            : 'Elige una opción para gestionar tus reservas, solicitudes y notificaciones.'}
        </p>
      </header>

      <section className="home-section" aria-labelledby="accesos-personales-titulo">
        <h2 id="accesos-personales-titulo" className="home-section-title">
          Accesos rápidos
        </h2>
        <div className="quick-links-grid" data-testid="accesos-rapidos-personales">
          {ACCESOS_PERSONALES.map(renderAcceso)}
        </div>
      </section>

      {esAdministrador && (
        <section className="home-section" aria-labelledby="accesos-admin-titulo">
          <h2 id="accesos-admin-titulo" className="home-section-title">
            Administración
          </h2>
          <div className="quick-links-grid" data-testid="accesos-rapidos-admin">
            {ACCESOS_ADMINISTRACION.map(renderAcceso)}
          </div>
        </section>
      )}
    </div>
  )
}
