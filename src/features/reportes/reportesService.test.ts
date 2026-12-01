import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getSessionToken, setSessionToken } from '../../shared/api/httpClient.ts'
import { crearConsultaReportes, type EstadoReporte } from './consultaReportes.ts'
import { consultarReporte, mensajeErrorReporte, validarRangoReporte, type Reporte } from './reportesService.ts'

const solicitudes = 'solicitudes-por-estado'
const reservas = 'reservas-por-espacio'
const marzo = { desde: '2028-02-29', hasta: '2028-03-31' }
const abril = { desde: '2028-04-01', hasta: '2028-04-30' }
const config = { mode: 'cors-origin', baseUrl: 'https://reservax.test' } as const
const core = { ...marzo, grupos: [{ estado: 'Aplicada', cantidad: 2 }, { estado: 'Aprobada', cantidad: 1 }], total: 3 }
const negocio = {
  ...marzo,
  grupos: ['SALÓN A', 'SALÓN B'].map((espacio) => ({
    espacio, cantidadReservas: 1, horasTotales: 0.01, duracionPromedioHoras: 0.01,
  })),
  totalReservas: 2,
  totalHoras: 0.01,
}

test('acepta días reales y extremos DateOnly, exige fechas exactas y ordenadas', () => {
  for (const fecha of ['0001-01-01', '0096-02-29', '2000-02-29', '9999-12-31']) {
    assert.deepEqual(validarRangoReporte({ desde: fecha, hasta: fecha }), { desde: undefined, hasta: undefined })
  }
  for (const fecha of ['', '0000-01-01', '1900-02-29', '2028-02-30', '2028-2-01', '2028-04-01T00:00:00Z', ' 2028-04-01']) {
    assert.ok(validarRangoReporte({ desde: fecha, hasta: fecha }).desde)
    assert.ok(validarRangoReporte({ desde: fecha, hasta: fecha }).hasta)
  }
  assert.ok(validarRangoReporte({ desde: abril.desde, hasta: marzo.hasta }).hasta)
})

test('usa GET protegido y solo las fechas exactas, conservando grupos y totales del servidor', async () => {
  setSessionToken('reportes')
  try {
    for (const [tipo, datos] of [[solicitudes, core], [reservas, negocio]] as const) {
      const resultado = await consultarReporte(tipo, marzo, {
        config,
        fetchImpl: async (url, options) => {
          assert.equal(url, `https://reservax.test/api/reportes/${tipo}?desde=2028-02-29&hasta=2028-03-31`)
          assert.equal(options?.method, 'GET')
          assert.equal(new Headers(options?.headers).get('Authorization'), 'Bearer reportes')
          assert.equal(options?.body, undefined)
          return Response.json(datos)
        },
      })
      assert.deepEqual(resultado, { ...datos, tipo })
    }
  } finally {
    setSessionToken(null)
  }
})

test('acepta ambos vacíos y rechaza rango discordante, DTO incompleto, unidades y grupos inválidos', async () => {
  setSessionToken('reportes')
  try {
    const fetchJson = (datos: unknown) => ({ config, fetchImpl: async () => Response.json(datos) })
    for (const [tipo, vacio] of [
      [solicitudes, { ...marzo, grupos: [], total: 0 }],
      [reservas, { ...marzo, grupos: [], totalReservas: 0, totalHoras: 0 }],
    ] as const) {
      assert.deepEqual(await consultarReporte(tipo, marzo, fetchJson(vacio)), { ...vacio, tipo })
    }

    for (const datos of [null, [], { ...core, ...abril }, { ...core, total: 4 },
      { ...core, grupos: [{ estado: 'Confirmada', cantidad: 3 }] },
      { ...core, grupos: [{ estado: 'Aplicada', cantidad: 1 }, { estado: 'Aplicada', cantidad: 2 }] }]) {
      await assert.rejects(consultarReporte(solicitudes, marzo, fetchJson(datos)), /formato inesperado/)
    }
    for (const datos of [{ ...negocio, totalReservas: 3 }, { ...negocio, totalHoras: '0.01' },
      { ...negocio, totalHoras: 0.001 },
      { ...negocio, grupos: [{ ...negocio.grupos[0], duracionPromedioHoras: -1 }] },
      { ...negocio, grupos: [{ espacio: 'SALÓN', cantidadReservas: 2, horasTotales: 1 }] }]) {
      await assert.rejects(consultarReporte(reservas, marzo, fetchJson(datos)), /formato inesperado/)
    }
    await assert.rejects(consultarReporte(solicitudes, { ...marzo, hasta: '' }, {
      config, fetchImpl: async () => assert.fail('Un rango inválido no envía HTTP'),
    }), /rango de fechas/)
  } finally {
    setSessionToken(null)
  }
})

