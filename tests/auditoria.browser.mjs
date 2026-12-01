import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'

const origin = 'http://127.0.0.1:5173'
const chrome = 'http://127.0.0.1:9241'
const container = 'sistema-reservas-api-1'

const docker = (...args) =>
  execFileSync('docker', ['exec', container, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim()

const admin = {
  correo: docker('printenv', 'AdministradorInicial__Correo'),
  contraseña: docker('printenv', 'AdministradorInicial__Contrasena'),
}

const tag = randomUUID().slice(0, 8)
const estandar = {
  nombre: `QA auditoria ${tag}`,
  correo: `qa.b14.${tag}@itla.edu.do`,
  contraseña: `Qa${randomUUID()}9`,
}
const diaUtc = () => new Date().toISOString().slice(0, 10)

async function api(path, { method = 'GET', token, body, status = 200 } = {}) {
  const response = await fetch(`${origin}/api/${path}`, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  })
  assert.equal(response.status, status, `${method} /api/${path.split('?')[0]}`)
  const raw = await response.text()
  return raw ? JSON.parse(raw) : null
}

const login = async (body) =>
  (await api('sesiones', { method: 'POST', body, status: 201 })).token

async function hastaQue(accion, etiqueta, maxIntentos = 100) {
  for (let intento = 0; intento < maxIntentos; intento++) {
    const resultado = await accion()
    if (resultado) return resultado
    await wait(150)
  }
  throw new Error(`Tiempo agotado al comprobar ${etiqueta}`)
}

async function activar(cuenta) {
  await api('usuarios', { method: 'POST', body: cuenta, status: 201 })
  const token = await hastaQue(() => {
    const mensajes = docker(
      'sh',
      '-c',
      'for f in /app/correo-salida/*.eml; do if head -n 1 "$f" | grep -Fxq "To: $1"; then cat "$f"; fi; done',
      'qa',
      cuenta.correo,
    )
    return mensajes.match(/\/activar\?token=([^\s]+)/)?.[1]
  }, 'correo de activación')
  await api(`activaciones?${new URLSearchParams({ token })}`)
}

assert.equal(
  (await fetch(`${chrome}/json/version`)).status,
  200,
  'Chrome debe escuchar en el puerto 9241',
)

const adminToken = await login(admin)
const adminYo = await api('usuarios/yo', { token: adminToken })
const tokens = [adminToken]
let estandarId = null
let estandarDesactivado = false
let socket
let target

function crearClienteCdp(ws) {
  let nextId = 1
  const pending = new Map()
  const listeners = new Map()

  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(String(event.data))
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) reject(new Error(msg.error.message))
      else resolve(msg.result)
      return
    }
    if (msg.method && listeners.has(msg.method)) {
      for (const fn of listeners.get(msg.method)) {
        fn(msg.params)
      }
    }
  })

  return {
    send(method, params = {}) {
      const id = nextId++
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject })
        ws.send(JSON.stringify({ id, method, params }))
      })
    },
    on(method, fn) {
      if (!listeners.has(method)) listeners.set(method, new Set())
      listeners.get(method).add(fn)
      return () => listeners.get(method)?.delete(fn)
    },
  }
}

