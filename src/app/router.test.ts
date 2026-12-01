import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { useAuth } from '../features/auth/AuthContext.ts'
import { AuthProvider } from '../features/auth/AuthProvider.ts'
import {
  cerrarSesion,
  establecerSesion,
  limpiarSesionEnMemoria,
} from '../features/auth/sessionStore.ts'
import type { UsuarioAutenticado } from '../features/auth/types/auth.ts'
import {
  DEFINICIONES_RUTAS,
  obtenerRutasNavegables,
  resolverRutaAcceso,
} from './router.ts'

const USUARIO_ESTANDAR: UsuarioAutenticado = {
  id: '2a1f4c7e-1111-4222-8333-444455556666',
  nombre: 'Laura Gómez',
  correo: 'laura@itla.edu.do',
  rol: 'Estandar',
}

const USUARIO_ADMIN: UsuarioAutenticado = {
  id: '9f8e7d6c-aaaa-4bbb-8ccc-ddddeeeeffff',
  nombre: 'Carlos Administrador',
  correo: 'admin@itla.edu.do',
  rol: 'Administrador',
}

function LayoutConsumerProbe() {
  const { status, usuario } = useAuth()
  const nav = obtenerRutasNavegables(usuario)
  return createElement(
    'div',
    null,
    `${status}|${usuario?.id ?? ''}|${usuario?.nombre ?? ''}|${usuario?.correo ?? ''}|${usuario?.rol ?? ''}|admin:${nav.administrativas.map((r) => r.path).join(',')}`
  )
}

