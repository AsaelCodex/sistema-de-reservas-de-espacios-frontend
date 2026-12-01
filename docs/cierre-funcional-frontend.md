# Cierre funcional de la primera fase — Frontend de ReservaX

* **Fecha de corte:** 30 de noviembre de 2026
* **Estado del cierre (alcance original de 13 bloques):** Validado, pendiente de PR
* **Rama de cierre:** `chore/frontend-functional-closure` (creada desde `main` actualizado)
* **Commit de referencia del frontend (`main`):** `e12059c88ad8ed56a93e641eef30ce2297037f5f` (`Merge pull request #16 from AsaelCodex/feature/frontend-reports`, que integra los PR #1 a #16 correspondientes a base, login y los 13 bloques del plan)
* **Commit de referencia del backend (`main`):** `5118e185469a1e1d32f69810ef1702def5e1e4f8` (`Merge pull request #57 from AsaelCodex/feature/activacion-frontend`, repositorio hermano `sistema-de-reservas-de-espacios`, contenedor en ejecución `sistema-reservas-api-1` en `127.0.0.1:5137`)

---

## 1. Resumen ejecutivo y conclusión de cierre

* **¿Puede cerrarse la primera fase (alcance original de los 13 bloques del plan)?** **Sí: el alcance original de los 13 bloques queda marcado como “Validado, pendiente de PR”**, conservando explícitamente los límites de evidencia documentados en §6. No se detectaron defectos bloqueantes en las 17 rutas ni en los flujos implementados.
* **¿Significa "13 bloques implementados" que todos los requisitos oficiales del curso están cumplidos?** **No.** El contraste contra `docs/Requerimientos_Core_PIII.pdf`, `docs/requerimientos-core.md` y el backend vigente `5118e18` distingue claramente:
  * **Requisito oficial pendiente en el frontend (ya expuesto por el backend `5118e18`):** consulta de auditoría administrativa (`RF-AUD-07`, `GET /api/auditoria`).
  * **Dependencia oficial pendiente en el backend:** `RF-NEG-01` (actualmente solo persiste 1 entidad de negocio, `Reserva`, con `Espacio` textual en lugar de 4 entidades relacionadas).
  * **Limitaciones del contrato vigente (no son requisitos incumplidos):** características convenientes para la interfaz pero no exigidas por los requisitos oficiales —como paginación o filtros remotos en listados, nombre/correo del propietario en `GET /api/reservas`, campos de resolución en listados de solicitudes o permisos efectivos en `GET /api/usuarios/yo`— se documentan aparte para no confundirlas con incumplimientos.
  * **Límites de evidencia (verificaciones no ejecutadas en vivo sin alterar datos ni configuración):** vencimientos temporales reales, bloqueo de 15 minutos tras 5 intentos fallidos, fallos SMTP / 3 reintentos reales, contención real de `sp_getapplock` (`503`), fallos reales `502`/`503`/`504` de WeatherAPI y pronóstico `200 OK` en la fecha del entorno de prueba (`2026-11-30`).
* **Siguiente fase:** el rediseño visual y la simplificación de textos (retirando endpoints, términos técnicos de DTO y códigos `RF-XX`/`RD-XX` visibles en pantalla) quedan planificados como fase siguiente, junto con la decisión de incorporar la pantalla de consulta de auditoría (`GET /api/auditoria`) si se incluye antes de la entrega final.

---

## 2. Estado de rutas declaradas

Todas las **17 rutas** declaradas en `src/app/router.ts` (`DEFINICIONES_RUTAS`) están enlazadas en `src/App.tsx` a sus vistas implementadas:

* **Públicas (5):** `/login`, `/registro`, `/activar`, `/recuperar-contrasena`, `/restablecer-contrasena`.
* **Autenticadas (8):** `/`, `/perfil`, `/permisos`, `/reservas`, `/reservas/nueva`, `/documentos`, `/notificaciones`, `/reportes`.
* **Administrativas (4):** `/admin/permisos`, `/admin/reservas`, `/admin/usuarios`, `/admin/correos`.

**Rutas pendientes o simuladas expuestas como disponibles:** **0**. `PendingRouteView.tsx` permanece únicamente como fallback defensivo inalcanzable para el catálogo actual de rutas. Ninguna pantalla presenta datos mock ni funciones sin respaldo real en la API.

---

## 3. Matriz de los 13 bloques implementados

> **Criterio de evidencia:** se distingue explícitamente la **evidencia histórica** (registrada al cerrar cada PR en `docs/ReservaX_Plan_Frontend.md`) de la **verificación ejecutada ahora** (corrida integrada del 30 de noviembre de 2026 sobre `e12059c` y backend `5118e18`).

| Bloque | Rama / PR integrado | Alcance implementado | Evidencia histórica | Verificación ejecutada ahora (30/11/2026) | Limitaciones y pendientes |
| --- | --- | --- | --- | --- | --- |
| **01. Navegación y contratos** | `feature/frontend-navigation` (PR #4) | Layout autenticado adaptable, identidad (`id`, `nombre`, `correo`, `rol`), catálogo de 17 rutas públicas/autenticadas/admin, vistas 403 y 404, contrato consolidado. | 26 pruebas Node, Chrome contra API local (`5137`), teclado y 375 px. | `router.test.ts` y `sessionStore.test.ts` en `npm test`; en navegador: redirección sin sesión, 403 en rutas admin para Estándar, 404 en ruta inexistente, `history.back()`/`forward()`, recarga completa (`F5`) reiniciando sesión en memoria, 375 px sin desbordamiento. | Sesión solo en memoria por diseño; `PendingRouteView.tsx` sin uso activo (limpieza opcional). |
| **02. Registro y activación** | `feature/frontend-registration` (PR #5) | `/registro` (`POST /api/usuarios`), `/activar?token=...` (`GET /api/activaciones?token=...` con confirmación explícita y limpieza de `?token`) y reenvío (`POST /api/activaciones/reenviar`). | 33 pruebas Node, Chrome + Docker `.eml`: registro, 409 duplicado, 403 sin activar, canje, reutilización, reenvío neutral. | `sessionStore.test.ts` en `npm test`; en navegador contra API real: registro en `/registro`, lectura de enlace en `.eml`, canje explícito en `/activar?token=...`, limpieza de `?token` en URL y login posterior. | Token vencido por tiempo no ejecutado en vivo (simulado en pruebas); entorno local usa `.eml` sin SMTP externo. |
| **03. Recuperación de contraseña** | `feature/frontend-password-recovery` (PR #6) | `/recuperar-contrasena` (`POST /api/recuperacion-contrasena` neutral) y `/restablecer-contrasena` (`POST /api/recuperacion-contrasena/cambio` con `contrasenaNueva` sin `ñ`). | 37 pruebas Node, Chrome + Docker `.eml`: solicitud neutral, código inválido/válido/reutilizado, 401 en sesión previa. | `sessionStore.test.ts` en `npm test`; en navegador contra API real: solicitud en `/recuperar-contrasena`, obtención de código desde `.eml` (sin exponerlo), canje en `/restablecer-contrasena`, rechazo `401` de contraseña anterior y login con nueva contraseña. | Código vencido tras 30 min no ejecutado en vivo (cubierto en pruebas simuladas y backend). |
| **04. Perfil y contraseña propia** | `feature/frontend-profile` (PR #7) | `/perfil` con identidad de solo lectura (`GET /api/usuarios/yo`) y cambio de contraseña propia (`PUT /api/usuarios/yo/contrasena` con claves con `ñ`) limpiando sesión local. | 41 pruebas Node, Chrome + Docker: 400 actual incorrecta conserva sesión, 200 invalida sesión local y paralela, 375 px. | `sessionStore.test.ts` en `npm test`; en navegador contra API real: consulta `/perfil`, cambio de contraseña propia, redirección a `/login`, rechazo `401` de contraseña anterior, 375 px sin desbordamiento. | La API no expone edición de nombre ni correo (comportamiento esperado por contrato). |
| **05. Solicitudes de permisos** | `feature/frontend-permissions` (PR #8) | `/permisos` (`POST /api/solicitudes-permisos` `{ permiso: "CrearReserva" }`, `GET /mias`) y `/admin/permisos` (`GET /pendientes`, `PUT /aprobar`, `PUT /rechazar` con motivo), bloqueo de auto-resolución. | 46 pruebas Node, Chrome + Docker: creación, 409 duplicado, 400 ya otorgado, aprobación a `Aplicada`, rechazo con motivo, 403 auto-resolución, 409 concurrencia. | `permisosService.test.ts` en `npm test`; en navegador contra API real: solicitud por Estándar en `/permisos`, 403 en `/admin/permisos` para Estándar, aprobación por Administrador distinto en `/admin/permisos`, 375 px sin desbordamiento. | Proyección de listados no devuelve `motivoRechazo`, `aprobadorId` ni `resueltaEn` tras recarga (limitación del contrato vigente); identidad no lista permisos efectivos. |
| **06. Reservas propias** | `feature/frontend-reservations` (PR #9) | `/reservas` (`GET /api/reservas/mias`, cancelación `PUT /cancelar`) y `/reservas/nueva` (`POST /api/reservas` con `espacio` texto, fecha calendario y `TimeSpan`). | 55 pruebas Node, API real + Chrome headless: 403 sin permiso con enlace a `/permisos`, creación 201, 409 solapamiento, cancelación, aislamiento, precisión `TimeSpan` 7 dígitos. | `reservasService.test.ts` en `npm test`; en navegador contra API real: creación en `/reservas/nueva`, aparición en `/reservas` como `Solicitada`, aislamiento verificado frente a cuenta B, 375 px sin desbordamiento. | `espacio` es texto libre sin catálogo ni disponibilidad pública (`RF-NEG-01`); `503` por contención de `sp_getapplock` cubierto solo en pruebas simuladas. |
| **07. Administración de reservas** | `feature/frontend-reservations-admin` (PR #10) | `/admin/reservas` (`GET /api/reservas`) y transiciones `PUT /confirmar`, `/rechazar`, `/cancelar` y `/finalizar` sin cuerpo JSON, con confirmación previa y recarga. | 59 pruebas Node, API real + Chrome headless + revisión manual del usuario: 403 Estándar, todas las transiciones, terminales sin acciones, 409 concurrente. | `reservasService.test.ts` en `npm test`; en navegador contra API real: confirmación de reserva `Solicitada -> Confirmada` en `/admin/reservas`, actualización visible, 375 px sin desbordamiento. | Listado global no devuelve nombre/correo del solicitante ni filtros/paginación en servidor; `/rechazar` y `/cancelar` no aceptan motivo en backend. |
| **08. Evaluación climática** | `feature/frontend-weather` (PR #11) | Panel bajo demanda en `/reservas` y `/admin/reservas` consumiendo `GET /api/reservas/{id}/evaluacion-climatica`, manejo de `422` y sanitización `5xx`. | 62 pruebas Node, API real + Chrome + revisión manual: 200 pronóstico real (propietario y admin), 403 ajeno, 404, 422 fecha pasada/fuera de horizonte, 0 llamadas automáticas. | `reservasService.test.ts` en `npm test`; en navegador contra API real: consulta bajo demanda en `/reservas` respondió `422` controlado (fecha del entorno `2026-11-30` fuera del horizonte real de WeatherAPI) sin modificar el estado de la reserva. | Ubicación única de recinto en backend; `200 OK` no repetible cuando la fecha del sistema difiere del horizonte real del proveedor; `502`/`503`/`504` cubiertos en pruebas simuladas. |
| **09. Documentos** | `feature/frontend-documents` (PR #12) | `/documentos` (`GET`, `POST` multipart `archivo`, `GET /{id}/contenido` Blob y `DELETE /{id}` lógico con confirmación), extensión de `httpClient`. | 73 pruebas Node, API real + Chrome headless: subida, descarga comparando bytes, 403 ajeno, 413 límite 10 MiB, borrado 204, 375 px, teclado. | `documentosService.test.ts` y `httpClient.test.ts` en `npm test`; en navegador contra API real: subida, listado, aislamiento verificado con cuenta B, eliminación lógica (`204`) desapareciendo del listado, 375 px. | Asociación opcional documento-reserva (`RF-NEG-10`) no implementada en contrato; `413` y `503` cubiertos en evidencia histórica/pruebas simuladas. |
| **10. Notificaciones y preferencia de correo** | `feature/frontend-notifications` (PR #13) | `/notificaciones` (`GET /api/notificaciones?leida=...`, `PUT /{id}/leida`) y sección de preferencia en `/perfil` (`GET`/`PUT /api/usuarios/yo/notificaciones-correo`). | 80 pruebas Node, Chrome + API real: 4 tipos de eventos, 403 ajeno, filtros, marcado idempotente, persistencia de preferencia, 375 px y teclado. | `notificacionesService.test.ts` en `npm test`; en navegador contra API real: recepción de `SolicitudPermisoCreada` (Admin), `SolicitudPermisoAprobada` (Estándar, marcada leída) y `ReservaConfirmada` (Estándar), cambio de preferencia en `/perfil`, 375 px. | Refresco manual explícito (tiempo real/WebSockets fuera de alcance); solo cubre los 4 tipos emitidos por el backend. |
| **11. Administración de usuarios** | `feature/frontend-users-admin` (PR #14) | `/admin/usuarios` (`GET /api/usuarios`, `PUT /{id}/rol`, `PUT /{id}/estado`, `PUT /{id}/contrasena`), confirmación modal, bloqueo de autodesactivación y actualización de rol propio. | 86 pruebas Node, Chrome + API real (`tests/admin-usuarios.browser.mjs`): 403 Estándar y autodesactivación, cambio de rol propio, desactivación/reactivación, reset forzado, teclado, 390 px. | `usuariosService.test.ts` en `npm test` + ejecución completa de `node tests/admin-usuarios.browser.mjs` contra Chrome y API real (aprobado: 403, cambio de rol propio, desactivación con 401, reactivación, reset forzado con 401 en sesión y contraseña anterior, Enter/Escape, 390 px). | Entrega SMTP externa no verificada (usa `.eml`); consulta de la fila de auditoría `ForzarRestablecimiento` depende de integrar `/api/auditoria` en frontend. |
| **12. Cola de correos** | `feature/frontend-mail-queue` (PR #15) | `/admin/correos` (`GET /api/correos`, `GET /api/correos/{id}`), metadatos, estado, intentos, fechas, mensaje público de error, refresco manual, leyenda de estados y panel de detalle. | 92 pruebas Node, Chrome + API real: 403 Estándar, listado y detalle `Enviado`, 404 con `{ error }`, Enter/Escape, 390 px. | `correosService.test.ts` en `npm test`; en navegador contra API real: 403 para Estándar, listado y apertura de detalle para Administrador en `/admin/correos`, 375 px. | Límite de 200 registros en listado del servidor (limitación del contrato); sin filtros locales implementados; estado `Fallido` y 3 reintentos cubiertos por pruebas simuladas sin provocar fallos SMTP. |
| **13. Reportes** | `feature/frontend-reports` (PR #16) | `/reportes` (`GET /api/reportes/solicitudes-por-estado` y `GET /api/reportes/reservas-por-espacio` con `desde`/`hasta`), alcance personal/global y tablas accesibles. | 97 pruebas Node, Chrome + API real (`tests/reportes.browser.mjs`): ambos alcances, totales, ticks 7 dígitos, redondeo, vacíos, 400/401, Enter/Tab, 390 px. | `reportesService.test.ts` en `npm test` + ejecución completa de `node tests/reportes.browser.mjs` + verificación integrada en el recorrido temporal en navegador (solicitud `Aplicada` y reserva `Confirmada` reflejadas en ambos reportes). | Sin gráficos de barras implementados (las tablas accesibles cubren los reportes); extremo `9999-12-31`, medianoche UTC exacta, `403`, red y `5xx` cubiertos mediante pruebas simuladas y contraste con backend. |

---

## 4. Contraste de requisitos oficiales, contrato y backend vigente (`5118e18`)

### 4.1 Revisión específica solicitada

1. **Auditoría (`RF-AUD-01` a `RF-AUD-07`):**
   * **Qué exige el requisito oficial (`Requerimientos_Core_PIII.pdf` pp. 6-7):** registro inmutable con usuario, acción, entidad, identificador, fecha/hora, valor anterior y valor nuevo (`RF-AUD-01`, `RF-AUD-06`); auditar resoluciones de permisos (`RF-AUD-02`), subida/eliminación de documentos (`RF-AUD-03`), cambios de rol (`RF-AUD-04`) y restablecimientos de contraseña (`RF-AUD-05`); y **consulta filtrable por usuario, entidad y rango de fechas reservada al Administrador (`RF-AUD-07`)**.
   * **Qué expone actualmente el backend (`5118e18`):** **sí está implementada y expuesta** en `AuditoriaController.cs` (`GET /api/auditoria`, `[RequiereRol(NivelOperacion.Administrador)]`) mediante `ConsultaHistorialAuditoriaService` y `DbSet<RegistroAuditoria> HistorialAuditoria`, con query params opcionales `usuarioId` (GUID formato `D`), `entidad` (`Documento`, `SolicitudPermiso`, `Usuario`), `desde` y `hasta` (`YYYY-MM-DD`, días UTC). Comprobado en vivo el 30/11/2026: `200 OK` para Administrador (94 registros reales) y `403 Forbidden` para Estándar.
   * **Qué cubre el frontend:** **no está implementada.** Ninguna ruta ni servicio consume `GET /api/auditoria` porque el plan original de 13 bloques partió de una versión anterior del backend sin este controlador.
   * **Clasificación:** **Requisito pendiente** (en frontend; ya no es dependencia bloqueada por el backend).

2. **Historial:**
   * **Qué exige el requisito oficial:** en el PDF y en el backend vigente, el término corresponde al **historial de auditoría** (`ConsultaHistorialAuditoriaService` / `HistorialAuditoria`, `RF-AUD-01` a `RF-AUD-07`) y a la consulta de solicitudes propias (`RF-GP-02` / D-GP-04). No existe un requisito separado de historial de transiciones de reserva.
   * **Qué expone el backend y qué cubre el frontend:** el historial de auditoría está expuesto en `GET /api/auditoria` y pendiente en frontend; el historial de solicitudes propias está cubierto en `/permisos` (`GET /api/solicitudes-permisos/mias`). Que la proyección de listado omita `motivoRechazo`, `aprobadorId` y `resueltaEn` tras recarga es una **limitación del contrato vigente** (los datos sí se persisten y se devuelven en la resolución, pero el listado no los proyecta), no un requisito incumplido por sí mismo.

3. **Delegación:**
   * **Qué exige el requisito oficial:** ni `docs/Requerimientos_Core_PIII.pdf` ni `docs/requerimientos-core.md` contienen requisitos funcionales de delegación de permisos o aprobaciones (el término "delegar" en el PDF se refiere únicamente a delegar la implementación de piezas al agente de IA).
   * **Qué expone el backend y qué cubre el frontend:** no existe entidad ni endpoint de delegación en `5118e18`, ni pantalla en el frontend. No constituye brecha ni pendiente funcional.

4. **Restablecimiento forzado por Administrador (`RF-CA-13`):**
   * **Estado contrastado en `5118e18`:** la limitación histórica quedó superada. `PUT /api/usuarios/{id}/contrasena` (`RestablecerContrasenaService`) marca el restablecimiento pendiente, bloquea el login con la credencial anterior, revoca sesiones activas, encola el código y registra auditoría `ForzarRestablecimiento`. Verificado en vivo mediante `tests/admin-usuarios.browser.mjs` (sesión previa `401` y contraseña anterior `401`).
   * **Salvedad operativa:** la entrega a un buzón externo depende del transporte SMTP configurado (**verificación pendiente** en entorno con SMTP real).

5. **Cuatro entidades relacionadas del negocio (`RF-NEG-01`):**
   * **Estado contrastado en `5118e18`:** `AppDbContext.cs` persiste 10 `DbSet` del Core y **solo 1 `DbSet` de negocio (`Reservas`)**, donde `Espacio` sigue siendo texto (`EspacioReserva`, hasta 200 caracteres). No existen 4 entidades de negocio relacionadas en el modelo de datos ni catálogo/disponibilidad de espacios.
   * **Clasificación:** **Dependencia del backend**.

6. **Contraste `Requerimientos_Core_PIII.pdf` vs. `docs/requerimientos-core.md`:**
   * El PDF oficial incluye `RF-CA-01` a `RF-CA-13`; `docs/requerimientos-core.md` agrega `RF-CA-14` a `RF-CA-22` (política de contraseña, activación, reenvío, cierre de sesión, bloqueo tras 5 fallos, desactivación/reactivación, listado de usuarios y cambio de contraseña propia), todos implementados en el backend `5118e18` y cubiertos por el frontend.

### 4.2 Tabla de diferencias clasificadas

> **Distinción importante:** las limitaciones del contrato HTTP que solo afectan conveniencia de la interfaz (por ejemplo, paginación remota, filtros en servidor o incluir nombre/correo del propietario en un listado) **no constituyen requisitos oficiales incumplidos** y se separan de los requisitos pendientes (`RF-AUD-07`, `RF-NEG-01`).

| Categoría | Elemento / Requisito | Detalle y origen |
| --- | --- | --- |
| **Defecto del alcance implementado** | *(Ninguno detectado)* | Los 13 bloques implementados pasaron pruebas unitarias, lint, build y regresión integrada en navegador sin defectos bloqueantes. |
| **Requisito pendiente (frontend)** | Consulta de auditoría (`RF-AUD-07`) | El backend `5118e18` ya expone `GET /api/auditoria` (comprobado `200` Admin / `403` Estándar), pero el frontend no tiene ruta ni vista para consultarla. |
| **Dependencia pendiente del backend** | Cuatro entidades de negocio relacionadas (`RF-NEG-01`) | `AppDbContext` solo persiste `Reservas` con `Espacio` textual; falta el modelo persistido de cuatro entidades relacionadas en el módulo de negocio. |
| **Limitación del contrato (no es requisito incumplido)** | Campos de resolución en listados de solicitudes | `GET /api/solicitudes-permisos/mias` y `/pendientes` no proyectan `motivoRechazo`, `aprobadorId` ni `resueltaEn` tras recarga (sí se persisten y `PUT /rechazar` devuelve `motivo` en la operación). |
| **Limitación del contrato (no es requisito incumplido)** | Permisos efectivos en `GET /api/usuarios/yo` | No devuelve capacidades concedidas (`CrearReserva`); el frontend informa `403` al intentar crear reservas sin permiso. |
| **Limitación del contrato (no es requisito incumplido)** | Proyección y filtros en `GET /api/reservas` y `GET /api/correos` | `GET /api/reservas` devuelve `usuarioId` sin nombre/correo del propietario ni paginación/filtros remotos (y `/rechazar` o `/cancelar` no reciben motivo); `GET /api/correos` limita a 200 registros. Son decisiones/límites del contrato actual, no requisitos obligatorios incumplidos. |
| **Verificación pendiente** | Escenarios dependientes de reloj, SMTP o contención | Vencimiento real de tokens/códigos, bloqueo 15 min por 5 fallos (`RF-CA-19`), estado `Fallido` SMTP tras 3 reintentos (`RF-NOT-10`), `503` por `sp_getapplock`, `502`/`503`/`504` reales de WeatherAPI y pronóstico `200 OK` en la fecha real del entorno. |
| **Mejora opcional** | Simplificación de textos y experiencia de usuario (siguiente fase) | Retirar exposición de endpoints `/api/...`, términos técnicos (`UTC`, `TimeSpan`, `Bloque XX`), códigos `RF-XX`/`RD-XX` y GUIDs crudos en las pantallas; rediseño visual y retiro opcional de `PendingRouteView.tsx`. |

---

## 5. Resultados de la regresión integrada ejecutada (30/11/2026)

### 5.1 Verificaciones automatizadas locales

| Comando | Resultado | Detalle |
| --- | --- | --- |
| `npm test` | **Aprobado** | 97 pruebas aprobadas, 0 fallos, 7 suites (`httpClient`, `sessionStore`, `router`, `permisosService`, `reservasService`, `documentosService`, `notificacionesService`, `usuariosService`, `correosService`, `reportesService`). |
| `npm run lint` | **Aprobado** | `eslint .` finalizó con 0 errores y 0 advertencias. |
| `npm run build` | **Aprobado** | `tsc -b && vite build` exitoso (62 módulos transformados; `dist/` generado). |

### 5.2 Regresión en navegador (Chrome CDP) contra Vite (`127.0.0.1:5173`) y API real (`127.0.0.1:5137`)

1. **`node tests/admin-usuarios.browser.mjs` (reutilizada):** **Aprobado.** Comprobó 403 para Estándar, listado real, autodesactivación bloqueada en UI y API (`403`), cambio de rol, cambio de rol propio retirando navegación/panel, desactivación con revocación (`401`), reactivación, restablecimiento forzado con `401` en sesión previa y contraseña anterior, foco con Enter/Escape, doble clic con un solo `PUT` y viewport `390x844` sin desbordamiento.
2. **`node tests/reportes.browser.mjs` (reutilizada):** **Aprobado.** Comprobó alcance personal y global, grupos, totales, límites inclusivos, precisión de 7 dígitos y redondeo, estados incluidos/excluidos, `400` y `401`, conservación del rango aplicado al editar fechas, estado vacío, teclado Enter/Tab y viewport `390x844` sin desbordamiento.
3. **Recorrido integrado end-to-end (script temporal ejecutado fuera del repositorio, no conservado ni disponible en el árbol del proyecto):** **Aprobado** (`consoleErrors: 0`, `pageExceptions: 0`), usando cuentas temporales que fueron desactivadas al finalizar y conservando intacto el Administrador inicial:
   * **Flujo principal integrado:** registro en `/registro` → lectura de enlace en `.eml` → activación explícita en `/activar?token=...` con limpieza de `?token` → login en `/login` → solicitud de permiso `CrearReserva` en `/permisos` → notificación `SolicitudPermisoCreada` y aprobación por Administrador distinto en `/admin/permisos` → notificación `SolicitudPermisoAprobada` marcada leída en `/notificaciones` → creación de reserva en `/reservas/nueva` → confirmación por Administrador en `/admin/reservas` → notificación `ReservaConfirmada` → verificación de la solicitud `Aplicada` y la reserva `Confirmada` en `/reportes`.
   * **Flujos complementarios verificados:** cambio de contraseña propia en `/perfil` (redirección a `/login`, contraseña anterior `401`); recuperación y restablecimiento en `/recuperar-contrasena` y `/restablecer-contrasena` (contraseña anterior `401`, nueva inicia sesión); preferencia de correo en `/perfil`; evaluación climática bajo demanda en `/reservas` (`422` controlado sin modificar estado de reserva); documentos (subida, aislamiento frente a cuenta B, borrado lógico `204`); cola de correos en `/admin/correos` (listado y detalle para Admin, `403` para Estándar); cierre de sesión desde UI (`DELETE /api/sesiones`).
   * **Navegación, seguridad y presentación:** redirección sin sesión, restricciones por rol (`403`), ruta inexistente (`404`), `history.back()` y `history.forward()`, recarga completa (`Page.reload`) limpiando sesión en memoria hacia `/login`, y viewport móvil `375x667` sin desbordamiento horizontal en las rutas recorridas.
   * **Verificación HTTP complementaria de auditoría:** `GET /api/auditoria` respondió `200 OK` (94 registros reales) con sesión de Administrador y `403 Forbidden` con sesión Estándar.

---

## 6. Límites de verificación

Sin modificar datos internos ni configuración del backend o SQL Server, los siguientes casos no se forzaron en vivo y permanecen respaldados por pruebas simuladas del frontend y/o pruebas del backend:

* Vencimiento temporal real de tokens de activación y códigos de recuperación (30 min).
* Bloqueo de cuenta durante 15 minutos tras 5 intentos fallidos consecutivos (`RF-CA-19`).
* Fallos SMTP reales, estado `Fallido` tras 3 reintentos (`RF-NOT-10`) y entrega en buzón externo (el contenedor local escribe `.eml` en `/app/correo-salida`).
* Contención simultánea de `sp_getapplock` (`503 Service Unavailable` en `POST /api/reservas`).
* Errores reales `502`/`503`/`504` del proveedor climático y pronóstico `200 OK` en la corrida de hoy (por desfase entre la fecha del entorno `2026-11-30` y el horizonte real de WeatherAPI; la respuesta `200 OK` quedó registrada en la evidencia histórica del Bloque 08).
* Prueba visual manual en dispositivos móviles físicos (verificada mediante emulación de viewport `375x667` y `390x844` en Chrome).

---

## 7. Trabajo identificado para la siguiente fase (UX y rediseño visual)

Se inventariaron **17 componentes de vista** que actualmente exponen información técnica dirigida a validación de contrato y no al usuario final: rutas HTTP (`/api/...`), códigos de requisitos (`RF-XX`, `RD-XX`), etiquetas internas del plan (`Bloque XX`), términos técnicos (`UTC`, `TimeSpan`, `DTO`) o identificadores GUID sin contexto amigable:

* `AccessDeniedView.tsx`, `PendingRouteView.tsx`, `ActivationView.tsx`, `HomeView.tsx`, `ProfileView.tsx`, `RecoverPasswordView.tsx`, `RegisterView.tsx`, `ResetPasswordView.tsx`, `DocumentsView.tsx`, `AdminPermissionsView.tsx`, `MyPermissionsView.tsx`, `ReportsView.tsx`, `AdminReservationsView.tsx`, `MyReservationsView.tsx`, `NewReservationView.tsx`, `WeatherEvaluationPanel.tsx`, `AdminUsersView.tsx`.

De acuerdo con el alcance de este cierre, **no se realizaron cambios visuales ni reescrituras de textos** en esta fase; este inventario queda registrado como entrada directa para la siguiente fase de experiencia de usuario y rediseño visual.
