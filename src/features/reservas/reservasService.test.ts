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
  cancelarReserva,
  confirmarReserva,
  consultarEvaluacionClimaticaReserva,
  consultarReservasGestion,
  consultarReservasPropias,
  crearReserva,
  ejecutarCancelarReserva,
  ejecutarConsultaReservasGestion,
  ejecutarConsultaReservasPropias,
  ejecutarCrearReserva,
  ejecutarEvaluacionClimaticaReserva,
  ejecutarTransicionReservaAdmin,
  finalizarReserva,
  rechazarReserva,
} from './reservasService.ts'
import {
  clasificarErrorCancelarReserva,
  clasificarErrorCrearReserva,
  clasificarErrorEvaluacionClimatica,
  clasificarErrorTransicionReservaAdmin,
  esEstadoReservaTerminal,
  ESTADOS_RESERVA_CANCELABLES,
  ESTADOS_RESERVA_TERMINALES,
  formatearFechaCalendario,
  formatearHoraCalendario,
  LONGITUD_MAXIMA_ESPACIO_RESERVA,
  normalizarHoraTimeSpan,
  obtenerAccionesAdminReserva,
  obtenerEstadoDestinoAccionAdmin,
  parsearSegundosHoraReserva,
  parsearTicksHoraReserva,
  puedeCancelarReservaPropia,
  validarEvaluacionClimaticaReserva,
  validarFormularioCrearReserva,
  validarHoraEvaluadaClimatica,
  validarListaReservas,
  validarReservaItem,
} from './types/reservas.ts'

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

