# Evidencia visual — UX-04

Capturas antes y después tomadas en Google Chrome contra la API local de ReservaX (`127.0.0.1:5137` vía proxy de Vite) en escritorio (`1280×800`) y móvil (`375×812`). Ninguna captura incluye contraseñas, tokens de sesión ni códigos de recuperación.

## Gestión de permisos (`/admin/permisos`)

- Escritorio (antes): [ux04-before-admin-permisos-desktop.png](ux04-before-admin-permisos-desktop.png)
- Escritorio (después): [ux04-after-admin-permisos-desktop.png](ux04-after-admin-permisos-desktop.png)
- Móvil (antes): [ux04-before-admin-permisos-mobile.png](ux04-before-admin-permisos-mobile.png)
- Móvil (después): [ux04-after-admin-permisos-mobile.png](ux04-after-admin-permisos-mobile.png)

## Gestión de reservas (`/admin/reservas`)

- Escritorio (antes): [ux04-before-admin-reservas-desktop.png](ux04-before-admin-reservas-desktop.png)
- Escritorio (después, viewport `1280×800`): [ux04-after-admin-reservas-desktop.png](ux04-after-admin-reservas-desktop.png)
- Escritorio (después, detalle desplegable de IDs): [ux04-after-admin-reservas-desktop-ids.png](ux04-after-admin-reservas-desktop-ids.png)
- Móvil (antes): [ux04-before-admin-reservas-mobile.png](ux04-before-admin-reservas-mobile.png)
- Móvil (después, viewport `375×812`): [ux04-after-admin-reservas-mobile.png](ux04-after-admin-reservas-mobile.png)

## Usuarios (`/admin/usuarios`)

- Escritorio (antes): [ux04-before-admin-usuarios-desktop.png](ux04-before-admin-usuarios-desktop.png)
- Escritorio (después): [ux04-after-admin-usuarios-desktop.png](ux04-after-admin-usuarios-desktop.png)
- Móvil (antes): [ux04-before-admin-usuarios-mobile.png](ux04-before-admin-usuarios-mobile.png)
- Móvil (después): [ux04-after-admin-usuarios-mobile.png](ux04-after-admin-usuarios-mobile.png)

## Cola de correos (`/admin/correos`)

- Escritorio (antes): [ux04-before-admin-correos-desktop.png](ux04-before-admin-correos-desktop.png)
- Escritorio (después, viewport `1280×800`): [ux04-after-admin-correos-desktop.png](ux04-after-admin-correos-desktop.png)
- Móvil (antes): [ux04-before-admin-correos-mobile.png](ux04-before-admin-correos-mobile.png)
- Móvil (después, viewport `375×812` — botón «Actualizar listado»): [ux04-after-admin-correos-mobile.png](ux04-after-admin-correos-mobile.png)
- Móvil (después, viewport `375×812` — estado «Actualizando...»): [ux04-after-admin-correos-mobile-loading.png](ux04-after-admin-correos-mobile-loading.png)

## Auditoría (`/admin/auditoria`)

- Escritorio (antes): [ux04-before-admin-auditoria-desktop.png](ux04-before-admin-auditoria-desktop.png)
- Escritorio (después): [ux04-after-admin-auditoria-desktop.png](ux04-after-admin-auditoria-desktop.png)
- Móvil (antes): [ux04-before-admin-auditoria-mobile.png](ux04-before-admin-auditoria-mobile.png)
- Móvil (después): [ux04-after-admin-auditoria-mobile.png](ux04-after-admin-auditoria-mobile.png)

## Resumen de verificación