try {
  await activar(estandar)
  const estandarToken = await login({
    correo: estandar.correo,
    contraseña: estandar.contraseña,
  })
  tokens.push(estandarToken)
  estandarId = (await api('usuarios/yo', { token: estandarToken })).id

  // Verificar 403 real en GET /api/auditoria para Estándar
  await api('auditoria', { token: estandarToken, status: 403 })

  // Abrir pestaña en Chrome CDP
  target = await (
    await fetch(`${chrome}/json/new?${encodeURIComponent(`${origin}/admin/auditoria`)}`, {
      method: 'PUT',
    })
  ).json()

  socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })

  const cdp = crearClienteCdp(socket)
  const consoleErrors = []
  const pageExceptions = []
  const auditRequests = []

  cdp.on('Runtime.consoleAPICalled', (params) => {
    if (params.type === 'error') consoleErrors.push(params.args.map((a) => a.value ?? a.description).join(' '))
  })
  cdp.on('Runtime.exceptionThrown', (params) => {
    pageExceptions.push(params.exceptionDetails?.text ?? 'exception')
  })
  cdp.on('Network.requestWillBeSent', (params) => {
    if (params.request.url.includes('/api/auditoria')) {
      auditRequests.push(params.request.url)
    }
  })

  await cdp.send('Page.enable')
  await cdp.send('Runtime.enable')
  await cdp.send('Network.enable')

  const evalJs = async (expression) => {
    const res = await cdp.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (res.exceptionDetails) {
      throw new Error(`JS error: ${res.exceptionDetails.text}`)
    }
    return res.result?.value
  }

  const esperarTexto = (texto, etiqueta = texto) =>
    hastaQue(
      () => evalJs(`document.body.innerText.includes(${JSON.stringify(texto)})`),
      etiqueta,
    )

  const iniciarSesionUi = async (cuenta) => {
    await esperarTexto('Iniciar sesión', 'pantalla login')
    await evalJs(`(() => {
      const setVal = (sel, val) => {
        const el = document.querySelector(sel);
        const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        proto.call(el, val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };
      setVal('input[name="correo"], input[type="email"]', ${JSON.stringify(cuenta.correo)});
      setVal('input[name="contrasena"], input[type="password"]', ${JSON.stringify(cuenta.contraseña)});
      document.querySelector('form button[type="submit"]').click();
    })()`)
    await esperarTexto('Cerrar sesión', 'sesión iniciada')
  }

  const navegar = async (ruta) => {
    await evalJs(`(() => {
      window.history.pushState(null, '', ${JSON.stringify(ruta)});
      window.dispatchEvent(new PopStateEvent('popstate'));
    })()`)
  }

  // 1. Sin sesión: /admin/auditoria redirige a /login
  await hastaQue(() => evalJs('window.location.pathname === "/login"'), 'redirección a /login')

  // 2. Estándar: sin enlace administrativo y acceso denegado en /admin/auditoria
  await iniciarSesionUi(estandar)
  const tieneEnlaceAdmin = await evalJs(
    'Boolean(document.querySelector(\'a[href="/admin/auditoria"]\'))',
  )
  assert.equal(tieneEnlaceAdmin, false, 'Estándar no debe ver enlace /admin/auditoria')
  await navegar('/admin/auditoria')
  await esperarTexto('Acceso denegado', 'vista acceso denegado para Estándar')
  // Cerrar sesión Estándar
  await evalJs('document.querySelector(".btn-logout").click()')
  await esperarTexto('Iniciar sesión', 'logout Estándar')

  // 3. Administrador: acceso a /admin/auditoria y verificación de textos
  await iniciarSesionUi(admin)
  const enlaceAdmin = await evalJs(
    'Boolean(document.querySelector(\'a[href="/admin/auditoria"]\'))',
  )
  assert.equal(enlaceAdmin, true, 'Administrador debe ver enlace /admin/auditoria')
  await evalJs('document.querySelector(\'a[href="/admin/auditoria"]\').click()')
  await esperarTexto('Filtros aplicados: Sin filtros', 'carga inicial de auditoría')

  const textoPantalla = await evalJs('document.body.innerText')
  assert.ok(textoPantalla.includes('UTC'), 'Debe explicar días UTC')
  assert.ok(
    textoPantalla.includes('America/Santo_Domingo'),
    'Debe indicar zona America/Santo_Domingo',
  )
  assert.ok(!textoPantalla.includes('/api/auditoria'), 'No debe exponer rutas /api en UI')
  assert.ok(!textoPantalla.includes('RF-AUD-07'), 'No debe exponer códigos RF en UI')

  // 4. Generar evento real conocido: desactivar cuenta temporal Estándar y pulsar Actualizar
  await api(`usuarios/${estandarId}/estado`, {
    method: 'PUT',
    token: adminToken,
    body: { activo: false },
  })
  estandarDesactivado = true

  await evalJs(`(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Actualizar');
    btn.click();
  })()`)
  await hastaQue(
    () => evalJs(`document.body.innerText.includes(${JSON.stringify(estandarId)})`),
    'evento real DesactivarUsuario tras Actualizar',
  )

  const setInput = async (selector, value, protoCtor = 'HTMLInputElement') => {
    await evalJs(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      const setter = Object.getOwnPropertyDescriptor(${protoCtor}.prototype, 'value').set;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    })()`)
  }
  const clickConsultar = () =>
    evalJs(`(() => {
      document.querySelector('form button[type="submit"]').click();
    })()`)

  // 5. Filtros individuales y distinción editados vs aplicados
  const reqCountBeforeEdit = auditRequests.length
  await setInput('#auditoria-entidad', 'Usuario', 'HTMLSelectElement')
  await esperarTexto(
    'Los filtros editados todavía no se han aplicado',
    'aviso de filtros editados',
  )
  assert.equal(
    auditRequests.length,
    reqCountBeforeEdit,
    'Editar un filtro no debe disparar petición automática',
  )
  await clickConsultar()
  await esperarTexto('Filtros aplicados: Entidad: Usuario', 'filtro entidad aplicado')

  // Filtro solo desde
  const hoy = diaUtc()
  await setInput('#auditoria-entidad', '', 'HTMLSelectElement')
  await setInput('#auditoria-desde', hoy)
  await clickConsultar()
  await esperarTexto(`Filtros aplicados: Desde (UTC): ${hoy}`, 'filtro solo desde')

  // Filtro solo hasta
  await setInput('#auditoria-desde', '')
  await setInput('#auditoria-hasta', hoy)
  await clickConsultar()
  await esperarTexto(`Filtros aplicados: Hasta (UTC): ${hoy}`, 'filtro solo hasta')

  // Filtros combinados (usuarioId + entidad + desde + hasta)
  await setInput('#auditoria-usuario-id', adminYo.id)
  await setInput('#auditoria-entidad', 'Usuario', 'HTMLSelectElement')
  await setInput('#auditoria-desde', hoy)
  await setInput('#auditoria-hasta', hoy)
  await clickConsultar()
  await esperarTexto(
    `Filtros aplicados: Usuario: ${adminYo.id} · Entidad: Usuario · Fechas UTC: ${hoy} al ${hoy}`,
    'filtros combinados aplicados',
  )
  await hastaQue(
    () =>
      evalJs(
        `!document.body.innerText.includes('Consultando historial de auditoría') && document.body.innerText.includes(${JSON.stringify(estandarId)})`,
      ),
    'evento real DesactivarUsuario en filtros combinados',
  )

  // 6. Desplegar valores anterior y nuevo con teclado sin peticiones extra
  const reqCountBeforeExpand = auditRequests.length
  await evalJs(`(() => {
    const fila = [...document.querySelectorAll('tbody tr')].find((tr) =>
      tr.innerText.includes(${JSON.stringify(estandarId)})
    );
    const btn = fila.querySelector('button');
    btn.focus();
    btn.click();
  })()`)
  await esperarTexto('Valor anterior', 'detalle desplegado')
  assert.equal(
    auditRequests.length,
    reqCountBeforeExpand,
    'Desplegar valores no debe realizar ninguna petición HTTP adicional',
  )
  const detalleTexto = await evalJs(
    'document.querySelector(".auditoria-detalle-fila")?.innerText ?? ""',
  )
  assert.ok(detalleTexto.includes('Valor nuevo'), 'Debe mostrar Valor nuevo')
  assert.ok(detalleTexto.includes(estandarId), 'Debe conservar ID de entidad para trazabilidad')

  // 7. Resultado vacío (rango futuro)
  await setInput('#auditoria-usuario-id', '')
  await setInput('#auditoria-entidad', '', 'HTMLSelectElement')
  await setInput('#auditoria-desde', '2099-01-01')
  await setInput('#auditoria-hasta', '2099-01-01')
  await clickConsultar()
  await esperarTexto(
    'No hay registros de auditoría para los filtros aplicados.',
    'resultado vacío',
  )

  // 8. Teclado y validación de rango invertido
  await setInput('#auditoria-desde', '2026-12-10')
  await setInput('#auditoria-hasta', '2026-12-01')
  await evalJs(`(() => {
    const form = document.querySelector('form');
    form.requestSubmit();
  })()`)
  await esperarTexto(
    'La fecha Hasta debe ser igual o posterior a Desde.',
    'validación rango invertido',
  )
  const focoEnHasta = await evalJs(
    'document.activeElement?.id === "auditoria-hasta" && document.activeElement?.getAttribute("aria-invalid") === "true"',
  )
  assert.equal(focoEnHasta, true, 'El foco debe moverse al campo Hasta inválido')

  // 9. Simulación controlada en Chrome: valores con HTML nunca se interpretan como HTML
  await cdp.send('Fetch.enable', {
    patterns: [{ urlPattern: '*/api/auditoria*', requestStage: 'Request' }],
  })
  const unsubHtml = cdp.on('Fetch.requestPaused', async (params) => {
    const payload = [
      {
        id: '11111111-2222-4333-8444-555555555555',
        usuarioId: adminYo.id,
        accion: 'SubirDocumento',
        tipoEntidad: 'Documento',
        entidadId: '99999999-8888-4777-8666-555555555555',
        fechaUtc: '2026-12-01T00:00:00Z',
        valorAnterior: '<img src=x onerror="window.__auditXss=1">',
        valorNuevo: '<script>window.__auditXss=2</script><b>literal</b>',
      },
    ]
    await cdp.send('Fetch.fulfillRequest', {
      requestId: params.requestId,
      responseCode: 200,
      responseHeaders: [{ name: 'content-type', value: 'application/json' }],
      body: Buffer.from(JSON.stringify(payload)).toString('base64'),
    })
  })

  await setInput('#auditoria-desde', '')
  await setInput('#auditoria-hasta', '')
  await setInput('#auditoria-entidad', 'Documento', 'HTMLSelectElement')
  await clickConsultar()
  await esperarTexto('Subir documento', 'fila simulada con HTML')
  await evalJs('document.querySelector("tbody button").click()')
  await esperarTexto('<img src=x onerror="window.__auditXss=1">', 'HTML renderizado como texto')
  const xssResult = await evalJs(`({
    flag: window.__auditXss ?? null,
    imgs: document.querySelectorAll('.auditoria-tabla img').length,
    scripts: document.querySelectorAll('.auditoria-tabla script').length,
  })`)
  assert.deepEqual(xssResult, { flag: null, imgs: 0, scripts: 0 })
  unsubHtml()

  // 10. Presentación móvil (375x667 y 390x844) sin desbordamiento horizontal
  for (const [width, height] of [
    [375, 667],
    [390, 844],
  ]) {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 2,
      mobile: true,
    })
    await wait(100)
    const overflow = await evalJs(
      'document.documentElement.scrollWidth - window.innerWidth',
    )
    assert.ok(
      overflow <= 0,
      `Sin desbordamiento horizontal en ${width}x${height} (overflow=${overflow})`,
    )
  }
  await cdp.send('Emulation.clearDeviceMetricsOverride')

  // 11. Simulación controlada: respuesta tardía tras cambio de consulta y tras logout
  let heldA = null
  const unsubRace = cdp.on('Fetch.requestPaused', async (params) => {
    if (params.request.url.includes('entidad=SolicitudPermiso') && !heldA) {
      heldA = params.requestId
      return
    }
    await cdp.send('Fetch.continueRequest', { requestId: params.requestId })
  })

  await setInput('#auditoria-entidad', 'SolicitudPermiso', 'HTMLSelectElement')
  await clickConsultar()
  await hastaQue(() => heldA, 'petición A retenida')

  await setInput('#auditoria-entidad', 'Usuario', 'HTMLSelectElement')
  await clickConsultar()
  await hastaQue(
    () =>
      evalJs(
        `document.body.innerText.includes('Filtros aplicados: Entidad: Usuario') && !document.body.innerText.includes('Consultando historial de auditoría')`,
      ),
    'consulta B completada',
  )

  // Liberar petición A tardía (si AbortController ya la canceló en Chrome, se ignora Invalid InterceptionId)
  await cdp
    .send('Fetch.fulfillRequest', {
      requestId: heldA,
      responseCode: 200,
      responseHeaders: [{ name: 'content-type', value: 'application/json' }],
      body: Buffer.from('[]').toString('base64'),
    })
    .catch(() => {})
  await wait(200)
  const resumenTrasTardia = await evalJs(
    'document.querySelector("[data-testid=\'auditoria-filtros-aplicados\']")?.innerText ?? ""',
  )
  assert.ok(
    resumenTrasTardia.includes('Entidad: Usuario'),
    'La respuesta tardía A no debe sobrescribir la consulta B',
  )
  unsubRace()

  // Respuesta tardía tras logout
  let heldLogout = null
  const unsubLogout = cdp.on('Fetch.requestPaused', async (params) => {
    if (params.request.url.includes('entidad=Documento') && !heldLogout) {
      heldLogout = params.requestId
      return
    }
    await cdp.send('Fetch.continueRequest', { requestId: params.requestId })
  })
  await setInput('#auditoria-entidad', 'Documento', 'HTMLSelectElement')
  await clickConsultar()
  await hastaQue(() => heldLogout, 'petición retenida antes de logout')
  await evalJs('document.querySelector(".btn-logout").click()')
  await esperarTexto('Iniciar sesión', 'logout completado')
  await cdp
    .send('Fetch.fulfillRequest', {
      requestId: heldLogout,
      responseCode: 200,
      responseHeaders: [{ name: 'content-type', value: 'application/json' }],
      body: Buffer.from('[]').toString('base64'),
    })
    .catch(() => {})
  await wait(200)
  assert.equal(await evalJs('window.location.pathname'), '/login')
  assert.equal(
    await evalJs('document.body.innerText.includes("Historial de auditoría")'),
    false,
    'No deben filtrarse datos de auditoría tras logout',
  )
  unsubLogout()
  await cdp.send('Fetch.disable')

  assert.equal(consoleErrors.length, 0, `Errores de consola: ${consoleErrors.join('; ')}`)
  assert.equal(pageExceptions.length, 0, `Excepciones de página: ${pageExceptions.join('; ')}`)

  console.log('QA navegador Bloque 14 (auditoría): APROBADO')
} finally {
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.close()
  }
  if (target?.id) {
    await fetch(`${chrome}/json/close/${target.id}`).catch(() => {})
  }
  if (estandarId && !estandarDesactivado) {
    await api(`usuarios/${estandarId}/estado`, {
      method: 'PUT',
      token: adminToken,
      body: { activo: false },
    }).catch(() => {})
  }
  for (const token of tokens) {
    await api('sesiones', { method: 'DELETE', token, status: 204 }).catch(() => {})
  }
}
