import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { setTimeout as wait } from 'node:timers/promises'
import { randomUUID } from 'node:crypto'

const docker = (...args) => execFileSync('docker', ['exec','sistema-reservas-api-1', ...args], {encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()
const origin = 'http://127.0.0.1:5173'
const initial = { correo: docker('printenv','AdministradorInicial__Correo'), contraseña: docker('printenv','AdministradorInicial__Contrasena') }
const tag = randomUUID().slice(0,8)
const cuentas = ['actor','destino'].map(n => ({ nombre:'QA B11 '+n+' '+tag, correo:'qa.b11.'+n+'.'+tag+'@itla.edu.do', contraseña:'Qa'+randomUUID()+'9' }))
const api = (path, method='GET', body, token) => fetch(origin+path, {method, headers:{
  ...(body === undefined ? {} : {'Content-Type':'application/json'}),
  ...(token ? {Authorization:'Bearer '+token} : {}),
}, body: body === undefined ? undefined : JSON.stringify(body)})
const login = async ({correo, contraseña}) => api('/api/sesiones','POST',{correo,contraseña})
const loginAdmin = await login(initial)
assert.equal(loginAdmin.status,201,'Credencial administrativa local')
const {token:adminToken} = await loginAdmin.json()
const target = await (await fetch('http://127.0.0.1:9241/json/new?about:blank',{method:'PUT'})).json()
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((ok,fail)=>{ws.onopen=ok;ws.onerror=fail})
const pending = new Map()
let next = 0
ws.onmessage = ({data}) => {
  const message = JSON.parse(data)
  const request = pending.get(message.id)
  if (request) {
    pending.delete(message.id)
    message.error ? request.fail(new Error(request.method)) : request.ok(message.result)
  }
}
const cdp = (method, params={}) => new Promise((ok, fail) => {
  const id = ++next
  pending.set(id,{ok,fail,method})
  ws.send(JSON.stringify({id,method,params}))
})
const js = async (expression) => {
  const r = await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})
  if (r.exceptionDetails) throw new Error('Falló una operación en la página')
  return r.result.value
}
async function until(check, label, count=100) {
  for(let i=0;i<count;i++) {
    const r = await check()
    if(r) return r
    await wait(200)
  }
  throw new Error('Tiempo agotado: '+label)
}
const selector = (correo) => '.usuarios-lista li:has(button[aria-label$="'+correo+'"])'
const button = (correo, text) => selector(correo)+' button[aria-label^="'+text+'"]'
const element = (s) => 'document.querySelector('+JSON.stringify(s)+')'
const exists = s => js('!!'+element(s))
const click = s => js(element(s)+'.click()')
const content = s => js(element(s)+'?.innerText')
const focus = s => js(element(s)+'.focus()')
async function key(name, code) {
  for (const type of ['keyDown','keyUp']) {
    await cdp('Input.dispatchKeyEvent',{type,key:name,code:name,windowsVirtualKeyCode:code,
      ...(name === 'Enter' && type === 'keyDown' ? {text:'\r',unmodifiedText:'\r'} : {})})
  }
}
async function uiLogin(account) {
  await cdp('Page.navigate',{url:origin+'/login'})
  await until(()=>exists('form input[type=password]'),'login')
  await js('(async()=>{ const s = await import("/src/features/auth/sessionStore.ts"); await s.iniciarSesion('+JSON.stringify({correo:account.correo,contraseña:account.contraseña})+'); const r=await import("/src/app/router.ts"); r.navigateTo("/admin/usuarios") })()')
}
async function change(correo, label) {
  const trigger = button(correo,label)
  await until(()=>exists(trigger),'botón '+label)
  await click(trigger)
  assert.match(await content('dialog[open]'),new RegExp(correo.replaceAll('.','\\.')))
  await js('(()=>{const confirmar = document.querySelector("dialog button.btn-primary"); confirmar.click(); confirmar.click()})()')
}
const userIds = []
try {
  for(const cuenta of cuentas) {
    const alta = await api('/api/usuarios','POST',cuenta)
    assert.equal(alta.status,201,'Registro temporal')
    const enlace = await until(()=>{
      const texto = docker('sh','-c','for f in /app/correo-salida/*.eml; do if head -n 1 "$f" | grep -Fxq "To: $1"; then cat "$f"; fi; done','qa',cuenta.correo)
      return texto.match(/\/activar\?token=([^\s]+)/)?.[1]
    },'correo de activación')
    assert.equal((await api('/api/activaciones?token='+enlace)).status,200)
    const usuarios = await (await api('/api/usuarios','GET',undefined,adminToken)).json()
    userIds.push(usuarios.find(u=>u.correo===cuenta.correo).id)
  }
  await uiLogin(cuentas[0])
  await until(()=>exists('[data-testid=vista-acceso-denegado]'),'acceso denegado a Estándar')
  assert.equal(await exists('.usuarios-lista'),false)
  console.log('Estándar: acceso visual denegado.')
  await uiLogin(initial)
  await until(()=>exists(selector(cuentas[0].correo)),'listado real')
  assert.equal(await js(element(button(initial.correo,'Desactivar'))+'.disabled'),true)
  const users = await (await api('/api/usuarios','GET',undefined,adminToken)).json()
  const initialId = users.find(u=>u.correo===initial.correo).id
  assert.equal((await api('/api/usuarios/'+initialId+'/estado','PUT',{activo:false},adminToken)).status,403)
  console.log('Administrador: listado real y autodesactivación bloqueada en UI y API (403).')
  const trigger = button(cuentas[0].correo,'Cambiar rol a Administrador')
  await focus(trigger)
  await key('Enter',13)
  await until(()=>exists('dialog[open]'),'confirmación por teclado')
  assert.equal(await js('document.activeElement.textContent'),'Cancelar')
  await key('Escape',27)
  assert.equal(await js('document.activeElement === '+element(trigger)),true)
  assert.ok(await exists(trigger))
  await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
  assert.equal(await js('document.documentElement.scrollWidth <= innerWidth'),true)
  await click(trigger)
  assert.equal(await js('document.querySelector("dialog").getBoundingClientRect().width < innerWidth'),true)
  await key('Escape',27)
  await cdp('Emulation.clearDeviceMetricsOverride')
  await js('window.escriturasQA=0; const originalQA=window.fetch; window.fetch=(...args)=>{ if(args[1]?.method==="PUT") window.escriturasQA++; return originalQA(...args) }')
  await change(cuentas[0].correo,'Cambiar rol a Administrador')
  await until(()=>exists(button(cuentas[0].correo,'Cambiar rol a Estándar')),'rol asignado')
  assert.equal(await js('window.escriturasQA'),1)
  console.log('Escritorio y 390 px: foco inicial y retorno con Escape, cancelación y doble confirmación con un solo PUT.')
  const destinoLogin = await login(cuentas[1])
  assert.equal(destinoLogin.status,201)
  const {token:destinoToken} = await destinoLogin.json()
  await change(cuentas[1].correo,'Desactivar')
  await until(()=>exists(button(cuentas[1].correo,'Activar')),'desactivación')
  assert.equal((await api('/api/usuarios/yo','GET',undefined,destinoToken)).status,401)
  await change(cuentas[1].correo,'Activar')
  await until(()=>exists(button(cuentas[1].correo,'Desactivar')),'reactivación')
  const nuevoLogin = await login(cuentas[1])
  assert.equal(nuevoLogin.status,201)
  const {token:antesReset} = await nuevoLogin.json()
  await change(cuentas[1].correo,'Solicitar restablecimiento')
  await until(async()=> (await content('[data-testid="alerta-exito-usuarios"]'))?.includes('Se encoló un correo'),'resultado de restablecimiento')
  const identidad = await api('/api/usuarios/yo','GET',undefined,antesReset)
  const anterior = await login(cuentas[1])
  console.log('Restablecimiento: UI informa encolado; sesión previa HTTP '+identidad.status+'; contraseña anterior HTTP '+anterior.status+'.')
  if(anterior.status===201) await api('/api/sesiones','DELETE',undefined,(await anterior.json()).token)
  assert.equal(identidad.status,401,'La sesión previa debe quedar revocada')
  assert.equal(anterior.status,401,'La contraseña anterior debe quedar bloqueada')
  await uiLogin(cuentas[0])
  await until(()=>exists(button(cuentas[0].correo,'Cambiar rol a Estándar')),'administrador temporal')
  await change(cuentas[0].correo,'Cambiar rol a Estándar')
  await until(()=>exists('[data-testid=vista-acceso-denegado]'),'retiro del panel tras cambiar el rol propio')
  assert.equal(await exists('.usuarios-lista'),false)
  assert.equal(await exists('a[href="/admin/usuarios"]'),false)
  console.log('Cambio de rol propio: desaparecen listado, controles y navegación administrativa.')
} finally {
  for(const id of userIds) {
    const r=await api('/api/usuarios/'+id+'/estado','PUT',{activo:false},adminToken)
    console.log('Desactivación de cuenta temporal HTTP '+r.status)
  }
  await api('/api/sesiones','DELETE',undefined,adminToken)
  ws.close()
  await fetch('http://127.0.0.1:9241/json/close/'+target.id)
}