describe('reservasService y contratos de reservas propias (Bloque 06)', () => {
  beforeEach(() => {
    limpiarSesionEnMemoria()
    setSessionToken(null)
  })

  it('valida la proyección real { id, usuarioId, espacio, fecha, horaInicio, horaFin, estado, creadaEn }, los 5 estados y el tratamiento de fecha/hora como calendario', () => {
    const base = {
      id: '11111111-1111-1111-1111-111111111111',
      usuarioId: '22222222-2222-2222-2222-222222222222',
      espacio: 'LAB-REDES-A1',
      fecha: '2026-12-05T00:00:00',
      horaInicio: '09:00:00',
      horaFin: '11:30:00',
      estado: 'Solicitada',
      creadaEn: '2026-11-30T19:15:00.1234567',
    }

    const validada = validarReservaItem(base)
    assert.equal(validada.id, base.id)
    assert.equal(validada.usuarioId, base.usuarioId)
    assert.equal(validada.espacio, 'LAB-REDES-A1')
    assert.equal(validada.fecha, '2026-12-05')
    assert.equal(validada.horaInicio, '09:00:00')
    assert.equal(validada.horaFin, '11:30:00')
    assert.equal(validada.estado, 'Solicitada')
    assert.equal(validada.creadaEn, '2026-11-30T19:15:00.1234567Z')

    // Fechas y horas tratadas como valores de calendario sin desplazamientos UTC
    assert.equal(formatearFechaCalendario('2026-12-05'), '05/12/2026')
    assert.equal(formatearFechaCalendario('2026-01-01'), '01/01/2026')
    assert.equal(formatearHoraCalendario('09:00:00'), '09:00')
    assert.equal(formatearHoraCalendario('11:30:45'), '11:30:45')
    assert.equal(normalizarHoraTimeSpan('09:00'), '09:00:00')
    assert.equal(normalizarHoraTimeSpan('09:00:00'), '09:00:00')

    // Los 5 estados reales del negocio
    const estados = [
      'Solicitada',
      'Confirmada',
      'Rechazada',
      'Cancelada',
      'Finalizada',
    ] as const
    const lista = validarListaReservas(
      estados.map((estado, idx) => ({
        ...base,
        id: `11111111-1111-1111-1111-11111111111${idx}`,
        estado,
      }))
    )
    assert.equal(lista.length, 5)

    // Acciones visibles: solo Solicitada y Confirmada admiten cancelación; Rechazada, Cancelada y Finalizada son terminales
    assert.deepEqual(ESTADOS_RESERVA_CANCELABLES, ['Solicitada', 'Confirmada'])
    assert.deepEqual(ESTADOS_RESERVA_TERMINALES, [
      'Rechazada',
      'Cancelada',
      'Finalizada',
    ])

    assert.equal(puedeCancelarReservaPropia('Solicitada'), true)
    assert.equal(puedeCancelarReservaPropia('Confirmada'), true)
    assert.equal(puedeCancelarReservaPropia('Rechazada'), false)
    assert.equal(puedeCancelarReservaPropia('Cancelada'), false)
    assert.equal(puedeCancelarReservaPropia('Finalizada'), false)

    assert.equal(esEstadoReservaTerminal('Solicitada'), false)
    assert.equal(esEstadoReservaTerminal('Confirmada'), false)
    assert.equal(esEstadoReservaTerminal('Rechazada'), true)
    assert.equal(esEstadoReservaTerminal('Cancelada'), true)
    assert.equal(esEstadoReservaTerminal('Finalizada'), true)

    // Rechaza estados de la máquina de permisos (RF-NEG-09) o datos corruptos
    assert.throws(() =>
      validarReservaItem({
        ...base,
        estado: 'Pendiente',
      })
    )
    assert.throws(() =>
      validarReservaItem({
        ...base,
        estado: 'Aplicada',
      })
    )
    // El backend serializa DateTime como YYYY-MM-DDT00:00:00; otros formatos no son el contrato
    assert.throws(() => validarReservaItem({ ...base, fecha: '2026-12-05' }))
    assert.throws(() =>
      validarReservaItem({ ...base, fecha: '2026-12-05T04:00:00Z' })
    )
    assert.throws(() => validarReservaItem({ ...base, horaInicio: '09:00' }))
    assert.throws(() =>
      validarReservaItem({
        ...base,
        fecha: '2026-02-30T00:00:00',
      })
    )
    assert.throws(() =>
      validarReservaItem({
        ...base,
        horaInicio: '14:00:00',
        horaFin: '12:00:00',
      })
    )
  })

  it('valida el formulario conforme al contrato del backend (límite 200 caracteres, TimeSpan inicio < fin, sin prohibir fechas pasadas)', () => {
    // Fecha pasada permitida por el contrato de creación de reserva
    const pasadaValida = validarFormularioCrearReserva({
      espacio: '  Aula Magna 101  ',
      fecha: '2024-05-10',
      horaInicio: '08:00',
      horaFin: '10:30',
    })
    assert.equal(pasadaValida.valido, true)
    assert.deepEqual(pasadaValida.payload, {
      espacio: 'Aula Magna 101',
      fecha: '2024-05-10',
      horaInicio: '08:00:00',
      horaFin: '10:30:00',
    })

    // Espacio vacío o > 200 caracteres
    const espacioVacio = validarFormularioCrearReserva({
      espacio: '   ',
      fecha: '2026-12-05',
      horaInicio: '09:00',
      horaFin: '10:00',
    })
    assert.equal(espacioVacio.valido, false)
    assert.ok(espacioVacio.erroresCampos.espacio)

    const espacioExcedido = validarFormularioCrearReserva({
      espacio: 'A'.repeat(LONGITUD_MAXIMA_ESPACIO_RESERVA + 1),
      fecha: '2026-12-05',
      horaInicio: '09:00',
      horaFin: '10:00',
    })
    assert.equal(espacioExcedido.valido, false)
    assert.ok(espacioExcedido.erroresCampos.espacio?.includes('200'))

    // Horario inválido: inicio >= fin
    const horarioIgual = validarFormularioCrearReserva({
      espacio: 'Sala B',
      fecha: '2026-12-05',
      horaInicio: '10:00',
      horaFin: '10:00',
    })
    assert.equal(horarioIgual.valido, false)
    assert.ok(horarioIgual.erroresCampos.horaFin)

    const horarioInvertido = validarFormularioCrearReserva({
      espacio: 'Sala B',
      fecha: '2026-12-05',
      horaInicio: '15:00',
      horaFin: '14:00',
    })
    assert.equal(horarioInvertido.valido, false)
    assert.ok(horarioInvertido.erroresCampos.horaFin)
  })

  it('envía exactamente { espacio, fecha, horaInicio, horaFin } en POST /api/reservas sin campos de autoridad, consulta GET /api/reservas/mias y envía PUT /api/reservas/{id}/cancelar', async () => {
    await autenticarUsuarioPrueba({
      id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      nombre: 'Laura Estándar',
      correo: 'laura@itla.edu.do',
      rol: 'Estandar',
      token: 'token-laura',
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

      if (url.endsWith('/api/reservas') && init?.method === 'POST') {
        return jsonResponse(201, {
          id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
          usuarioId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
          espacio: 'LAB-101',
          fecha: '2026-12-10T00:00:00',
          horaInicio: '09:00:00',
          horaFin: '11:00:00',
          estado: 'Solicitada',
          creadaEn: '2026-11-30T19:20:00.1234567Z',
        })
      }

      if (url.endsWith('/api/reservas/mias') && init?.method === 'GET') {
        return jsonResponse(200, [
          {
            id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
            usuarioId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
            espacio: 'LAB-101',
            fecha: '2026-12-10T00:00:00',
            horaInicio: '09:00:00',
            horaFin: '11:00:00',
            estado: 'Solicitada',
            creadaEn: '2026-11-30T19:20:00.1234567',
          },
        ])
      }

      if (
        url.endsWith(
          '/api/reservas/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/cancelar'
        ) &&
        init?.method === 'PUT'
      ) {
        return jsonResponse(200, {
          id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
          usuarioId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
          espacio: 'LAB-101',
          fecha: '2026-12-10T00:00:00',
          horaInicio: '09:00:00',
          horaFin: '11:00:00',
          estado: 'Cancelada',
          creadaEn: '2026-11-30T19:20:00.1234567',
        })
      }

      return jsonResponse(404, { mensaje: 'Ruta no esperada' })
    }

    const creada = await crearReserva(
      {
        espacio: '  LAB-101  ',
        fecha: '2026-12-10',
        horaInicio: '09:00',
        horaFin: '11:00',
      },
      { config: testConfig, fetchImpl: fetchMock }
    )

    assert.equal(creada.reserva?.estado, 'Solicitada')
    const parsedPayload = JSON.parse(calls[0]?.body ?? '{}') as Record<
      string,
      unknown
    >
    assert.deepEqual(parsedPayload, {
      espacio: 'LAB-101',
      fecha: '2026-12-10',
      horaInicio: '09:00:00',
      horaFin: '11:00:00',
    })
    assert.equal('usuarioId' in parsedPayload, false)
    assert.equal('rol' in parsedPayload, false)
    assert.equal('estado' in parsedPayload, false)
    assert.equal('creadaEn' in parsedPayload, false)
    assert.equal(calls[0]?.authHeader, 'Bearer token-laura')

    const mias = await consultarReservasPropias({
      config: testConfig,
      fetchImpl: fetchMock,
    })
    assert.equal(mias.length, 1)
    assert.equal(mias[0]?.fecha, '2026-12-10')
    assert.equal(calls[1]?.authHeader, 'Bearer token-laura')

    const cancelada = await cancelarReserva(
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
      { config: testConfig, fetchImpl: fetchMock }
    )
    assert.equal(cancelada.reserva?.estado, 'Cancelada')
    assert.equal(calls[2]?.method, 'PUT')
    assert.equal(calls[2]?.body, undefined)
    assert.equal(calls[2]?.authHeader, 'Bearer token-laura')
  })

  it('distingue 400, 401, 403 (con enlace a /permisos al crear), 404, 409 y 503 sanitizado sin reintentar escrituras', async () => {
    await autenticarUsuarioPrueba({
      id: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
      nombre: 'Pedro Estándar',
      correo: 'pedro@itla.edu.do',
      rol: 'Estandar',
      token: 'token-pedro',
    })

    // 403 por falta de permiso CrearReserva conserva sesión y ofrece ir a /permisos
    const sinPermiso = await ejecutarCrearReserva(
      {
        espacio: 'LAB-201',
        fecha: '2026-12-12',
        horaInicio: '10:00:00',
        horaFin: '12:00:00',
      },
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(403, {
            mensaje: 'El usuario no tiene el permiso CrearReserva.',
          }),
      }
    )
    assert.equal(sinPermiso?.errorAccion?.categoria, 'permiso_requerido')
    assert.equal(sinPermiso?.errorAccion?.ofrecerSolicitarPermiso, true)
    assert.equal(getSessionSnapshot().status, 'authenticated')

    // 409 conflicto de horario al crear
    const conflictoHorario = await ejecutarCrearReserva(
      {
        espacio: 'LAB-201',
        fecha: '2026-12-12',
        horaInicio: '10:00:00',
        horaFin: '12:00:00',
      },
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(409, {
            mensaje: 'El espacio ya está reservado en ese horario.',
          }),
      }
    )
    assert.equal(conflictoHorario?.errorAccion?.categoria, 'conflicto_horario')
    assert.equal(conflictoHorario?.errorAccion?.ofrecerSolicitarPermiso, false)

    // 503 bloqueo por fecha no adquirido (mantiene sanitización centralizada de 5xx y no reintenta)
    let intentos503 = 0
    const indisponible503 = await ejecutarCrearReserva(
      {
        espacio: 'LAB-201',
        fecha: '2026-12-12',
        horaInicio: '10:00:00',
        horaFin: '12:00:00',
      },
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () => {
          intentos503 += 1
          return jsonResponse(503, {
            mensaje:
              'System.Data.SqlClient.SqlException: sp_getapplock internal trace /app/src/ReservaRepository.cs',
          })
        },
      }
    )
    assert.equal(intentos503, 1)
    assert.equal(
      indisponible503?.errorAccion?.categoria,
      'indisponibilidad_temporal'
    )
    assert.ok(
      !indisponible503?.errorAccion?.mensaje.includes('SqlException'),
      'El cliente HTTP debe mantener la sanitización centralizada de errores 5xx'
    )

    // 400 error de validación del servidor
    const validacion400 = clasificarErrorCrearReserva(
      await crearReserva(
        {
          espacio: 'LAB-201',
          fecha: '2026-12-12',
          horaInicio: '14:00:00',
          horaFin: '12:00:00',
        },
        {
          config: testConfig,
          fetchImpl: async () =>
            jsonResponse(400, {
              mensaje:
                'El horario debe cumplir 00:00 <= HoraInicio < HoraFin < 24:00.',
            }),
        }
      ).catch((err) => err)
    )
    assert.equal(validacion400.categoria, 'validacion')

    // 403 al intentar cancelar una reserva ajena conserva la sesión
    const cancelarAjena403 = await ejecutarCancelarReserva(
      '99999999-9999-9999-9999-999999999999',
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(403, {
            mensaje:
              'El actor no cumple la condición requerida para la transición de Solicitada a Cancelada.',
          }),
      }
    )
    assert.equal(cancelarAjena403?.errorAccion?.categoria, 'acceso_denegado')
    assert.equal(getSessionSnapshot().status, 'authenticated')

    // 409 conflicto al cancelar una reserva que ya cambió a un estado terminal exige recargar listado
    const conflictoCancelar409 = clasificarErrorCancelarReserva(
      await cancelarReserva('99999999-9999-9999-9999-999999999999', {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(409, {
            mensaje: 'La transición de Cancelada a Cancelada no está permitida.',
          }),
      }).catch((err) => err)
    )
    assert.equal(conflictoCancelar409.categoria, 'conflicto_estado')
    assert.equal(conflictoCancelar409.requiereActualizarListado, true)

    // 404 al cancelar una reserva inexistente exige recargar listado
    const noEncontrada404 = await ejecutarCancelarReserva(
      '88888888-8888-8888-8888-888888888888',
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(404, {
            mensaje: 'La reserva indicada no existe.',
          }),
      }
    )
    assert.equal(
      noEncontrada404?.errorAccion?.categoria,
      'reserva_no_encontrada'
    )
    assert.equal(noEncontrada404?.errorAccion?.requiereActualizarListado, true)

    // Fallo de red en escritura no reintenta automáticamente
    let intentosRed = 0
    const falloRed = await ejecutarCrearReserva(
      {
        espacio: 'LAB-201',
        fecha: '2026-12-12',
        horaInicio: '10:00:00',
        horaFin: '12:00:00',
      },
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () => {
          intentosRed += 1
          throw new TypeError('Failed to fetch')
        },
      }
    )
    assert.equal(intentosRed, 1)
    assert.equal(falloRed?.errorAccion?.categoria, 'conexion')

    // 401 invalida centralizadamente la sesión activa
    await ejecutarConsultaReservasPropias(
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(401, {
            mensaje: 'Se requiere una sesión válida.',
          }),
      }
    )
    assert.equal(getSessionSnapshot().status, 'anonymous')
    assert.equal(getSessionSnapshot().motivoInvalidez, 'sesion_expirada')
  })

  it('descarta respuestas tardías de consultas o escrituras cuando otra operación las reemplaza o cuando cambia/cierra la sesión', async () => {
    await autenticarUsuarioPrueba({
      id: '11111111-2222-3333-4444-555555555555',
      nombre: 'Usuario Uno',
      correo: 'uno@itla.edu.do',
      rol: 'Estandar',
      token: 'token-sesion-1',
    })

    let resolverConsultaLenta!: (response: Response) => void
    const promesaConsultaLenta = ejecutarConsultaReservasPropias(
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: () =>
          new Promise<Response>((resolve) => {
            resolverConsultaLenta = resolve
          }),
      }
    )

    let resolverCreacionLenta!: (response: Response) => void
    const promesaCreacionLenta = ejecutarCrearReserva(
      {
        espacio: 'SALA-A',
        fecha: '2026-12-15',
        horaInicio: '08:00:00',
        horaFin: '09:00:00',
      },
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: () =>
          new Promise<Response>((resolve) => {
            resolverCreacionLenta = resolve
          }),
      }
    )

    // El usuario cierra sesión e inicia sesión con otra cuenta mientras ambas peticiones siguen en vuelo
    limpiarSesionEnMemoria()
    await autenticarUsuarioPrueba({
      id: '66666666-7777-8888-9999-aaaaaaaaaaaa',
      nombre: 'Usuario Dos',
      correo: 'dos@itla.edu.do',
      rol: 'Estandar',
      token: 'token-sesion-2',
    })

    resolverConsultaLenta(
      jsonResponse(200, [
        {
          id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
          usuarioId: '11111111-2222-3333-4444-555555555555',
          espacio: 'SALA-A',
          fecha: '2026-12-15T00:00:00',
          horaInicio: '08:00:00',
          horaFin: '09:00:00',
          estado: 'Solicitada',
          creadaEn: '2026-11-30T19:00:00',
        },
      ])
    )
    resolverCreacionLenta(
      jsonResponse(201, {
        id: 'aaaaaaaa-bbbb-cccc-dddd-ffffffffffff',
        usuarioId: '11111111-2222-3333-4444-555555555555',
        espacio: 'SALA-A',
        fecha: '2026-12-15T00:00:00',
        horaInicio: '08:00:00',
        horaFin: '09:00:00',
        estado: 'Solicitada',
        creadaEn: '2026-11-30T19:00:00Z',
      })
    )

    assert.equal(await promesaConsultaLenta, null)
    assert.equal(await promesaCreacionLenta, null)
    assert.equal(
      getSessionSnapshot().usuario?.id,
      '66666666-7777-8888-9999-aaaaaaaaaaaa'
    )

    // En la misma sesión, una consulta antigua que termina después de una nueva se descarta
    let opActiva = 1
    let resolverAntigua!: (response: Response) => void
    const promesaAntigua = ejecutarConsultaReservasPropias(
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
    assert.equal(await promesaAntigua, null)
  })

  it('regresión 1: valida listado con una reserva de segundos enteros y otra con fracciones de TimeSpan', async () => {
    await autenticarUsuarioPrueba({
      id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      nombre: 'Laura Estándar',
      correo: 'laura@itla.edu.do',
      rol: 'Estandar',
      token: 'token-laura-frac',
    })

    const mias = await consultarReservasPropias({
      config: testConfig,
      fetchImpl: async () =>
        jsonResponse(200, [
          {
            id: '11111111-1111-1111-1111-111111111111',
            usuarioId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
            espacio: 'LAB-ENTEROS',
            fecha: '2026-12-20T00:00:00',
            horaInicio: '08:00:00',
            horaFin: '10:00:00',
            estado: 'Solicitada',
            creadaEn: '2026-11-30T21:00:00',
          },
          {
            id: '22222222-2222-2222-2222-222222222222',
            usuarioId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
            espacio: 'LAB-FRACCIONES',
            fecha: '2026-12-20T00:00:00',
            horaInicio: '10:15:30.125',
            horaFin: '12:45:59.9876543',
            estado: 'Confirmada',
            creadaEn: '2026-11-30T21:05:00Z',
          },
        ]),
    })

    assert.equal(mias.length, 2)
    assert.equal(mias[0]?.horaInicio, '08:00:00')
    assert.equal(mias[0]?.horaFin, '10:00:00')
    assert.equal(formatearHoraCalendario(mias[0]!.horaInicio), '08:00')
    assert.equal(mias[1]?.horaInicio, '10:15:30.125')
    assert.equal(mias[1]?.horaFin, '12:45:59.9876543')
    assert.equal(
      formatearHoraCalendario(mias[1]!.horaFin),
      '12:45:59.9876543'
    )
  })

  it('regresión 2: normaliza y envía horarios con fracción sin pérdida de precisión ni truncamiento', async () => {
    assert.equal(normalizarHoraTimeSpan('09:30'), '09:30:00')
    assert.equal(normalizarHoraTimeSpan('09:30:15'), '09:30:15')
    assert.equal(normalizarHoraTimeSpan('09:30:15.5'), '09:30:15.5')
    assert.equal(
      normalizarHoraTimeSpan('09:30:15.1234567'),
      '09:30:15.1234567'
    )
    assert.equal(
      normalizarHoraTimeSpan('09:30:00.0000001'),
      '09:30:00.0000001'
    )
    assert.equal(
      parsearTicksHoraReserva('00:00:01.0000001'),
      10_000_001
    )
    assert.equal(
      parsearSegundosHoraReserva('00:00:01.5'),
      1.5
    )

    const validacion = validarFormularioCrearReserva({
      espacio: 'Laboratorio Precisión',
      fecha: '2026-12-21',
      horaInicio: '09:30:15.1234567',
      horaFin: '11:00:00.7654321',
    })
    assert.equal(validacion.valido, true)
    assert.deepEqual(validacion.payload, {
      espacio: 'Laboratorio Precisión',
      fecha: '2026-12-21',
      horaInicio: '09:30:15.1234567',
      horaFin: '11:00:00.7654321',
    })

    await autenticarUsuarioPrueba({
      id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      nombre: 'Laura Estándar',
      correo: 'laura@itla.edu.do',
      rol: 'Estandar',
      token: 'token-laura-prec',
    })

    let bodyEnviado = ''
    const creada = await crearReserva(validacion.payload!, {
      config: testConfig,
      fetchImpl: async (_input, init) => {
        bodyEnviado = String(init?.body ?? '')
        return jsonResponse(201, {
          id: '33333333-3333-3333-3333-333333333333',
          usuarioId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
          espacio: 'LABORATORIO PRECISIÓN',
          fecha: '2026-12-21T00:00:00',
          horaInicio: '09:30:15.1234567',
          horaFin: '11:00:00.7654321',
          estado: 'Solicitada',
          creadaEn: '2026-11-30T21:10:00Z',
        })
      },
    })

    assert.deepEqual(JSON.parse(bodyEnviado), {
      espacio: 'Laboratorio Precisión',
      fecha: '2026-12-21',
      horaInicio: '09:30:15.1234567',
      horaFin: '11:00:00.7654321',
    })
    assert.equal(creada.reserva.horaInicio, '09:30:15.1234567')
    assert.equal(creada.reserva.horaFin, '11:00:00.7654321')
  })

  it('regresión 3: acepta inicio y fin dentro del mismo segundo cuando la fracción de fin es mayor', () => {
    const formMismoSegundo = validarFormularioCrearReserva({
      espacio: 'Aula Micro',
      fecha: '2026-12-22',
      horaInicio: '09:00:00.1234567',
      horaFin: '09:00:00.1234568',
    })
    assert.equal(formMismoSegundo.valido, true)
    assert.equal(formMismoSegundo.payload?.horaInicio, '09:00:00.1234567')
    assert.equal(formMismoSegundo.payload?.horaFin, '09:00:00.1234568')

    const itemMismoSegundo = validarReservaItem({
      id: '44444444-4444-4444-4444-444444444444',
      usuarioId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      espacio: 'AULA MICRO',
      fecha: '2026-12-22T00:00:00',
      horaInicio: '09:00:00.0000001',
      horaFin: '09:00:00.0000002',
      estado: 'Solicitada',
      creadaEn: '2026-11-30T21:15:00Z',
    })
    assert.equal(itemMismoSegundo.horaInicio, '09:00:00.0000001')
    assert.equal(itemMismoSegundo.horaFin, '09:00:00.0000002')
  })

  it('regresión 4: rechaza horarios iguales o invertidos (incluyendo fracciones en el mismo segundo) y formatos inválidos', () => {
    // Mismo segundo y misma fracción (equivalentes en ticks: .5 == .5000000)
    const igualFraccion = validarFormularioCrearReserva({
      espacio: 'Sala X',
      fecha: '2026-12-22',
      horaInicio: '09:00:00.5',
      horaFin: '09:00:00.5000000',
    })
    assert.equal(igualFraccion.valido, false)
    assert.ok(igualFraccion.erroresCampos.horaFin)

    // Mismo segundo pero fracción de inicio mayor que fracción de fin
    const invertidoFraccion = validarFormularioCrearReserva({
      espacio: 'Sala X',
      fecha: '2026-12-22',
      horaInicio: '09:00:00.5000001',
      horaFin: '09:00:00.5000000',
    })
    assert.equal(invertidoFraccion.valido, false)
    assert.ok(invertidoFraccion.erroresCampos.horaFin)

    const baseItem = {
      id: '55555555-5555-5555-5555-555555555555',
      usuarioId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      espacio: 'SALA X',
      fecha: '2026-12-22T00:00:00',
      estado: 'Solicitada',
      creadaEn: '2026-11-30T21:20:00Z',
    }

    assert.throws(() =>
      validarReservaItem({
        ...baseItem,
        horaInicio: '09:00:00.2500000',
        horaFin: '09:00:00.25',
      })
    )
    assert.throws(() =>
      validarReservaItem({
        ...baseItem,
        horaInicio: '09:00:00.3',
        horaFin: '09:00:00.2999999',
      })
    )

    // Formatos inválidos: más de 7 dígitos de fracción, fracción sobre HH:mm sin segundos, >= 24:00:00, minutos/segundos >= 60
    for (const invalida of [
      '09:00:00.12345678',
      '09:00.5',
      '24:00:00',
      '23:60:00',
      '12:00:60',
      '-01:00:00',
      '9:00:00',
      '09:00:00.',
    ]) {
      assert.equal(
        normalizarHoraTimeSpan(invalida),
        null,
        `Se esperaba null para "${invalida}"`
      )
      assert.throws(() =>
        validarReservaItem({
          ...baseItem,
          horaInicio: invalida,
          horaFin: '23:59:59',
        })
      )
    }
  })

  it('define la matriz de acciones administrativas por estado (Solicitada, Confirmada y terminales) y estados destino', () => {
    assert.deepEqual(obtenerAccionesAdminReserva('Solicitada'), [
      'confirmar',
      'rechazar',
      'cancelar',
    ])
    assert.deepEqual(obtenerAccionesAdminReserva('Confirmada'), [
      'finalizar',
      'cancelar',
    ])
    assert.deepEqual(obtenerAccionesAdminReserva('Rechazada'), [])
    assert.deepEqual(obtenerAccionesAdminReserva('Cancelada'), [])
    assert.deepEqual(obtenerAccionesAdminReserva('Finalizada'), [])

    assert.equal(obtenerEstadoDestinoAccionAdmin('confirmar'), 'Confirmada')
    assert.equal(obtenerEstadoDestinoAccionAdmin('rechazar'), 'Rechazada')
    assert.equal(obtenerEstadoDestinoAccionAdmin('cancelar'), 'Cancelada')
    assert.equal(obtenerEstadoDestinoAccionAdmin('finalizar'), 'Finalizada')
  })

  it('consulta GET /api/reservas para gestión y ejecuta PUT /confirmar, /rechazar, /cancelar y /finalizar sin cuerpo JSON', async () => {
    await autenticarUsuarioPrueba({
      id: '99999999-aaaa-bbbb-cccc-dddddddddddd',
      nombre: 'Carlos Administrador',
      correo: 'admin@itla.edu.do',
      rol: 'Administrador',
      token: 'token-admin-reservas',
    })

    const calls: Array<{
      url: string
      method: string | undefined
      authHeader: string | undefined
      body: string | undefined
    }> = []

    const reservaBase = {
      id: '77777777-7777-7777-7777-777777777777',
      usuarioId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      espacio: 'AUDITORIO-A',
      fecha: '2026-12-25T00:00:00',
      horaInicio: '14:00:00.1234567',
      horaFin: '16:30:00.7654321',
      creadaEn: '2026-11-30T22:00:00',
    }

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

      if (url.endsWith('/api/reservas') && init?.method === 'GET') {
        return jsonResponse(200, [
          {
            ...reservaBase,
            estado: 'Solicitada',
          },
        ])
      }

      if (url.endsWith(`/api/reservas/${reservaBase.id}/confirmar`) && init?.method === 'PUT') {
        return jsonResponse(200, {
          ...reservaBase,
          estado: 'Confirmada',
        })
      }

      if (url.endsWith(`/api/reservas/${reservaBase.id}/rechazar`) && init?.method === 'PUT') {
        return jsonResponse(200, {
          ...reservaBase,
          estado: 'Rechazada',
        })
      }

      if (url.endsWith(`/api/reservas/${reservaBase.id}/cancelar`) && init?.method === 'PUT') {
        return jsonResponse(200, {
          ...reservaBase,
          estado: 'Cancelada',
        })
      }

      if (url.endsWith(`/api/reservas/${reservaBase.id}/finalizar`) && init?.method === 'PUT') {
        return jsonResponse(200, {
          ...reservaBase,
          estado: 'Finalizada',
        })
      }

      return jsonResponse(404, { mensaje: 'No encontrado' })
    }

    const listado = await consultarReservasGestion({
      config: testConfig,
      fetchImpl: fetchMock,
    })
    assert.equal(listado.length, 1)
    assert.equal(listado[0]?.espacio, 'AUDITORIO-A')
    assert.equal(listado[0]?.fecha, '2026-12-25')
    assert.equal(listado[0]?.horaInicio, '14:00:00.1234567')
    assert.equal(listado[0]?.horaFin, '16:30:00.7654321')
    assert.equal(calls[0]?.authHeader, 'Bearer token-admin-reservas')

    const confirmada = await confirmarReserva(reservaBase.id, {
      config: testConfig,
      fetchImpl: fetchMock,
    })
    assert.equal(confirmada.reserva.estado, 'Confirmada')
    assert.equal(calls[1]?.method, 'PUT')
    assert.equal(calls[1]?.body, undefined)

    const rechazada = await rechazarReserva(reservaBase.id, {
      config: testConfig,
      fetchImpl: fetchMock,
    })
    assert.equal(rechazada.reserva.estado, 'Rechazada')
    assert.equal(calls[2]?.method, 'PUT')
    assert.equal(calls[2]?.body, undefined)

    const cancelada = await cancelarReserva(reservaBase.id, {
      config: testConfig,
      fetchImpl: fetchMock,
    })
    assert.equal(cancelada.reserva.estado, 'Cancelada')
    assert.equal(calls[3]?.method, 'PUT')
    assert.equal(calls[3]?.body, undefined)

    const finalizada = await finalizarReserva(reservaBase.id, {
      config: testConfig,
      fetchImpl: fetchMock,
    })
    assert.equal(finalizada.reserva.estado, 'Finalizada')
    assert.equal(calls[4]?.method, 'PUT')
    assert.equal(calls[4]?.body, undefined)
  })

  it('maneja errores 400, 401, 403, 404, 409, red y 503 en gestión administrativa sin reintentar escrituras', async () => {
    await autenticarUsuarioPrueba({
      id: '99999999-aaaa-bbbb-cccc-dddddddddddd',
      nombre: 'Carlos Administrador',
      correo: 'admin@itla.edu.do',
      rol: 'Administrador',
      token: 'token-admin-err',
    })

    // 403 en consulta administrativa conserva la sesión activa
    const consulta403 = await ejecutarConsultaReservasGestion(
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(403, {
            mensaje: 'Se requiere el rol Administrador.',
          }),
      }
    )
    assert.equal(consulta403?.errorConsulta?.categoria, 'acceso_denegado')
    assert.equal(getSessionSnapshot().status, 'authenticated')

    // 409 transición prohibida o estado ya cambiado marca requiereActualizarListado = true y no reintenta
    let intentos409 = 0
    const transicion409 = await ejecutarTransicionReservaAdmin(
      '77777777-7777-7777-7777-777777777777',
      'confirmar',
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () => {
          intentos409 += 1
          return jsonResponse(409, {
            mensaje: 'La transición de Rechazada a Confirmada no está permitida.',
          })
        },
      }
    )
    assert.equal(intentos409, 1)
    assert.equal(transicion409?.errorAccion?.categoria, 'conflicto_estado')
    assert.equal(transicion409?.errorAccion?.requiereActualizarListado, true)

    // 404 reserva inexistente marca requiereActualizarListado = true
    const transicion404 = await ejecutarTransicionReservaAdmin(
      '77777777-7777-7777-7777-777777777777',
      'finalizar',
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(404, {
            mensaje: 'La reserva indicada no existe.',
          }),
      }
    )
    assert.equal(transicion404?.errorAccion?.categoria, 'reserva_no_encontrada')
    assert.equal(transicion404?.errorAccion?.requiereActualizarListado, true)

    // 403 en transición conserva la sesión activa
    const transicion403 = await ejecutarTransicionReservaAdmin(
      '77777777-7777-7777-7777-777777777777',
      'rechazar',
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(403, {
            mensaje:
              'El actor no cumple la condición requerida para la transición de Solicitada a Rechazada.',
          }),
      }
    )
    assert.equal(transicion403?.errorAccion?.categoria, 'acceso_denegado')
    assert.equal(getSessionSnapshot().status, 'authenticated')

    // 503 sanitizado sin exponer trazas ni reintentar
    let intentos503 = 0
    const transicion503 = await ejecutarTransicionReservaAdmin(
      '77777777-7777-7777-7777-777777777777',
      'confirmar',
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () => {
          intentos503 += 1
          return jsonResponse(503, {
            mensaje: 'SqlException internal detail /app/ReservaRepository.cs',
          })
        },
      }
    )
    assert.equal(intentos503, 1)
    assert.equal(
      transicion503?.errorAccion?.categoria,
      'indisponibilidad_temporal'
    )
    assert.ok(!transicion503?.errorAccion?.mensaje.includes('SqlException'))

    // 400 y fallo de red sin reintento
    const err400 = clasificarErrorTransicionReservaAdmin(
      await confirmarReserva('id-invalido', {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(400, { mensaje: 'Identificador inválido.' }),
      }).catch((e) => e),
      'confirmar'
    )
    assert.equal(err400.categoria, 'validacion')

    let intentosRed = 0
    const transicionRed = await ejecutarTransicionReservaAdmin(
      '77777777-7777-7777-7777-777777777777',
      'finalizar',
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () => {
          intentosRed += 1
          throw new TypeError('Failed to fetch')
        },
      }
    )
    assert.equal(intentosRed, 1)
    assert.equal(transicionRed?.errorAccion?.categoria, 'conexion')

    // 401 invalida la sesión activa
    await ejecutarTransicionReservaAdmin(
      '77777777-7777-7777-7777-777777777777',
      'confirmar',
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(401, { mensaje: 'Sesión inválida o expirada.' }),
      }
    )
    assert.equal(getSessionSnapshot().status, 'anonymous')
  })

  it('descarta respuestas obsoletas de consulta y transición administrativa tras logout, cambio de usuario o operación más reciente', async () => {
    await autenticarUsuarioPrueba({
      id: '99999999-aaaa-bbbb-cccc-111111111111',
      nombre: 'Admin Uno',
      correo: 'admin1@itla.edu.do',
      rol: 'Administrador',
      token: 'token-admin-1',
    })

    let resolverConsultaAdminLenta!: (response: Response) => void
    const promesaConsultaAdminLenta = ejecutarConsultaReservasGestion(
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: () =>
          new Promise<Response>((resolve) => {
            resolverConsultaAdminLenta = resolve
          }),
      }
    )

    let resolverTransicionLenta!: (response: Response) => void
    const promesaTransicionLenta = ejecutarTransicionReservaAdmin(
      '77777777-7777-7777-7777-777777777777',
      'confirmar',
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: () =>
          new Promise<Response>((resolve) => {
            resolverTransicionLenta = resolve
          }),
      }
    )

    // Cambia a otro usuario mientras las peticiones administrativas siguen en vuelo
    limpiarSesionEnMemoria()
    await autenticarUsuarioPrueba({
      id: '99999999-aaaa-bbbb-cccc-222222222222',
      nombre: 'Usuario Estándar Dos',
      correo: 'estandar2@itla.edu.do',
      rol: 'Estandar',
      token: 'token-estandar-2',
    })

    const reservaRespuesta = {
      id: '77777777-7777-7777-7777-777777777777',
      usuarioId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      espacio: 'AUDITORIO-A',
      fecha: '2026-12-25T00:00:00',
      horaInicio: '14:00:00',
      horaFin: '16:00:00',
      estado: 'Confirmada',
      creadaEn: '2026-11-30T22:00:00Z',
    }

    resolverConsultaAdminLenta(jsonResponse(200, [reservaRespuesta]))
    resolverTransicionLenta(jsonResponse(200, reservaRespuesta))

    assert.equal(await promesaConsultaAdminLenta, null)
    assert.equal(await promesaTransicionLenta, null)

    // En la misma sesión, si sigueActivo() pasa a false por desmontaje o consulta más reciente, se descarta
    let opActiva = 10
    let resolverAntigua!: (response: Response) => void
    const promesaAntigua = ejecutarConsultaReservasGestion(
      { sigueActivo: () => opActiva === 10 },
      {
        config: testConfig,
        fetchImpl: () =>
          new Promise<Response>((resolve) => {
            resolverAntigua = resolve
          }),
      }
    )
    opActiva = 11
    resolverAntigua(jsonResponse(200, [reservaRespuesta]))
    assert.equal(await promesaAntigua, null)
  })

  it('valida el contrato de GET /api/reservas/{id}/evaluacion-climatica con y sin advertencia de lluvia, conservando precisión TimeSpan y calendario (Bloque 08)', async () => {
    await autenticarUsuarioPrueba({
      id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      nombre: 'Laura Estándar',
      correo: 'laura@itla.edu.do',
      rol: 'Estandar',
      token: 'token-laura-clima',
    })

    const reservaId = '11111111-2222-3333-4444-555555555555'
    const respuestaAdvertencia = {
      reservaId,
      fecha: '2026-12-01',
      horaInicio: '10:15:00.1234567',
      horaFin: '12:45:00.7654321',
      zonaHoraria: 'America/Santo_Domingo',
      ubicacion: {
        nombre: 'ITLA, La Caleta, Santo Domingo Este',
        latitud: 18.4512,
        longitud: -69.6626,
      },
      probabilidadMaximaLluvia: 61,
      umbralProbabilidadLluvia: 60,
      advertenciaLluvia: true,
      horasEvaluadas: [
        { hora: '10:00:00', probabilidadLluvia: 35 },
        { hora: '11:00:00', probabilidadLluvia: 61 },
        { hora: '12:00:00', probabilidadLluvia: 40 },
      ],
      orientacion: 'Orientación para actividades al aire libre.',
      mensaje:
        'Se alcanza el umbral configurado de advertencia de lluvia: conviene considerar un espacio cubierto. Es una orientación para actividades al aire libre y no sustituye un aviso meteorológico oficial.',
    }

    let urlSolicitada = ''
    let authHeader = ''
    const conAdvertencia = await consultarEvaluacionClimaticaReserva(
      reservaId,
      {
        config: testConfig,
        fetchImpl: async (input, init) => {
          urlSolicitada = String(input)
          const headers = (init?.headers ?? {}) as Record<string, string>
          authHeader = headers.Authorization ?? ''
          return jsonResponse(200, respuestaAdvertencia)
        },
      }
    )

    assert.equal(
      urlSolicitada,
      `http://localhost:5000/api/reservas/${reservaId}/evaluacion-climatica`
    )
    assert.equal(authHeader, 'Bearer token-laura-clima')
    assert.equal(conAdvertencia.reservaId, reservaId)
    assert.equal(conAdvertencia.fecha, '2026-12-01')
    assert.equal(conAdvertencia.horaInicio, '10:15:00.1234567')
    assert.equal(conAdvertencia.horaFin, '12:45:00.7654321')
    assert.equal(conAdvertencia.zonaHoraria, 'America/Santo_Domingo')
    assert.deepEqual(conAdvertencia.ubicacion, {
      nombre: 'ITLA, La Caleta, Santo Domingo Este',
      latitud: 18.4512,
      longitud: -69.6626,
    })
    assert.equal(conAdvertencia.probabilidadMaximaLluvia, 61)
    assert.equal(conAdvertencia.umbralProbabilidadLluvia, 60)
    assert.equal(conAdvertencia.advertenciaLluvia, true)
    assert.equal(conAdvertencia.horasEvaluadas.length, 3)
    assert.deepEqual(conAdvertencia.horasEvaluadas[1], {
      hora: '11:00:00',
      probabilidadLluvia: 61,
    })
    assert.equal(
      conAdvertencia.orientacion,
      'Orientación para actividades al aire libre.'
    )

    // Caso sin advertencia de lluvia (< umbral)
    const sinAdvertencia = validarEvaluacionClimaticaReserva({
      ...respuestaAdvertencia,
      fecha: '2026-12-01T00:00:00',
      probabilidadMaximaLluvia: 45,
      umbralProbabilidadLluvia: 60,
      advertenciaLluvia: false,
      horasEvaluadas: [
        { hora: '10:00:00', probabilidadLluvia: 20 },
        { hora: '11:00:00', probabilidadLluvia: 45 },
      ],
      mensaje:
        'No se alcanza el umbral configurado de advertencia de lluvia. Esto no garantiza ausencia de lluvia; es una orientación para actividades al aire libre.',
    })
    assert.equal(sinAdvertencia.fecha, '2026-12-01')
    assert.equal(sinAdvertencia.advertenciaLluvia, false)
    assert.equal(sinAdvertencia.probabilidadMaximaLluvia, 45)

    // Rechaza respuestas con datos corruptos o reservaId distinto al solicitado
    await assert.rejects(() =>
      consultarEvaluacionClimaticaReserva(reservaId, {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(200, {
            ...respuestaAdvertencia,
            reservaId: '99999999-8888-7777-6666-555555555555',
          }),
      })
    )
    assert.throws(() =>
      validarHoraEvaluadaClimatica({
        hora: '10:30:00',
        probabilidadLluvia: 50,
      })
    )
    assert.throws(() =>
      validarHoraEvaluadaClimatica({
        hora: '10:00:00',
        probabilidadLluvia: 101,
      })
    )
    assert.throws(() =>
      validarEvaluacionClimaticaReserva({
        ...respuestaAdvertencia,
        horasEvaluadas: [],
      })
    )
    assert.throws(() =>
      validarEvaluacionClimaticaReserva({
        ...respuestaAdvertencia,
        ubicacion: {
          nombre: 'ITLA',
          latitud: 95,
          longitud: -69.6626,
        },
      })
    )
  })

  it('clasifica 400, 401, 403, 404, 422 (no evaluable) y 502/503/504 (proveedor no disponible con sanitización 5xx) en evaluación climática (Bloque 08)', async () => {
    await autenticarUsuarioPrueba({
      id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      nombre: 'Laura Estándar',
      correo: 'laura@itla.edu.do',
      rol: 'Estandar',
      token: 'token-laura-clima-err',
    })

    const reservaId = '11111111-2222-3333-4444-555555555555'

    // 422: fecha pasada, horario iniciado, fuera del horizonte o cobertura incompleta
    for (const mensaje422 of [
      'No se puede evaluar una reserva de una fecha pasada.',
      'No se puede evaluar una reserva cuyo horario ya inició.',
      'La fecha de la reserva está fuera del horizonte de pronóstico disponible.',
      'El pronóstico no cubre todas las horas del intervalo de la reserva; no se calcula con datos parciales.',
    ]) {
      const res422 = await ejecutarEvaluacionClimaticaReserva(
        reservaId,
        { sigueActivo: () => true },
        {
          config: testConfig,
          fetchImpl: async () => jsonResponse(422, { mensaje: mensaje422 }),
        }
      )
      assert.equal(res422?.errorEvaluacion?.categoria, 'no_evaluable')
      assert.equal(res422?.errorEvaluacion?.codigoHttp, 422)
      assert.equal(res422?.errorEvaluacion?.mensaje, mensaje422)
      assert.equal(getSessionSnapshot().status, 'authenticated')
    }

    // 403: reserva ajena conserva la sesión activa
    const res403 = await ejecutarEvaluacionClimaticaReserva(
      reservaId,
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(403, {
            mensaje:
              'Solo el propietario de la reserva o un Administrador puede consultar su evaluación climática.',
          }),
      }
    )
    assert.equal(res403?.errorEvaluacion?.categoria, 'acceso_denegado')
    assert.equal(res403?.errorEvaluacion?.codigoHttp, 403)
    assert.equal(getSessionSnapshot().status, 'authenticated')

    // 404: reserva inexistente marca requiereActualizarListado = true
    const res404 = await ejecutarEvaluacionClimaticaReserva(
      reservaId,
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(404, { mensaje: 'La reserva indicada no existe.' }),
      }
    )
    assert.equal(res404?.errorEvaluacion?.categoria, 'reserva_no_encontrada')
    assert.equal(res404?.errorEvaluacion?.requiereActualizarListado, true)

    // 400: datos inválidos para la evaluación
    const res400 = await ejecutarEvaluacionClimaticaReserva(
      reservaId,
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(400, {
            mensaje:
              'La reserva no tiene una fecha u horario válidos para la evaluación.',
          }),
      }
    )
    assert.equal(res400?.errorEvaluacion?.categoria, 'validacion')
    assert.equal(res400?.errorEvaluacion?.codigoHttp, 400)

    // 502, 503 y 504: conserva sanitización global de 5xx (nunca expone el cuerpo del proveedor ni del servidor 5xx)
    for (const status5xx of [502, 503, 504] as const) {
      const res5xx = await ejecutarEvaluacionClimaticaReserva(
        reservaId,
        { sigueActivo: () => true },
        {
          config: testConfig,
          fetchImpl: async () =>
            jsonResponse(status5xx, {
              mensaje:
                'https://api.weatherapi.com/v1/forecast.json?key=SECRET_KEY_12345 internal error payload',
            }),
        }
      )
      assert.equal(
        res5xx?.errorEvaluacion?.categoria,
        'proveedor_no_disponible'
      )
      assert.equal(res5xx?.errorEvaluacion?.codigoHttp, status5xx)
      assert.ok(
        !res5xx?.errorEvaluacion?.mensaje.includes('weatherapi'),
        'No debe exponerse el cuerpo de una respuesta 5xx'
      )
      assert.ok(
        !res5xx?.errorEvaluacion?.mensaje.includes('SECRET_KEY'),
        'No debe exponerse ninguna clave o detalle interno en 5xx'
      )
      assert.equal(getSessionSnapshot().status, 'authenticated')
    }

    // Fallo de red conserva sesión
    const resRed = await ejecutarEvaluacionClimaticaReserva(
      reservaId,
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () => {
          throw new TypeError('Failed to fetch')
        },
      }
    )
    assert.equal(resRed?.errorEvaluacion?.categoria, 'conexion')
    assert.equal(getSessionSnapshot().status, 'authenticated')

    // Formato inválido de respuesta 200 se clasifica como error de servidor controlado
    const errFormato = clasificarErrorEvaluacionClimatica(
      new Error('Formato inesperado')
    )
    assert.equal(errFormato.categoria, 'servidor')

    // 401 invalida únicamente la sesión autenticada
    await ejecutarEvaluacionClimaticaReserva(
      reservaId,
      { sigueActivo: () => true },
      {
        config: testConfig,
        fetchImpl: async () =>
          jsonResponse(401, { mensaje: 'Sesión inválida o expirada.' }),
      }
    )
    assert.equal(getSessionSnapshot().status, 'anonymous')
  })

  it('descarta respuestas obsoletas de evaluación climática cuando cambia la reserva seleccionada, se cierra el panel o cambia la sesión (Bloque 08)', async () => {
    await autenticarUsuarioPrueba({
      id: '11111111-2222-3333-4444-555555555555',
      nombre: 'Usuario Uno',
      correo: 'uno@itla.edu.do',
      rol: 'Estandar',
      token: 'token-clima-1',
    })

    const reservaA = 'aaaaaaaa-1111-2222-3333-444444444444'
    const reservaB = 'bbbbbbbb-1111-2222-3333-444444444444'

    let reservaSeleccionada: string | null = reservaA
    let opClimaActiva = 1
    let resolverReservaA!: (response: Response) => void

    const promesaReservaA = ejecutarEvaluacionClimaticaReserva(
      reservaA,
      {
        sigueActivo: () =>
          reservaSeleccionada === reservaA && opClimaActiva === 1,
      },
      {
        config: testConfig,
        fetchImpl: () =>
          new Promise<Response>((resolve) => {
            resolverReservaA = resolve
          }),
      }
    )

    // El usuario selecciona otra reserva (B) antes de que termine la evaluación de A
    reservaSeleccionada = reservaB
    opClimaActiva = 2

    const payloadValidoA = {
      reservaId: reservaA,
      fecha: '2026-12-01',
      horaInicio: '10:00:00',
      horaFin: '12:00:00',
      zonaHoraria: 'America/Santo_Domingo',
      ubicacion: {
        nombre: 'ITLA, La Caleta, Santo Domingo Este',
        latitud: 18.4512,
        longitud: -69.6626,
      },
      probabilidadMaximaLluvia: 70,
      umbralProbabilidadLluvia: 60,
      advertenciaLluvia: true,
      horasEvaluadas: [
        { hora: '10:00:00', probabilidadLluvia: 70 },
        { hora: '11:00:00', probabilidadLluvia: 50 },
      ],
      orientacion: 'Orientación para actividades al aire libre.',
      mensaje: 'Advertencia de lluvia.',
    }

    resolverReservaA(jsonResponse(200, payloadValidoA))
    assert.equal(await promesaReservaA, null)

    // Ahora lanza evaluación para reserva B y cambia de sesión antes de que responda
    let resolverReservaB!: (response: Response) => void
    const promesaReservaB = ejecutarEvaluacionClimaticaReserva(
      reservaB,
      {
        sigueActivo: () =>
          reservaSeleccionada === reservaB && opClimaActiva === 2,
      },
      {
        config: testConfig,
        fetchImpl: () =>
          new Promise<Response>((resolve) => {
            resolverReservaB = resolve
          }),
      }
    )

    limpiarSesionEnMemoria()
    await autenticarUsuarioPrueba({
      id: '66666666-7777-8888-9999-aaaaaaaaaaaa',
      nombre: 'Usuario Dos',
      correo: 'dos@itla.edu.do',
      rol: 'Estandar',
      token: 'token-clima-2',
    })

    resolverReservaB(
      jsonResponse(200, {
        ...payloadValidoA,
        reservaId: reservaB,
      })
    )
    assert.equal(await promesaReservaB, null)
  })
})
