import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { getSessionToken, setSessionToken } from '../../shared/api/httpClient.ts'
import {
  ENTIDADES_AUDITORIA,
  FILTROS_AUDITORIA_VACIOS,
  construirRutaAuditoria,
  consultarAuditoria,
  formatearValorAuditoriaTexto,
  mensajeErrorAuditoria,
  tieneErroresFiltrosAuditoria,
  validarFiltrosAuditoria,
  type FiltrosAuditoria,
  type RegistroAuditoria,
} from './auditoriaService.ts'
import { crearConsultaAuditoria, type EstadoAuditoria } from './consultaAuditoria.ts'

const config = { mode: 'cors-origin', baseUrl: 'https://reservax.test' } as const
const GUID_A = '11111111-2222-4333-8444-555555555555'
const GUID_B = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const GUID_C = '99999999-8888-4777-8666-555555555555'
const GUID_VACIO = '00000000-0000-0000-0000-000000000000'

const REGISTRO_BASE: RegistroAuditoria = {
  id: GUID_A,
  usuarioId: GUID_B,
  accion: 'CambiarRol',
  tipoEntidad: 'Usuario',
  entidadId: GUID_C,
  fechaUtc: '2026-12-01T02:40:03.7214834Z',
  valorAnterior: '{"Rol":"Estandar"}',
  valorNuevo: '{"Rol":"Administrador"}',
}

test('valida GUID con guiones distinto de cero, entidades permitidas y fechas opcionales u ordenadas', () => {
  assert.equal(tieneErroresFiltrosAuditoria(validarFiltrosAuditoria(FILTROS_AUDITORIA_VACIOS)), false)

  for (const entidad of ENTIDADES_AUDITORIA) {
    assert.equal(
      tieneErroresFiltrosAuditoria(
        validarFiltrosAuditoria({
          usuarioId: `  ${GUID_B}  `,
          entidad,
          desde: '2026-01-01',
          hasta: '2026-12-31',
        }),
      ),
      false,
    )
  }

  // Fechas independientes y mismo día
  assert.equal(
    tieneErroresFiltrosAuditoria(
      validarFiltrosAuditoria({ ...FILTROS_AUDITORIA_VACIOS, desde: '2026-11-30' }),
    ),
    false,
  )
  assert.equal(
    tieneErroresFiltrosAuditoria(
      validarFiltrosAuditoria({ ...FILTROS_AUDITORIA_VACIOS, hasta: '2026-11-30' }),
    ),
    false,
  )
  assert.equal(
    tieneErroresFiltrosAuditoria(
      validarFiltrosAuditoria({
        ...FILTROS_AUDITORIA_VACIOS,
        desde: '2026-11-30',
        hasta: '2026-11-30',
      }),
    ),
    false,
  )

  // GUIDs inválidos
  for (const invalido of [
    GUID_VACIO,
    '11111111222243338444555555555555',
    'no-es-guid',
    '11111111-2222-4333-8444-55555555555g',
  ]) {
    const errores = validarFiltrosAuditoria({
      ...FILTROS_AUDITORIA_VACIOS,
      usuarioId: invalido,
    })
    assert.ok(errores.usuarioId, `Debe rechazar GUID inválido: ${invalido}`)
  }

  // Entidad no permitida
  for (const invalida of ['Reserva', 'Correo', 'Auditoria']) {
    const errores = validarFiltrosAuditoria({
      ...FILTROS_AUDITORIA_VACIOS,
      entidad: invalida,
    })
    assert.ok(errores.entidad, `Debe rechazar entidad no permitida: ${invalida}`)
  }

  // Fechas inválidas y rango invertido
  for (const fecha of ['2026-02-30', '2026-2-01', '2026-11-30T00:00:00Z', ' 2026-11-30']) {
    assert.ok(
      validarFiltrosAuditoria({ ...FILTROS_AUDITORIA_VACIOS, desde: fecha }).desde,
    )
    assert.ok(
      validarFiltrosAuditoria({ ...FILTROS_AUDITORIA_VACIOS, hasta: fecha }).hasta,
    )
  }
  assert.ok(
    validarFiltrosAuditoria({
      ...FILTROS_AUDITORIA_VACIOS,
      desde: '2026-12-02',
      hasta: '2026-12-01',
    }).hasta,
  )
})