test('maneja 400, 403, red y 500 sanitizado y acota el 401 al token de origen', async () => {
  setSessionToken('original')
  const consulta = (fetchImpl: typeof fetch) => consultarReporte(solicitudes, marzo, { config, fetchImpl })
  try {
    for (const [status, mensaje] of [[400, /rango/], [403, /permiso/], [500, /servidor/i]] as const) {
      await assert.rejects(consulta(async () => Response.json({ mensaje: 'traza privada' }, { status })), (error) => {
        assert.match(mensajeErrorReporte(error), mensaje)
        assert.doesNotMatch(mensajeErrorReporte(error), /traza privada/)
        return true
      })
      assert.equal(getSessionToken(), 'original')
    }
    await assert.rejects(consulta(async () => { throw new TypeError('offline') }), (error) => {
      assert.match(mensajeErrorReporte(error), /conexión|conectar|red/i)
      return true
    })
    await assert.rejects(consulta(async () => {
      setSessionToken('nueva')
      return new Response(null, { status: 401 })
    }))
    assert.equal(getSessionToken(), 'nueva')
    await assert.rejects(consulta(async () => new Response(null, { status: 401 })))
    assert.equal(getSessionToken(), null)
  } finally {
    setSessionToken(null)
  }
})

test('deduplica, reemplaza, conserva el rango aplicado y descarta tras cancelación o cambio de sesión', async () => {
  let identidad = { token: 'a', usuarioId: 'ana' }
  const estados: EstadoReporte[] = []
  const pendientes: { signal?: AbortSignal; resolver: (datos: Reporte) => void }[] = []
  const consulta = crearConsultaReportes(
    (estado) => estados.push(estado),
    (_tipo, _rango, opciones) => new Promise((resolver) => pendientes.push({ signal: opciones?.signal, resolver })),
    () => identidad,
  )
  const editado = { ...marzo }
  const anterior = consulta.consultar(solicitudes, editado)
  assert.equal(consulta.consultar(solicitudes, { ...marzo }), undefined)
  editado.hasta = abril.hasta
  assert.deepEqual(estados[0], { estado: 'cargando', rango: marzo })
  const reciente = consulta.consultar(solicitudes, abril)
  assert.equal(pendientes[0].signal?.aborted, true)
  const datosAbril = { ...abril, tipo: solicitudes, total: 0, grupos: [] } as const
  pendientes[1].resolver({ ...datosAbril, grupos: [] })
  await reciente
  pendientes[0].resolver({ ...core, tipo: solicitudes, grupos: [] })
  await anterior
  assert.deepEqual(estados.at(-1), { estado: 'lista', datos: datosAbril })

  const reemplazado = consulta.consultar(solicitudes, abril)
  consulta.cancelar()
  pendientes[2].resolver({ ...datosAbril, grupos: [] })
  await reemplazado
  assert.equal(estados.at(-1)?.estado, 'cargando')
  const nuevaSesion = consulta.consultar(solicitudes, abril)
  identidad = { token: 'b', usuarioId: 'bruno' }
  pendientes[3].resolver({ ...datosAbril, grupos: [] })
  await nuevaSesion
  assert.equal(estados.at(-1)?.estado, 'cargando')
})
