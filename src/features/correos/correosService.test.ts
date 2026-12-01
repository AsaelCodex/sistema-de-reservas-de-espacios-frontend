import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ApiError } from '../../shared/api/apiError.ts'
import { getSessionToken, setSessionToken } from '../../shared/api/httpClient.ts'
import { crearConsultaCorreos, type ResultadoConsulta } from './consultaCorreos.ts'
import { consultarCorreo, listarCorreos, mensajeConsultaCorreo } from './correosService.ts'

const id = 'c45eabf4-46f3-4253-a3a2-fe4b8fc00cba'
const otroId = '7c5528e2-45c9-4ebe-9111-4259a0967edd'
const correo = {
  id, destinatario: 'ejemplo@example.test', asunto: '<b>Prueba</b>',
  estado: 'Pendiente', intentos: 0, fechaCreacion: '2026-11-30T03:00:00.1234567',
  fechaEnvio: null, ultimoError: null,
}

function simular(body: unknown, status = 200): typeof fetch {
  return async () => Response.json(body, { status })
}

test('listado y detalle autentican la consulta y proyectan los tres estados y fechas nulas', async () => {
  setSessionToken('sesion-prueba')
  const enviado = { ...correo, id: otroId, estado: 'Enviado', fechaEnvio: '2026-11-30T03:01:00Z' }
  const fallido = { ...correo, estado: 'Fallido', intentos: 3, ultimoError: 'No se pudo enviar el correo.' }
  const lista = await listarCorreos({ fetchImpl: async (url, init) => {
    assert.equal(url, '/api/correos')
    assert.equal(init?.method, 'GET')
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer sesion-prueba')
    return Response.json([{ ...correo, cuerpo: 'contenido simulado' }, enviado])
  } })
  assert.deepEqual(lista, [{ ...correo, fechaCreacion: correo.fechaCreacion + 'Z' },
    { ...enviado, fechaCreacion: correo.fechaCreacion + 'Z' }])
  assert.deepEqual(await listarCorreos({ fetchImpl: simular([]) }), [])
  const detalle = await consultarCorreo(id, { fetchImpl: async (url) => {
    assert.equal(url, '/api/correos/' + id)
    return Response.json(fallido)
  } })
  assert.deepEqual(detalle, { ...fallido, fechaCreacion: correo.fechaCreacion + 'Z' })
  const protegido = await consultarCorreo(id, {
    fetchImpl: simular({ ...correo, fechaEnvio: undefined, ultimoError: 'servidor.smtp.interno' }),
  })
  assert.equal(protegido.fechaEnvio, null)
  assert.equal(protegido.ultimoError, null)
})

test('rechaza listado, estados, intentos, fechas y detalle con identificador inválidos', async () => {
  setSessionToken('sesion-prueba')
  await assert.rejects(listarCorreos({ fetchImpl: simular({ items: [] }) }), /formato inesperado/)
  for (const campos of [
    { estado: 'Procesando' }, { intentos: -1 }, { intentos: 0.5 },
    { fechaCreacion: null }, { fechaEnvio: '2026-11-30' }, { id: otroId }, { ultimoError: {} },
  ]) {
    await assert.rejects(consultarCorreo(id, {
      fetchImpl: simular({ ...correo, ...campos }),
    }), /formato inesperado/)
  }
})

test('403 conserva sesión, 404 con error usa mensaje local y red y 5xx usan el cliente común', async () => {
  setSessionToken('sesion-prueba')
  await assert.rejects(listarCorreos({ fetchImpl: simular({}, 403) }), (error: ApiError) => {
    return error.status === 403 && mensajeConsultaCorreo(error, false).includes('permiso')
  })
  assert.equal(getSessionToken(), 'sesion-prueba')
  await assert.rejects(consultarCorreo(id, { fetchImpl: simular({ error: 'texto remoto' }, 404) }),
    (error: ApiError) => error.status === 404 &&
      mensajeConsultaCorreo(error, true) === 'El correo solicitado no existe.')
  await assert.rejects(listarCorreos({ fetchImpl: simular({ mensaje: 'MARCADOR_PRIVADO' }, 503) }),
    (error: ApiError) => error.status === 503 && !mensajeConsultaCorreo(error, false).includes('MARCADOR_PRIVADO'))
  await assert.rejects(listarCorreos({ fetchImpl: async () => { throw new Error('red') } }),
    (error: ApiError) => error.kind === 'network' && mensajeConsultaCorreo(error, false).includes('conectar'))
})

test('un 401 tardío solo invalida la sesión que emitió la consulta si sigue activa', async () => {
  setSessionToken('anterior')
  const anterior = consultarCorreo(id, { fetchImpl: async () => {
    setSessionToken('nueva')
    return Response.json({}, { status: 401 })
  } })
  await assert.rejects(anterior, { status: 401 })
  assert.equal(getSessionToken(), 'nueva')
  await assert.rejects(listarCorreos({ fetchImpl: simular({}, 401) }), { status: 401 })
  assert.equal(getSessionToken(), null)
})

test('selección rápida cancela la anterior, agrupa duplicados y limpia el detalle tras 404', async () => {
  const resultados: ResultadoConsulta<string>[] = []
  const consultas: { clave: string; signal: AbortSignal; resolver: (valor: string) => void; rechazar: (error: unknown) => void }[] = []
  const control = crearConsultaCorreos(
    (clave: string, signal) => new Promise<string>((resolver, rechazar) => {
      consultas.push({ clave, signal, resolver, rechazar })
    }),
    (resultado) => resultados.push(resultado),
    () => ({ token: 'sesion', usuarioId: 'admin' }),
  )
  const anterior = control.consultar(id)
  assert.equal(control.consultar(id), undefined)
  const actual = control.consultar(otroId)
  assert.deepEqual(consultas.map(({ clave }) => clave), [id, otroId])
  assert.equal(consultas[0].signal.aborted, true)
  consultas[1].resolver('actual')
  await actual
  consultas[0].resolver('obsoleto')
  await anterior
  assert.deepEqual(resultados.map((r) => r.estado === 'lista' ? r.datos : r.estado),
    ['cargando', 'cargando', 'actual'])
  const recarga = control.consultar(otroId)
  assert.deepEqual(resultados.at(-1), { estado: 'cargando' })
  const error = new ApiError({ kind: 'not_found', status: 404, message: 'No existe' })
  consultas[2].rechazar(error)
  await recarga
  assert.deepEqual(resultados.at(-1), { estado: 'error', error })
})

test('descarta resultados tras logout, cambio de usuario o token y desmontaje', async () => {
  for (const cambio of ['logout', 'usuario', 'token', 'desmontaje']) {
    let token: string | null = 'anterior'
    let usuarioId = 'admin'
    const resultados: ResultadoConsulta<string>[] = []
    let resolver!: (valor: string) => void
    const respuesta = new Promise<string>((resolve) => { resolver = resolve })
    const control = crearConsultaCorreos(
      () => respuesta, (resultado) => resultados.push(resultado), () => ({ token, usuarioId }),
    )
    const pendiente = control.consultar(null)
    if (cambio === 'logout') token = null
    if (cambio === 'usuario') usuarioId = 'otro'
    if (cambio === 'token') token = 'nuevo'
    if (cambio === 'desmontaje') control.cancelar()
    resolver('obsoleto')
    await pendiente
    assert.deepEqual(resultados, [{ estado: 'cargando' }], cambio)
  }
})
