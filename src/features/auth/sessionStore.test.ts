import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { resolverRutaAcceso } from '../../app/router.ts'
import { getSessionToken, httpRequest } from '../../shared/api/httpClient.ts'
import { useAuth } from './AuthContext.ts'
import { AuthProvider } from './AuthProvider.ts'
import {
  activarCuentaConToken,
  cambiarContrasenaPropia,
  cerrarSesion,
  consultarUsuarioActual,
  ejecutarCambioContrasenaPropia,
  ejecutarCanjeTokenActivacion,
  ejecutarRestablecimientoContrasena,
  ejecutarSolicitudRecuperacionContrasena,
  establecerSesion,
  getSessionSnapshot,
  iniciarSesion,
  limpiarSesionEnMemoria,
  reenviarEnlaceActivacion,
  registrarUsuario,
  restablecerContrasenaConCodigo,
  solicitarRecuperacionContrasena,
  type EstadoResultadoCanjeToken,
} from './sessionStore.ts'
import {
  clasificarErrorActivacion,
  clasificarErrorCambioContrasenaPropia,
  clasificarErrorConsultaIdentidad,
  clasificarErrorLogin,
  clasificarErrorReenvioActivacion,
  clasificarErrorRegistro,
  clasificarErrorRestablecimientoContrasena,
  clasificarErrorSolicitudRecuperacion,
  extraerTokenActivacionDeQuery,
} from './types/auth.ts'

