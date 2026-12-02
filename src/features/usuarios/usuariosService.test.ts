import assert from 'node:assert/strict'
import { test } from 'node:test'
import { obtenerRutasNavegables, resolverRutaAcceso } from '../../app/router.ts'
import { establecerSesion, getSessionSnapshot, limpiarSesionEnMemoria } from '../auth/sessionStore.ts'
import { getSessionToken } from '../../shared/api/httpClient.ts'
import {
  avisoResultadoCambioUsuario,
  cambioPermitido,
  listarUsuarios,
  mensajeErrorUsuarios,
  modificarUsuario,
} from './usuariosService.ts'

const actor = { id: '0b60f942-23a6-4e55-bacf-08f982e86de0', nombre: 'Administrador',
  correo: 'admin@example.test', rol: 'Administrador', activo: true } as const
const destino = { ...actor, id: '15df78e2-4bf2-40fb-82c0-fc90d075c226', rol: 'Estandar' } as const
const json = (body: unknown, status = 200) => Response.json(body, { status })

async function sesion(token = 'token-admin') {
  await establecerSesion({ token, vencimiento: new Date(Date.now() + 60000).toISOString() },
    { fetchImpl: async () => json(actor) })
}

test('listado autenticado valida campos y rechaza estado o identificador inválido', async (t) => {
  t.after(limpiarSesionEnMemoria)
  await sesion()
  assert.deepEqual(await listarUsuarios({ fetchImpl: async (url, init) => {
    assert.match(String(url), /\/api\/usuarios$/)
    assert.equal(init?.method, 'GET')
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer token-admin')
    return json([destino])
  } }), [destino])
  for (const malformado of [{ ...destino, activo: 'false' }, { ...destino, id: 'falso' }]) {
    await assert.rejects(listarUsuarios({ fetchImpl: async () => json([malformado]) }))
  }
})

test('PUT valida ruta, cuerpo y respuesta para las tres operaciones', async (t) => {
  t.after(limpiarSesionEnMemoria)
  await sesion()
  const casos = [
    [{ tipo: 'rol', rol: 'Administrador' }, { rol: 'Administrador' }],
    [{ tipo: 'estado', activo: false }, { activo: false }],
    [{ tipo: 'contrasena' }, undefined],
  ] as const
  for (const [cambio, body] of casos) {
    await modificarUsuario(destino, actor.id, cambio, { fetchImpl: async (url, init) => {
      assert.ok(String(url).endsWith(`/api/usuarios/${destino.id}/${cambio.tipo}`))
      assert.equal(init?.method, 'PUT')
      assert.equal(init?.body, body && JSON.stringify(body))
      return json({ id: destino.id, mensaje: 'Confirmado', ...body })
    } })
    await assert.rejects(modificarUsuario(destino, actor.id, cambio, {
      fetchImpl: async () => json({ id: actor.id, mensaje: 'Confirmado', ...body }),
    }))
  }
})

test('impide autodesactivación, cambios redundantes y permite modificar el propio rol', async () => {
  const desactivar = { tipo: 'estado', activo: false } as const
  assert.equal(cambioPermitido(actor, actor.id, desactivar), false)
  assert.equal(cambioPermitido(actor, actor.id, { tipo: 'estado', activo: true }), false)
  assert.equal(cambioPermitido({ ...destino, rol: 'Estándar' }, actor.id, { tipo: 'rol', rol: 'Estandar' }), false)
  assert.equal(cambioPermitido(actor, actor.id, { tipo: 'rol', rol: 'Estandar' }), true)
  let solicitudes = 0
  await assert.rejects(modificarUsuario(actor, actor.id, desactivar, {
    fetchImpl: async () => { solicitudes++; return json({}) },
  }))
  assert.equal(solicitudes, 0)
})