describe('Resolución de rutas públicas, autenticadas y administrativas (Bloque 01)', () => {
  beforeEach(() => {
    limpiarSesionEnMemoria()
  })

  it('declara las rutas públicas, autenticadas y administrativas del plan sin duplicados', () => {
    const paths = DEFINICIONES_RUTAS.map((r) => r.path)
    assert.equal(new Set(paths).size, paths.length)

    const publicas = DEFINICIONES_RUTAS.filter((r) => r.acceso === 'publica').map(
      (r) => r.path
    )
    assert.deepEqual(publicas, [
      '/login',
      '/registro',
      '/activar',
      '/recuperar-contrasena',
      '/restablecer-contrasena',
    ])

    const administrativas = DEFINICIONES_RUTAS.filter(
      (r) => r.acceso === 'administrativa'
    ).map((r) => r.path)
    assert.deepEqual(administrativas, [
      '/admin/permisos',
      '/admin/reservas',
      '/admin/usuarios',
      '/admin/correos',
      '/admin/auditoria',
    ])
  })

  it('sin sesión autenticada permite rutas públicas y redirige rutas protegidas o desconocidas a /login', () => {
    for (const rutaPublica of [
      '/login',
      '/registro',
      '/activar',
      '/recuperar-contrasena',
      '/restablecer-contrasena',
    ] as const) {
      const res = resolverRutaAcceso(rutaPublica, 'anonymous', null)
      assert.equal(res.rutaEfectiva, rutaPublica)
      assert.equal(res.redirigirA, null)
      assert.equal(res.vista, 'ruta')
    }

    for (const rutaProtegida of [
      '/',
      '/reservas',
      '/permisos',
      '/admin/usuarios',
      '/ruta-inexistente',
    ]) {
      const resAnon = resolverRutaAcceso(rutaProtegida, 'anonymous', null)
      assert.equal(resAnon.rutaEfectiva, '/login')
      assert.equal(resAnon.redirigirA, '/login')

      const resLoading = resolverRutaAcceso(rutaProtegida, 'loading', null)
      assert.equal(resLoading.rutaEfectiva, '/login')
      assert.equal(resLoading.redirigirA, '/login')
    }
  })

  it('con sesión autenticada redirige cualquier ruta pública a /', () => {
    for (const rutaPublica of [
      '/login',
      '/registro',
      '/activar',
      '/recuperar-contrasena',
      '/restablecer-contrasena',
    ]) {
      const res = resolverRutaAcceso(rutaPublica, 'authenticated', USUARIO_ESTANDAR)
      assert.equal(res.rutaEfectiva, '/')
      assert.equal(res.redirigirA, '/')
      assert.equal(res.vista, 'ruta')
    }
  })

  it('impide que un usuario Estándar entre a rutas administrativas devolviendo vista acceso_denegado y permite el acceso a Administrador', () => {
    for (const rutaAdmin of [
      '/admin/permisos',
      '/admin/reservas',
      '/admin/usuarios',
      '/admin/correos',
      '/admin/auditoria',
    ] as const) {
      const resEstandar = resolverRutaAcceso(
        rutaAdmin,
        'authenticated',
        USUARIO_ESTANDAR
      )
      assert.equal(resEstandar.rutaEfectiva, rutaAdmin)
      assert.equal(resEstandar.redirigirA, null)
      assert.equal(resEstandar.vista, 'acceso_denegado')

      const resAdmin = resolverRutaAcceso(rutaAdmin, 'authenticated', USUARIO_ADMIN)
      assert.equal(resAdmin.rutaEfectiva, rutaAdmin)
      assert.equal(resAdmin.redirigirA, null)
      assert.equal(resAdmin.vista, 'ruta')
    }
  })

  it('presenta vista no_encontrada para rutas inexistentes cuando hay sesión autenticada', () => {
    const res = resolverRutaAcceso('/no-existe/123/', 'authenticated', USUARIO_ESTANDAR)
    assert.equal(res.vista, 'no_encontrada')
    assert.equal(res.pathnameSolicitado, '/no-existe/123')
    assert.equal(res.redirigirA, null)
  })

  it('limpia los datos y enlaces administrativos del usuario anterior al cambiar o cerrar sesión', async () => {
    await establecerSesion(
      { token: 'token-admin-1', vencimiento: '2026-11-29T20:00:00Z' },
      {
        fetchImpl: async () =>
          new Response(JSON.stringify(USUARIO_ADMIN), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
      }
    )

    const htmlAdmin = renderToStaticMarkup(
      createElement(AuthProvider, { children: createElement(LayoutConsumerProbe) })
    )
    assert.ok(htmlAdmin.includes(USUARIO_ADMIN.nombre))
    assert.ok(htmlAdmin.includes(USUARIO_ADMIN.correo))
    assert.ok(htmlAdmin.includes(USUARIO_ADMIN.id))
    assert.ok(htmlAdmin.includes('/admin/usuarios'))

    // Cambia a usuario Estándar
    await establecerSesion(
      { token: 'token-estandar-2', vencimiento: '2026-11-29T21:00:00Z' },
      {
        fetchImpl: async () =>
          new Response(JSON.stringify(USUARIO_ESTANDAR), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
      }
    )

    const htmlEstandar = renderToStaticMarkup(
      createElement(AuthProvider, { children: createElement(LayoutConsumerProbe) })
    )
    assert.ok(htmlEstandar.includes(USUARIO_ESTANDAR.nombre))
    assert.ok(htmlEstandar.includes(USUARIO_ESTANDAR.correo))
    assert.ok(htmlEstandar.includes(USUARIO_ESTANDAR.id))
    assert.ok(!htmlEstandar.includes(USUARIO_ADMIN.nombre))
    assert.ok(!htmlEstandar.includes(USUARIO_ADMIN.correo))
    assert.ok(!htmlEstandar.includes(USUARIO_ADMIN.id))
    assert.ok(!htmlEstandar.includes('/admin/usuarios'))

    // Cierra sesión
    await cerrarSesion({
      fetchImpl: async () => new Response(null, { status: 204 }),
    })

    const htmlAnonimo = renderToStaticMarkup(
      createElement(AuthProvider, { children: createElement(LayoutConsumerProbe) })
    )
    assert.ok(!htmlAnonimo.includes(USUARIO_ESTANDAR.nombre))
    assert.ok(!htmlAnonimo.includes(USUARIO_ESTANDAR.correo))
    assert.ok(!htmlAnonimo.includes(USUARIO_ESTANDAR.id))
    assert.ok(htmlAnonimo.includes('anonymous|||||admin:'))
  })
})
