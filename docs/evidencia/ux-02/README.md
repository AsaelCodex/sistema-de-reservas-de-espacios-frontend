# Evidencia visual — UX-02

Capturas antes y después tomadas en Google Chrome contra la API local de ReservaX (`127.0.0.1:5137` vía proxy de Vite) en escritorio (`1280×800`) y móvil (`375×812`). Ninguna captura incluye contraseñas, códigos de recuperación ni tokens reales de activación o sesión.

## Acceso público

### Iniciar sesión (`/login`)

- Escritorio (antes): [ux02-before-login-desktop.png](ux02-before-login-desktop.png)
- Escritorio (después): [ux02-after-login-desktop.png](ux02-after-login-desktop.png)
- Móvil (después): [ux02-after-login-mobile.png](ux02-after-login-mobile.png)

### Registro (`/registro`)

- Escritorio (antes): [ux02-before-registro-desktop.png](ux02-before-registro-desktop.png)
- Escritorio (después): [ux02-after-registro-desktop.png](ux02-after-registro-desktop.png)

### Activación de cuenta (`/activar`)

- Escritorio (antes, vista de confirmación con marcador ficticio): [ux02-before-activar-desktop.png](ux02-before-activar-desktop.png)
- Escritorio (después, vista de confirmación con marcador ficticio): [ux02-after-activar-desktop.png](ux02-after-activar-desktop.png)
- Escritorio (después, estado de activación exitosa sin token en la URL): [ux02-after-activar-exitosa-desktop.png](ux02-after-activar-exitosa-desktop.png)

### Recuperar contraseña (`/recuperar-contrasena`)

- Escritorio (antes): [ux02-before-recuperar-desktop.png](ux02-before-recuperar-desktop.png)
- Escritorio (después): [ux02-after-recuperar-desktop.png](ux02-after-recuperar-desktop.png)

### Restablecer contraseña (`/restablecer-contrasena`)

- Escritorio (antes): [ux02-before-restablecer-desktop.png](ux02-before-restablecer-desktop.png)
- Escritorio (después): [ux02-after-restablecer-desktop.png](ux02-after-restablecer-desktop.png)

## Perfil y preferencia de correo (`/perfil`)

- Escritorio (antes): [ux02-before-perfil-desktop.png](ux02-before-perfil-desktop.png)
- Escritorio (después): [ux02-after-perfil-desktop.png](ux02-after-perfil-desktop.png)
- Móvil (antes): [ux02-before-perfil-mobile.png](ux02-before-perfil-mobile.png)
- Móvil (después): [ux02-after-perfil-mobile.png](ux02-after-perfil-mobile.png)

## Resumen de verificación

- **Evidencia real contra la API en Docker:** registro con bloqueo síncrono de doble envío (1 sola petición) y sin inicio de sesión automático; rechazo `403` por cuenta inactiva en `/login`; apertura y recarga de `/activar?token=...` sin consumir el enlace hasta la confirmación explícita, limpieza de `?token` en la URL tras el canje y acceso posterior; rechazo `401` por credenciales incorrectas y acceso válido; perfil con identidad de solo lectura, refresco manual, guardado y persistencia real de la preferencia de correo; cambio de contraseña con invalidación de sesión y confirmación en `/login`; recuperación neutral, canje del código de 6 dígitos en `/restablecer-contrasena` sin inicio de sesión automático e inicio de sesión con la nueva contraseña; foco en el primer campo inválido, `autocomplete`, móvil (`375×812`) y zoom al 200 % (`640×400`) sin desbordamiento horizontal, con `0` errores de consola y `0` excepciones.
- **Evidencia simulada (CDP Fetch y pruebas unitarias):** rechazo `503` al guardar la preferencia de correo verificando que se conserva el último valor confirmado; respuesta `403` de cuenta bloqueada temporalmente en `/login`; pruebas unitarias de `sessionStore.test.ts` y `notificacionesService.test.ts` para respuestas tardías, cancelación y preservación de ceros iniciales en el código.
- **No verificado en vivo:** bloqueo temporal real de 15 minutos tras 5 intentos fallidos consecutivos contra la base de datos (cubierto por simulación controlada y pruebas unitarias para no dejar cuentas bloqueadas en el entorno local).
