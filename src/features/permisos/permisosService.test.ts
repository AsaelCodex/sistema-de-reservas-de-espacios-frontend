import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { setSessionToken } from '../../shared/api/httpClient.ts'
import type { ApiConfig } from '../../shared/config/env.ts'
import {
  establecerSesion,
  getSessionSnapshot,
  limpiarSesionEnMemoria,
} from '../auth/sessionStore.ts'
import {
  aprobarSolicitudPermiso,
  consultarSolicitudesPermisoPendientes,
  consultarSolicitudesPermisoPropias,
  crearSolicitudPermiso,
  ejecutarConsultaSolicitudesPermiso,
  ejecutarCrearSolicitudPermiso,
  ejecutarResolverSolicitudPermiso,
  rechazarSolicitudPermiso,
} from './permisosService.ts'
import {
  clasificarErrorCrearSolicitudPermiso,
  clasificarErrorResolverSolicitudPermiso,
  esSolicitudPropia,
  formatearNombrePermisoVisible,
  PERMISO_CREAR_RESERVA,
  validarListaSolicitudesPermiso,
  validarSolicitudPermisoItem,
} from './types/permisos.ts'

const testConfig: ApiConfig = {
  baseUrl: 'http://localhost:5000',
  mode: 'cors-origin',
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

async function autenticarUsuarioPrueba(usuario: {
  readonly id: string
  readonly nombre: string
  readonly correo: string
  readonly rol: 'Administrador' | 'Estandar'
  readonly token: string
}) {
  await establecerSesion(
    {
      token: usuario.token,
      vencimiento: '2026-12-31T23:59:59Z',
    },
    {
      config: testConfig,
      fetchImpl: async () => jsonResponse(200, usuario),
    }
  )
}

describe('permisosService y contratos de solicitudes de permisos (Bloque 05)', () => {
  beforeEach(() => {
    limpiarSesionEnMemoria()
    setSessionToken(null)
  })

  it('valida la proyección real { id, solicitanteId, permiso, estado, creadaEn } y rechaza datos inválidos', () => {
    const valida = validarSolicitudPermisoItem({
      id: '11111111-1111-1111-1111-111111111111',
      solicitanteId: '22222222-2222-2222-2222-222222222222',
      permiso: 'CrearReserva',
      estado: 'Pendiente',
      creadaEn: '2026-11-30T18:00:00Z',
    })

    assert.equal(valida.id, '11111111-1111-1111-1111-111111111111')
    assert.equal(valida.solicitanteId, '22222222-2222-2222-2222-222222222222')
    assert.equal(valida.permiso, 'CrearReserva')
    assert.equal(valida.estado, 'Pendiente')
    assert.equal(valida.creadaEn, '2026-11-30T18:00:00Z')

    const lista = validarListaSolicitudesPermiso([
      valida,
      {
        ...valida,
        id: '33333333-3333-3333-3333-333333333333',
        estado: 'Aplicada',
        // Verifica compatibilidad con DateTime UTC serializado por EF Core sin sufijo Z
        creadaEn: '2026-11-30T19:01:49.4981851',
      },
      {
        ...valida,
        id: '44444444-4444-4444-4444-444444444444',
        estado: 'Rechazada',
      },
    ])
    assert.equal(lista.length, 3)
    assert.equal(lista[1]?.creadaEn, '2026-11-30T19:01:49.4981851Z')

    // Rechaza Guid.Empty, permiso inventado, estado inventado o fecha sin zona
    assert.throws(() =>
      validarSolicitudPermisoItem({
        ...valida,
        id: '00000000-0000-0000-0000-000000000000',
      })
    )
    assert.throws(() =>
      validarSolicitudPermisoItem({
        ...valida,
        permiso: 'EliminarReserva',
      })
    )
    assert.throws(() =>
      validarSolicitudPermisoItem({
        ...valida,
        estado: 'Cancelada',
      })
    )
    assert.throws(() =>
      validarSolicitudPermisoItem({
        ...valida,
        creadaEn: '2026-11-30 18:00:00',
      })
    )
  })

  it('envía POST /api/solicitudes-permisos con { permiso: "CrearReserva" } y auth: true, y consulta /mias y /pendientes', async () => {
    await autenticarUsuarioPrueba({
      id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      nombre: 'Admin Uno',
      correo: 'admin1@itla.edu.do',
      rol: 'Administrador',
      token: 'token-admin-1',
    })

    const calls: Array<{
      url: string
      method: string | undefined
      authHeader: string | undefined
      body: string | undefined
    }> = []

    const fetchMock: typeof fetch = async (input, init) => {
      const url = String(input)
      const headers = (init?.headers ?? {}) as Record<string, string>
      const body = typeof init?.body === 'string' ? init.body : undefined
      calls.push({
        url,
        method: init?.method,
        authHeader: headers.Authorization,
        body,
      })

      if (url.endsWith('/api/solicitudes-permisos') && init?.method === 'POST') {
        return jsonResponse(201, {
          id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
          solicitanteId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
          permiso: 'CrearReserva',
          estado: 'Pendiente',
          creadaEn: '2026-11-30T18:10:00Z',
        })
      }

      if (url.endsWith('/api/solicitudes-permisos/mias')) {
        return jsonResponse(200, [
          {
            id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
            solicitanteId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
            permiso: 'CrearReserva',
            estado: 'Pendiente',
            creadaEn: '2026-11-30T18:10:00Z',
          },
        ])
      }

      if (url.endsWith('/api/solicitudes-permisos/pendientes')) {
        return jsonResponse(200, [
          {
            id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
            solicitanteId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
            permiso: 'CrearReserva',
            estado: 'Pendiente',
            creadaEn: '2026-11-30T18:10:00Z',
          },
        ])
      }

      return jsonResponse(404, { mensaje: 'Ruta no esperada' })
    }

    const creada = await crearSolicitudPermiso(
      { permiso: PERMISO_CREAR_RESERVA },
      { config: testConfig, fetchImpl: fetchMock }
    )
    assert.equal(creada.solicitud?.estado, 'Pendiente')
    assert.deepEqual(JSON.parse(calls[0]?.body ?? '{}'), {
      permiso: 'CrearReserva',
    })
    assert.equal(calls[0]?.authHeader, 'Bearer token-admin-1')

    const mias = await consultarSolicitudesPermisoPropias({
      config: testConfig,
      fetchImpl: fetchMock,
    })
    assert.equal(mias.length, 1)
    assert.equal(calls[1]?.authHeader, 'Bearer token-admin-1')

    const pendientes = await consultarSolicitudesPermisoPendientes({
      config: testConfig,
      fetchImpl: fetchMock,
    })
    assert.equal(pendientes.length, 1)
    assert.equal(calls[2]?.authHeader, 'Bearer token-admin-1')
  })

  it('envía PUT /aprobar y PUT /rechazar con { motivo } y detecta visualmente solicitudes propias (RF-GP-07)', async () => {
    const adminId = 'AAAAAAAA-AAAA-AAAA-AAAA-AAAAAAAAAAAA'
    await autenticarUsuarioPrueba({
      id: adminId,
      nombre: 'Admin Dos',
      correo: 'admin2@itla.edu.do',
      rol: 'Administrador',
      token: 'token-admin-2',
    })

    // Comparación insensible a mayúsculas/minúsculas de GUID para impedir autoaprobación en UI
    assert.equal(
      esSolicitudPropia(
        { solicitanteId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' },
        adminId
      ),
      true
    )
    assert.equal(
      esSolicitudPropia(
        { solicitanteId: 'cccccccc-cccc-cccc-cccc-cccccccccccc' },
        adminId
      ),
      false
    )

    const calls: Array<{ url: string; method?: string; body?: string }> = []
    const fetchMock: typeof fetch = async (input, init) => {
      const url = String(input)
      calls.push({
        url,
        method: init?.method,
        body: typeof init?.body === 'string' ? init.body : undefined,
      })

      if (url.endsWith('/aprobar')) {
        return jsonResponse(200, {
          id: '11111111-1111-1111-1111-111111111111',
          solicitanteId: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
          permiso: 'CrearReserva',
          estado: 'Aplicada',
          creadaEn: '2026-11-30T18:00:00Z',
        })
      }

      return jsonResponse(200, {
        id: '22222222-2222-2222-2222-222222222222',
        solicitanteId: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
        permiso: 'CrearReserva',
        estado: 'Rechazada',
        creadaEn: '2026-11-30T18:05:00Z',
      })
    }

    const aprobada = await aprobarSolicitudPermiso(
      '11111111-1111-1111-1111-111111111111',
      { config: testConfig, fetchImpl: fetchMock }
    )
    assert.equal(aprobada.solicitud?.estado, 'Aplicada')
    assert.equal(calls[0]?.method, 'PUT')
    assert.equal(calls[0]?.body, undefined)

    const rechazada = await rechazarSolicitudPermiso(
      '22222222-2222-2222-2222-222222222222',
      { motivo: '  Falta justificación académica.  ' },
      { config: testConfig, fetchImpl: fetchMock }
    )
    assert.equal(rechazada.solicitud?.estado, 'Rechazada')
    assert.equal(calls[1]?.method, 'PUT')
    assert.deepEqual(JSON.parse(calls[1]?.body ?? '{}'), {
      motivo: 'Falta justificación académica.',
    })
  })

  it('clasifica códigos 400, 401, 403, 404 y 409 en creación y resolución conservando o invalidando la sesión según corresponda', async () => {
    await autenticarUsuarioPrueba({
      id: 'dddddddd-dddd-dddd-dddd-dddddddddddd',
      nombre: 'Usuario Estandar',
      correo: 'estandar@itla.edu.do',
      rol: 'Estandar',
      token: 'token-estandar',
    })

    // 409 solicitud pendiente duplicada
    const duplicada = await ejecutarCrearSolicitudPermiso(
      { permiso: 'CrearReserva' },
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(409, {
            mensaje: 'Ya existe una solicitud pendiente para este permiso.',
          }),
      }
    )
    assert.equal(
      duplicada?.errorAccion?.categoria,
      'solicitud_pendiente_duplicada'
    )
    assert.equal(duplicada?.errorAccion?.requiereActualizarListado, true)

    // 400 o 409 permiso ya otorgado explícitamente
    const yaOtorgado400 = await ejecutarCrearSolicitudPermiso(
      { permiso: 'CrearReserva' },
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(400, {
            mensaje: 'El usuario ya tiene otorgado el permiso solicitado.',
          }),
      }
    )
    assert.equal(yaOtorgado400?.errorAccion?.categoria, 'permiso_ya_otorgado')

    const yaOtorgado409 = clasificarErrorCrearSolicitudPermiso(
      await crearSolicitudPermiso(
        { permiso: 'CrearReserva' },
        {
          config: testConfig,
          fetchImpl: async () =>
            jsonResponse(409, {
              mensaje: 'El permiso CrearReserva ya fue concedido.',
            }),
        }
      ).catch((err) => err)
    )
    assert.equal(yaOtorgado409.categoria, 'permiso_ya_otorgado')

    // 403 en resolución propia conserva la sesión activa
    const autoResolucion = await ejecutarResolverSolicitudPermiso(
      {
        tipo: 'aprobar',
        solicitudId: '11111111-1111-1111-1111-111111111111',
      },
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(403, {
            mensaje: 'No puede resolver su propia solicitud.',
          }),
      }
    )
    assert.equal(
      autoResolucion?.errorAccion?.categoria,
      'auto_resolucion_prohibida'
    )
    assert.equal(getSessionSnapshot().status, 'authenticated')

    // 404 solicitud inexistente marca requiereActualizarListado
    const noEncontrada = await ejecutarResolverSolicitudPermiso(
      {
        tipo: 'aprobar',
        solicitudId: '99999999-9999-9999-9999-999999999999',
      },
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(404, {
            mensaje: 'La solicitud de permiso no existe.',
          }),
      }
    )
    assert.equal(
      noEncontrada?.errorAccion?.categoria,
      'solicitud_no_encontrada'
    )
    assert.equal(noEncontrada?.errorAccion?.requiereActualizarListado, true)

    // 409 resolución concurrente marca requiereActualizarListado
    const conflictoConcurrente = clasificarErrorResolverSolicitudPermiso(
      await aprobarSolicitudPermiso(
        '11111111-1111-1111-1111-111111111111',
        {
          config: testConfig,
          fetchImpl: async () =>
            jsonResponse(409, {
              mensaje: 'La solicitud ya no está en estado Pendiente.',
            }),
        }
      ).catch((err) => err)
    )
    assert.equal(conflictoConcurrente.categoria, 'conflicto_estado')
    assert.equal(conflictoConcurrente.requiereActualizarListado, true)

    // 401 invalida centralizadamente la sesión activa
    await ejecutarConsultaSolicitudesPermiso(
      'mias',
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(401, {
            mensaje: 'Sesión inválida o expirada.',
          }),
      }
    )
    assert.equal(getSessionSnapshot().status, 'anonymous')
    assert.equal(getSessionSnapshot().motivoInvalidez, 'sesion_expirada')
  })

  it('ignora respuestas tardías de consultas o escrituras cuando cambia la operación activa o cuando cambia la sesión', async () => {
    await autenticarUsuarioPrueba({
      id: '11111111-2222-3333-4444-555555555555',
      nombre: 'Usuario Uno',
      correo: 'uno@itla.edu.do',
      rol: 'Estandar',
      token: 'token-sesion-1',
    })

    let resolverLenta!: (response: Response) => void
    const promesaConsultaLenta = ejecutarConsultaSolicitudesPermiso(
      'mias',
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: () =>
          new Promise<Response>((resolve) => {
            resolverLenta = resolve
          }),
      }
    )

    // El usuario cierra sesión e inicia sesión con otra cuenta mientras la consulta sigue en vuelo
    limpiarSesionEnMemoria()
    await autenticarUsuarioPrueba({
      id: '66666666-7777-8888-9999-000000000000',
      nombre: 'Usuario Dos',
      correo: 'dos@itla.edu.do',
      rol: 'Estandar',
      token: 'token-sesion-2',
    })

    resolverLenta(
      jsonResponse(200, [
        {
          id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
          solicitanteId: '11111111-2222-3333-4444-555555555555',
          permiso: 'CrearReserva',
          estado: 'Pendiente',
          creadaEn: '2026-11-30T18:00:00Z',
        },
      ])
    )

    const resultadoTardioPorCambioSesion = await promesaConsultaLenta
    assert.equal(resultadoTardioPorCambioSesion, null)
    assert.equal(
      getSessionSnapshot().usuario?.id,
      '66666666-7777-8888-9999-000000000000'
    )

    // Si una consulta anterior queda obsoleta frente a una más reciente en la misma sesión, también devuelve null
    let opActiva = 1
    let resolverAntigua!: (response: Response) => void
    const promesaAntigua = ejecutarConsultaSolicitudesPermiso(
      'mias',
      { sigueActivo: () => opActiva === 1 },
      {
        config: testConfig,
        fetchImpl: () =>
          new Promise<Response>((resolve) => {
            resolverAntigua = resolve
          }),
      }
    )

    opActiva = 2
    resolverAntigua(jsonResponse(200, []))
    const resultadoObsoleto = await promesaAntigua
    assert.equal(resultadoObsoleto, null)
  })

  it('presenta CrearReserva como "Crear reservas" solo en interfaz sin alterar el valor de contrato', () => {
    assert.equal(PERMISO_CREAR_RESERVA, 'CrearReserva')
    assert.equal(formatearNombrePermisoVisible(PERMISO_CREAR_RESERVA), 'Crear reservas')
  })
})