test('construye GET /api/auditoria omitiendo parámetros vacíos y respetando nombres exactos', async () => {
  assert.equal(construirRutaAuditoria(FILTROS_AUDITORIA_VACIOS), '/api/auditoria')
  assert.equal(
    construirRutaAuditoria({
      usuarioId: ` ${GUID_B} `,
      entidad: 'Documento',
      desde: '2026-11-01',
      hasta: '',
    }),
    `/api/auditoria?usuarioId=${GUID_B}&entidad=Documento&desde=2026-11-01`,
  )
  assert.equal(
    construirRutaAuditoria({
      usuarioId: '',
      entidad: '',
      desde: '',
      hasta: '2026-11-30',
    }),
    '/api/auditoria?hasta=2026-11-30',
  )

  setSessionToken('sesion-admin')
  try {
    const urls: string[] = []
    const registros = await consultarAuditoria(
      {
        usuarioId: GUID_B,
        entidad: 'SolicitudPermiso',
        desde: '2026-11-01',
        hasta: '2026-11-30',
      },
      {
        config,
        fetchImpl: async (url, options) => {
          urls.push(String(url))
          assert.equal(options?.method, 'GET')
          assert.equal(new Headers(options?.headers).get('Authorization'), 'Bearer sesion-admin')
          assert.equal(options?.body, undefined)
          return Response.json([
            {
              ...REGISTRO_BASE,
              fechaUtc: '2026-11-30T15:10:00.1234567',
            },
          ])
        },
      },
    )

    assert.deepEqual(urls, [
      `https://reservax.test/api/auditoria?usuarioId=${GUID_B}&entidad=SolicitudPermiso&desde=2026-11-01&hasta=2026-11-30`,
    ])
    assert.equal(registros.length, 1)
    assert.equal(registros[0].fechaUtc, '2026-11-30T15:10:00.1234567Z')
  } finally {
    setSessionToken(null)
  }
})

test('acepta respuestas vacías, valores vacíos o HTML como texto y rechaza formatos inválidos', async () => {
  assert.equal(formatearValorAuditoriaTexto(''), 'Sin valor registrado')
  assert.equal(formatearValorAuditoriaTexto('   '), '   ')
  assert.equal(formatearValorAuditoriaTexto('{"a":1}'), '{"a":1}')

  setSessionToken('sesion-admin')
  try {
    const fetchJson = (datos: unknown) => ({
      config,
      fetchImpl: async () => Response.json(datos),
    })

    assert.deepEqual(
      await consultarAuditoria(FILTROS_AUDITORIA_VACIOS, fetchJson([])),
      [],
    )

    const conHtmlYVacios = await consultarAuditoria(
      FILTROS_AUDITORIA_VACIOS,
      fetchJson([
        {
          ...REGISTRO_BASE,
          valorAnterior: '',
          valorNuevo: '{"nombre":"<b>Texto literal</b>"}',
        },
      ]),
    )
    assert.equal(conHtmlYVacios[0].valorAnterior, '')
    assert.equal(conHtmlYVacios[0].valorNuevo, '{"nombre":"<b>Texto literal</b>"}')

    for (const invalido of [
      null,
      {},
      [null],
      [{ ...REGISTRO_BASE, id: GUID_VACIO }],
      [{ ...REGISTRO_BASE, usuarioId: 'invalido' }],
      [{ ...REGISTRO_BASE, entidadId: GUID_VACIO }],
      [{ ...REGISTRO_BASE, accion: '' }],
      [{ ...REGISTRO_BASE, tipoEntidad: '  ' }],
      [{ ...REGISTRO_BASE, fechaUtc: 'no-fecha' }],
      [{ ...REGISTRO_BASE, valorAnterior: null }],
      [{ ...REGISTRO_BASE, valorNuevo: 123 }],
    ]) {
      await assert.rejects(
        consultarAuditoria(FILTROS_AUDITORIA_VACIOS, fetchJson(invalido)),
        /formato inesperado/,
      )
    }

    await assert.rejects(
      consultarAuditoria(
        { ...FILTROS_AUDITORIA_VACIOS, usuarioId: GUID_VACIO },
        {
          config,
          fetchImpl: async () => assert.fail('Un filtro inválido no debe enviar HTTP'),
        },
      ),
      /filtros de auditoría no son válidos/,
    )
  } finally {
    setSessionToken(null)
  }
})

test('maneja 400, 403 sin cerrar sesión, red, 5xx sanitizados y 401 acotado al token de origen', async () => {
  setSessionToken('token-actual')
  const ejecutar = (fetchImpl: typeof fetch) =>
    consultarAuditoria(FILTROS_AUDITORIA_VACIOS, { config, fetchImpl })

  try {
    for (const [status, patron] of [
      [400, /filtros/i],
      [403, /permiso/i],
      [500, /servidor/i],
      [503, /ocupado|disponible|servidor/i],
    ] as const) {
      await assert.rejects(
        ejecutar(async () =>
          Response.json({ mensaje: 'detalle interno sensible' }, { status }),
        ),
        (error) => {
          const texto = mensajeErrorAuditoria(error)
          assert.match(texto, patron)
          assert.doesNotMatch(texto, /detalle interno sensible/)
          return true
        },
      )
      assert.equal(getSessionToken(), 'token-actual')
    }

    await assert.rejects(
      ejecutar(async () => {
        throw new TypeError('offline')
      }),
      (error) => {
        assert.match(mensajeErrorAuditoria(error), /conexión|conectar|red/i)
        return true
      },
    )
    assert.equal(getSessionToken(), 'token-actual')

    // 401 cuando la sesión ya cambió a otro token NO debe borrar el token nuevo
    await assert.rejects(
      ejecutar(async () => {
        setSessionToken('token-nuevo')
        return Response.json({ mensaje: 'Sesión expirada' }, { status: 401 })
      }),
      (error) => {
        assert.match(mensajeErrorAuditoria(error), /sesión/i)
        return true
      },
    )
    assert.equal(getSessionToken(), 'token-nuevo')

    // 401 con el mismo token sí invalida esa sesión
    await assert.rejects(
      ejecutar(async () =>
        Response.json({ mensaje: 'Sesión expirada' }, { status: 401 }),
      ),
    )
    assert.equal(getSessionToken(), null)
  } finally {
    setSessionToken(null)
  }
})

