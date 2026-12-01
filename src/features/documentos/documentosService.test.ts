import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { getSessionToken } from '../../shared/api/httpClient.ts'
import {
  establecerSesion,
  limpiarSesionEnMemoria,
} from '../auth/sessionStore.ts'
import type { UsuarioAutenticado } from '../auth/types/auth.ts'
import {
  consultarDocumentosVisibles,
  descargarContenidoDocumento,
  ejecutarConsultaDocumentosVisibles,
  ejecutarDescargarContenidoDocumento,
  ejecutarEliminarDocumento,
  ejecutarSubirDocumento,
  eliminarDocumento,
  iniciarDescargaBlobConLimpieza,
  subirDocumento,
} from './documentosService.ts'
import {
  esDocumentoPropio,
  extraerNombreDeContentDisposition,
  formatearTamanoBytes,
  LIMITE_PREDETERMINADO_DOCUMENTO_BYTES,
  LONGITUD_MAXIMA_NOMBRE_DOCUMENTO,
  LONGITUD_MAXIMA_TIPO_DOCUMENTO,
  NOMBRE_RESPALDO_DESCARGA_DOCUMENTO,
  puedeGestionarDocumento,
  resolverNombreSeguroDescarga,
  validarArchivoParaSubida,
  validarDocumentoItem,
  validarListaDocumentos,
} from './types/documentos.ts'

const USUARIO_ESTANDAR_A: UsuarioAutenticado = {
  id: '0a2b3c4d-1111-4222-8333-444455556666',
  nombre: 'Laura Estándar',
  correo: 'laura@itla.edu.do',
  rol: 'Estandar',
}

const USUARIO_ESTANDAR_B: UsuarioAutenticado = {
  id: '7e8f9a0b-2222-4333-8444-555566667777',
  nombre: 'Pedro Estándar',
  correo: 'pedro@itla.edu.do',
  rol: 'Estandar',
}

const USUARIO_ADMIN: UsuarioAutenticado = {
  id: '9f8e7d6c-aaaa-4bbb-8ccc-ddddeeeeffff',
  nombre: 'Carlos Administrador',
  correo: 'admin@itla.edu.do',
  rol: 'Administrador',
}

