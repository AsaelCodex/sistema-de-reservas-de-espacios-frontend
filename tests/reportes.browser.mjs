import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'

const origin = 'http://127.0.0.1:5173'
const chrome = 'http://127.0.0.1:9241'
const container = 'sistema-reservas-api-1'
const docker = (...args) => execFileSync('docker', ['exec', container, ...args], {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
}).trim()
const admin = {
  correo: docker('printenv', 'AdministradorInicial__Correo'),
  contraseña: docker('printenv', 'AdministradorInicial__Contrasena'),
}
const tag = randomUUID().slice(0, 8)
const cuentas = ['ana', 'bruno'].map((nombre) => ({
  nombre: `QA reportes ${nombre} ${tag}`, correo: `qa.b13.${nombre}.${tag}@itla.edu.do`,
  contraseña: `Qa${randomUUID()}9`,
}))
const core = 'solicitudes-por-estado'
const negocio = 'reservas-por-espacio'
const diaUtc = () => new Date().toISOString().slice(0, 10)
const primero = '2087-04-10'
const ultimo = '2087-04-11'
const fuera = '2087-04-12'
const sala = `QA B13 ${tag.toUpperCase()}`

async function api(path, { method = 'GET', token, body, status = 200 } = {}) {
  const response = await fetch(origin + '/api/' + path, {
    method,
    headers: {
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  })
  assert.equal(response.status, status, `${method} /api/${path.split('?')[0]}`)
  const raw = await response.text()
  return raw ? JSON.parse(raw) : null
}

const login = async (body) => (await api('sesiones', { method: 'POST', body, status: 201 })).token
const reporte = (tipo, desde, hasta, token) => api(`reportes/${tipo}?desde=${desde}&hasta=${hasta}`, { token })
const crear = (path, token, body) => api(path, { method: 'POST', token, body, status: 201 })
const cambiar = (path, token, body) => api(path, { method: 'PUT', token, body })

async function hastaQue(accion, etiqueta) {
  for (let intento = 0; intento < 100; intento++) {
    const resultado = await accion()
    if (resultado) return resultado
    await wait(200)
  }
  throw new Error(`Tiempo agotado al comprobar ${etiqueta}`)
}

async function activar(cuenta) {
  await crear('usuarios', undefined, cuenta)
  const token = await hastaQue(() => {
    const mensajes = docker('sh', '-c',
      'for f in /app/correo-salida/*.eml; do if head -n 1 "$f" | grep -Fxq "To: $1"; then cat "$f"; fi; done',
      'qa', cuenta.correo)
    return mensajes.match(/\/activar\?token=([^\s]+)/)?.[1]
  }, 'correo de activación')
  await api('activaciones?' + new URLSearchParams({ token }))
}

assert.equal((await fetch(chrome + '/json/version')).status, 200, 'Chrome debe escuchar en el puerto 9241')
const adminToken = await login(admin)
const tokens = [adminToken]
const ids = []
let socket
let target
try {
  const hoy = diaUtc()
  const baseCore = await reporte(core, hoy, hoy, adminToken)
  const baseNegocio = await reporte(negocio, primero, ultimo, adminToken)
  for (const cuenta of cuentas) {
    await activar(cuenta)
    const token = await login({ correo: cuenta.correo, contraseña: cuenta.contraseña })
    tokens.push(token)
    ids.push((await api('usuarios/yo', { token })).id)
    const solicitud = await crear('solicitudes-permisos', token, { permiso: 'CrearReserva' })
    await cambiar(`solicitudes-permisos/${solicitud.id}/aprobar`, adminToken)
  }
  assert.equal(diaUtc(), hoy, 'La preparación de solicitudes debe permanecer en el mismo día UTC')
  const [, anaToken, brunoToken] = tokens
  async function reserva(token, espacio, fecha, horaFin, ...acciones) {
    const registro = await crear('reservas', token, { espacio, fecha, horaInicio: '08:00:00.0000000', horaFin })
    for (const accion of acciones) await cambiar(`reservas/${registro.id}/${accion}`, adminToken)
  }

  await reserva(anaToken, sala, primero, '09:15:00.0000000', 'confirmar')
  await reserva(brunoToken, sala, ultimo, '08:00:18.0000000', 'confirmar', 'finalizar')
  await reserva(anaToken, sala + ' SOLICITADA', primero, '08:00:18.0000000')
  await reserva(anaToken, sala + ' RECHAZADA', primero, '08:00:18.0000000', 'rechazar')
  await reserva(brunoToken, sala + ' CANCELADA', ultimo, '08:00:18.0000000', 'cancelar')
  await reserva(brunoToken, sala + ' FUERA', fuera, '08:00:17.9999999', 'confirmar')

  const globalCore = await reporte(core, hoy, hoy, adminToken)
  assert.equal(globalCore.total, baseCore.total + 2)
  const aplicadas = (datos) => datos.grupos.find(({ estado }) => estado === 'Aplicada')?.cantidad ?? 0
  assert.equal(aplicadas(globalCore), aplicadas(baseCore) + 2)
  for (const token of [anaToken, brunoToken]) {
    assert.deepEqual((await reporte(core, hoy, hoy, token)).grupos, [{ estado: 'Aplicada', cantidad: 1 }])
  }
  const manana = new Date(Date.parse(hoy) + 86_400_000).toISOString().slice(0, 10)
  assert.equal((await reporte(core, manana, manana, anaToken)).total, 0)
  const propia = await reporte(negocio, primero, ultimo, anaToken)
  const global = await reporte(negocio, primero, ultimo, adminToken)
  assert.deepEqual(propia.grupos, [{ espacio: sala, cantidadReservas: 1, horasTotales: 1.25, duracionPromedioHoras: 1.25 }])
  assert.deepEqual(global.grupos.find(({ espacio }) => espacio === sala),
    { espacio: sala, cantidadReservas: 2, horasTotales: 1.26, duracionPromedioHoras: 0.63 })
  assert.equal(global.totalReservas, baseNegocio.totalReservas + 2)
  const diferenciaCentesimas = Math.round((global.totalHoras - baseNegocio.totalHoras) * 100)
  assert.ok((baseNegocio.totalReservas === 0 ? [126] : [125, 126]).includes(diferenciaCentesimas))
  assert.ok(!global.grupos.some(({ espacio }) => espacio.startsWith(sala + ' ')))
  assert.equal((await reporte(negocio, primero, primero, anaToken)).totalReservas, 1)
  assert.equal((await reporte(negocio, ultimo, ultimo, brunoToken)).totalReservas, 1)
  assert.equal((await reporte(negocio, fuera, fuera, anaToken)).totalReservas, 0)
  const limiteRedondeo = await reporte(negocio, fuera, fuera, brunoToken)
  assert.equal(limiteRedondeo.totalReservas, 1)
  assert.equal(limiteRedondeo.totalHoras, 0)
  await api(`reportes/${core}?desde=${hoy}&hasta=${hoy}`, { status: 401 })
  await api(`reportes/${negocio}?desde=2026-02-30&hasta=${ultimo}`, { token: adminToken, status: 400 })
  console.log('API real: alcance, grupos, totales, límites, estados de reservas, 400 y 401.')

  target = await (await fetch(chrome + '/json/new?about:blank', { method: 'PUT' })).json()
  socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  const pendientes = new Map()
  let id = 0
  socket.onmessage = ({ data }) => {
    const mensaje = JSON.parse(data)
    const pendiente = pendientes.get(mensaje.id)
    if (!pendiente) return
    pendientes.delete(mensaje.id)
    if (mensaje.error) pendiente.reject(new Error('Falló el comando de Chrome'))
    else pendiente.resolve(mensaje.result)
  }
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    pendientes.set(++id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })
  async function js(expression) {
    const resultado = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    assert.ok(!resultado.exceptionDetails, 'La operación en Chrome debe completarse')
    return resultado.result.value
  }
  const existe = (selector) => js(`!!document.querySelector(${JSON.stringify(selector)})`)
  const texto = (selector) => js(`document.querySelector(${JSON.stringify(selector)})?.innerText`)
  const click = (selector) => js(`document.querySelector(${JSON.stringify(selector)}).click()`)
  async function tecla(key, windowsVirtualKeyCode) {
    for (const type of ['keyDown', 'keyUp']) {
      await cdp('Input.dispatchKeyEvent', {
        type, key, code: key, windowsVirtualKeyCode,
        ...(key === 'Enter' && type === 'keyDown' && { text: '\r', unmodifiedText: '\r' }),
      })
    }
  }

  async function entrar(cuenta) {
    await cdp('Page.navigate', { url: origin + '/reportes' })
    await hastaQue(() => js('location.pathname === "/login" && !!document.querySelector("form input[type=password]")'), 'ruta protegida')
    await js(`(async () => {
      const s = await import('/src/features/auth/sessionStore.ts')
      await s.iniciarSesion(${JSON.stringify({ correo: cuenta.correo, contraseña: cuenta.contraseña })})
      const r = await import('/src/app/router.ts')
      r.navigateTo('/reportes')
    })()`)
    await hastaQue(() => existe('.reportes'), 'pantalla de reportes')
  }

  async function cambiarCampo(selector, valor) {
    await js(`(() => {
      const campo = document.querySelector(${JSON.stringify(selector)})
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(campo), 'value').set.call(campo, ${JSON.stringify(valor)})
      campo.dispatchEvent(new Event(campo instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
    })()`)
  }
  async function consultar(desde, hasta) {
    await cambiarCampo('#reporte-desde', desde)
    await cambiarCampo('#reporte-hasta', hasta)
    await click('.reportes button[type=submit]')
    await hastaQue(() => js(`document.querySelector('caption')?.innerText.includes(${JSON.stringify(desde + ' al ' + hasta)})`), 'rango aplicado en tabla')
  }
  const totales = () => js('Array.from(document.querySelectorAll(".reportes tfoot td"), celda => celda.innerText)')

  await entrar(cuentas[0])
  assert.match(await texto('.reportes'), /Alcance personal/)
  assert.equal(await existe('.reportes table'), false)
  await js('document.querySelector(".reportes button[type=submit]").focus()')
  await tecla('Enter', 13)
  await hastaQue(() => js('document.activeElement.id === "reporte-desde"'), 'foco de validación por teclado')
  assert.equal(await existe('#reporte-error-desde'), true)
  await consultar(hoy, hoy)
  assert.deepEqual(await totales(), ['1'])
  await cambiarCampo('#reporte-tipo', negocio)
  await consultar(primero, ultimo)
  assert.deepEqual((await totales()).slice(0, 2), ['1', '1.25'])
  assert.match(await texto('.reportes tbody'), new RegExp(sala))
  await cambiarCampo('#reporte-hasta', fuera)
  assert.match(await texto('.reportes caption'), new RegExp(ultimo))
  assert.match(await texto('.reportes'), /fechas editadas/)
  await consultar(fuera, fuera)
  assert.match(await texto('.reportes [role=status]'), /No hay datos/)
  assert.deepEqual((await totales()).slice(0, 2), ['0', '0'])

  await entrar(admin)
  assert.match(await texto('.reportes'), /Alcance global/)
  await consultar(hoy, hoy)
  assert.deepEqual(await totales(), [String(globalCore.total)])
  await cambiarCampo('#reporte-tipo', negocio)
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
  await consultar(primero, ultimo)
  assert.equal((await totales())[0], String(global.totalReservas))
  assert.equal(Number((await totales())[1].replaceAll(',', '')), global.totalHoras)
  const grupoRenderizado = await js(`(() => {
    const fila = Array.from(document.querySelectorAll('.reportes tbody tr'))
      .find(fila => fila.cells[0].innerText === ${JSON.stringify(sala)})
    return fila && Array.from(fila.cells, celda => celda.innerText)
  })()`)
  assert.deepEqual(grupoRenderizado, [sala, '2', '1.26', '0.63'])
  assert.equal(await js('document.documentElement.scrollWidth <= innerWidth && innerWidth === 390'), true)
  await js('document.querySelector(".reportes button[type=submit]").focus()')
  await tecla('Tab', 9)
  await hastaQue(() => js('document.activeElement.matches(".reporte-tabla:focus-visible")'), 'foco visible de la tabla')
  console.log('Chrome y API real: ambos alcances, grupos, totales, rango editado, vacío, Enter, Tab y 390 px.')
} finally {
  socket?.close()
  if (target) await fetch(chrome + '/json/close/' + target.id)
  for (const id of ids) await cambiar(`usuarios/${id}/estado`, adminToken, { activo: false })
  await api('sesiones', { method: 'DELETE', token: adminToken })
}