test('evita duplicados, descarta respuestas reemplazadas y aísla logout o cambio de usuario', async () => {
  let sesion: { token: string | null; usuarioId: string | undefined } = {
    token: 'tok-1',
    usuarioId: 'admin-1',
  }
  const estados: EstadoAuditoria[] = []
  const pendientes: Array<{
    filtros: FiltrosAuditoria
    signal: AbortSignal | undefined
    resolver: (datos: RegistroAuditoria[]) => void
  }> = []

  const consulta = crearConsultaAuditoria(
    (estado) => estados.push(estado),
    (filtros, opciones) =>
      new Promise<RegistroAuditoria[]>((resolver) => {
        pendientes.push({ filtros, signal: opciones?.signal, resolver })
      }),
    () => sesion,
  )

  const filtrosTodos = FILTROS_AUDITORIA_VACIOS
  const filtrosUsuario: FiltrosAuditoria = {
    ...FILTROS_AUDITORIA_VACIOS,
    entidad: 'Usuario',
  }

  // Duplicado en vuelo con los mismos filtros debe ignorarse
  const p1 = consulta.consultar(filtrosTodos)
  const p1Dup = consulta.consultar(filtrosTodos)
  assert.equal(p1Dup, undefined)
  assert.equal(pendientes.length, 1)

  // Consulta con filtros distintos aborta la anterior
  const p2 = consulta.consultar(filtrosUsuario)
  assert.equal(pendientes.length, 2)
  assert.equal(pendientes[0].signal?.aborted, true)
  assert.equal(pendientes[1].signal?.aborted, false)

  // Respuesta tardía de p1 se descarta
  pendientes[0].resolver([REGISTRO_BASE])
  await p1
  assert.equal(estados.at(-1)?.estado, 'cargando')

  // Respuesta vigente de p2 se publica
  pendientes[1].resolver([REGISTRO_BASE])
  await p2
  const ultimo = estados.at(-1)
  assert.equal(ultimo?.estado, 'lista')
  if (ultimo?.estado === 'lista') {
    assert.equal(ultimo.filtros.entidad, 'Usuario')
    assert.equal(ultimo.registros.length, 1)
  }

  // Logout mientras hay consulta en vuelo descarta respuesta
  const p3 = consulta.consultar(filtrosTodos)
  sesion = { token: null, usuarioId: undefined }
  pendientes[2].resolver([REGISTRO_BASE])
  await p3
  assert.equal(estados.at(-1)?.estado, 'cargando')

  // Cambio de usuario mientras hay consulta en vuelo descarta respuesta
  sesion = { token: 'tok-2', usuarioId: 'admin-2' }
  const p4 = consulta.consultar(filtrosTodos)
  sesion = { token: 'tok-3', usuarioId: 'admin-3' }
  pendientes[3].resolver([REGISTRO_BASE])
  await p4
  assert.equal(estados.at(-1)?.estado, 'cargando')

  // limpiar() cancela y vuelve a inicial
  consulta.limpiar()
  assert.equal(estados.at(-1)?.estado, 'inicial')
})

test('conserva textualmente valorAnterior y valorNuevo sin JSON.parse ni pérdida de precisión ni HTML interpretado', () => {
  const enteroGrande = '{"folio":9007199254740993}'
  const decimalPreciso = '{"monto":1234567890.12345678901234567890}'
  const conEspaciosYSaltos = '  línea 1\n\tlínea 2  \n'
  const soloEspacios = '   \t '
  const htmlLiteral = '<img src=x onerror="alert(1)"><script>alert(2)</script>'

  assert.equal(formatearValorAuditoriaTexto(''), 'Sin valor registrado')
  assert.equal(formatearValorAuditoriaTexto(soloEspacios), soloEspacios)
  assert.equal(formatearValorAuditoriaTexto(enteroGrande), enteroGrande)
  assert.equal(formatearValorAuditoriaTexto(decimalPreciso), decimalPreciso)
  assert.equal(formatearValorAuditoriaTexto(conEspaciosYSaltos), conEspaciosYSaltos)
  assert.equal(formatearValorAuditoriaTexto(htmlLiteral), htmlLiteral)

  const markup = renderToStaticMarkup(
    createElement('pre', null, formatearValorAuditoriaTexto(htmlLiteral)),
  )
  assert.equal(
    markup,
    '<pre>&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&lt;script&gt;alert(2)&lt;/script&gt;</pre>',
  )
})