test('el cambio de rol propio actualiza identidad, ruta y navegación aun al desmontar', async (t) => {
  t.after(limpiarSesionEnMemoria)
  await sesion()
  const control = new AbortController()
  const cambio = { tipo: 'rol', rol: 'Estandar' } as const
  const llamadas: string[] = []
  await modificarUsuario(actor, actor.id, cambio, { signal: control.signal, fetchImpl: async (_, init) => {
    llamadas.push(init?.method ?? '')
    if (init?.method === 'PUT') {
      control.abort()
      return json({ id: actor.id, rol: cambio.rol, mensaje: 'Actualizado' })
    }
    return json({ ...actor, rol: cambio.rol })
  } })
  assert.deepEqual(llamadas, ['PUT', 'GET'])
  const { status, usuario } = getSessionSnapshot()
  assert.equal(usuario?.rol, 'Estandar')
  assert.equal(resolverRutaAcceso('/admin/usuarios', status, usuario).vista, 'acceso_denegado')
  assert.equal(obtenerRutasNavegables(usuario).administrativas.length, 0)
})

test('un cambio propio tardío no consulta ni modifica la nueva sesión', async (t) => {
  t.after(limpiarSesionEnMemoria)
  await sesion()
  let resolver!: (respuesta: Response) => void
  const respuestaPendiente = new Promise<Response>((resolve) => { resolver = resolve })
  let llamadas = 0
  const cambio = modificarUsuario(actor, actor.id, { tipo: 'rol', rol: 'Estandar' }, {
    fetchImpl: async () => { llamadas++; return respuestaPendiente },
  })
  limpiarSesionEnMemoria()
  await sesion('otro-token')
  resolver(json({ id: actor.id, rol: 'Estandar', mensaje: 'Actualizado' }))
  await cambio
  assert.equal(llamadas, 1)
  assert.equal(getSessionSnapshot().usuario?.rol, 'Administrador')
})

test('400, 403 y 404 informan errores públicos y 401 invalida la sesión', async (t) => {
  t.after(limpiarSesionEnMemoria)
  await sesion()
  for (const status of [400, 403, 404, 401]) {
    await assert.rejects(modificarUsuario(destino, actor.id, { tipo: 'estado', activo: false }, {
      fetchImpl: async () => json({ mensaje: 'Detalle interno' }, status),
    }), (error: unknown) => !mensajeErrorUsuarios(error, 'Operación rechazada').includes('Detalle interno'))
    assert.equal(getSessionToken(), status === 401 ? null : 'token-admin')
  }
})

test('restablecimiento forzado devuelve el mensaje del servidor en éxito con encolado y seguridad aplicada sin encolado', async (t) => {
  t.after(limpiarSesionEnMemoria)
  await sesion()
  const cambio = { tipo: 'contrasena' } as const

  const msgConEncolado = 'Se encoló un correo con el código de restablecimiento.'
  const resConEncolado = await modificarUsuario(destino, actor.id, cambio, {
    fetchImpl: async () => json({ id: destino.id, mensaje: msgConEncolado }),
  })
  assert.deepEqual(resConEncolado, { id: destino.id, mensaje: msgConEncolado })
  const avisoConEncolado = avisoResultadoCambioUsuario(destino, cambio, resConEncolado)
  assert.equal(avisoConEncolado, `${destino.correo}: ${msgConEncolado}`)

  const msgSinEncolado =
    'El restablecimiento se aplicó, pero no se pudo encolar el correo. El usuario puede solicitar la recuperación de su contraseña.'
  const resSinEncolado = await modificarUsuario(destino, actor.id, cambio, {
    fetchImpl: async () => json({ id: destino.id, mensaje: msgSinEncolado }),
  })
  assert.deepEqual(resSinEncolado, { id: destino.id, mensaje: msgSinEncolado })
  const avisoSinEncolado = avisoResultadoCambioUsuario(destino, cambio, resSinEncolado)
  assert.equal(avisoSinEncolado, `${destino.correo}: ${msgSinEncolado}`)
  assert.doesNotMatch(avisoSinEncolado, /Se puso en cola/i)

  const msgLiteral = 'Aviso <b>literal</b> sin interpretar HTML'
  const resLiteral = await modificarUsuario(destino, actor.id, cambio, {
    fetchImpl: async () => json({ id: destino.id, mensaje: `  ${msgLiteral}  ` }),
  })
  assert.equal(resLiteral.mensaje, msgLiteral)
  assert.equal(
    avisoResultadoCambioUsuario(destino, cambio, resLiteral),
    `${destino.correo}: ${msgLiteral}`
  )

  await assert.rejects(
    modificarUsuario(destino, actor.id, cambio, {
      fetchImpl: async () => json({ id: destino.id, mensaje: '   ' }),
    })
  )
})