async function autenticarConUsuario(
  token: string,
  usuario: UsuarioAutenticado
): Promise<void> {
  await establecerSesion(
    { token, vencimiento: '2026-12-10T22:00:00Z' },
    {
      fetchImpl: async () =>
        new Response(JSON.stringify(usuario), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    }
  )
}

describe('documentosService y contratos de documentos (Bloque 09)', () => {
  beforeEach(() => {
    limpiarSesionEnMemoria()
  })

  it('valida la proyección real { id, nombreOriginal, tipo, tamanoBytes, fechaSubidaUtc, usuarioId, eliminado } y normaliza fechaSubidaUtc con o sin Z', () => {
    const conZ = validarDocumentoItem({
      id: '6f1c2e3a-1111-4222-8333-444455556666',
      nombreOriginal: 'acta-laboratorio.pdf',
      tipo: 'application/pdf',
      tamanoBytes: 12345,
      fechaSubidaUtc: '2026-11-30T19:30:00.1234567Z',
      usuarioId: USUARIO_ESTANDAR_A.id,
      eliminado: false,
    })

    assert.equal(conZ.id, '6f1c2e3a-1111-4222-8333-444455556666')
    assert.equal(conZ.nombreOriginal, 'acta-laboratorio.pdf')
    assert.equal(conZ.tipo, 'application/pdf')
    assert.equal(conZ.tamanoBytes, 12345)
    assert.equal(conZ.fechaSubidaUtc, '2026-11-30T19:30:00.1234567Z')
    assert.equal(conZ.usuarioId, USUARIO_ESTANDAR_A.id)
    assert.equal(conZ.eliminado, false)

    // EF Core / SQL Server serializa DateTime sin sufijo Z al leer desde BD
    const sinZ = validarDocumentoItem({
      id: '6f1c2e3a-1111-4222-8333-444455556667',
      nombreOriginal: 'guia-practica.txt',
      tipo: 'text/plain',
      tamanoBytes: 512,
      fechaSubidaUtc: '2026-11-30T19:35:00.0000000',
      usuarioId: USUARIO_ESTANDAR_A.id,
      eliminado: false,
    })
    assert.equal(sinZ.fechaSubidaUtc, '2026-11-30T19:35:00.0000000Z')

    const lista = validarListaDocumentos([conZ, sinZ])
    assert.equal(lista.length, 2)

    assert.equal(formatearTamanoBytes(512), '512 B')
    assert.equal(formatearTamanoBytes(2048), '2.0 KiB')
    assert.equal(
      formatearTamanoBytes(LIMITE_PREDETERMINADO_DOCUMENTO_BYTES),
      '10.00 MiB'
    )

    // Rechaza datos malformados
    assert.throws(() => validarListaDocumentos({}))
    assert.throws(() =>
      validarDocumentoItem({
        ...conZ,
        tamanoBytes: 0,
      })
    )
    assert.throws(() =>
      validarDocumentoItem({
        ...conZ,
        nombreOriginal: '',
      })
    )
    assert.throws(() =>
      validarDocumentoItem({
        ...conZ,
        eliminado: 'false',
      })
    )
  })

  it('valida restricciones confirmadas de archivo en cliente (vacío, límite 10 MiB, longitud de nombre 260, rutas de escape y tipo 200)', () => {
    assert.equal(validarArchivoParaSubida(null).valido, false)

    // Archivo vacío (0 bytes)
    const vacio = validarArchivoParaSubida({
      name: 'vacio.txt',
      size: 0,
      type: 'text/plain',
    })
    assert.equal(vacio.valido, false)
    assert.match(vacio.errorArchivo ?? '', /vacío/i)

    // Archivo exactamente en el límite (10 MiB)
    const enLimite = validarArchivoParaSubida({
      name: 'exacto.bin',
      size: LIMITE_PREDETERMINADO_DOCUMENTO_BYTES,
      type: 'application/octet-stream',
    }, LIMITE_PREDETERMINADO_DOCUMENTO_BYTES)
    assert.equal(enLimite.valido, true)
    assert.equal(enLimite.errorArchivo, null)

    // Archivo por encima del límite (10 MiB + 1 byte)
    const excedido = validarArchivoParaSubida({
      name: 'excedido.bin',
      size: LIMITE_PREDETERMINADO_DOCUMENTO_BYTES + 1,
      type: 'application/octet-stream',
    }, LIMITE_PREDETERMINADO_DOCUMENTO_BYTES)
    assert.equal(excedido.valido, false)
    assert.match(excedido.errorArchivo ?? '', /supera el tamaño máximo/i)

    // Nombre con intento de escape de ruta o separadores
    for (const nombreInvalido of [
      '../secreto.txt',
      '..\\secreto.txt',
      'C:archivo.txt',
      '..',
      '.',
      'a'.repeat(LONGITUD_MAXIMA_NOMBRE_DOCUMENTO + 1),
    ]) {
      const res = validarArchivoParaSubida({
        name: nombreInvalido,
        size: 100,
        type: 'text/plain',
      })
      assert.equal(res.valido, false)
    }

    // Tipo demasiado largo
    const tipoLargo = validarArchivoParaSubida({
      name: 'archivo.txt',
      size: 100,
      type: 'x'.repeat(LONGITUD_MAXIMA_TIPO_DOCUMENTO + 1),
    })
    assert.equal(tipoLargo.valido, false)
  })

  it('determina visibilidad de acciones para propietario y Administrador según el contrato', () => {
    const docDeLaura = validarDocumentoItem({
      id: '6f1c2e3a-1111-4222-8333-444455556666',
      nombreOriginal: 'acta-laura.pdf',
      tipo: 'application/pdf',
      tamanoBytes: 1024,
      fechaSubidaUtc: '2026-11-30T19:30:00Z',
      usuarioId: USUARIO_ESTANDAR_A.id,
      eliminado: false,
    })

    assert.equal(esDocumentoPropio(docDeLaura, USUARIO_ESTANDAR_A.id), true)
    assert.equal(esDocumentoPropio(docDeLaura, USUARIO_ESTANDAR_B.id), false)

    assert.equal(puedeGestionarDocumento(docDeLaura, USUARIO_ESTANDAR_A), true)
    assert.equal(puedeGestionarDocumento(docDeLaura, USUARIO_ESTANDAR_B), false)
    assert.equal(puedeGestionarDocumento(docDeLaura, USUARIO_ADMIN), true)
    assert.equal(
      puedeGestionarDocumento({ ...docDeLaura, eliminado: true }, USUARIO_ADMIN),
      false
    )
  })

  it('envía POST /api/documentos con FormData y campo archivo sin Content-Type manual, consulta GET /api/documentos y elimina con DELETE 204', async () => {
    await autenticarConUsuario('token-doc-laura', USUARIO_ESTANDAR_A)

    let postCapturedFormData: FormData | null = null
    let postCapturedHeaders: Record<string, string> = {}

    const archivo = new File(['Contenido académico ITLA'], 'informe-p3.txt', {
      type: 'text/plain',
    })

    const subido = await subirDocumento(archivo, undefined, {
      fetchImpl: async (input, init) => {
        assert.equal(input, '/api/documentos')
        assert.equal(init?.method, 'POST')
        postCapturedHeaders = (init?.headers ?? {}) as Record<string, string>
        assert(init?.body instanceof FormData)
        postCapturedFormData = init.body
        return new Response(
          JSON.stringify({
            id: '6f1c2e3a-1111-4222-8333-444455556666',
            nombreOriginal: 'informe-p3.txt',
            tipo: 'text/plain',
            tamanoBytes: 24,
            fechaSubidaUtc: '2026-11-30T20:00:00Z',
            usuarioId: USUARIO_ESTANDAR_A.id,
            eliminado: false,
          }),
          {
            status: 201,
            headers: {
              'content-type': 'application/json',
              location: '/api/documentos/6f1c2e3a-1111-4222-8333-444455556666/contenido',
            },
          }
        )
      },
    })

    assert.equal(subido.documento.id, '6f1c2e3a-1111-4222-8333-444455556666')
    assert.equal(subido.documento.nombreOriginal, 'informe-p3.txt')
    assert.equal(postCapturedHeaders.Authorization, 'Bearer token-doc-laura')
    assert.equal(postCapturedHeaders['Content-Type'], undefined)
    assert.ok(postCapturedFormData !== null)
    const formEntry = (postCapturedFormData as FormData).get('archivo')
    assert.ok(formEntry instanceof File)
    assert.equal(formEntry.name, 'informe-p3.txt')
    assert.equal(await formEntry.text(), 'Contenido académico ITLA')
    // No envía campos de autoridad (usuarioId, tamanoBytes, etc.)
    assert.equal((postCapturedFormData as FormData).get('usuarioId'), null)
    assert.equal((postCapturedFormData as FormData).get('tamanoBytes'), null)

    // GET /api/documentos
    const listado = await consultarDocumentosVisibles({
      fetchImpl: async (input, init) => {
        assert.equal(input, '/api/documentos')
        assert.equal(init?.method, 'GET')
        const headers = (init?.headers ?? {}) as Record<string, string>
        assert.equal(headers.Authorization, 'Bearer token-doc-laura')
        return new Response(JSON.stringify([subido.documento]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      },
    })
    assert.equal(listado.length, 1)
    assert.equal(listado[0]?.id, subido.documento.id)

    // DELETE /api/documentos/{id} con 204 No Content
    const eliminado = await eliminarDocumento(subido.documento.id, {
      fetchImpl: async (input, init) => {
        assert.equal(
          input,
          '/api/documentos/6f1c2e3a-1111-4222-8333-444455556666'
        )
        assert.equal(init?.method, 'DELETE')
        const headers = (init?.headers ?? {}) as Record<string, string>
        assert.equal(headers.Authorization, 'Bearer token-doc-laura')
        return new Response(null, { status: 204 })
      },
    })
    assert.equal(eliminado.documentoId, subido.documento.id)
  })

  it('descarga contenido binario íntegro, resuelve nombre seguro desde Content-Disposition o contrato y libera la URL temporal de objeto', async () => {
    await autenticarConUsuario('token-doc-laura', USUARIO_ESTANDAR_A)

    assert.equal(
      extraerNombreDeContentDisposition(
        "attachment; filename=\"acta.pdf\"; filename*=UTF-8''acta%20comit%C3%A9.pdf"
      ),
      'acta comité.pdf'
    )
    assert.equal(
      resolverNombreSeguroDescarga({
        contentDisposition: 'attachment; filename="../../etc/passwd"',
        nombreContrato: 'respaldo.txt',
      }),
      '.._.._etc_passwd'
    )
    assert.equal(
      resolverNombreSeguroDescarga({
        contentDisposition: null,
        nombreContrato: '   ',
        documentoId: null,
      }),
      NOMBRE_RESPALDO_DESCARGA_DOCUMENTO
    )

    const contenidoOriginal = new Uint8Array([
      0x49, 0x54, 0x4c, 0x41, 0x2d, 0x44, 0x4f, 0x43, 0x00, 0xfe, 0xff,
    ])

    const descargado = await descargarContenidoDocumento(
      '6f1c2e3a-1111-4222-8333-444455556666',
      'nombre-contrato.bin',
      {
        fetchImpl: async (input, init) => {
          assert.equal(
            input,
            '/api/documentos/6f1c2e3a-1111-4222-8333-444455556666/contenido'
          )
          assert.equal(init?.method, 'GET')
          return new Response(contenidoOriginal, {
            status: 200,
            headers: {
              'content-type': 'application/octet-stream',
              'content-disposition':
                "attachment; filename=\"evidencia.bin\"; filename*=UTF-8''evidencia-integridad.bin",
            },
          })
        },
      }
    )

    assert.equal(descargado.nombreDescarga, 'evidencia-integridad.bin')
    const bytesDescargados = new Uint8Array(await descargado.blob.arrayBuffer())
    assert.deepEqual(
      Array.from(bytesDescargados),
      Array.from(contenidoOriginal)
    )

    // Verificación de creación y liberación de URL temporal de objeto
    const urlsCreadas: string[] = []
    const urlsRevocadas: string[] = []
    const anclasDisparadas: Array<{ url: string; fileName: string }> = []
    let callbackProgramado: (() => void) | null = null

    const liberarManual = iniciarDescargaBlobConLimpieza(
      descargado.blob,
      descargado.nombreDescarga,
      {
        createObjectURL: () => {
          const url = 'blob:http://localhost:5173/temp-uuid-1'
          urlsCreadas.push(url)
          return url
        },
        revokeObjectURL: (url) => {
          urlsRevocadas.push(url)
        },
        triggerDownloadAnchor: (url, fileName) => {
          anclasDisparadas.push({ url, fileName })
        },
        scheduleRevoke: (cb) => {
          callbackProgramado = cb
        },
      }
    )

    assert.deepEqual(urlsCreadas, ['blob:http://localhost:5173/temp-uuid-1'])
    assert.deepEqual(anclasDisparadas, [
      {
        url: 'blob:http://localhost:5173/temp-uuid-1',
        fileName: 'evidencia-integridad.bin',
      },
    ])
    assert.equal(urlsRevocadas.length, 0)

    // Al ejecutarse el callback programado (o la limpieza al desmontar), revoca la URL una sola vez
    assert.ok(callbackProgramado !== null)
    ;(callbackProgramado as () => void)()
    liberarManual()
    assert.deepEqual(urlsRevocadas, ['blob:http://localhost:5173/temp-uuid-1'])
  })

  it('rechaza respuestas exitosas que incumplen el contrato de descarga o eliminación', async () => {
    await autenticarConUsuario('token-doc-contrato', USUARIO_ESTANDAR_A)
    const id = USUARIO_ESTANDAR_A.id

    await assert.rejects(descargarContenidoDocumento(id, 'archivo.bin', {
      fetchImpl: async () => new Response(null, { status: 204 }),
    }))
    await assert.rejects(eliminarDocumento(id, {
      fetchImpl: async () => Response.json({ mensaje: 'Respuesta inesperada' }),
    }))
  })

  it('revoca la URL si falla el clic o la programación de la limpieza', () => {
    for (const etapa of ['clic', 'programación']) {
      const revocadas: string[] = []
      assert.throws(() => iniciarDescargaBlobConLimpieza(new Blob(['bytes']), 'archivo.bin', {
        createObjectURL: () => 'blob:prueba',
        revokeObjectURL: (url) => revocadas.push(url),
        triggerDownloadAnchor: () => {
          if (etapa === 'clic') throw new Error(etapa)
        },
        scheduleRevoke: () => { throw new Error(etapa) },
      }))
      assert.deepEqual(revocadas, ['blob:prueba'])
    }
    assert.equal(resolverNombreSeguroDescarga({ nombreContrato: 'NUL.txt' }), 'documento.bin')
  })

  it('clasifica 400, 401, 403, 404, 413 y 500/503 sanitizados sin reintentar subidas ni eliminaciones', async () => {
    await autenticarConUsuario('token-doc-errores', USUARIO_ESTANDAR_A)

    const archivo = new File(['datos'], 'prueba.txt', { type: 'text/plain' })

    // 413 Payload Too Large en subida (una sola llamada, sin reintentos)
    let intentosSubida413 = 0
    const subida413 = await ejecutarSubirDocumento(
      archivo,
      { sigueActivo: () => true },
      {
        fetchImpl: async () => {
          intentosSubida413 += 1
          return new Response(
            JSON.stringify({
              mensaje:
                'El archivo supera el tamaño máximo permitido de 10485760 bytes.',
            }),
            {
              status: 413,
              headers: { 'content-type': 'application/json' },
            }
          )
        },
      }
    )
    assert.equal(intentosSubida413, 1)
    assert.equal(subida413?.errorSubida?.categoria, 'tamano_excedido')
    assert.equal(subida413?.errorSubida?.codigoHttp, 413)
    assert.equal(getSessionToken(), 'token-doc-errores')

    // 503 Service Unavailable en subida (almacenamiento no disponible, sanitizado)
    let intentosSubida503 = 0
    const subida503 = await ejecutarSubirDocumento(
      archivo,
      { sigueActivo: () => true },
      {
        fetchImpl: async () => {
          intentosSubida503 += 1
          return new Response(
            JSON.stringify({
              mensaje: 'IOException en /app/documentos/disco-lleno',
            }),
            {
              status: 503,
              headers: { 'content-type': 'application/json' },
            }
          )
        },
      }
    )
    assert.equal(intentosSubida503, 1)
    assert.equal(
      subida503?.errorSubida?.categoria,
      'almacenamiento_no_disponible'
    )
    assert.equal(
      subida503?.errorSubida?.mensaje,
      'El servicio está temporalmente ocupado. Intenta nuevamente en unos segundos.'
    )

    // 403 Forbidden al descargar un documento ajeno (procesa error JSON antes de Blob y conserva sesión)
    const descarga403 = await ejecutarDescargarContenidoDocumento(
      '6f1c2e3a-1111-4222-8333-444455556666',
      'ajeno.pdf',
      { sigueActivo: () => true },
      {
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              mensaje:
                'Solo el propietario o un Administrador pueden descargar el documento.',
            }),
            {
              status: 403,
              headers: { 'content-type': 'application/json' },
            }
          ),
      }
    )
    assert.equal(descarga403?.resultado, null)
    assert.equal(descarga403?.errorDescarga?.categoria, 'acceso_denegado')
    assert.equal(descarga403?.errorDescarga?.codigoHttp, 403)
    assert.equal(getSessionToken(), 'token-doc-errores')

    // 404 Not Found al eliminar un documento ya eliminado (marca requiereActualizarListado = true, sin reintentos)
    let intentosEliminar404 = 0
    const eliminar404 = await ejecutarEliminarDocumento(
      '6f1c2e3a-1111-4222-8333-444455556666',
      { sigueActivo: () => true },
      {
        fetchImpl: async () => {
          intentosEliminar404 += 1
          return new Response(
            JSON.stringify({ mensaje: 'El documento no existe.' }),
            {
              status: 404,
              headers: { 'content-type': 'application/json' },
            }
          )
        },
      }
    )
    assert.equal(intentosEliminar404, 1)
    assert.equal(
      eliminar404?.errorEliminacion?.categoria,
      'documento_no_encontrado'
    )
    assert.equal(
      eliminar404?.errorEliminacion?.requiereActualizarListado,
      true
    )

    // 401 Unauthorized invalida la sesión actual
    const consulta401 = await ejecutarConsultaDocumentosVisibles(
      { sigueActivo: () => true },
      {
        fetchImpl: async () =>
          new Response(
            JSON.stringify({ mensaje: 'Se requiere una sesión válida.' }),
            {
              status: 401,
              headers: { 'content-type': 'application/json' },
            }
          ),
      }
    )
    assert.equal(consulta401, null)
    assert.equal(getSessionToken(), null)
  })

  it('descarta respuestas obsoletas de listado, subida, descarga y eliminación tras cambio de usuario, logout o desmontaje', async () => {
    await autenticarConUsuario('token-usuario-a', USUARIO_ESTANDAR_A)

    // 1. Consulta iniciada por A que responde después de cambiar a B -> devuelve null
    const consultaObsoleta = await ejecutarConsultaDocumentosVisibles(
      { sigueActivo: () => true },
      {
        fetchImpl: async () => {
          await autenticarConUsuario('token-usuario-b', USUARIO_ESTANDAR_B)
          return new Response(
            JSON.stringify([
              {
                id: '6f1c2e3a-1111-4222-8333-444455556666',
                nombreOriginal: 'secreto-a.pdf',
                tipo: 'application/pdf',
                tamanoBytes: 900,
                fechaSubidaUtc: '2026-11-30T20:00:00Z',
                usuarioId: USUARIO_ESTANDAR_A.id,
                eliminado: false,
              },
            ]),
            {
              status: 200,
              headers: { 'content-type': 'application/json' },
            }
          )
        },
      }
    )
    assert.equal(consultaObsoleta, null)

    // 2. Descarga en vuelo cuando la vista se desmonta -> devuelve null (no dispara descarga en navegador)
    let vistaMontada = true
    const descargaDesmontada = await ejecutarDescargarContenidoDocumento(
      '6f1c2e3a-1111-4222-8333-444455556666',
      'archivo.pdf',
      { sigueActivo: () => vistaMontada },
      {
        fetchImpl: async () => {
          vistaMontada = false
          return new Response(new Uint8Array([1, 2, 3]), {
            status: 200,
            headers: { 'content-type': 'application/pdf' },
          })
        },
      }
    )
    assert.equal(descargaDesmontada, null)

    // 3. Subida y eliminación tras logout -> devuelven null
    const archivo = new File(['abc'], 'nota.txt', { type: 'text/plain' })
    const subidaTrasLogout = await ejecutarSubirDocumento(
      archivo,
      { sigueActivo: () => true },
      {
        fetchImpl: async () => {
          limpiarSesionEnMemoria()
          return new Response(
            JSON.stringify({
              id: '6f1c2e3a-1111-4222-8333-444455556666',
              nombreOriginal: 'nota.txt',
              tipo: 'text/plain',
              tamanoBytes: 3,
              fechaSubidaUtc: '2026-11-30T20:00:00Z',
              usuarioId: USUARIO_ESTANDAR_B.id,
              eliminado: false,
            }),
            {
              status: 201,
              headers: { 'content-type': 'application/json' },
            }
          )
        },
      }
    )
    assert.equal(subidaTrasLogout, null)

    await autenticarConUsuario('token-usuario-b', USUARIO_ESTANDAR_B)
    let eliminacionActiva = true
    const eliminacionObsoleta = await ejecutarEliminarDocumento(
      '6f1c2e3a-1111-4222-8333-444455556666',
      { sigueActivo: () => eliminacionActiva },
      {
        fetchImpl: async () => {
          eliminacionActiva = false
          return new Response(null, { status: 204 })
        },
      }
    )
    assert.equal(eliminacionObsoleta, null)
  })
})
