import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ApiError } from '../../shared/api/apiError.ts'
import { getSessionToken, setSessionToken } from '../../shared/api/httpClient.ts'
import {
  consultarNotificaciones, consultarPreferenciaCorreo, guardarPreferenciaCorreo,
  marcarNotificacionLeida, titulosNotificacion,
} from './notificacionesService.ts'
import { crearOperacionesSesion, mensajeError } from './operacionesSesion.ts'

function diferir<T>() {
  let resolve!: (valor: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((resolver, rechazar) => {
    resolve = resolver
    reject = rechazar
  })
  return { promise, resolve, reject }
}

const id = '06562406-0f48-442c-a8f5-5f175bcfb6bb'
const noLeida = {
  id, tipo: 'SolicitudPermisoRechazada', mensaje: '<b>Texto del servidor</b>',
  leida: false, fechaCreacion: '2026-11-30T02:15:00.1234567', leidaEn: null,
}
const leida = { ...noLeida, leida: true, leidaEn: '2026-11-30T12:15:00Z' }
const json = (body: unknown, status = 200) => Response.json(body, { status })

test('consulta los tres filtros en el servidor y normaliza los instantes UTC', async () => {
  setSessionToken('sesion-prueba')
  for (const filtro of ['todas', 'true', 'false'] as const) {
    const items = filtro === 'true' ? [leida] : [noLeida]
    const resultado = await consultarNotificaciones(filtro, {
      fetchImpl: async (url, init) => {
        assert.equal(url, filtro === 'todas' ? '/api/notificaciones' : `/api/notificaciones?leida=${filtro}`)
        assert.equal(init?.method, 'GET')
        assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer sesion-prueba')
        return json(items)
      },
    })
    assert.deepEqual(resultado, [{ ...items[0], fechaCreacion: noLeida.fechaCreacion + 'Z' }])
  }
  assert.deepEqual(Object.keys(titulosNotificacion), [
    'SolicitudPermisoCreada', 'SolicitudPermisoAprobada', 'SolicitudPermisoRechazada', 'ReservaConfirmada',
  ])
  await assert.rejects(consultarNotificaciones('true', { fetchImpl: async () => json([noLeida]) }))
  await assert.rejects(consultarNotificaciones('todas', {
    fetchImpl: async () => json([{ ...noLeida, tipo: 'EventoDesconocido' }]),
  }))
  await assert.rejects(consultarNotificaciones('todas', {
    fetchImpl: async () => json([{ ...noLeida, fechaCreacion: '2026-11-30' }]),
  }))
})

test('el marcado es un PUT sin cuerpo que valida el estado devuelto', async () => {
  setSessionToken('sesion-prueba')
  const resultado = await marcarNotificacionLeida(id, {
    fetchImpl: async (url, init) => {
      assert.equal(url, `/api/notificaciones/${id}/leida`)
      assert.equal(init?.method, 'PUT')
      assert.equal(init?.body, undefined)
      assert.equal(new Headers(init?.headers).has('Content-Type'), false)
      return json(leida)
    },
  })
  assert.equal(resultado.leidaEn, leida.leidaEn)
  await assert.rejects(marcarNotificacionLeida(id, { fetchImpl: async () => json(noLeida) }))
})

test('preferencia propia usa el booleano confirmado y valida ambas respuestas', async () => {
  setSessionToken('sesion-prueba')
  assert.equal(await consultarPreferenciaCorreo({
    fetchImpl: async (url, init) => {
      assert.equal(url, '/api/usuarios/yo/notificaciones-correo')
      assert.equal(init?.method, 'GET')
      return json({ habilitado: true })
    },
  }), true)
  assert.equal(await guardarPreferenciaCorreo(false, {
    fetchImpl: async (url, init) => {
      assert.equal(url, '/api/usuarios/yo/notificaciones-correo')
      assert.equal(init?.method, 'PUT')
      assert.equal(init?.body, '{"habilitado":false}')
      return json({ habilitado: false })
    },
  }), false)
  await assert.rejects(consultarPreferenciaCorreo({ fetchImpl: async () => json({ habilitado: null }) }))
  await assert.rejects(guardarPreferenciaCorreo(true, { fetchImpl: async () => json({ habilitado: 'true' }) }))
})

test('403 y 404 conservan la sesión, 5xx oculta detalles y un 401 tardío aísla la sesión nueva', async () => {
  setSessionToken('sesion-prueba')
  for (const status of [400, 403, 404, 500]) {
    await assert.rejects(marcarNotificacionLeida(id, {
      fetchImpl: async () => json({ mensaje: 'Detalle interno' }, status),
    }), (error: unknown) => {
      assert.ok(error instanceof ApiError)
      assert.equal(error.status, status)
      assert.doesNotMatch(mensajeError(error, 'Error'), /Detalle interno/)
      return true
    })
    assert.equal(getSessionToken(), 'sesion-prueba')
  }
  const respuesta = diferir<Response>()
  const anterior = consultarPreferenciaCorreo({ fetchImpl: () => respuesta.promise })
  setSessionToken('otra-sesion')
  respuesta.resolve(json({}, 401))
  await assert.rejects(anterior, { status: 401 })
  assert.equal(getSessionToken(), 'otra-sesion')
  await assert.rejects(consultarPreferenciaCorreo({ fetchImpl: async () => json({}, 401) }), { status: 401 })
  assert.equal(getSessionToken(), null)
})

test('solo la última de tres consultas rápidas puede publicar resultados', async () => {
  const operaciones = crearOperacionesSesion(() => ({ token: 'activo', usuarioId: 'propio' }))
  const resultados: string[] = []
  const filtros = ['todas', 'true', 'false']
  const diferidas = filtros.map(() => diferir<string>())
  const tareas = diferidas.map(({ promise }) => operaciones.consultar(
    () => promise, (valor) => resultados.push(valor), () => resultados.push('error'),
  ))
  diferidas[2].resolve('false')
  diferidas[1].reject(new Error('obsoleto'))
  diferidas[0].resolve('todas')
  await Promise.all(tareas)
  assert.deepEqual(resultados, ['false'])
})

test('la escritura es exclusiva, conserva el valor confirmado ante fallo y admite reintento explícito', async () => {
  const operaciones = crearOperacionesSesion(() => ({ token: 'activo', usuarioId: 'propio' }))
  let confirmado = true
  let envios = 0
  let fallos = 0
  const respuesta = diferir<boolean>()
  const enviar = (peticion: () => Promise<boolean>) => operaciones.escribir(
    () => { envios++; return peticion() },
    (valor) => { confirmado = valor },
    () => { fallos++ },
  )
  const primera = enviar(() => respuesta.promise)
  assert.equal(enviar(async () => false), undefined)
  respuesta.reject(new Error('fallo de red'))
  await primera
  assert.equal(confirmado, true)
  assert.equal(envios, 1)
  assert.equal(fallos, 1)
  await enviar(async () => false)
  assert.equal(confirmado, false)
  assert.equal(envios, 2)
})

test('descarta consultas y escrituras tardías tras cambiar identidad, cerrar sesión o desmontar', async () => {
  for (const motivo of ['usuario', 'token', 'logout', 'desmontaje']) {
    let identidad = { token: 'activo' as string | null, usuarioId: 'primero' }
    const operaciones = crearOperacionesSesion(() => identidad)
    const consulta = diferir<boolean>()
    const escritura = diferir<boolean>()
    const inesperado = () => assert.fail(`Resultado obsoleto tras ${motivo}`)
    const tareas = [
      operaciones.consultar(() => consulta.promise, inesperado, inesperado),
      operaciones.escribir(() => escritura.promise, inesperado, inesperado),
    ]
    if (motivo === 'desmontaje') operaciones.cancelar()
    if (motivo === 'usuario') identidad = { ...identidad, usuarioId: 'segundo' }
    if (motivo === 'token') identidad = { ...identidad, token: 'nuevo' }
    if (motivo === 'logout') identidad = { ...identidad, token: null }
    consulta.reject(new Error('fallo tardío'))
    escritura.resolve(false)
    await Promise.all(tareas)
  }
})