- **Evidencia real contra la API local (`127.0.0.1:5137` vía proxy Vite):**
  - **Cuenta temporal `Estandar` (registrada por HTTP y activada vía `.eml`, desactivada al finalizar):**
    - `0` enlaces administrativos visibles en navegación; acceso directo a `/admin/permisos` muestra `AccessDeniedView` sin jerga ni códigos `RD`/`403`; ruta inexistente muestra `NotFoundView` comprensible.
    - **Pendiente de UX-03 — Creación de reserva sin permiso (`/reservas/nueva`):** rechazo real `403` (`permiso_requerido`), conservación de sesión y del formulario, y enlace visible «Ir a Mis permisos».
    - **Pendiente de UX-03 — Reportes personales (`/reportes`):** ambos reportes (`Solicitudes de permisos por estado` y `Reservas por espacio`) en alcance personal devolvieron resultados vacíos (`0`) acordes a la cuenta temporal, sin incluir registros globales ni de otros usuarios.
  - **Cuenta `Administrador` inicial:**
    - `/admin/permisos`: presentación de «Crear reservas» (sin exponer `CrearReserva`), resolución real de nombre/correo conservando IDs de solicitud y solicitante, foco inicial seguro en «Cancelar» al aprobar, cierre con `Escape` devolviendo el foco al botón de fila, aprobación real (`Aplicada`), validación local de motivo vacío al rechazar y rechazo real con motivo (`Rechazada`).
    - `/admin/reservas`: foco inicial seguro en «Volver sin cambios», cierre con `Escape` devolviendo foco, transiciones reales `Solicitada -> Confirmada` y `Confirmada -> Finalizada`, preservando fechas/horarios de calendario y evaluación climática bajo demanda.
    - `/admin/usuarios`: autodesactivación deshabilitada en la propia cuenta, diálogo de confirmación con foco inicial en «Cancelar» y consecuencias explícitas por operación, promoción real `Estandar -> Administrador` en cuenta temporal, solicitud real de restablecimiento de contraseña poniendo el correo en cola y desactivación posterior de cuentas temporales.
    - `/admin/correos`: consulta de listado y detalle con actualización independiente, identificador de correo dentro del detalle, leyenda fiel sobre el estado `Enviado` (sin garantizar recepción en buzón) y cierre del detalle con `Escape` devolviendo el foco.
    - `/admin/auditoria`: filtro por entidad (`Usuario`), aviso visible cuando los filtros editados difieren de los aplicados, expansión local del detalle mostrando los tres IDs de trazabilidad y los valores anterior/nuevo literales sin transformación ni interpretación HTML.
  - **Cambio de rol propio sin comprometer al Administrador inicial:**
    - Con una cuenta temporal promovida a `Administrador`, al cambiar su propio rol a `Estándar`, el diálogo advirtió la pérdida inmediata de acceso administrativo y, tras confirmar, la sesión actualizó su insignia a `Estándar`, retiró los `5` enlaces administrativos y presentó `AccessDeniedView`.
  - **Revisión transversal:** `0` errores de consola, `0` excepciones no controladas, ausencia de `/api/`, `RF-XX`, `RD-XX`, `Bloque XX`, `DTO` y `TimeSpan` en las cinco pantallas administrativas, `AccessDeniedView` y `NotFoundView`, y `0` desbordamientos horizontales en escritorio (`1280×800`), móvil (`375×812`) y zoom al 200 % (`640×400`).
- **Evidencia simulada (intercepción controlada CDP Fetch y pruebas unitarias):**
  - Respuesta `404` simulada en `GET /api/correos/{id}` verificando el mensaje controlado «El correo solicitado no existe.» en el panel de detalle.
  - Prueba controlada de longitudes máximas en `/admin/reservas` (espacio de 200 caracteres, nombre y correo extensos y horarios con 7 dígitos fraccionarios `09:00:00.1234567` / `11:30:59.9876543`): `Espacio` (`152 px`) y `Solicitante` (`176 px`) se mantienen legibles, las fracciones se conservan íntegras en dos líneas, la tabla permite desplazamiento horizontal interno y la página mantiene `0` desbordamiento horizontal en `1280 px`, `375 px` y zoom al `200 %`.
  - Prueba controlada del estado de carga en `/admin/correos` a `375 px`: tanto «Actualizar listado» como «Actualizando...» caben íntegros dentro del botón (`scrollWidth === clientWidth`, `307 px`, sin recorte ni desbordamiento).
  - Suite de 104 pruebas unitarias (`npm test`) cubriendo doble envío, respuestas tardías, concurrencia, `403`/`404`/`409`/`5xx`, precisión de horarios y preservación textual de valores auditados.
- **Limitaciones y alcances fuera de esta fase:**
  - `RF-NEG-01` (cuatro entidades relacionadas de negocio y catálogo/disponibilidad de espacios) sigue pendiente en el backend; completar el rediseño UX no certifica ese requisito.