describe('Gestión de sesión en memoria y AuthProvider', () => {
  beforeEach(() => {
    limpiarSesionEnMemoria()
  })

  it('establece la sesión en memoria consultando /api/usuarios/yo y expone el contexto en AuthProvider', async () => {
    const fakeFetch: typeof fetch = async (input, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>
      assert.equal(input, '/api/usuarios/yo')
      assert.equal(headers.Authorization, 'Bearer token-admin-123')
      return new Response(
        JSON.stringify({
          id: 'u-1',
          nombre: 'Admin ITLA',
          correo: 'admin@itla.edu.do',
          rol: 'Administrador',
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      )
    }

    const usuario = await establecerSesion(
      { token: 'token-admin-123', vencimiento: '2026-11-16T20:00:00Z' },
      { fetchImpl: fakeFetch }
    )

    assert.equal(usuario.nombre, 'Admin ITLA')
    assert.equal(usuario.rol, 'Administrador')
    assert.equal(getSessionToken(), 'token-admin-123')
    assert.equal(getSessionSnapshot().status, 'authenticated')

    function ConsumerProbe() {
      const auth = useAuth()
      return createElement(
        'span',
        null,
        `${auth.status}:${auth.usuario?.nombre}:${auth.usuario?.rol}:${auth.esAdministrador}`
      )
    }

    const html = renderToStaticMarkup(
      createElement(AuthProvider, { children: createElement(ConsumerProbe) })
    )
    assert.equal(html, '<span>authenticated:Admin ITLA:Administrador:true</span>')
  })

  it('iniciarSesion envía POST /api/sesiones público con { correo, contraseña } sin recortar la contraseña y luego consulta /api/usuarios/yo', async () => {
    const requests: Array<{
      url: string
      method: string
      headers: Record<string, string>
      body: string | undefined
    }> = []

    const passwordConEspacios = '  ClaveConEspacios123  '

    const fakeFetch: typeof fetch = async (input, init) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      const headers = (init?.headers ?? {}) as Record<string, string>
      const body = typeof init?.body === 'string' ? init.body : undefined
      requests.push({ url, method, headers, body })

      if (url === '/api/sesiones' && method === 'POST') {
        return new Response(
          JSON.stringify({
            token: 'token-login-201',
            vencimiento: '2026-11-22T20:00:00Z',
          }),
          {
            status: 201,
            headers: { 'content-type': 'application/json' },
          }
        )
      }

      if (url === '/api/usuarios/yo' && method === 'GET') {
        return new Response(
          JSON.stringify({
            id: 'u-laura-101',
            nombre: 'Laura Gómez',
            correo: 'laura@itla.edu.do',
            rol: 'Estandar',
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        )
      }

      return new Response(null, { status: 404 })
    }

    const usuario = await iniciarSesion(
      {
        correo: '  laura@itla.edu.do  ',
        contraseña: passwordConEspacios,
      },
      { fetchImpl: fakeFetch }
    )

    assert.equal(requests.length, 2)
    assert.equal(requests[0]?.url, '/api/sesiones')
    assert.equal(requests[0]?.method, 'POST')
    assert.equal(requests[0]?.headers.Authorization, undefined)
    assert.deepEqual(JSON.parse(requests[0]?.body ?? '{}'), {
      correo: 'laura@itla.edu.do',
      contraseña: passwordConEspacios,
    })

    assert.equal(requests[1]?.url, '/api/usuarios/yo')
    assert.equal(requests[1]?.headers.Authorization, 'Bearer token-login-201')

    assert.equal(usuario.nombre, 'Laura Gómez')
    assert.equal(usuario.rol, 'Estandar')
    assert.equal(getSessionSnapshot().status, 'authenticated')
  })

  it('distingue 401 credenciales incorrectas, 403 cuenta inactiva/bloqueada, 400 validación y fallos de red en login', async () => {
    // 401 credenciales incorrectas
    await assert.rejects(
      () =>
        iniciarSesion(
          { correo: 'user@itla.edu.do', contraseña: 'mal' },
          {
            fetchImpl: async () =>
              new Response(
                JSON.stringify({ mensaje: 'Correo o contraseña incorrectos.' }),
                { status: 401, headers: { 'content-type': 'application/json' } }
              ),
          }
        ),
      (error: unknown) => {
        const clasificado = clasificarErrorLogin(error)
        assert.equal(clasificado.categoria, 'credenciales_invalidas')
        assert.equal(clasificado.mensaje, 'Correo o contraseña incorrectos.')
        return true
      }
    )

    // 403 cuenta inactiva (RF-CA-15)
    await assert.rejects(
      () =>
        iniciarSesion(
          { correo: 'inactivo@itla.edu.do', contraseña: 'Password1' },
          {
            fetchImpl: async () =>
              new Response(
                JSON.stringify({ mensaje: 'La cuenta no está activa. Revisa tu correo.' }),
                { status: 403, headers: { 'content-type': 'application/json' } }
              ),
          }
        ),
      (error: unknown) => {
        const clasificado = clasificarErrorLogin(error)
        assert.equal(clasificado.categoria, 'cuenta_inactiva')
        assert.equal(clasificado.mensaje, 'La cuenta no está activa. Revisa tu correo.')
        return true
      }
    )

    // 403 cuenta bloqueada por intentos fallidos (RF-CA-19)
    await assert.rejects(
      () =>
        iniciarSesion(
          { correo: 'bloqueado@itla.edu.do', contraseña: 'Password1' },
          {
            fetchImpl: async () =>
              new Response(
                JSON.stringify({
                  mensaje: 'La cuenta está bloqueada durante 15 minutos por intentos fallidos.',
                }),
                { status: 403, headers: { 'content-type': 'application/json' } }
              ),
          }
        ),
      (error: unknown) => {
        const clasificado = clasificarErrorLogin(error)
        assert.equal(clasificado.categoria, 'cuenta_bloqueada')
        assert.ok(clasificado.mensaje.includes('15 minutos'))
        return true
      }
    )

    // 400 error de validación
    await assert.rejects(
      () =>
        iniciarSesion(
          { correo: 'invalido', contraseña: '123' },
          {
            fetchImpl: async () =>
              new Response(
                JSON.stringify({
                  errors: { correo: ['El correo electrónico no es válido.'] },
                }),
                { status: 400, headers: { 'content-type': 'application/problem+json' } }
              ),
          }
        ),
      (error: unknown) => {
        const clasificado = clasificarErrorLogin(error)
        assert.equal(clasificado.categoria, 'validacion')
        assert.deepEqual(clasificado.fieldErrors, {
          correo: ['El correo electrónico no es válido.'],
        })
        return true
      }
    )

    // Fallo de conexión
    await assert.rejects(
      () =>
        iniciarSesion(
          { correo: 'user@itla.edu.do', contraseña: 'Password1' },
          {
            fetchImpl: async () => {
              throw new TypeError('Failed to fetch')
            },
          }
        ),
      (error: unknown) => {
        const clasificado = clasificarErrorLogin(error)
        assert.equal(clasificado.categoria, 'conexion')
        return true
      }
    )
  })

  it('valida vencimiento como ISO-8601 con zona explícita y rechaza valores inválidos sin tocar el token ni el estado', async () => {
    let fetchCalls = 0
    const fakeFetch: typeof fetch = async () => {
      fetchCalls += 1
      return new Response(
        JSON.stringify({
          id: 'u-prueba-1',
          nombre: 'Usuario Prueba',
          correo: 'prueba@itla.edu.do',
          rol: 'Estandar',
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      )
    }

    for (const invalidVencimiento of [
      'no-es-una-fecha',
      '2026-11-16',
      '2026-11-16T20:00:00',
      '2026-02-30T20:00:00Z',
      '2026-11-16T25:00:00Z',
      '2026-11-16T20:00:00+25:00',
    ]) {
      await assert.rejects(
        () =>
          establecerSesion(
            { token: 'token-no-debe-guardarse', vencimiento: invalidVencimiento },
            { fetchImpl: fakeFetch }
          ),
        /ISO-8601/
      )

      assert.equal(getSessionToken(), null)
      assert.equal(getSessionSnapshot().status, 'anonymous')
      assert.equal(getSessionSnapshot().vencimiento, null)
      assert.equal(fetchCalls, 0)
    }

    // Acepta offset numérico explícito y fracciones de segundo de .NET
    await establecerSesion(
      { token: 'token-offset', vencimiento: '2026-11-16T16:00:00.1234567-04:00' },
      { fetchImpl: fakeFetch }
    )
    assert.equal(getSessionToken(), 'token-offset')
    assert.equal(getSessionSnapshot().status, 'authenticated')
    assert.equal(getSessionSnapshot().vencimiento, '2026-11-16T16:00:00.1234567-04:00')
    assert.equal(fetchCalls, 1)
  })

  it('limpia el token en memoria si /api/usuarios/yo falla o no devuelve id, nombre, correo y rol válidos', async () => {
    await assert.rejects(() =>
      establecerSesion(
        { token: 'token-invalido', vencimiento: '2026-11-16T20:00:00Z' },
        {
          fetchImpl: async () => new Response(null, { status: 401 }),
        }
      )
    )

    assert.equal(getSessionToken(), null)
    assert.equal(getSessionSnapshot().status, 'anonymous')
    assert.equal(getSessionSnapshot().usuario, null)

    for (const payloadInvalido of [
      { id: 'u-1', correo: 'u@itla.edu.do', rol: 'Estandar' }, // sin nombre
      { nombre: 'Sin Id', correo: 'u@itla.edu.do', rol: 'Estandar' }, // sin id
      {
        id: '00000000-0000-0000-0000-000000000000',
        nombre: 'Guid Empty',
        correo: 'u@itla.edu.do',
        rol: 'Estandar',
      }, // Guid.Empty
      { id: 'u-1', nombre: 'Sin Correo', rol: 'Estandar' }, // sin correo
    ]) {
      await assert.rejects(() =>
        establecerSesion(
          { token: 'token-incompleto', vencimiento: '2026-11-16T20:00:00Z' },
          {
            fetchImpl: async () =>
              new Response(JSON.stringify(payloadInvalido), {
                status: 200,
                headers: { 'content-type': 'application/json' },
              }),
          }
        )
      )

      assert.equal(getSessionToken(), null)
      assert.equal(getSessionSnapshot().status, 'anonymous')
      assert.equal(getSessionSnapshot().usuario, null)
    }
  })

  it('invalida la sesión del store ante un 401 autenticado y la conserva ante un 403', async () => {
    await establecerSesion(
      { token: 'token-estandar', vencimiento: '2026-11-16T20:00:00Z' },
      {
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              id: 'u-est-1',
              nombre: 'Estudiante ITLA',
              correo: 'estudiante@itla.edu.do',
              rol: 'Estandar',
            }),
            {
              status: 200,
              headers: { 'content-type': 'application/json' },
            }
          ),
      }
    )

    await assert.rejects(() =>
      httpRequest('/api/reservas', {
        method: 'GET',
        auth: true,
        fetchImpl: async () => new Response(null, { status: 403 }),
      })
    )
    assert.equal(getSessionSnapshot().status, 'authenticated')

    await assert.rejects(() =>
      httpRequest('/api/reservas/mias', {
        method: 'GET',
        auth: true,
        fetchImpl: async () => new Response(null, { status: 401 }),
      })
    )
    assert.equal(getSessionSnapshot().status, 'anonymous')
    assert.equal(getSessionSnapshot().motivoInvalidez, 'sesion_expirada')
    assert.equal(getSessionToken(), null)
  })

  it('cierra sesión limpiando memoria e informa explícitamente si la revocación remota falla', async () => {
    await establecerSesion(
      { token: 'token-para-cerrar', vencimiento: '2026-11-16T20:00:00Z' },
      {
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              id: 'u-est-2',
              nombre: 'Estudiante ITLA',
              correo: 'estudiante@itla.edu.do',
              rol: 'Estandar',
            }),
            {
              status: 200,
              headers: { 'content-type': 'application/json' },
            }
          ),
      }
    )

    const resultadoFallo = await cerrarSesion({
      fetchImpl: async (_input, init) => {
        const headers = (init?.headers ?? {}) as Record<string, string>
        assert.equal(headers.Authorization, 'Bearer token-para-cerrar')
        throw new TypeError('Network down')
      },
    })

    assert.equal(getSessionToken(), null)
    assert.equal(getSessionSnapshot().status, 'anonymous')
    assert.equal(resultadoFallo.revocadaEnServidor, false)
    assert.equal(resultadoFallo.error?.kind, 'network')
    assert.ok(getSessionSnapshot().avisoCierre?.includes('no se pudo revocar en el servidor'))

    await establecerSesion(
      { token: 'token-para-cerrar-ok', vencimiento: '2026-11-16T20:00:00Z' },
      {
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              id: 'u-admin-2',
              nombre: 'Admin ITLA',
              correo: 'admin@itla.edu.do',
              rol: 'Administrador',
            }),
            {
              status: 200,
              headers: { 'content-type': 'application/json' },
            }
          ),
      }
    )

    const resultadoExito = await cerrarSesion({
      fetchImpl: async () => new Response(null, { status: 204 }),
    })

    assert.equal(getSessionToken(), null)
    assert.equal(getSessionSnapshot().status, 'anonymous')
    assert.equal(resultadoExito.revocadaEnServidor, true)
    assert.equal(resultadoExito.error, undefined)
    assert.equal(getSessionSnapshot().avisoCierre, null)
  })

  it('conserva la sesión nueva autenticada y la ruta / si un DELETE pendiente de la sesión anterior falla tardíamente', async () => {
    await establecerSesion(
      { token: 'token-sesion-anterior', vencimiento: '2026-11-22T20:00:00Z' },
      {
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              id: 'u-ant-1',
              nombre: 'Usuario Anterior',
              correo: 'anterior@itla.edu.do',
              rol: 'Estandar',
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          ),
      }
    )

    let rechazarDeleteAnterior!: (reason?: unknown) => void
    const promesaDeleteAnterior = new Promise<Response>((_resolve, reject) => {
      rechazarDeleteAnterior = reject
    })

    // 1. Inicia el cierre de la primera sesión; el DELETE queda en curso
    const cierrePendiente = cerrarSesion({
      fetchImpl: async (_input, init) => {
        const headers = (init?.headers ?? {}) as Record<string, string>
        assert.equal(headers.Authorization, 'Bearer token-sesion-anterior')
        return promesaDeleteAnterior
      },
    })

    // La sesión local ya se limpió y el estado redirige a /login
    assert.equal(getSessionToken(), null)
    assert.equal(getSessionSnapshot().status, 'anonymous')
    assert.equal(resolverRutaAcceso('/', getSessionSnapshot().status).redirigirA, '/login')

    // 2. Mientras el DELETE sigue pendiente, el usuario inicia una sesión nueva exitosa
    await iniciarSesion(
      { correo: 'nuevo@itla.edu.do', contraseña: 'PasswordNueva123' },
      {
        fetchImpl: async (input) => {
          const url = String(input)
          if (url === '/api/sesiones') {
            return new Response(
              JSON.stringify({
                token: 'token-sesion-nueva',
                vencimiento: '2026-11-22T22:00:00Z',
              }),
              { status: 201, headers: { 'content-type': 'application/json' } }
            )
          }
          return new Response(
            JSON.stringify({
              id: 'u-nuevo-2',
              nombre: 'Usuario Nuevo',
              correo: 'nuevo@itla.edu.do',
              rol: 'Administrador',
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          )
        },
      }
    )

    assert.equal(getSessionToken(), 'token-sesion-nueva')
    assert.equal(getSessionSnapshot().status, 'authenticated')
    assert.equal(getSessionSnapshot().usuario?.nombre, 'Usuario Nuevo')
    assert.equal(
      resolverRutaAcceso('/', getSessionSnapshot().status, getSessionSnapshot().usuario)
        .rutaEfectiva,
      '/'
    )

    // 3. El DELETE anterior falla tardíamente
    rechazarDeleteAnterior(new TypeError('Fallo tardío de red en DELETE anterior'))
    const resultadoCierreAnterior = await cierrePendiente

    assert.equal(resultadoCierreAnterior.revocadaEnServidor, false)
    assert.equal(resultadoCierreAnterior.error?.kind, 'network')

    // La sesión nueva permanece intacta, autenticada, sin avisoCierre y en la ruta /
    assert.equal(getSessionToken(), 'token-sesion-nueva')
    assert.equal(getSessionSnapshot().status, 'authenticated')
    assert.equal(getSessionSnapshot().usuario?.nombre, 'Usuario Nuevo')
    assert.equal(getSessionSnapshot().avisoCierre, null)
    assert.equal(
      resolverRutaAcceso('/', getSessionSnapshot().status, getSessionSnapshot().usuario)
        .redirigirA,
      null
    )
  })

  it('protege la ruta / redirigiendo a /login sin sesión autenticada y solo permite / tras obtener identidad válida', () => {
    assert.equal(resolverRutaAcceso('/', 'anonymous').redirigirA, '/login')
    assert.equal(resolverRutaAcceso('/', 'loading').redirigirA, '/login')
    assert.equal(resolverRutaAcceso('/login', 'anonymous').redirigirA, null)
    assert.equal(resolverRutaAcceso('/login', 'authenticated').redirigirA, '/')
    assert.equal(resolverRutaAcceso('/', 'authenticated').redirigirA, null)
  })

  it('ignora respuestas tardías de POST /api/sesiones o GET /api/usuarios/yo tras cerrar sesión o cambiar de usuario', async () => {
    let resolverPostAnterior!: (res: Response) => void
    const promesaPostAnterior = new Promise<Response>((resolve) => {
      resolverPostAnterior = resolve
    })

    // 1. Inicia un login cuya respuesta POST /api/sesiones tarda en llegar
    const loginLento = iniciarSesion(
      { correo: 'lento@itla.edu.do', contraseña: 'Password123' },
      {
        fetchImpl: async () => promesaPostAnterior,
      }
    )

    // 2. Mientras el primer POST sigue pendiente, otro login rápido se completa
    await iniciarSesion(
      { correo: 'rapido@itla.edu.do', contraseña: 'Password123' },
      {
        fetchImpl: async (input) => {
          if (String(input) === '/api/sesiones') {
            return new Response(
              JSON.stringify({
                token: 'token-rapido',
                vencimiento: '2026-11-29T22:00:00Z',
              }),
              { status: 201, headers: { 'content-type': 'application/json' } }
            )
          }
          return new Response(
            JSON.stringify({
              id: 'u-rapido',
              nombre: 'Usuario Rápido',
              correo: 'rapido@itla.edu.do',
              rol: 'Estandar',
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          )
        },
      }
    )

    assert.equal(getSessionToken(), 'token-rapido')
    assert.equal(getSessionSnapshot().usuario?.nombre, 'Usuario Rápido')

    // 3. El POST lento responde tarde: no debe sobrescribir la sesión rápida
    resolverPostAnterior(
      new Response(
        JSON.stringify({
          token: 'token-lento',
          vencimiento: '2026-11-29T23:00:00Z',
        }),
        { status: 201, headers: { 'content-type': 'application/json' } }
      )
    )

    await assert.rejects(() => loginLento)
    assert.equal(getSessionToken(), 'token-rapido')
    assert.equal(getSessionSnapshot().usuario?.nombre, 'Usuario Rápido')

    // 4. Caso GET /api/usuarios/yo lento cuando ocurre logout antes de que responda
    let resolverYoLento!: (res: Response) => void
    const promesaYoLento = new Promise<Response>((resolve) => {
      resolverYoLento = resolve
    })

    const establecerLento = establecerSesion(
      { token: 'token-yo-lento', vencimiento: '2026-11-29T23:00:00Z' },
      { fetchImpl: async () => promesaYoLento }
    )

    limpiarSesionEnMemoria()
    assert.equal(getSessionToken(), null)
    assert.equal(getSessionSnapshot().status, 'anonymous')

    resolverYoLento(
      new Response(
        JSON.stringify({
          id: 'u-fantasma',
          nombre: 'Usuario Fantasma',
          correo: 'fantasma@itla.edu.do',
          rol: 'Administrador',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    )

    await assert.rejects(() => establecerLento)
    assert.equal(getSessionToken(), null)
    assert.equal(getSessionSnapshot().status, 'anonymous')
    assert.equal(getSessionSnapshot().usuario, null)
  })

  it('no deja loading ni token huérfano cuando un login A con identidad pendiente es reemplazado por un login B que falla (401) o se cancela', async () => {
    // Caso 1: Login A tiene POST exitoso e identidad pendiente; Login B falla con 401; luego responde identidad de A
    let resolverIdentidadA!: (res: Response) => void
    const promesaIdentidadA = new Promise<Response>((resolve) => {
      resolverIdentidadA = resolve
    })

    const loginA = iniciarSesion(
      { correo: 'usuario.a@itla.edu.do', contraseña: 'PasswordA123' },
      {
        fetchImpl: async (input) => {
          if (String(input) === '/api/sesiones') {
            return new Response(
              JSON.stringify({
                token: 'token-a-pendiente',
                vencimiento: '2026-11-29T22:00:00Z',
              }),
              { status: 201, headers: { 'content-type': 'application/json' } }
            )
          }
          return promesaIdentidadA
        },
      }
    )

    // Esperar un microtick para que el POST de A termine y entre en establecerSesion (loading)
    await new Promise((resolve) => setTimeout(resolve, 10))
    assert.equal(getSessionSnapshot().status, 'loading')
    assert.equal(getSessionToken(), 'token-a-pendiente')

    // Inicia Login B que falla con 401
    await assert.rejects(
      () =>
        iniciarSesion(
          { correo: 'usuario.b@itla.edu.do', contraseña: 'PasswordIncorrecta' },
          {
            fetchImpl: async () =>
              new Response(
                JSON.stringify({ mensaje: 'Correo o contraseña incorrectos.' }),
                { status: 401, headers: { 'content-type': 'application/json' } }
              ),
          }
        ),
      (error: unknown) => {
        assert.equal(clasificarErrorLogin(error).categoria, 'credenciales_invalidas')
        return true
      }
    )

    // El intento A ya fue reemplazado al iniciar B: no queda loading ni token huérfano
    assert.equal(getSessionSnapshot().status, 'anonymous')
    assert.equal(getSessionSnapshot().usuario, null)
    assert.equal(getSessionToken(), null)

    // Ahora se completa la respuesta tardía de identidad de A
    resolverIdentidadA(
      new Response(
        JSON.stringify({
          id: 'u-a-1',
          nombre: 'Usuario A',
          correo: 'usuario.a@itla.edu.do',
          rol: 'Estandar',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    )

    await assert.rejects(() => loginA)
    assert.equal(getSessionSnapshot().status, 'anonymous')
    assert.equal(getSessionSnapshot().usuario, null)
    assert.equal(getSessionToken(), null)

    // Caso 2: Login A2 con identidad pendiente es reemplazado por Login B2 que es cancelado (AbortController)
    let resolverIdentidadA2!: (res: Response) => void
    const promesaIdentidadA2 = new Promise<Response>((resolve) => {
      resolverIdentidadA2 = resolve
    })

    const loginA2 = iniciarSesion(
      { correo: 'usuario.a2@itla.edu.do', contraseña: 'PasswordA123' },
      {
        fetchImpl: async (input) => {
          if (String(input) === '/api/sesiones') {
            return new Response(
              JSON.stringify({
                token: 'token-a2-pendiente',
                vencimiento: '2026-11-29T22:00:00Z',
              }),
              { status: 201, headers: { 'content-type': 'application/json' } }
            )
          }
          return promesaIdentidadA2
        },
      }
    )

    await new Promise((resolve) => setTimeout(resolve, 10))
    assert.equal(getSessionSnapshot().status, 'loading')

    const abortControllerB2 = new AbortController()
    abortControllerB2.abort()

    await assert.rejects(() =>
      iniciarSesion(
        { correo: 'usuario.b2@itla.edu.do', contraseña: 'PasswordB123' },
        {
          signal: abortControllerB2.signal,
          fetchImpl: async () => {
            throw new DOMException('Aborted', 'AbortError')
          },
        }
      )
    )

    resolverIdentidadA2(
      new Response(
        JSON.stringify({
          id: 'u-a2-1',
          nombre: 'Usuario A2',
          correo: 'usuario.a2@itla.edu.do',
          rol: 'Estandar',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    )

    await assert.rejects(() => loginA2)
    assert.equal(getSessionSnapshot().status, 'anonymous')
    assert.equal(getSessionSnapshot().usuario, null)
    assert.equal(getSessionToken(), null)
  })

  it('una respuesta antigua de identidad (exitosa o fallida) nunca limpia ni sobrescribe una sesión nueva ya establecida', async () => {
    let rechazarIdentidadAntigua!: (err: unknown) => void
    const promesaIdentidadAntigua = new Promise<Response>((_resolve, reject) => {
      rechazarIdentidadAntigua = reject
    })

    // 1. Login antiguo queda esperando /api/usuarios/yo
    const loginAntiguo = establecerSesion(
      { token: 'token-antiguo', vencimiento: '2026-11-29T22:00:00Z' },
      { fetchImpl: async () => promesaIdentidadAntigua }
    )

    // 2. Se establece una sesión nueva válida
    await establecerSesion(
      { token: 'token-nuevo-activo', vencimiento: '2026-11-29T23:00:00Z' },
      {
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              id: 'u-nuevo-activo',
              nombre: 'Sesión Nueva Activa',
              correo: 'nueva@itla.edu.do',
              rol: 'Administrador',
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          ),
      }
    )

    assert.equal(getSessionToken(), 'token-nuevo-activo')
    assert.equal(getSessionSnapshot().status, 'authenticated')
    assert.equal(getSessionSnapshot().usuario?.nombre, 'Sesión Nueva Activa')

    // 3. Falla tardíamente la consulta de identidad antigua
    rechazarIdentidadAntigua(new TypeError('Fallo tardío de red en identidad antigua'))
    await assert.rejects(() => loginAntiguo)

    // La sesión nueva permanece intacta
    assert.equal(getSessionToken(), 'token-nuevo-activo')
    assert.equal(getSessionSnapshot().status, 'authenticated')
    assert.equal(getSessionSnapshot().usuario?.nombre, 'Sesión Nueva Activa')
  })

  it('registrarUsuario envía POST /api/usuarios público con { nombre, correo, contraseña } sin recortar la contraseña ni abrir sesión automáticamente', async () => {
    const requests: Array<{
      url: string
      method: string
      headers: Record<string, string>
      body: string | undefined
    }> = []

    const passwordSinRecortar = '  ClaveRegistro123  '

    const resultado = await registrarUsuario(
      {
        nombre: '  Ana Pérez  ',
        correo: '  ana.perez@itla.edu.do  ',
        contraseña: passwordSinRecortar,
      },
      {
        fetchImpl: async (input, init) => {
          requests.push({
            url: String(input),
            method: init?.method ?? 'GET',
            headers: (init?.headers ?? {}) as Record<string, string>,
            body: typeof init?.body === 'string' ? init.body : undefined,
          })
          return new Response(
            JSON.stringify({
              mensaje: 'Usuario registrado. Revisa tu correo para activar la cuenta.',
            }),
            { status: 201, headers: { 'content-type': 'application/json' } }
          )
        },
      }
    )

    assert.equal(requests.length, 1)
    assert.equal(requests[0]?.url, '/api/usuarios')
    assert.equal(requests[0]?.method, 'POST')
    assert.equal(requests[0]?.headers.Authorization, undefined)
    assert.deepEqual(JSON.parse(requests[0]?.body ?? '{}'), {
      nombre: 'Ana Pérez',
      correo: 'ana.perez@itla.edu.do',
      contraseña: passwordSinRecortar,
    })

    assert.equal(resultado.correo, 'ana.perez@itla.edu.do')
    assert.equal(
      resultado.mensaje,
      'Usuario registrado. Revisa tu correo para activar la cuenta.'
    )
    assert.equal(getSessionToken(), null)
    assert.equal(getSessionSnapshot().status, 'anonymous')
  })

  it('clasifica 409 correo duplicado y 400 política de contraseña en registro', async () => {
    await assert.rejects(
      () =>
        registrarUsuario(
          {
            nombre: 'Ana Pérez',
            correo: 'duplicado@itla.edu.do',
            contraseña: 'Password123',
          },
          {
            fetchImpl: async () =>
              new Response(
                JSON.stringify({ mensaje: 'Ya existe un usuario con ese correo.' }),
                { status: 409, headers: { 'content-type': 'application/json' } }
              ),
          }
        ),
      (error: unknown) => {
        const clasificado = clasificarErrorRegistro(error)
        assert.equal(clasificado.categoria, 'correo_duplicado')
        assert.equal(clasificado.mensaje, 'Ya existe un usuario con ese correo.')
        return true
      }
    )

    await assert.rejects(
      () =>
        registrarUsuario(
          {
            nombre: 'Ana Pérez',
            correo: 'ana@itla.edu.do',
            contraseña: 'corta',
          },
          {
            fetchImpl: async () =>
              new Response(
                JSON.stringify({
                  mensaje:
                    'La contraseña debe tener al menos 8 caracteres e incluir letras y números.',
                }),
                { status: 400, headers: { 'content-type': 'application/json' } }
              ),
          }
        ),
      (error: unknown) => {
        const clasificado = clasificarErrorRegistro(error)
        assert.equal(clasificado.categoria, 'validacion')
        assert.ok(clasificado.mensaje.includes('8 caracteres'))
        return true
      }
    )
  })

  it('activarCuentaConToken y reenviarEnlaceActivacion usan /api/activaciones con auth: false y manejan rechazos controlados', async () => {
    const calls: Array<{
      url: string
      method: string
      headers: Record<string, string>
      body: string | undefined
    }> = []

    const activacionOk = await activarCuentaConToken('  tok_prueba_123+abc  ', {
      fetchImpl: async (input, init) => {
        calls.push({
          url: String(input),
          method: init?.method ?? 'GET',
          headers: (init?.headers ?? {}) as Record<string, string>,
          body: typeof init?.body === 'string' ? init.body : undefined,
        })
        return new Response(JSON.stringify({ mensaje: 'Cuenta activada exitosamente.' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      },
    })

    assert.equal(calls.length, 1)
    assert.equal(calls[0]?.url, '/api/activaciones?token=tok_prueba_123%2Babc')
    assert.equal(calls[0]?.method, 'GET')
    assert.equal(calls[0]?.headers.Authorization, undefined)
    assert.equal(activacionOk.mensaje, 'Cuenta activada exitosamente.')

    // Segundo uso o token vencido/inválido se rechaza con mensaje controlado
    await assert.rejects(
      () =>
        activarCuentaConToken('tok_usado', {
          fetchImpl: async () =>
            new Response(
              JSON.stringify({
                mensaje: 'El token de activación no es válido, ya fue usado o expiró.',
              }),
              { status: 400, headers: { 'content-type': 'application/json' } }
            ),
        }),
      (error: unknown) => {
        const clasificado = clasificarErrorActivacion(error)
        assert.equal(clasificado.categoria, 'token_invalido_o_vencido')
        assert.ok(clasificado.mensaje.includes('token de activación'))
        return true
      }
    )

    const reenvioOk = await reenviarEnlaceActivacion(
      { correo: '  pendiente@itla.edu.do  ' },
      {
        fetchImpl: async (input, init) => {
          calls.push({
            url: String(input),
            method: init?.method ?? 'GET',
            headers: (init?.headers ?? {}) as Record<string, string>,
            body: typeof init?.body === 'string' ? init.body : undefined,
          })
          return new Response(
            JSON.stringify({
              mensaje:
                'Si el correo existe y está pendiente de activación, se enviará un nuevo enlace.',
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          )
        },
      }
    )

    assert.equal(calls.length, 2)
    assert.equal(calls[1]?.url, '/api/activaciones/reenviar')
    assert.equal(calls[1]?.method, 'POST')
    assert.equal(calls[1]?.headers.Authorization, undefined)
    assert.deepEqual(JSON.parse(calls[1]?.body ?? '{}'), {
      correo: 'pendiente@itla.edu.do',
    })
    assert.ok(reenvioOk.mensaje.includes('pendiente de activación'))

    await assert.rejects(
      () =>
        reenviarEnlaceActivacion(
          { correo: '' },
          {
            fetchImpl: async () =>
              new Response(JSON.stringify({ mensaje: 'El correo es obligatorio.' }), {
                status: 400,
                headers: { 'content-type': 'application/json' },
              }),
          }
        ),
      (error: unknown) => {
        const clasificado = clasificarErrorReenvioActivacion(error)
        assert.equal(clasificado.categoria, 'validacion')
        return true
      }
    )
  })

  it('extraerTokenActivacionDeQuery extrae tokens válidos del query string e ignora parámetros vacíos o ausentes', () => {
    assert.equal(extraerTokenActivacionDeQuery(''), null)
    assert.equal(extraerTokenActivacionDeQuery('?foo=bar'), null)
    assert.equal(extraerTokenActivacionDeQuery('?token='), null)
    assert.equal(extraerTokenActivacionDeQuery('?token=%20%20'), null)
    assert.equal(
      extraerTokenActivacionDeQuery('?token=tok_123_abc&otro=1'),
      'tok_123_abc'
    )
  })

  it('regresión 1: canje pendiente -> navegar a /login -> respuesta exitosa tardía no navega ni limpia la URL actual', async () => {
    let rutaActual = '/activar'
    let searchActual = '?token=tok_lento_1'
    let montadoEnActivar = true

    let resolverCanje!: (res: Response) => void
    const promesaCanje = new Promise<Response>((resolve) => {
      resolverCanje = resolve
    })

    const canjeEnVuelo = ejecutarCanjeTokenActivacion(
      'tok_lento_1',
      {
        sigueActivoParaToken: (token) =>
          montadoEnActivar &&
          rutaActual === '/activar' &&
          extraerTokenActivacionDeQuery(searchActual) === token,
        retirarTokenDeUrl: () => {
          rutaActual = '/activar'
          searchActual = ''
        },
      },
      {
        fetchImpl: async () => promesaCanje,
      }
    )

    // El usuario abandona /activar y navega a /login mientras el canje sigue pendiente
    montadoEnActivar = false
    rutaActual = '/login'
    searchActual = ''

    // Llega la respuesta exitosa tardía
    resolverCanje(
      new Response(JSON.stringify({ mensaje: 'Cuenta activada exitosamente.' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    )

    const resultado = await canjeEnVuelo
    assert.equal(resultado, null)
    assert.equal(rutaActual, '/login')
    assert.equal(searchActual, '')
  })

  it('regresión 2: canje pendiente -> cambiar a otro token -> respuesta antigua no borra el nuevo token ni se muestra como propia', async () => {
    const rutaActual = '/activar'
    let searchActual = '?token=tok_antiguo_A'
    const montadoEnActivar = true
    let resultadoVisible: EstadoResultadoCanjeToken | null = null

    let resolverCanjeAntiguo!: (res: Response) => void
    const promesaCanjeAntiguo = new Promise<Response>((resolve) => {
      resolverCanjeAntiguo = resolve
    })

    const canjeAntiguo = ejecutarCanjeTokenActivacion(
      'tok_antiguo_A',
      {
        sigueActivoParaToken: (token) =>
          montadoEnActivar &&
          rutaActual === '/activar' &&
          extraerTokenActivacionDeQuery(searchActual) === token,
        retirarTokenDeUrl: () => {
          searchActual = ''
        },
      },
      {
        fetchImpl: async () => promesaCanjeAntiguo,
      }
    )

    // Mientras tok_antiguo_A sigue pendiente, cambia el token de la pantalla a tok_nuevo_B
    searchActual = '?token=tok_nuevo_B'

    // La respuesta antigua termina (exitosa o con error 400)
    resolverCanjeAntiguo(
      new Response(JSON.stringify({ mensaje: 'El enlace de activación no es válido.' }), {
        status: 400,
        headers: { 'content-type': 'application/json' },
      })
    )

    const resAntiguo = await canjeAntiguo
    if (resAntiguo !== null) {
      resultadoVisible = resAntiguo
    }

    // No borró ?token=tok_nuevo_B ni mostró el resultado antiguo como propio
    assert.equal(resAntiguo, null)
    assert.equal(rutaActual, '/activar')
    assert.equal(searchActual, '?token=tok_nuevo_B')
    assert.equal(resultadoVisible, null)
  })

  it('regresión 3: canje normal -> retira ?token de la URL y conserva la confirmación de éxito visible', async () => {
    let rutaActual = '/activar'
    let searchActual = '?token=tok_valido_normal'
    const montadoEnActivar = true

    const resultado = await ejecutarCanjeTokenActivacion(
      'tok_valido_normal',
      {
        sigueActivoParaToken: (token) =>
          montadoEnActivar &&
          rutaActual === '/activar' &&
          extraerTokenActivacionDeQuery(searchActual) === token,
        retirarTokenDeUrl: () => {
          rutaActual = '/activar'
          searchActual = ''
        },
      },
      {
        fetchImpl: async () =>
          new Response(JSON.stringify({ mensaje: 'Cuenta activada exitosamente.' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
      }
    )

    assert.notEqual(resultado, null)
    assert.equal(rutaActual, '/activar')
    assert.equal(searchActual, '')

    // Al quedar searchActual === '' (tokenEnUrl === null), ActivationView conserva visible
    // el resultado del token recién canjeado sin desmontarse.
    const tokenEnUrlPostCanje = extraerTokenActivacionDeQuery(searchActual)
    const resultadoVigente =
      resultado &&
      (tokenEnUrlPostCanje === null || tokenEnUrlPostCanje === resultado.tokenCanjeado)
        ? resultado
        : null

    assert.equal(tokenEnUrlPostCanje, null)
    assert.equal(resultadoVigente?.mensajeExito, 'Cuenta activada exitosamente.')
    assert.equal(resultadoVigente?.errorCanje, null)
  })

  it('solicitarRecuperacionContrasena envía POST /api/recuperacion-contrasena público con { correo } y conserva respuesta pública neutral', async () => {
    const calls: Array<{
      url: string
      method: string
      headers: Record<string, string>
      body: string | undefined
    }> = []

    const mensajeNeutral =
      'Si el correo está registrado, recibirás un mensaje para recuperar tu contraseña.'

    const resRegistrado = await solicitarRecuperacionContrasena(
      { correo: '  registrado@itla.edu.do  ' },
      {
        fetchImpl: async (input, init) => {
          calls.push({
            url: String(input),
            method: init?.method ?? 'GET',
            headers: (init?.headers ?? {}) as Record<string, string>,
            body: typeof init?.body === 'string' ? init.body : undefined,
          })
          return new Response(JSON.stringify({ mensaje: mensajeNeutral }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        },
      }
    )

    const resNoRegistrado = await solicitarRecuperacionContrasena(
      { correo: 'noexiste@itla.edu.do' },
      {
        fetchImpl: async (input, init) => {
          calls.push({
            url: String(input),
            method: init?.method ?? 'GET',
            headers: (init?.headers ?? {}) as Record<string, string>,
            body: typeof init?.body === 'string' ? init.body : undefined,
          })
          return new Response(JSON.stringify({ mensaje: mensajeNeutral }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        },
      }
    )

    assert.equal(calls.length, 2)
    assert.equal(calls[0]?.url, '/api/recuperacion-contrasena')
    assert.equal(calls[0]?.method, 'POST')
    assert.equal(calls[0]?.headers.Authorization, undefined)
    assert.deepEqual(JSON.parse(calls[0]?.body ?? '{}'), {
      correo: 'registrado@itla.edu.do',
    })
    assert.equal(resRegistrado.mensaje, mensajeNeutral)
    assert.equal(resNoRegistrado.mensaje, mensajeNeutral)

    await assert.rejects(
      () =>
        solicitarRecuperacionContrasena(
          { correo: 'invalido' },
          {
            fetchImpl: async () =>
              new Response(
                JSON.stringify({
                  mensaje:
                    'El correo no tiene un formato válido y no puede exceder 200 caracteres.',
                }),
                { status: 400, headers: { 'content-type': 'application/json' } }
              ),
          }
        ),
      (error: unknown) => {
        const clasificado = clasificarErrorSolicitudRecuperacion(error)
        assert.equal(clasificado.categoria, 'validacion')
        assert.ok(clasificado.mensaje.includes('formato válido'))
        return true
      }
    )
  })

  it('restablecerContrasenaConCodigo envía POST /api/recuperacion-contrasena/cambio público con { correo, codigo, contrasenaNueva } sin ñ, conserva ceros iniciales en codigo y no recorta la contraseña ni inicia sesión', async () => {
    const calls: Array<{
      url: string
      method: string
      headers: Record<string, string>
      body: string | undefined
    }> = []

    const contrasenaConEspacios = '  NuevaClave987  '

    const resultado = await restablecerContrasenaConCodigo(
      {
        correo: '  usuario@itla.edu.do  ',
        codigo: '  004812  ',
        contrasenaNueva: contrasenaConEspacios,
      },
      {
        fetchImpl: async (input, init) => {
          calls.push({
            url: String(input),
            method: init?.method ?? 'GET',
            headers: (init?.headers ?? {}) as Record<string, string>,
            body: typeof init?.body === 'string' ? init.body : undefined,
          })
          return new Response(
            JSON.stringify({ mensaje: 'La contraseña fue actualizada.' }),
            {
              status: 200,
              headers: { 'content-type': 'application/json' },
            }
          )
        },
      }
    )

    assert.equal(calls.length, 1)
    assert.equal(calls[0]?.url, '/api/recuperacion-contrasena/cambio')
    assert.equal(calls[0]?.method, 'POST')
    assert.equal(calls[0]?.headers.Authorization, undefined)

    const parsedPayload = JSON.parse(calls[0]?.body ?? '{}') as Record<string, unknown>
    assert.deepEqual(Object.keys(parsedPayload).sort(), [
      'codigo',
      'contrasenaNueva',
      'correo',
    ])
    assert.equal('contraseñaNueva' in parsedPayload, false)
    assert.equal(parsedPayload.correo, 'usuario@itla.edu.do')
    assert.equal(parsedPayload.codigo, '004812')
    assert.equal(typeof parsedPayload.codigo, 'string')
    assert.equal(parsedPayload.contrasenaNueva, contrasenaConEspacios)

    assert.equal(resultado.mensaje, 'La contraseña fue actualizada.')
    assert.equal(getSessionToken(), null)
    assert.equal(getSessionSnapshot().status, 'anonymous')
  })

  it('clasifica código inválido, vencido, reutilizado, agotado, validación y fallo de conexión en restablecimiento de contraseña', async () => {
    const casos: Array<{
      mensajeServidor: string
      categoriaEsperada:
        | 'codigo_invalido'
        | 'codigo_vencido'
        | 'codigo_reutilizado'
        | 'codigo_agotado'
        | 'validacion'
    }> = [
      {
        mensajeServidor: 'El código de recuperación no es válido.',
        categoriaEsperada: 'codigo_invalido',
      },
      {
        mensajeServidor: 'El código de recuperación ha vencido.',
        categoriaEsperada: 'codigo_vencido',
      },
      {
        mensajeServidor: 'El código de recuperación ya fue usado.',
        categoriaEsperada: 'codigo_reutilizado',
      },
      {
        mensajeServidor: 'El código de recuperación superó el límite de intentos.',
        categoriaEsperada: 'codigo_agotado',
      },
      {
        mensajeServidor: 'La contraseña nueva debe ser distinta de la anterior.',
        categoriaEsperada: 'validacion',
      },
    ]

    for (const caso of casos) {
      await assert.rejects(
        () =>
          restablecerContrasenaConCodigo(
            {
              correo: 'u@itla.edu.do',
              codigo: '012345',
              contrasenaNueva: 'Password123',
            },
            {
              fetchImpl: async () =>
                new Response(JSON.stringify({ mensaje: caso.mensajeServidor }), {
                  status: 400,
                  headers: { 'content-type': 'application/json' },
                }),
            }
          ),
        (error: unknown) => {
          const clasificado = clasificarErrorRestablecimientoContrasena(error)
          assert.equal(clasificado.categoria, caso.categoriaEsperada)
          assert.equal(clasificado.mensaje, caso.mensajeServidor)
          return true
        }
      )
    }

    await assert.rejects(
      () =>
        restablecerContrasenaConCodigo(
          {
            correo: 'u@itla.edu.do',
            codigo: '012345',
            contrasenaNueva: 'Password123',
          },
          {
            fetchImpl: async () => {
              throw new TypeError('Failed to fetch')
            },
          }
        ),
      (error: unknown) => {
        const clasificado = clasificarErrorRestablecimientoContrasena(error)
        assert.equal(clasificado.categoria, 'conexion')
        return true
      }
    )
  })

  it('ignora respuestas tardías de solicitud de recuperación y de restablecimiento de contraseña tras abandonar la pantalla', async () => {
    let vistaSolicitudActiva = true
    let resolverSolicitud!: (res: Response) => void
    const promesaSolicitud = new Promise<Response>((resolve) => {
      resolverSolicitud = resolve
    })

    const solicitudEnVuelo = ejecutarSolicitudRecuperacionContrasena(
      { correo: 'lento@itla.edu.do' },
      { sigueActivo: () => vistaSolicitudActiva },
      { fetchImpl: async () => promesaSolicitud }
    )

    // El usuario navega a /login antes de que termine la solicitud
    vistaSolicitudActiva = false
    resolverSolicitud(
      new Response(
        JSON.stringify({
          mensaje:
            'Si el correo está registrado, recibirás un mensaje para recuperar tu contraseña.',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    )

    const resSolicitudTardia = await solicitudEnVuelo
    assert.equal(resSolicitudTardia, null)

    let vistaRestablecimientoActiva = true
    let resolverRestablecimiento!: (res: Response) => void
    const promesaRestablecimiento = new Promise<Response>((resolve) => {
      resolverRestablecimiento = resolve
    })

    const restablecimientoEnVuelo = ejecutarRestablecimientoContrasena(
      {
        correo: 'lento@itla.edu.do',
        codigo: '012345',
        contrasenaNueva: 'PasswordNueva123',
      },
      { sigueActivo: () => vistaRestablecimientoActiva },
      { fetchImpl: async () => promesaRestablecimiento }
    )

    // El usuario navega a otra pantalla antes de que responda el canje del código
    vistaRestablecimientoActiva = false
    resolverRestablecimiento(
      new Response(JSON.stringify({ mensaje: 'La contraseña fue actualizada.' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    )

    const resRestablecimientoTardio = await restablecimientoEnVuelo
    assert.equal(resRestablecimientoTardio, null)
    assert.equal(getSessionToken(), null)
    assert.equal(getSessionSnapshot().status, 'anonymous')
  })

  it('cambiarContrasenaPropia envía PUT /api/usuarios/yo/contrasena autenticado con { contraseñaActual, contraseñaNueva } (ambas claves con ñ), sin recortar contraseñas, limpia la sesión local, registra confirmación para /login y no invoca DELETE /api/sesiones', async () => {
    await establecerSesion(
      { token: 'token-perfil-activo', vencimiento: '2026-11-30T22:00:00Z' },
      {
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              id: 'u-perfil-1',
              nombre: 'Carlos Mendoza',
              correo: 'carlos@itla.edu.do',
              rol: 'Estandar',
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          ),
      }
    )

    const calls: Array<{
      url: string
      method: string
      headers: Record<string, string>
      body: string | undefined
    }> = []

    const actualSinRecortar = '  ClaveActual123  '
    const nuevaSinRecortar = '  ClaveNueva456  '

    const resultado = await cambiarContrasenaPropia(
      {
        contraseñaActual: actualSinRecortar,
        contraseñaNueva: nuevaSinRecortar,
      },
      {
        fetchImpl: async (input, init) => {
          calls.push({
            url: String(input),
            method: init?.method ?? 'GET',
            headers: (init?.headers ?? {}) as Record<string, string>,
            body: typeof init?.body === 'string' ? init.body : undefined,
          })
          return new Response(
            JSON.stringify({ mensaje: 'La contraseña fue actualizada.' }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          )
        },
      }
    )

    assert.equal(calls.length, 1)
    assert.equal(calls[0]?.url, '/api/usuarios/yo/contrasena')
    assert.equal(calls[0]?.method, 'PUT')
    assert.equal(calls[0]?.headers.Authorization, 'Bearer token-perfil-activo')

    const parsedPayload = JSON.parse(calls[0]?.body ?? '{}') as Record<string, unknown>
    assert.deepEqual(Object.keys(parsedPayload).sort(), [
      'contraseñaActual',
      'contraseñaNueva',
    ])
    assert.equal('contrasenaActual' in parsedPayload, false)
    assert.equal('contrasenaNueva' in parsedPayload, false)
    assert.equal('confirmacionContraseña' in parsedPayload, false)
    assert.equal(parsedPayload.contraseñaActual, actualSinRecortar)
    assert.equal(parsedPayload.contraseñaNueva, nuevaSinRecortar)

    assert.equal(resultado.mensaje, 'La contraseña fue actualizada.')
    assert.equal(getSessionToken(), null)
    assert.equal(getSessionSnapshot().status, 'anonymous')
    assert.equal(getSessionSnapshot().usuario, null)
    assert.equal(
      getSessionSnapshot().confirmacionLogin,
      'La contraseña fue actualizada.'
    )
    assert.equal(
      resolverRutaAcceso('/perfil', getSessionSnapshot().status).redirigirA,
      '/login'
    )
  })

  it('cambiarContrasenaPropia conserva la sesión activa ante contraseña actual incorrecta o validación 400 e invalida centralizadamente ante 401', async () => {
    await establecerSesion(
      { token: 'token-perfil-error', vencimiento: '2026-11-30T22:00:00Z' },
      {
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              id: 'u-perfil-2',
              nombre: 'María Santos',
              correo: 'maria@itla.edu.do',
              rol: 'Estandar',
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          ),
      }
    )

    // 1. Contraseña actual incorrecta (400) -> conserva sesión y clasifica error
    await assert.rejects(
      () =>
        cambiarContrasenaPropia(
          {
            contraseñaActual: 'Incorrecta123',
            contraseñaNueva: 'NuevaValida456',
          },
          {
            fetchImpl: async () =>
              new Response(
                JSON.stringify({
                  mensaje: 'La contraseña actual no es correcta.',
                }),
                { status: 400, headers: { 'content-type': 'application/json' } }
              ),
          }
        ),
      (error: unknown) => {
        const clasificado = clasificarErrorCambioContrasenaPropia(error)
        assert.equal(clasificado.categoria, 'contrasena_actual_incorrecta')
        assert.equal(clasificado.mensaje, 'La contraseña actual no es correcta.')
        return true
      }
    )

    assert.equal(getSessionToken(), 'token-perfil-error')
    assert.equal(getSessionSnapshot().status, 'authenticated')
    assert.equal(getSessionSnapshot().usuario?.nombre, 'María Santos')

    // 2. Incumplimiento de política o contraseña igual a la anterior (400) -> conserva sesión
    await assert.rejects(
      () =>
        cambiarContrasenaPropia(
          {
            contraseñaActual: 'ActualValida123',
            contraseñaNueva: 'corta',
          },
          {
            fetchImpl: async () =>
              new Response(
                JSON.stringify({
                  mensaje:
                    'La contraseña debe tener al menos 8 caracteres e incluir letras y números.',
                }),
                { status: 400, headers: { 'content-type': 'application/json' } }
              ),
          }
        ),
      (error: unknown) => {
        const clasificado = clasificarErrorCambioContrasenaPropia(error)
        assert.equal(clasificado.categoria, 'validacion')
        assert.ok(clasificado.mensaje.includes('8 caracteres'))
        return true
      }
    )

    assert.equal(getSessionToken(), 'token-perfil-error')
    assert.equal(getSessionSnapshot().status, 'authenticated')

    // 3. Respuesta 401 -> invalidación centralizada
    await assert.rejects(
      () =>
        cambiarContrasenaPropia(
          {
            contraseñaActual: 'ActualValida123',
            contraseñaNueva: 'NuevaValida456',
          },
          {
            fetchImpl: async () =>
              new Response(
                JSON.stringify({ mensaje: 'Sesión no válida.' }),
                { status: 401, headers: { 'content-type': 'application/json' } }
              ),
          }
        ),
      (error: unknown) => {
        const clasificado = clasificarErrorCambioContrasenaPropia(error)
        assert.equal(clasificado.categoria, 'sesion_expirada')
        return true
      }
    )

    assert.equal(getSessionToken(), null)
    assert.equal(getSessionSnapshot().status, 'anonymous')
    assert.equal(getSessionSnapshot().motivoInvalidez, 'sesion_expirada')
  })

  it('si el usuario abandona /perfil mientras responde el cambio de contraseña, el éxito todavía invalida su sesión local correspondiente', async () => {
    await establecerSesion(
      { token: 'token-abandona-perfil', vencimiento: '2026-11-30T22:00:00Z' },
      {
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              id: 'u-abandona-1',
              nombre: 'Pedro abandona perfil',
              correo: 'pedro@itla.edu.do',
              rol: 'Estandar',
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          ),
      }
    )

    let vistaPerfilMontada = true
    let resolverCambio!: (res: Response) => void
    const promesaCambio = new Promise<Response>((resolve) => {
      resolverCambio = resolve
    })

    const cambioEnVuelo = ejecutarCambioContrasenaPropia(
      {
        contraseñaActual: 'ClaveActual123',
        contraseñaNueva: 'ClaveNueva456',
      },
      {
        sigueActivo: () => vistaPerfilMontada,
      },
      {
        fetchImpl: async () => promesaCambio,
      }
    )

    // El usuario navega de /perfil a / antes de que el servidor termine de responder
    vistaPerfilMontada = false

    // El servidor completa el cambio e invalida todas las sesiones del usuario
    resolverCambio(
      new Response(
        JSON.stringify({ mensaje: 'La contraseña fue actualizada.' }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    )

    const resultadoVista = await cambioEnVuelo
    // La vista desmontada no intenta actualizar estado local propio
    assert.equal(resultadoVista, null)
    // Pero la sesión local correspondiente sí fue invalidada y redirige a /login con confirmación
    assert.equal(getSessionToken(), null)
    assert.equal(getSessionSnapshot().status, 'anonymous')
    assert.equal(
      getSessionSnapshot().confirmacionLogin,
      'La contraseña fue actualizada.'
    )
    assert.equal(
      resolverRutaAcceso('/', getSessionSnapshot().status).redirigirA,
      '/login'
    )
  })

  it('una respuesta tardía de cambio de contraseña o de consultarUsuarioActual tras logout y nuevo login no borra, sobrescribe ni redirige la sesión nueva', async () => {
    await establecerSesion(
      { token: 'token-sesion-1', vencimiento: '2026-11-30T22:00:00Z' },
      {
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              id: 'u-sesion-1',
              nombre: 'Usuario Sesión 1',
              correo: 'sesion1@itla.edu.do',
              rol: 'Estandar',
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          ),
      }
    )

    let resolverCambioLento!: (res: Response) => void
    const promesaCambioLento = new Promise<Response>((resolve) => {
      resolverCambioLento = resolve
    })

    let resolverConsultaLenta!: (res: Response) => void
    const promesaConsultaLenta = new Promise<Response>((resolve) => {
      resolverConsultaLenta = resolve
    })

    // 1. Se lanzan un cambio de contraseña lento y una actualización de identidad lenta en la sesión 1
    const cambioLento = ejecutarCambioContrasenaPropia(
      {
        contraseñaActual: 'ClaveAntigua123',
        contraseñaNueva: 'ClaveNueva456',
      },
      { sigueActivo: () => true },
      { fetchImpl: async () => promesaCambioLento }
    )

    const consultaLenta = consultarUsuarioActual({
      fetchImpl: async () => promesaConsultaLenta,
    })

    // 2. El usuario cierra la sesión 1 e inicia una sesión 2 nueva
    await cerrarSesion({
      fetchImpl: async () => new Response(null, { status: 204 }),
    })

    await iniciarSesion(
      { correo: 'sesion2@itla.edu.do', contraseña: 'PasswordSesion2' },
      {
        fetchImpl: async (input) => {
          if (String(input) === '/api/sesiones') {
            return new Response(
              JSON.stringify({
                token: 'token-sesion-2',
                vencimiento: '2026-11-30T23:00:00Z',
              }),
              { status: 201, headers: { 'content-type': 'application/json' } }
            )
          }
          return new Response(
            JSON.stringify({
              id: 'u-sesion-2',
              nombre: 'Usuario Sesión 2',
              correo: 'sesion2@itla.edu.do',
              rol: 'Administrador',
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          )
        },
      }
    )

    assert.equal(getSessionToken(), 'token-sesion-2')
    assert.equal(getSessionSnapshot().status, 'authenticated')
    assert.equal(getSessionSnapshot().usuario?.nombre, 'Usuario Sesión 2')

    // 3. Responden tardíamente el cambio de contraseña y la consulta de identidad de la sesión 1
    resolverCambioLento(
      new Response(
        JSON.stringify({ mensaje: 'La contraseña fue actualizada.' }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    )

    resolverConsultaLenta(
      new Response(
        JSON.stringify({
          id: 'u-sesion-1',
          nombre: 'Usuario Sesión 1 Tardío',
          correo: 'sesion1@itla.edu.do',
          rol: 'Estandar',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    )

    await cambioLento
    await assert.rejects(() => consultaLenta, (error: unknown) => {
      assert.equal(
        clasificarErrorConsultaIdentidad(error).categoria,
        'servidor'
      )
      return true
    })

    // La sesión 2 permanece intacta, autenticada, sin redirección y con la identidad de la sesión 2
    assert.equal(getSessionToken(), 'token-sesion-2')
    assert.equal(getSessionSnapshot().status, 'authenticated')
    assert.equal(getSessionSnapshot().usuario?.id, 'u-sesion-2')
    assert.equal(getSessionSnapshot().usuario?.nombre, 'Usuario Sesión 2')
    assert.equal(getSessionSnapshot().confirmacionLogin, null)
    assert.equal(
      resolverRutaAcceso('/perfil', getSessionSnapshot().status, getSessionSnapshot().usuario)
        .redirigirA,
      null
    )
  })
})
