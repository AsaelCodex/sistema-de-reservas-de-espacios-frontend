# ReservaX — Plan de implementación del frontend

Fecha de elaboración: 28 de noviembre de 2026.  
Última actualización: 30 de noviembre de 2026 — **Estado del cierre (alcance original de 13 bloques): Validado, pendiente de PR** (véase [docs/cierre-funcional-frontend.md](cierre-funcional-frontend.md)).

## Base y alcance

Plan elaborado a partir del backend actualizado de `sistema-de-reservas-de-espacios.rar`, los requerimientos Core y la práctica de notificaciones/reportes. El estado de frontend tomado como base es la infraestructura y el login revisados durante la conversación, con la prueba de integración en navegador reportada por el equipo. No se ha comprobado aquí que el PR de login ya esté fusionado ni se han ejecutado nuevamente las suites del backend.

Completado como punto de partida: React + TypeScript + Vite, configuración de conexión, cliente HTTP, errores públicos, sesión exclusivamente en memoria, login, identidad, protección mínima de rutas y logout con protección contra respuestas tardías.

Pendiente: completar acceso de usuarios, navegación funcional, permisos, reservas, documentos, clima, notificaciones, administración y reportes. La presencia de un endpoint permite planificar su consumo; no demuestra por sí sola el cumplimiento integral del requisito académico.

## Orden de trabajo

Cada bloque corresponde a una rama y un PR acotado. Iniciar desde `main` actualizado una vez fusionado el bloque anterior. Si el PR de login sigue abierto, terminar su revisión antes de crear ramas dependientes desde `main`.

| Bloque | Rama propuesta | Resultado | Dependencia | Estado |
|---|---|---|---|---|
| 01 | `feature/frontend-navigation` | Navegación, layout y contratos consolidados | Login integrado | Validado |
| 02 | `feature/frontend-registration` | Registro, activación y reenvío | 01 y decisión de ruta de activación | Validado |
| 03 | `feature/frontend-password-recovery` | Recuperación y canje de código | 01 | Validado |
| 04 | `feature/frontend-profile` | Perfil y cambio de contraseña propia | 01 | Validado |
| 05 | `feature/frontend-permissions` | Solicitudes propias y resolución administrativa | 01 | Validado |
| 06 | `feature/frontend-reservations` | Crear, consultar y cancelar reservas propias | 05 para el recorrido de permiso concedido | Validado |
| 07 | `feature/frontend-reservations-admin` | Gestión de estados de reservas por administrador | 06 | Validado |
| 08 | `feature/frontend-weather` | Evaluación climática de una reserva | 06 | Validado |
| 09 | `feature/frontend-documents` | Subida, listado, descarga y eliminación | 01 y extensión del cliente HTTP | Validado |
| 10 | `feature/frontend-notifications` | Bandeja y preferencia de correo | 04, 05 y 07 para eventos reales | Validado |
| 11 | `feature/frontend-users-admin` | Usuarios, roles, estado y acción de recuperación | 01 | Validado |
| 12 | `feature/frontend-mail-queue` | Consulta administrativa de correos | 01 y datos de 02/03/10 | Validado e integrado en `main` |
| 13 | `feature/frontend-reports` | Reportes Core y negocio con fechas | 05 y 07 para datos verificables | Validado |
| 14 | `feature/frontend-audit` | Consulta administrativa de auditoría (`RF-AUD-07`) | Cierre de primera fase integrado en `main` y `GET /api/auditoria` en backend `5118e18` | Implementado, pendiente de revisión |

Los bloques 08 y 09 pueden intercambiarse. El orden prioriza recorridos completos y revisables; no exige construir primero todo el diseño visual ni generar carpetas vacías para todos los módulos.

## 01. Navegación y contratos

**Estado:** Validado.

- Sustituir la vista protegida mínima por un layout sencillo con navegación, identidad y logout. Mantener los componentes accesibles y adaptables.
- Declarar rutas públicas, autenticadas y administrativas. Incluir una vista de ruta inexistente y una de acceso denegado. La autorización efectiva sigue en la API.
- Consolidar el contrato actual en `docs/contrato-api-frontend.md` y actualizar `AGENTS.md` con decisiones verificadas. No copiar servicios o reglas de negocio C# al navegador.
- Incorporar `id` y `correo` confirmados por `GET /api/usuarios/yo`; validar el identificador requerido para acciones de propietario y restricciones sobre el propio usuario.
- Conservar el router actual si satisface navegación, enlaces y retroceso. Una migración de router requiere una necesidad concreta y no es condición del plan.

**Aceptación:** acceso directo y navegación atrás/adelante funcionan; un Estándar no entra a rutas administrativas; 401 limpia la sesión; 403 conserva la sesión; al cambiar o cerrar sesión desaparecen los datos del usuario anterior. En producción, configurar fallback de rutas SPA sin absorber rutas API.

**Verificaciones ejecutadas:**
- `npm test` (26 pruebas aprobadas en 4 suites: cliente HTTP, configuración de entorno, gestión y concurrencia de sesión en memoria, y resolución de rutas/roles), `npm run lint` (0 errores) y `npm run build` (`tsc -b && vite build` exitoso).
- Verificación en navegador (Chrome) contra la API .NET real (`http://localhost:5137` a través del proxy de Vite en `http://localhost:5173`): redirección sin sesión a `/login`, rutas de bloques futuros identificadas como pendientes (`Bloque 02` a `Bloque 13`), navegación diferenciada para Estándar y Administrador, vista 403 de acceso denegado conservando la sesión activa, vista 404 para ruta inexistente, sincronización con atrás/adelante (`popstate`), limpieza de identidad tras logout y cambio de usuario, navegación por teclado y vista móvil (`375x667`) sin desbordamiento horizontal.

**Limitaciones conocidas:**
- La sesión vive exclusivamente en memoria: recargar la pestaña (`F5`) o escribir una URL directamente provocando una recarga completa del documento reinicia la memoria del navegador y exige autenticarse de nuevo.
- Un token emitido por `POST /api/sesiones` cuyo intento es reemplazado en cliente antes de completar `GET /api/usuarios/yo` se descarta de la memoria del navegador sin invocar `DELETE /api/sesiones`.
- El transporte de activación quedó resuelto al iniciar el bloque 02: pantalla React en `/activar?token=...` (sin interceptar `/activar` en Vite), endpoints públicos `GET /api/activaciones?token=...` y `POST /api/activaciones/reenviar` bajo el proxy `/api` existente (`auth: false`), y generación de enlaces en el backend con `APP_PUBLIC_BASE_URL=http://localhost:5173`.

## 02. Registro y activación

**Estado:** Validado.

- Rutas de pantalla propuestas: `/registro` y `/activar`.
- Registro: `POST /api/usuarios` con `{ nombre, correo, contraseña }`. Mostrar resultado y siguiente paso de activación; no iniciar sesión automáticamente.
- Decisión de transporte resuelta:
  - Pantalla React: `/activar?token=...` (no se intercepta `/activar` en Vite).
  - Canje público: `GET /api/activaciones?token=...` (`auth: false`, proxy `/api` existente).
  - Reenvío público: `POST /api/activaciones/reenviar` con `{ correo }` (`auth: false`, proxy `/api` existente).
  - El backend genera los enlaces de correo usando `APP_PUBLIC_BASE_URL=http://localhost:5173`.
- Canjear el token mediante confirmación explícita del usuario para evitar consumir tokens por efectos duplicados de montaje, prefetch o reintentos automáticos. No registrar ni conservar el token de activación; retirar el parámetro de la URL al completar el canje.

**Aceptación:** registro → correo de prueba → enlace → activación → login funciona en navegador; token vencido, inválido o reutilizado y reenvío tienen mensajes controlados. No usar tokens de producción como datos de prueba.

**Verificaciones ejecutadas:**
- **Pruebas automatizadas (`node --test`), linter y compilación:** `npm test` (33 pruebas aprobadas en 4 suites: contrato y servicio de registro/activación/reenvío, clasificación de errores `400`/`409` y 3 regresiones de respuestas tardías en el canje de activación), `npm run lint` (0 errores) y `npm run build` (`tsc -b && vite build` exitoso).
- **Recorrido real ejecutado en navegador (Chrome) contra la API .NET en Docker (`http://localhost:5137` con `App__PublicBaseUrl=http://localhost:5173` a través del proxy de Vite en `http://localhost:5173`):**
  1. Registro válido (`POST /api/usuarios`, `201`, `auth: false`): crea cuenta inactiva, informa activación pendiente y no inicia sesión automáticamente.
  2. Correo duplicado (`409`): muestra error controlado conservando los valores del formulario.
  3. Login previo a activación (`POST /api/sesiones`, `403`): rechazado con mensaje de cuenta pendiente de activación.
  4. Apertura y recarga del enlace `http://localhost:5173/activar?token=<redactado>` desde el correo `.eml` generado: `0` llamadas automáticas a `/api/activaciones` al montar o recargar.
  5. Confirmación explícita con prueba de doble clic: envía una única petición `GET /api/activaciones?token=<redactado>` (`200`, `auth: false`), muestra éxito y retira `?token` de la URL (`/activar`).
  6. Login posterior a la activación: autentica y carga `/` con identidad y rol `Estandar`.
  7. Token reutilizado (`400`) y token inválido (`400`): rechazados con mensaje controlado y limpieza de `?token` en la URL.
  8. Reenvío para cuenta inactiva (`POST /api/activaciones/reenviar`, `200`, `auth: false`): invalida el enlace anterior (`400`) y emite un enlace nuevo que activa la cuenta (`200`).
  9. Neutralidad del reenvío: correo registrado y correo no registrado devuelven `200` con el mismo mensaje público.
  10. Prevención de doble envío, navegación por foco/teclado y vista móvil (`375x667`) sin desbordamiento horizontal en `/registro` y `/activar`.

**Limitaciones conocidas:**
- **Token vencido por tiempo en el recorrido E2E:** no se verificó contra el contenedor en vivo porque no existe endpoint público ni reloj manipulable desde el frontend para adelantar el vencimiento sin alterar la base de datos del backend (el rechazo por vencimiento está cubierto en las pruebas del backend y el tratamiento de `400` en las pruebas automatizadas del frontend).
- **Cancelación en cliente vs. estado en servidor:** ignorar una respuesta tardía en `ActivationView` (cuando el usuario abandona `/activar` o cambia a otro token) evita alterar la URL o la vista actual en el navegador, pero no revierte un canje que el servidor ya haya confirmado.
- **Entrega de correos en entorno local:** sin SMTP configurado, el backend escribe archivos `.eml` en `/app/correo-salida`; que el mensaje quede encolado o escrito en disco no demuestra entrega en un buzón externo.

## 03. Recuperación de contraseña

**Estado:** Validado.

- Pantallas `/recuperar-contrasena` y `/restablecer-contrasena`.
- Solicitud: `POST /api/recuperacion-contrasena` con `{ correo }` (`auth: false`).
- Canje: `POST /api/recuperacion-contrasena/cambio` con `{ correo, codigo, contrasenaNueva }` (`auth: false`).
- Respetar la clave `contrasenaNueva` sin ñ: es distinta de las claves utilizadas en login y cambio de contraseña propia.
- Mantener respuesta pública neutral sobre la existencia del correo; no revelar cuentas mediante mensajes propios.

**Aceptación:** el código válido cambia la contraseña; la anterior deja de funcionar; código vencido o usado se rechaza; una sesión anterior recibe 401. Validar el correo mediante buzón de prueba o mecanismo autorizado de backend, sin exponer códigos en evidencias.

**Verificaciones ejecutadas:**
- **Pruebas automatizadas (`node --test`), linter y compilación:** `npm test` (37 pruebas aprobadas en 4 suites, incluyendo 4 pruebas nuevas de solicitud neutral, payload exacto con `contrasenaNueva` sin `ñ` y conservación de ceros iniciales en `codigo`, clasificación de errores de código inválido/vencido/reutilizado/agotado/validación/red y protección ante respuestas tardías), `npm run lint` (0 errores) y `npm run build` (`tsc -b && vite build` exitoso).
- **Recorrido real ejecutado en navegador (Chrome) contra la API .NET en Docker (`http://localhost:5137` a través del proxy de Vite en `http://localhost:5173`) usando una cuenta de prueba propia:**
  1. Enlace `¿Olvidaste tu contraseña?` en `/login` navega a `/recuperar-contrasena`.
  2. Solicitud para correo no registrado y correo registrado (`POST /api/recuperacion-contrasena`, `200`, `auth: false`): devuelve el mismo mensaje público neutral y ofrece acceso a `/restablecer-contrasena`.
  3. Obtención del código de 6 dígitos desde el correo `.eml` generado para la cuenta de prueba (sin exponer credenciales ni códigos en logs, URL o almacenamiento web).
  4. Validación local de confirmación de contraseña en `/restablecer-contrasena` sin enviar el campo de confirmación a la API.
  5. Código inválido (`400`) rechazado con mensaje controlado (`codigo_invalido`).
  6. Código válido (`POST /api/recuperacion-contrasena/cambio`, `200`, `auth: false`, payload `{ correo, codigo, contrasenaNueva }` sin `ñ`): restablece la contraseña, limpia los campos sensibles, ofrece volver a `/login` y no inicia sesión automáticamente.
  7. Una sesión emitida antes del restablecimiento recibe `401` al consultar `GET /api/usuarios/yo` (RF-CA-12).
  8. Código reutilizado (`400`) rechazado con mensaje controlado (`codigo_reutilizado`).
  9. Login con la contraseña anterior rechazado (`401`) y login con la contraseña nueva aceptado (`201` → `/`).
  10. Bloqueo síncrono de doble envío, navegación durante petición en curso sin alterar la vista destino, navegación por teclado (labels y foco) y vista móvil (`375x667`) sin desbordamiento horizontal en `/recuperar-contrasena` y `/restablecer-contrasena`.

**Limitaciones conocidas:**
- **Código vencido por tiempo en el recorrido E2E:** no se verificó esperando los 30 minutos de vigencia real ni manipulando el reloj/base de datos del contenedor backend desde el frontend (la regla de vencimiento está probada en el backend y el tratamiento del `400` con categoría `codigo_vencido` está cubierto en las pruebas automatizadas del frontend).
- **Cancelación en cliente vs. estado en servidor:** ignorar una respuesta tardía cuando el usuario abandona `/recuperar-contrasena` o `/restablecer-contrasena` evita modificar o navegar desde la pantalla nueva en el navegador, pero no revierte la operación que el servidor ya haya completado.
- **Entrega de correos en entorno local:** sin SMTP configurado, el backend escribe archivos `.eml` en `/app/correo-salida`; que el correo quede encolado o escrito en disco no demuestra entrega en un buzón externo.

## 04. Perfil y contraseña propia

**Estado:** Validado.

- Pantalla `/perfil` con identidad de `GET /api/usuarios/yo`.
- Cambio: `PUT /api/usuarios/yo/contrasena` con `{ contraseñaActual, contraseñaNueva }`.
- El backend elimina las sesiones del usuario tras el cambio: limpiar también la sesión local y mostrar confirmación en login.
- No incluir edición de nombre o correo: no está respaldada por las rutas examinadas.

**Aceptación:** contraseña actual incorrecta conserva la sesión y muestra error; cambio correcto requiere autenticarse nuevamente; no se recortan ni transforman contraseñas.

**Verificaciones ejecutadas:**
- **Pruebas automatizadas (`node --test`), linter y compilación:** `npm test` (41 pruebas aprobadas en 4 suites, incluyendo 4 pruebas nuevas para `cambiarContrasenaPropia` y `ejecutarCambioContrasenaPropia`: payload exacto con `{ contraseñaActual, contraseñaNueva }` con `ñ` sin recortar ni enviar confirmación, cabecera `Authorization: Bearer <token>`, limpieza de sesión local sin invocar `DELETE /api/sesiones`, conservación de sesión ante `400` e invalidación centralizada ante `401`, invalidación de la sesión local si el usuario abandona `/perfil` mientras responde el cambio, y protección de una sesión nueva ante respuestas tardías de cambio de contraseña o consulta de identidad), `npm run lint` (0 errores) y `npm run build` (`tsc -b && vite build` exitoso).
- **Recorrido real ejecutado en navegador (Chrome) contra la API .NET en Docker (`http://localhost:5137` a través del proxy de Vite en `http://localhost:5173`) usando una cuenta de prueba propia:**
  1. Acceso directo a `/perfil` sin sesión redirige a `/login`.
  2. Visualización de `nombre`, `correo` y `rol` de `GET /api/usuarios/yo` sin controles de edición de nombre o correo, y botón de actualización desde la API (`GET /api/usuarios/yo` → `200`) con estado de progreso y confirmación.
  3. Confirmación de contraseña distinta validada localmente con `0` llamadas a la API.
  4. Contraseña actual incorrecta (`PUT /api/usuarios/yo/contrasena` → `400`) muestra mensaje controlado (`contrasena_actual_incorrecta`) y conserva la sesión activa en `/perfil`.
  5. Cambio válido (`PUT /api/usuarios/yo/contrasena` → `200`, `auth: true`, claves `{ contraseñaActual, contraseñaNueva }` con `ñ`) limpia la sesión en memoria sin invocar `DELETE /api/sesiones`, limpia campos sensibles y redirige a `/login` mostrando la alerta de confirmación.
  6. Login posterior con la contraseña anterior es rechazado (`POST /api/sesiones` → `401`) y con la contraseña nueva es aceptado (`201` → `/`).
  7. Otra sesión paralela abierta antes del cambio de contraseña recibe `401` al consultar `GET /api/usuarios/yo` (RF-CA-12, RF-CA-22).
  8. Respuesta tardía de una operación iniciada antes de cerrar sesión y volver a iniciar sesión no borra, sobrescribe ni redirige la sesión nueva.
  9. Bloqueo síncrono de doble envío (dos envíos consecutivos emiten una sola petición `PUT`), navegación por teclado (labels y foco) y vista móvil (`375x667`) sin desbordamiento horizontal en `/perfil`.

**Limitaciones conocidas:**
- **Edición de perfil:** la API vigente no expone endpoints para modificar `nombre` ni `correo`; la pantalla `/perfil` presenta estos datos solo para lectura y refresco desde `GET /api/usuarios/yo`.
- **Desmontaje durante petición en curso:** si el usuario abandona `/perfil` hacia otra vista autenticada mientras `PUT /api/usuarios/yo/contrasena` está en vuelo, el servidor igualmente procesa el cambio e invalida las sesiones del usuario; por ello `cambiarContrasenaPropia` invalida la sesión local correspondiente al recibir `200` aunque la vista `/perfil` ya se haya desmontado (sin afectar jamás una sesión nueva si el usuario ya había cerrado sesión e iniciado otra).

## 05. Solicitudes de permisos

**Estado:** Validado.

- Pantallas `/permisos` y `/admin/permisos`.
- Crear: `POST /api/solicitudes-permisos` con `{ permiso: "CrearReserva" }`.
- Listar: `GET /api/solicitudes-permisos/mias` y `GET /api/solicitudes-permisos/pendientes` para administrador.
- Resolver: `PUT /api/solicitudes-permisos/{id}/aprobar` y `PUT .../{id}/rechazar` con `{ motivo }` para el rechazo.
- Mostrar los estados reales; una aprobación exitosa queda `Aplicada`. No inventar acciones de reapertura o transiciones.
- La proyección de listas contiene `id`, `solicitanteId`, `permiso`, `estado` y `creadaEn`; no devuelve motivo ni identidad del resolutor. Si se exige consultar el motivo después de recargar, solicitar ampliar el contrato de lectura.

**Aceptación:** Estándar solicita → otro usuario Administrador aprueba/rechaza → se actualizan ambas vistas; nadie resuelve su propia solicitud; dobles envíos y respuestas tardías no alteran resultados actuales. La ausencia de un endpoint de capacidades impide presentar el historial como autorización infalible: una operación denegada debe manejar 403.

**Verificaciones ejecutadas:**
- **Pruebas automatizadas (`node --test`), linter y compilación:** `npm test` (46 pruebas aprobadas en 5 suites, incluyendo 5 pruebas nuevas en `src/features/permisos/permisosService.test.ts` para validación en ejecución de la proyección `{ id, solicitanteId, permiso, estado, creadaEn }` y normalización de `creadaEn` UTC con o sin sufijo `Z`, peticiones autenticadas `POST /api/solicitudes-permisos`, `GET /mias`, `GET /pendientes`, `PUT /aprobar` y `PUT /rechazar`, detección de solicitud propia `solicitanteId === usuario.id`, clasificación de errores `400`/`401`/`403`/`404`/`409` y descarte de respuestas tardías ante consultas obsoletas o cambio de sesión), `npm run lint` (0 errores) y `npm run build` (`tsc -b && vite build` exitoso).
- **Recorrido real ejecutado en navegador (Chrome) contra la API .NET en Docker (`http://localhost:5137` a través del proxy de Vite en `http://localhost:5173`) usando cuentas de prueba propias:**
  1. Sin sesión, `/permisos` y `/admin/permisos` redirigen a `/login`.
  2. Un usuario `Estandar` consulta únicamente sus propias solicitudes en `/permisos` (aislado de solicitudes creadas por otros usuarios).
  3. Creación de solicitud `{ permiso: "CrearReserva" }` (`POST /api/solicitudes-permisos` → `201`, `auth: true`) con prueba de doble clic síncrono (una sola petición emitida) y actualización automática del listado mostrando estado `Pendiente`.
  4. Repetir la creación mientras existe una solicitud `Pendiente` recibe `409 Conflict` (`solicitud_pendiente_duplicada`).
  5. Un usuario `Estandar` no ve el enlace administrativo y al navegar a `/admin/permisos` recibe la vista 403 de acceso denegado conservando su sesión.
  6. Otro usuario `Administrador` aprueba la solicitud pendiente (`PUT /api/solicitudes-permisos/{id}/aprobar` → `200`); la solicitud desaparece de `/admin/permisos` y el solicitante observa el estado final `Aplicada` al actualizar `/permisos`.
  7. Solicitar nuevamente `CrearReserva` cuando el permiso ya fue otorgado explícitamente recibe `400 Bad Request` (`permiso_ya_otorgado`).
  8. Una segunda solicitud es rechazada con confirmación y motivo obligatorio (`PUT /api/solicitudes-permisos/{id}/rechazar` → `200`, validando rechazo local ante motivo vacío y renderizando el motivo con caracteres `<img ...>` como texto plano literal, nunca como HTML); el solicitante observa el estado `Rechazada`.
  9. La solicitud propia de un Administrador (`solicitanteId === usuario.id`) muestra los botones de aprobar y rechazar deshabilitados con aviso explícito (RF-GP-07) y la invocación al servidor también es rechazada con `403 Forbidden` conservando la sesión.
  10. Resolución concurrente desde dos sesiones de Administrador: cuando la primera sesión aprueba (`200`), el intento de confirmación en la segunda sesión recibe `409 Conflict` (`conflicto_estado`), no muestra un éxito falso y actualiza el listado de pendientes.
  11. Cerrar sesión y cambiar de usuario limpia los listados y estados de la cuenta anterior.
  12. Bloqueo de doble clic, asociación de etiquetas/foco por teclado y adaptación móvil (`375x667`) sin desbordamiento horizontal en `/permisos` y `/admin/permisos`.

**Limitaciones conocidas:**
- **Proyección de lectura en listados (`GET /mias` y `GET /pendientes`):** devuelve `{ id, solicitanteId, permiso, estado, creadaEn }` y no incluye `motivoRechazo`, `aprobadorId` ni `resueltaEn` (ni nombre/correo del solicitante). Aunque `PUT /api/solicitudes-permisos/{id}/rechazar` devuelve `{ id, estado, motivo, mensaje }` en la respuesta inmediata de la operación, el motivo no persiste en la proyección de los listados al recargar.
- **Formato de `creadaEn` en la API vigente:** EF Core serializa `DateTime` UTC leído desde SQL Server sin sufijo `Z` (`"YYYY-MM-DDTHH:mm:ss.fffffff"`), a diferencia de `vencimiento` en `POST /api/sesiones` que sí incluye `Z`. El validador del módulo de permisos acepta ambos formatos ISO-8601 y normaliza los valores sin zona explícita como UTC (`Z`) para mostrarlos en `America/Santo_Domingo`.
- **Historial vs. permisos efectivos:** `GET /api/usuarios/yo` no devuelve las capacidades concedidas; la pantalla `/permisos` advierte explícitamente que el listado es un historial de solicitudes y que la autorización efectiva la decide el servidor en cada operación.

## 06. Reservas propias

**Estado:** Validado.

- Pantallas `/reservas` y `/reservas/nueva`.
- Crear: `POST /api/reservas` con `{ espacio, fecha, horaInicio, horaFin }`.
- Consultar propias: `GET /api/reservas/mias`. Cancelar: `PUT /api/reservas/{id}/cancelar`.
- `espacio` es texto en el contrato vigente: no hay catálogo de espacios ni consulta de disponibilidad. Usar un campo de texto; no inventar un selector poblado desde endpoints inexistentes.
- Mantener `fecha` como fecha de calendario y horas con formato compatible con `TimeSpan`, por ejemplo `09:00:00`; inicio menor que fin en el mismo día. Evitar conversiones UTC que cambien el día reservado.
- Tratar 409 como conflicto y 503 como indisponibilidad temporal. No reintentar automáticamente escrituras cuyo resultado sea incierto.

**Aceptación:** crear con permiso concedido, listar solo propias y cancelar cuando el estado lo admite; intento sin permiso produce feedback y acceso a solicitudes; conflictos conservan el formulario. No implementar edición porque no existe endpoint.

**Verificaciones ejecutadas:**
- **Pruebas automatizadas (`node --test`), linter y compilación:** `npm test` (55 pruebas aprobadas en 6 suites, incluyendo 9 pruebas en `src/features/reservas/reservasService.test.ts` para validación estricta de la proyección `{ id, usuarioId, espacio, fecha: "YYYY-MM-DDT00:00:00", horaInicio, horaFin, estado, creadaEn }` con soporte de `TimeSpan` `"HH:mm:ss"` y fracción opcional de hasta 7 dígitos `"HH:mm:ss.fffffff"` sin pérdida de precisión ni truncamiento, inicio y fin dentro del mismo segundo con fracciones distintas, rechazo de horarios iguales o invertidos y formatos inválidos, los 5 estados del negocio, reglas de cancelación y estados terminales, validación de formulario con límite de 200 caracteres y horario `00:00 <= HoraInicio < HoraFin < 24:00` sin prohibir fechas pasadas, envío exacto de `{ espacio, fecha, horaInicio, horaFin }` sin campos de autoridad, clasificación de códigos `400`/`401`/`403`/`404`/`409`/`503` sanitizado sin reintentos automáticos y descarte de respuestas tardías ante consultas obsoletas o cambio de sesión), `npm run lint` (0 errores) y `npm run build` (`tsc -b && vite build` exitoso).
- **Verificación directa contra la API .NET en Docker (`http://localhost:5137`) y contraste con el código fuente del backend (`ReservasController.cs`, `CrearReservaRequest.cs`, `CrearReservaService.cs`, `EspacioReserva.cs`):**
  1. `POST /api/reservas` sin token y con cuerpo válido (`{ espacio, fecha, horaInicio, horaFin }`) o sin cuerpo devuelve `401 Unauthorized`; si se envía `{}` vacío devuelve `400 Bad Request` porque el filtro automático de `[ApiController]` valida `[Required]` sobre `CrearReservaRequest.Espacio` antes de que la acción invoque `SesionService.ConsultarUsuarioAsync`.
  2. `GET /api/reservas/mias` y `PUT /api/reservas/{id}/cancelar` sin sesión devuelven `401 Unauthorized`.
  3. Un usuario `Estandar` sin permiso `CrearReserva` recibe `403 Forbidden` (`{ mensaje: "El usuario no tiene el permiso CrearReserva." }`).
  4. Tras solicitar `CrearReserva` (`POST /api/solicitudes-permisos` → `201`) y aprobarla mediante la API con la cuenta `Administrador` del entorno local (`PUT /api/solicitudes-permisos/{id}/aprobar` → `200`), el usuario `Estandar` crea reservas con `POST /api/reservas` → `201 Created`, recibiendo directamente la proyección `{ id, usuarioId, espacio, fecha, horaInicio, horaFin, estado: "Solicitada", creadaEn }` con `espacio` normalizado en mayúsculas (`Trim().ToUpperInvariant()`).
  5. Aislamiento en `GET /api/reservas/mias`: un segundo usuario `Estandar` (`B`) solo recibe sus propias reservas y no ve las reservas del usuario `A`.
  6. Conflicto de horario (`POST /api/reservas` solapado en el mismo espacio y fecha) devuelve `409 Conflict` (`{ mensaje: "El espacio ya está reservado en ese horario." }`), mientras que un horario consecutivo (`11:00:00` a `12:00:00` tras `09:00:00` a `11:00:00`) se acepta con `201 Created`.
  7. Horario inválido (`horaInicio >= horaFin`) devuelve `400 Bad Request` (`{ mensaje: "El horario debe cumplir 00:00 <= HoraInicio < HoraFin < 24:00." }`), y `espacio` vacío o de 201 caracteres devuelve `400 Bad Request` (`ValidationProblemDetails`).
  8. Intentar cancelar una reserva ajena desde otro usuario `Estandar` (`B` con permiso `CrearReserva` propio) mediante `PUT /api/reservas/{id}/cancelar` recibe `403 Forbidden` (`{ mensaje: "El actor no cumple la condición requerida para la transición de Solicitada a Cancelada." }`).
  9. El propietario cancela su reserva en estado `Solicitada` (`PUT /api/reservas/{id}/cancelar` → `200 OK`, estado `Cancelada`) y también una reserva previamente llevada a `Confirmada` vía endpoint administrativo existente (`PUT /api/reservas/{id}/confirmar` → `200`, luego `PUT /cancelar` → `200`).
  10. Intentar volver a cancelar una reserva en estado terminal (`Cancelada` o `Rechazada` preparada por API) recibe `409 Conflict` (`{ mensaje: "La transición de Cancelada a Cancelada no está permitida." }`), y un ID inexistente recibe `404 Not Found`.
  11. Precisión `TimeSpan` subsegundo contrastada con el backend en vivo: `POST /api/reservas` con `{ horaInicio: "09:00:00.1234567", horaFin: "09:00:00.2500000" }` devuelve `201 Created` y `GET /api/reservas/mias` serializa las fracciones de hasta 7 dígitos sin truncamiento (`"09:00:00.1234567"`, `"09:00:00.2500000"`), las cuales el cliente normaliza, compara en ticks (`100 ns`) y presenta sin pérdida de precisión.
- **Recorrido automatizado en navegador real (Google Chrome headless vía protocolo CDP contra Vite `http://localhost:5173` y la API .NET `http://localhost:5137`):**
  1. Sin sesión (`a`), navegar a `/reservas` y `/reservas/nueva` redirige a `/login`.
  2. Con un usuario `Estandar` sin permiso (`b`), enviar el formulario en `/reservas/nueva` emite `POST /api/reservas` (`403`), muestra alerta con categoría `permiso_requerido`, conserva intactos la sesión y los valores del formulario, y ofrece el enlace a `/permisos` (que navega a `/permisos`).
  3. Con permiso aprobado (`c`, `d`, `e`), un doble envío síncrono del formulario (`requestSubmit()` consecutivo) emite una única petición `POST /api/reservas` (`201`), muestra confirmación con estado inicial `Solicitada` y el enlace vuelve a `/reservas` donde la reserva aparece listada.
  4. Al enviar una reserva solapada (`g`), recibe `409`, muestra categoría `conflicto_horario` y conserva los valores del formulario.
  5. Un horario inválido (`15:00` a `14:00`, `h`) se rechaza localmente con `0` peticiones `POST`, sin alerta de éxito y mostrando el error asociado al campo `horaFin`.
  6. En `/reservas` (`i`, `j`), pulsar `Cancelar reserva` abre primero el panel de confirmación (`0` peticiones `PUT` antes de confirmar); al confirmar, emite `PUT /api/reservas/{id}/cancelar` (`200`), actualiza el estado a `Cancelada` y retira el botón de cancelación dejando la nota `Estado terminal (sin acciones)`.
  7. Ante cierre de sesión y cambio de usuario con una petición `GET /api/reservas/mias` de la cuenta anterior retenida en vuelo mediante intercepción CDP (`l`), al liberarse tardíamente la respuesta de `A` mientras la sesión activa pertenece a `B`, no se restauran ni mezclan filas de `A` en la vista de `B`.
  8. Las fechas (`YYYY-MM-DDT00:00:00`) y horas (`HH:mm:ss` o `HH:mm:ss.fffffff`) conservan su día, horario de calendario y precisión sin desplazamientos por zona horaria; las 4 etiquetas (`label[for]`) asocian sus controles y las vistas `/reservas` y `/reservas/nueva` en viewport móvil (`375x667`) cumplen `scrollWidth <= innerWidth` (`m`).

**Limitaciones conocidas:**
- **Respuesta `503 Service Unavailable` (`BloqueoNoAdquirido`):** depende de una contención real de `sp_getapplock` por fecha en SQL Server entre transacciones simultáneas y no puede provocarse de forma determinista desde la interfaz sin intervenir la base de datos; su clasificación (`indisponibilidad_temporal`), sanitización de cuerpo `5xx` y ausencia de reintentos automáticos se verificaron mediante respuesta simulada en `src/features/reservas/reservasService.test.ts`.
- **Verificación en navegador:** el recorrido de navegador se ejecutó en Google Chrome local en modo headless controlado por CDP contra Vite y la API real; queda pendiente la revisión visual manual interactiva por parte del usuario antes de dar el bloque por `Validado`.
- **Serialización de `fecha`, `horaInicio`/`horaFin` y `creadaEn` en `ReservasController`:** el backend declara `Fecha` como `DateTime` y lo serializa como `"YYYY-MM-DDT00:00:00"`, serializa `HoraInicio`/`HoraFin` (`TimeSpan`) como `"HH:mm:ss"` o `"HH:mm:ss.fffffff"` (hasta 7 dígitos de fracción cuando existen ticks subsegundo), y serializa `creadaEn` con sufijo `Z` en la respuesta `201` de `POST /api/reservas` y sin sufijo `Z` al leerse desde SQL Server en `GET /api/reservas/mias` y `PUT /api/reservas/{id}/cancelar`. El validador de reservas exige `"YYYY-MM-DDT00:00:00"` para extraer la fecha de calendario `YYYY-MM-DD` sin conversión de zona, conserva las fracciones de `TimeSpan` de hasta 7 dígitos y normaliza ambos formatos de `creadaEn` a UTC.

## 07. Administración de reservas

**Estado:** Validado.

- Pantalla `/admin/reservas` sobre `GET /api/reservas`.
- Acciones `PUT /api/reservas/{id}/confirmar`, `/rechazar`, `/cancelar` y `/finalizar`.
- Matriz visual basada en el estado devuelto; el backend vuelve a validar cada transición.

| Estado | Transiciones disponibles |
|---|---|
| Solicitada | Confirmada o Rechazada por Administrador; Cancelada por propietario o Administrador |
| Confirmada | Finalizada por Administrador; Cancelada por propietario o Administrador |
| Rechazada, Cancelada, Finalizada | Ninguna |

**Aceptación:** cada transición permitida actualiza la lista; una transición prohibida o concurrente muestra el rechazo y permite refrescar datos; los estados terminales no presentan acciones de transición.

**Verificaciones ejecutadas:**
- **Pruebas automatizadas (`node --test`), linter y compilación:** `npm test` (59 pruebas aprobadas en 6 suites, incluyendo 4 pruebas nuevas en `src/features/reservas/reservasService.test.ts` para matriz de acciones administrativas por estado y estados destino, consulta `GET /api/reservas` y transiciones `PUT /api/reservas/{id}/confirmar|rechazar|cancelar|finalizar` sin cuerpo JSON y conservando precisión `TimeSpan` de hasta 7 dígitos, clasificación de errores `400`/`401`/`403`/`404`/`409`/red/`503` sanitizado sin reintentos automáticos y con `requiereActualizarListado = true` en `404`/`409`, y descarte de respuestas tardías ante cierre/cambio de sesión o consulta/operación más reciente), `npm run lint` (0 errores) y `npm run build` (`tsc -b && vite build` exitoso).
- **Verificación directa contra la API .NET en Docker (`http://localhost:5137`) y contraste con el código fuente del backend (`ReservasController.cs`, `ListadoReservasService.cs`, `TransicionReservaService.cs`, `TransicionesReserva.cs`):**
  1. `GET /api/reservas` y `PUT /api/reservas/{id}/confirmar|rechazar|cancelar|finalizar` sin token devuelven `401 Unauthorized`.
  2. Un usuario `Estandar` autenticado recibe `403 Forbidden` al consultar `GET /api/reservas` y al invocar `PUT /api/reservas/{id}/confirmar`, `/rechazar` o `/finalizar` (incluso sobre una reserva propia).
  3. Un `Administrador` que invoca `PUT /api/reservas/{id}/confirmar` sobre un GUID inexistente recibe `404 Not Found` (`{ mensaje }`), y al intentar `PUT /api/reservas/{id}/finalizar` sobre una reserva en estado `Solicitada` recibe `409 Conflict` (`{ mensaje: "La transición de Solicitada a Finalizada no está permitida." }`).
  4. Ninguno de los cuatro endpoints `PUT /api/reservas/{id}/confirmar|rechazar|cancelar|finalizar` declara parámetro `[FromBody]` ni campo `motivo` en `ReservasController.cs`, y todos devuelven `200 OK` directamente con la proyección `{ id, usuarioId, espacio, fecha: "YYYY-MM-DDT00:00:00", horaInicio, horaFin, estado, creadaEn }`.
- **Recorrido automatizado en navegador real (Google Chrome headless vía protocolo CDP contra Vite `http://localhost:5173` y la API .NET `http://localhost:5137` usando cuentas y reservas de prueba propias):**
  1. Sin sesión (`A`), navegar a `/admin/reservas` redirige a `/login`.
  2. Con sesión de usuario `Estandar` (`B`), la barra de navegación no muestra el enlace a `/admin/reservas` y al navegar a `/admin/reservas` se presenta la vista `403 · Acceso restringido` (`vista-acceso-denegado`) conservando la sesión activa.
  3. Con sesión de `Administrador` (`C`), el enlace `/admin/reservas` es visible y carga `GET /api/reservas` mostrando los campos disponibles (`espacio`, `fecha` de calendario sin desplazamiento UTC, `horaInicio`–`horaFin` conservando fracciones `TimeSpan` de 7 dígitos `08:00:00.1234567 – 09:00:00.7654321`, `estado`, `usuarioId`, `creadaEn` en `America/Santo_Domingo`, `id` y matriz de acciones administrativas).
  4. Pulsar una acción administrativa (`D`) abre primero el panel de confirmación explícita (`0` peticiones `PUT` antes de confirmar); un doble envío síncrono del formulario de confirmación (`requestSubmit()` consecutivo) emite una única petición `PUT /api/reservas/{id}/confirmar` (`200`), actualiza el listado desde `GET /api/reservas` a estado `Confirmada` y cambia las acciones disponibles de `Confirmar / Rechazar / Cancelar` a `Finalizar / Cancelar`.
  5. Se verificaron en navegador todas las transiciones administrativas permitidas: `Solicitada -> Confirmada` (`D`), `Confirmada -> Finalizada` (`E`), `Solicitada -> Rechazada` (`F`), `Solicitada -> Cancelada` y `Confirmada -> Cancelada` (`G`). Las filas en `Rechazada`, `Cancelada` y `Finalizada` muestran `Estado terminal (sin acciones)` y ningún botón de transición.
  6. Conflicto concurrente `409` en navegador (`H`): al abrir el panel para confirmar una reserva `Solicitada` que otra sesión rechaza previamente en el servidor, confirmar desde el navegador recibe `409 Conflict`, presenta alerta `conflicto_estado` y recarga automáticamente el listado reflejando el estado `Rechazada`.
  7. Foco accesible por teclado y presentación móvil en viewport `375x667` (`I`) sin desbordamiento horizontal (`scrollWidth = 375 <= innerWidth = 375`).
- **Revisión visual manual interactiva:** validada en navegador por el usuario sobre `/admin/reservas`, confirmando la presentación del listado, el panel de confirmación previa, las transiciones administrativas de estado y el comportamiento adaptable en escritorio y móvil.

**Limitaciones conocidas:**
- **Proyección de `GET /api/reservas`:** el backend proyecta `{ id, usuarioId, espacio, fecha, horaInicio, horaFin, estado, creadaEn }` y no incluye el nombre ni el correo del usuario propietario ni admite filtros o paginación en el servidor. La tabla presenta el identificador `usuarioId` (y destaca con la etiqueta `Tu reserva` cuando coincide con el `id` del administrador en sesión).
- **Ausencia de motivo en rechazo o cancelación de reservas:** a diferencia de `PUT /api/solicitudes-permisos/{id}/rechazar`, los endpoints `PUT /api/reservas/{id}/rechazar` y `/cancelar` no reciben cuerpo JSON ni almacenan motivo en el dominio (`ReservasController.cs`, `TransicionReservaService.cs`), por lo que la confirmación administrativa no solicita ni envía un campo `motivo`.
- **Errores simulados vs. reales:** los códigos `401`, `403`, `404` y `409` se comprobaron tanto contra la API .NET real como en pruebas automatizadas; los escenarios de fallo de red (`TypeError: Failed to fetch`), respuesta `503 Service Unavailable` sanitizada y descarte determinista de respuestas retenidas tras cambio de sesión para `ejecutarConsultaReservasGestion` y `ejecutarTransicionReservaAdmin` se verificaron mediante pruebas automatizadas en `src/features/reservas/reservasService.test.ts`.

## 08. Evaluación climática

**Estado:** Validado.

- Sección bajo una reserva visible al propietario o al administrador.
- Consumir `GET /api/reservas/{id}/evaluacion-climatica`; la ubicación y configuración pertenecen al backend, no se envían como selector inventado desde React.
- Mostrar ubicación, fecha/horario, zona horaria, probabilidades por hora, máximo, umbral y advertencia/orientación devueltos.
- Tratar 422 como imposibilidad de evaluar esa fecha/horario; 502/503/504 como indisponibilidad de integración con mensaje público seguro. No eludir la sanitización global de 5xx para mostrar el cuerpo del proveedor.

**Aceptación:** un pronóstico real se muestra correctamente y una indisponibilidad no bloquea la consulta ni modifica el estado de la reserva. Ninguna clave de WeatherAPI aparece en variables VITE, navegador o repositorio frontend.

**Verificaciones ejecutadas:**
- **Pruebas automatizadas (`node --test`), linter y compilación:** `npm test` (62 pruebas aprobadas en 6 suites, incluyendo 3 pruebas nuevas en `src/features/reservas/reservasService.test.ts` para validación en ejecución de la proyección `{ reservaId, fecha, horaInicio, horaFin, zonaHoraria, ubicacion: { nombre, latitud, longitud }, probabilidadMaximaLluvia, umbralProbabilidadLluvia, advertenciaLluvia, horasEvaluadas: [{ hora, probabilidadLluvia }], orientacion, mensaje }` con y sin advertencia de lluvia y conservación de precisión `TimeSpan` de hasta 7 dígitos, clasificación de errores `400`/`401`/`403`/`404`/`422`/red y `502`/`503`/`504` con sanitización global de `5xx`, y descarte de respuestas tardías al cambiar de reserva seleccionada, cerrar el panel o cambiar de sesión), `npm run lint` (0 errores) y `npm run build` (`tsc -b && vite build` exitoso).
- **Verificación directa contra la API .NET en Docker (`http://localhost:5137`) y contraste con el código fuente del backend (`ReservasController.cs`, `EvaluacionClimaticaService.cs`, `EvaluacionClimatica.cs`, `ResultadoEvaluacionClimatica.cs`, `OpcionesEvaluacionClimatica.cs`, `ClienteWeatherApi.cs`):**
  1. `GET /api/reservas/{id}/evaluacion-climatica` sin sesión devuelve `401 Unauthorized`.
  2. Un usuario `Estandar` distinto del propietario recibe `403 Forbidden` (`{ mensaje: "Solo el propietario de la reserva o un Administrador puede consultar su evaluación climática." }`) sin invocar al proveedor climático.
  3. Un GUID inexistente devuelve `404 Not Found` (`{ mensaje: "La reserva indicada no existe." }`).
  4. Una reserva de fecha pasada devuelve `422 Unprocessable Entity` (`{ mensaje: "No se puede evaluar una reserva de una fecha pasada." }`), y una reserva a 45 días fuera del horizonte del proveedor devuelve `422 Unprocessable Entity` (`{ mensaje: "La fecha de la reserva está fuera del horizonte de pronóstico disponible." }`).
  5. Una reserva futura dentro del horizonte con horario `10:15:00.1234567` a `12:45:00.7654321` consultada por su propietario (`Estandar`) y por un `Administrador` devuelve `200 OK` con pronóstico real desde el backend (`ubicacion: { nombre: "ITLA, La Caleta, Santo Domingo Este", latitud: 18.4512, longitud: -69.6626 }`, `zonaHoraria: "America/Santo_Domingo"`, 3 horas completas que intersectan `[10:15, 12:45)`: `10:00:00`, `11:00:00` y `12:00:00`, `umbralProbabilidadLluvia: 60`, `orientacion` y `mensaje`), conservando la reserva en estado `Solicitada` sin modificaciones.
- **Recorrido automatizado en navegador real (Google Chrome headless vía protocolo CDP contra Vite `http://localhost:5173` y la API .NET `http://localhost:5137`):**
  1. Al cargar `/reservas` y `/admin/reservas` se emiten `0` peticiones automáticas a `/evaluacion-climatica`.
  2. En `/reservas`, un doble clic síncrono sobre `Evaluar clima` emite una única petición `GET /api/reservas/{id}/evaluacion-climatica` (`200`), renderiza el panel con los datos reales del contrato (ID de reserva, fecha de calendario, horario con fracciones `TimeSpan` `10:15:00.1234567 - 12:45:00.7654321`, zona horaria `America/Santo_Domingo`, ubicación y coordenadas, probabilidad máxima, umbral `60%`, estado de advertencia, orientación, mensaje público y tabla de 3 horas evaluadas) y mantiene el estado de la reserva en `Solicitada`.
  3. Al pulsar `Evaluar clima` en otra fila correspondiente a una fecha pasada, desaparece inmediatamente el resultado de la reserva anterior y se presenta la alerta `422` (`no_evaluable`) conservando la sesión activa y el listado de reservas.
  4. Con sesión de `Administrador` en `/admin/reservas`, pulsar `Evaluar clima` sobre la reserva ajena consulta `GET /api/reservas/{id}/evaluacion-climatica` (`200`) y presenta el pronóstico completo sin alterar el estado de la reserva.
  5. Foco accesible por teclado sobre las acciones del panel (`Actualizar pronóstico` / `Cerrar evaluación`) y presentación móvil en viewport `375x667` sin desbordamiento horizontal (`scrollWidth = 375 <= innerWidth = 375`).
- **Revisión visual manual interactiva:** validada en navegador por el usuario sobre `/reservas` y `/admin/reservas`, confirmando la consulta bajo demanda de `GET /api/reservas/{id}/evaluacion-climatica`, la presentación del panel de pronóstico y orientación climática, el tratamiento de fechas/horarios no evaluables (`422`), la inmutabilidad del estado de la reserva y el comportamiento adaptable en escritorio y móvil.

**Limitaciones conocidas:**
- **Ubicación única del recinto en el backend vigente:** `OpcionesEvaluacionClimatica` configura una ubicación única para todos los espacios del recinto (`ITLA, La Caleta, Santo Domingo Este`, `18.4512, -69.6626`, `America/Santo_Domingo`) y no recibe parámetros de ubicación desde el cliente.
- **Sanitización global de errores `5xx` (`502`, `503`, `504`):** por diseño del cliente HTTP (`createHttpApiError`, RD-08), toda respuesta `500–599` descarta el cuerpo devuelto por el servidor y presenta un mensaje público seguro en español sin exponer detalles ni respuestas del proveedor climático.
- **Verificación real vs. simulada:** el pronóstico real `200 OK` (propietario y `Administrador`), los rechazos `401`, `403`, `404` y los casos `422` (fecha pasada y fecha fuera del horizonte de pronóstico) se verificaron contra la API .NET en ejecución; el caso de `advertenciaLluvia: true` cuando el clima real del día está por debajo del umbral (`29% < 60%`), las respuestas `502`/`503`/`504`, `400`, fallos de red y el descarte determinista de respuestas retenidas al cambiar de reserva o sesión se verificaron mediante pruebas automatizadas en `src/features/reservas/reservasService.test.ts`.

## 09. Documentos

- Pantalla `/documentos`. `GET /api/documentos`, `POST /api/documentos` multipart con campo `archivo`, `GET /api/documentos/{id}/contenido`, `DELETE /api/documentos/{id}`.
- Ampliar el cliente HTTP centralizado para `FormData` y descarga binaria. No serializar archivos como JSON ni fijar manualmente el boundary de `Content-Type`; conservar bearer, tratamiento de errores y protección de sesión.
- Descargar mediante respuesta Blob, nombre seguro y liberación de URL temporal. Evitar renderizar archivos no confiables como HTML de la aplicación.
- Presentar nombre, tipo, tamaño y fecha; confirmar eliminación lógica y actualizar la lista. El límite predeterminado del servicio es 10 MiB; comprobar la configuración efectiva antes de anunciarlo como límite del entorno. Manejar 413.
- Las restricciones de propietario/administrador se aplican en servidor. La asociación documento-reserva es opcional en RF-NEG-10 y no está implementada en este contrato.

**Aceptación:** subir, listar y descargar conserva el contenido; eliminación devuelve 204; archivo ajeno queda protegido; los errores de descarga se procesan antes de convertir la respuesta en archivo.

**Estado del bloque:** Validado (RF-DOC-01 a RF-DOC-04, RD-06 a RD-08).

- **API local real.** Se contrastaron el controlador y los servicios del backend en `main` (`5118e18`) y se probó el contenedor local en `127.0.0.1:5137`. Con dos cuentas Estándar de prueba, la segunda quedó excluida del listado del archivo de la primera y recibió `403` al descargarlo o eliminarlo. El Administrador pudo listar, descargar y eliminar documentos ajenos. Tras el borrado, la descarga devolvió `404`. El contenedor tenía configurados 10 485 760 bytes y devolvió `413` al exceder ese límite por un byte.
- **Chrome headless con API real.** La ruta directa sin sesión redirigió a `/login`. Tras iniciar sesión, se subió un binario, se confirmó su aparición en el listado y se compararon los bytes del archivo descargado. A 375 × 667 la página no desbordó horizontalmente. Se activaron por teclado la descarga y la cancelación de la confirmación. Abrir la confirmación y cancelarla emitió cero peticiones de eliminación. Dos envíos síncronos consecutivos emitieron una sola petición de subida y una sola petición de eliminación. Esta última devolvió `204` y el listado actualizado dejó de mostrar el documento.
- **Respuestas simuladas.** `npm test` aprobó 73 pruebas en 7 suites. Los casos cubren la proyección, multipart y regresión JSON, bytes binarios, errores HTTP antes de leer un Blob, autorización visual, límites, respuestas tardías y revocación de la URL temporal. `npm run lint` y `npm run build` finalizaron correctamente. La revisión visual manual en dispositivos físicos queda pendiente.
- **Reproducción manual.** Con Vite apuntando a la API local mediante `VITE_DEV_API_PROXY_TARGET`, abrir `/documentos` con una cuenta Estándar, subir un binario pequeño, descargarlo y comparar los hashes. Abrir la confirmación, cancelar y reabrir para confirmar. Usar otra cuenta Estándar y una Administradora para comprobar la visibilidad. Repetir a 375 px y usar Tab y Espacio para recorrer las acciones.

## 10. Notificaciones y preferencia de correo

- Pantalla `/notificaciones` con filtro todas/leídas/no leídas.
- Consulta: `GET /api/notificaciones` con `leida=true` o `false` cuando corresponda.
- Lectura: `PUT /api/notificaciones/{id}/leida`. No usar la antigua ruta propuesta `/leer`.
- Preferencia en perfil: `GET` y `PUT /api/usuarios/yo/notificaciones-correo`, cuerpo `{ habilitado }`.
- Mostrar eventos existentes: solicitud creada/aprobada/rechazada y reserva confirmada. No prometer notificaciones para cada cambio de reserva.
- La preferencia controla correos de notificación; no debe presentarse como cancelación de correos necesarios para activación o recuperación. No modificar retroactivamente la cola.

**Aceptación:** los eventos reales llegan a sus destinatarios; marcar leída actualiza el filtro; un usuario no puede marcar una ajena; desactivar correo conserva la notificación en sistema. Empezar con refresco explícito; tiempo real y WebSockets quedan fuera.

**Estado:** Validado.

- **Contrato contrastado:** se revisaron los controladores `NotificacionesController` y `PreferenciaNotificacionesController`, el DTO `PreferenciaNotificacionesRequest`, los servicios de listado, marcado, preferencia y eventos, y el repositorio de notificaciones del backend local (`5118e18`). La proyección, los códigos y los destinatarios figuran en el [contrato HTTP](contrato-api-frontend.md#bandeja-y-preferencia-de-correo).
- **API real desde Chrome:** Vite en `127.0.0.1:5180` con proxy a la API .NET en Docker en `localhost:5137`. Con tres cuentas estándar nuevas y el administrador local de demostración se verificó que la creación de solicitudes llegó al administrador, que aprobación y rechazo llegaron a sus respectivos solicitantes y que la confirmación llegó al propietario. Una cuenta ajena y el administrador recibieron `403` al intentar marcar una notificación de prueba ajena. Se verificaron también `401` sin sesión, `400` para filtro inválido o preferencia nula y `404` con un ID inexistente.
- **Interfaz contra la API real:** se recorrieron los tres filtros, la actualización manual y el marcado explícito con conservación de la primera fecha al repetir el PUT. El motivo de rechazo con etiquetas se presentó como texto. En el perfil se deshabilitó el correo y el valor persistió tras cerrar sesión e iniciar de nuevo. La confirmación posterior creó una notificación interna para el propietario. Los IDs de la cola de correos de ese destinatario coincidieron antes y después de confirmar, incluido el correo de aprobación anterior. En un viewport de 375 × 667 se comprobaron la bandeja y el perfil sin desbordamiento horizontal y el uso de Tab y Enter en la bandeja.
- **Simulación controlada:** en Chrome se retuvo la respuesta del PUT real de marcado y se cambió el filtro durante la espera. Dos clics síncronos enviaron una sola escritura y la recarga posterior conservó el filtro elegido. También se inyectó un `503` en el guardado de preferencia. El perfil conservó el valor confirmado y el reintento explícito guardó el cambio en la API. Las pruebas de Node cubren el contrato, las consultas rápidas reemplazadas, respuestas tardías de otras sesiones o vistas, exclusión de dobles envíos, errores y reintento.
- **Verificación local:** `npm test` (80 pruebas aprobadas), `npm run lint` y `npm run build` correctos.

**Recorrido manual:** con dos cuentas de prueba y un administrador local, crea solicitudes de permiso y resuélvelas con resultados distintos. Abre `/notificaciones` en cada sesión, comprueba destinatarios y cambia entre No leídas y Leídas después del marcado. Deshabilita los correos en `/perfil`, cierra sesión y vuelve a entrar para comprobar el valor. Crea una reserva con la cuenta que obtuvo el permiso y confírmala como administrador. Actualiza la bandeja del propietario y compara su cola de correo antes y después de la confirmación.

## 11. Administración de usuarios

- `/admin/usuarios` muestra identificador, nombre, correo, rol y estado activo. Incluye actualización manual y estados de carga, vacío y error. Cada cambio requiere confirmación con el nombre y el correo de la cuenta.
- La pantalla envía `{ rol }` o `{ activo }` según el cambio. Omite cambios redundantes y bloquea visualmente la autodesactivación. Tras guardar vuelve a consultar la API. Si cambia el rol propio, actualiza primero la identidad con `GET /api/usuarios/yo`.
- “Enviar código de restablecimiento” invoca `PUT /api/usuarios/{id}/contrasena` sin cuerpo y confirma el encolado del correo. En el backend `5118e18`, el servicio también bloquea el acceso con la contraseña anterior, revoca sesiones y registra `ForzarRestablecimiento` para RF-CA-13.

**Evidencia**

- **Chrome y API real en Docker**. Estándar recibió la vista de acceso denegado. Administrador consultó el listado y la API devolvió `403` ante autodesactivación. Se comprobó el cambio de rol, la desactivación con revocación de sesiones y la reactivación de cuentas temporales. Al cambiar su propio rol, el administrador temporal perdió el listado, los controles y la navegación administrativa. El restablecimiento informó correo en cola y devolvió `401` tanto para la sesión previa como para el intento de acceso con la contraseña anterior. Se comprobó el foco con Enter y Escape, la presentación a 390 px y un solo PUT ante dos clics síncronos. Al terminar se desactivaron las cuentas temporales y se conservó el acceso del administrador inicial.
- **Pruebas simuladas en Node**. Validación de DTOs y cuerpos, errores HTTP, protección de la cuenta propia, actualización del rol con la vista desmontada y protección de una sesión nueva frente a respuestas tardías.
- **Verificación local**. `npm test` (86 pruebas aprobadas), `npm run lint` y `npm run build` correctos.
- **Límites de la verificación**. La auditoría se contrastó con el servicio y las pruebas de persistencia del backend. El recorrido de navegador comprobó el bloqueo y la revocación, y dejó sin verificar la entrega SMTP y la fila de auditoría en la base del contenedor.

**Recorrido manual**. Desde un administrador local, abre `/admin/usuarios`, comprueba el listado y prueba confirmar y cancelar cambios sobre dos cuentas temporales. Con una de ellas promovida a Administrador, cambia su propio rol a Estándar y comprueba que desaparece la navegación administrativa. Solicita el restablecimiento para la segunda cuenta y verifica el mensaje de cola y el rechazo del acceso anterior. El recorrido automatizado está en `tests/admin-usuarios.browser.mjs` y usa Vite en el puerto 5173, Chrome con depuración local en el 9241 y el contenedor local `sistema-reservas-api-1` con salida a archivos `.eml`.

## 12. Cola de correos

- Pantalla `/admin/correos` y detalle sobre `GET /api/correos` y `GET /api/correos/{id}`.
- Mostrar destinatario, asunto, estado, intentos, creación, envío y error público cuando corresponda. No hay endpoint de cuerpo del correo, reintento manual ni envío desde esta pantalla.
- Verificar el tratamiento de `{ error: "..." }` en el 404 del detalle: el cliente común puede requerir reconocer esa clave como mensaje controlado o usar su mensaje genérico.
- El envío, credenciales SMTP y política de reintentos pertenecen al backend. Los filtros locales deben identificarse como filtros sobre datos cargados: no hay que asumir paginación o filtros remotos inexistentes.

**Estado**. Validado.

- **Contrato contrastado**. En el backend local `5118e18` se revisaron `CorreosController`, su proyección, `ListadoCorreosService`, `ColaCorreosRepository`, `CorreoEnCola`, `EstadoCorreo`, `ProcesadorColaCorreos`, `ErrorPublicoCorreo` y las pruebas de controlador, HTTP, procesamiento, persistencia y auditoría. La proyección usa el mensaje público fijo incluso para un error histórico. El detalle de campos y estados figura en el [contrato HTTP](contrato-api-frontend.md#cola-de-correos).
- **Chrome y API real**. Con Vite en el puerto 5173 y la API Docker en el 5137, se verificaron los dos `403` y la ausencia de acceso y navegación para Estándar. Un Administrador consultó listado y detalle. Una solicitud de recuperación generó un registro que apareció al refrescar y el detalle actualizado mostró `Enviado` con fecha de envío. Se comprobó el `404` real con `{ error }`, el uso de Enter y Escape con retorno del foco y la ausencia de desbordamiento a 390 px.
- **Simulaciones**. En Chrome se redirigió una consulta de detalle hacia un GUID inexistente de la API real y se comprobó que desaparecían los metadatos anteriores. Se retuvo una respuesta para comprobar selección rápida. En Node se cubrieron los tres estados, errores de transporte como datos simulados, fechas nulas, respuestas inválidas, `401`, `403`, `404`, red, `503`, duplicados y respuestas obsoletas por reemplazo o cambio de sesión.
- **Verificación local**. `npm test` (92 pruebas aprobadas), `npm run lint` y `npm run build`.
- **Límites**. El estado `Fallido` y el reintento se cubren mediante simulaciones y lectura del código. La recepción en un buzón quedó fuera de la verificación.

**Recorrido manual**. Con una cuenta Estándar activa, abre `/admin/correos` y confirma el acceso denegado. Entra como Administrador, abre un correo y cierra el detalle con Escape. Desde una ventana privada, solicita la recuperación para una cuenta temporal activa. Actualiza el listado, abre el nuevo registro y actualiza su detalle para comprobar el estado y la fecha de envío. Repite la navegación a 390 px. Para comprobar el `404` en la API, consulta un GUID inexistente con una sesión administrativa.

## 13. Reportes

- Pantalla `/reportes` con dos vistas: solicitudes por estado y reservas por espacio.
- `GET /api/reportes/solicitudes-por-estado?desde=YYYY-MM-DD&hasta=YYYY-MM-DD`.
- `GET /api/reportes/reservas-por-espacio?desde=YYYY-MM-DD&hasta=YYYY-MM-DD`.
- Fechas obligatorias, rango inclusivo y `desde <= hasta`. Core filtra creación por días UTC; reservas usa la fecha de calendario de la reserva. Explicar estas bases cuando afecten la lectura.
- Consumir agregados del servidor: Core devuelve grupos por estado y total; negocio devuelve cantidad, horas totales y duración promedio por espacio, además de totales. El reporte de reservas contempla Confirmadas y Finalizadas.
- Administrador ve datos globales y Estándar solo propios. Presentar tabla accesible; agregar gráfico de barras si ayuda. No calcular ocupación porcentual sin capacidad/horas disponibles ni reagrupar listados como sustituto del reporte.

**Aceptación:** datos de prueba conocidos producen grupos y totales esperados; cambiar fechas modifica resultados; sin datos se presenta estado vacío; una petición anterior lenta no sobreescribe el rango más reciente.

**Estado**. Validado.

- **Contrato contrastado**. Backend local `5118e18`. Se revisaron el controlador, las proyecciones Core, `RangoFechasReporte`, los dos servicios y las consultas agregadas de ambos repositorios. Las pruebas vigentes de controlador, HTTP, servicios y persistencia documentan el alcance por rol, los límites inclusivos, los extremos de calendario y el redondeo con precisión de ticks. Véase el [contrato HTTP](contrato-api-frontend.md#reportes).
- **API real**. El recorrido creó solicitudes y reservas de dos cuentas temporales exclusivamente por HTTP y comparó los totales de Administrador con la línea base. Comprobó una solicitud propia por cuenta y dos adicionales en el total global, una reserva propia de 1,25 h y un grupo global de dos reservas con 1,26 h y 0,63 h de media. Comprobó ambos extremos del rango de reservas, un rango de un día UTC, los estados incluidos y excluidos, un vacío y los códigos `400` y `401`. Conservó siete dígitos en los horarios y verificó los casos de 18 segundos y 17,9999999 segundos alrededor del punto medio de redondeo. Las cuentas temporales quedaron desactivadas mediante la API.
- **Chrome y API real**. Se comprobó la protección de acceso directo, los alcances personal y global, los valores renderizados, la conservación del rango aplicado mientras se editan las fechas, el mensaje vacío, el foco de validación con Enter, el foco visible de la tabla con Tab y la presentación a 390 px.
- **Pruebas simuladas**. El ejecutor de Node cubre rutas y parámetros exactos, fechas, DTOs inválidos, vacíos, unidades, totales, duplicados, consultas sustituidas, aislamiento de sesiones, `400`, `401`, `403`, red y sanitización de `500`.
- **Verificación local**. `npm test` (97 pruebas aprobadas), `npm run lint` y `npm run build`.
- **Límites**. El recorrido real crea solicitudes en el día UTC vigente. El comportamiento alrededor de medianoche y el extremo `9999-12-31` se contrastaron con las pruebas del backend. Las respuestas demoradas, `403`, fallos de red y `5xx` se cubrieron mediante simulaciones.

**Recorrido manual**. Inicia sesión con una cuenta Estándar con solicitudes y reservas conocidas y abre `/reportes`. Selecciona cada reporte y consulta un período que incluya los datos. Edita las fechas y comprueba que la tabla mantiene el rango aplicado hasta enviar otra consulta. Consulta un rango sin registros y repite con Administrador para verificar el alcance global. Navega con Tab y Enter y repite a 390 px. El recorrido reproducible es `node tests/reportes.browser.mjs`, con Vite en 5173, Chrome con depuración en 9241 y la API Docker local en 5137 con salida a archivos `.eml`.

## 14. Consulta administrativa de auditoría (RF-AUD-07)

- Pantalla administrativa de solo lectura `/admin/auditoria` sobre `GET /api/auditoria`.
- Filtros opcionales omitiendo parámetros vacíos: `usuarioId` (GUID con guiones distinto de `Guid.Empty`), `entidad` (`Documento`, `SolicitudPermiso` o `Usuario`) y rango inclusivo de días UTC `desde`/`hasta` (independientes o combinados con `desde <= hasta`). Sin filtros de acción, paginación remota, entidades adicionales ni endpoint de detalle.
- Consulta explícita y actualización manual, distinguiendo filtros editados de los aplicados al resultado.
- Tabla accesible con fecha en `America/Santo_Domingo`, usuario (resolviendo nombre/correo desde `GET /api/usuarios` como mejora opcional y conservando siempre el ID con fallback), acción, entidad con `entidadId` y despliegue local de `valorAnterior` y `valorNuevo` como texto plano sin interpretar HTML.

**Estado.** Implementado, pendiente de revisión.

- **Contrato contrastado.** Backend local `5118e18` (`AuditoriaController`, `FiltrosAuditoriaRequest`, `ConsultaHistorialAuditoriaService`, `ConsultaHistorialAuditoria`, `RegistroAuditoria` y `EventoAuditoria`), además de inspección de serialización JSON en vivo contra `127.0.0.1:5137`: 8 campos camelCase (`id`, `usuarioId`, `accion`, `tipoEntidad`, `entidadId`, `fechaUtc`, `valorAnterior`, `valorNuevo`), orden `fechaUtc` descendente y `id` ascendente. Véase el [contrato HTTP](contrato-api-frontend.md#auditoría).
- **Verificación real en Chrome y API (`node tests/auditoria.browser.mjs`, Vite `127.0.0.1:5173`, Chrome CDP `9241`, API Docker `127.0.0.1:5137`):** redirección sin sesión a `/login`; cuenta Estándar sin enlace administrativo, vista de acceso denegado y `403` real en `GET /api/auditoria`; Administrador con enlace `/admin/auditoria`, consulta inicial, generación de evento real `DesactivarUsuario` sobre cuenta temporal y aparición tras pulsar `Actualizar`; filtros individuales (`usuarioId`, `entidad`, `desde`, `hasta`), aviso de filtros editados sin disparar peticiones automáticas, filtros combinados, resultado vacío en rango futuro, despliegue local de `valorAnterior`/`valorNuevo` con `0` peticiones HTTP extra, validación con foco en rango invertido y presentación móvil (`375x667` y `390x844`) sin desbordamiento horizontal (`0` errores de consola y `0` excepciones).
- **Verificación simulada:** en Chrome (vía CDP `Fetch` controlado, sin alterar SQL ni backend) se comprobó que `valorAnterior`/`valorNuevo` con etiquetas `<img onerror=...>` y `<script>` se renderizan estrictamente como texto plano sin ejecutar código, y que respuestas tardías tras cambio de consulta o cierre de sesión se cancelan/descartan sin sobrescribir ni filtrar datos. En Node (`src/features/auditoria/auditoriaService.test.ts`) se cubrieron validación de GUID/entidades/fechas, omisión de vacíos, respuestas vacías/inválidas, `400`, `401` acotado, `403` sin cerrar sesión, red, `5xx` sanitizados, deduplicación, reemplazo y aislamiento entre sesiones.
- **Verificación local:** `npm test` (102 pruebas aprobadas, 0 fallos), `npm run lint` (0 errores), `npm run build` (`tsc -b && vite build` exitoso) y `git diff --check` limpio.
- **Límites y no verificados:** sin modificar backend ni reloj del servidor, no se forzaron en vivo fallos `5xx` ni corte de red real (cubiertos en pruebas simuladas de Node); la presentación móvil se verificó en emulación de Chrome (`375x667` y `390x844`) y no en dispositivo físico. `RF-NEG-01` permanece pendiente del backend.

## Pendientes de backend y decisiones compartidas

| Tema | Evidencia o limitación | Consecuencia |
|---|---|---|
| Activación y correo | Resuelto en bloque 02: pantalla `/activar?token=...`, API `/api/activaciones` y `/api/activaciones/reenviar` (`auth: false`) | El backend genera enlaces con `APP_PUBLIC_BASE_URL=http://localhost:5173` sin interceptar `/activar` en Vite |
| Restablecimiento forzado | El backend bloquea la credencial anterior, revoca sesiones y registra auditoría al encolar el código | La prueba real confirmó el bloqueo y la revocación. La entrega depende del transporte de correo |
| Auditoría | Expuesto en el backend `5118e18` mediante `GET /api/auditoria` y consumido en `/admin/auditoria` por el Bloque 14 (`feature/frontend-audit`) | `RF-AUD-07` queda cubierto por el Bloque 14 (pendiente de revisión e integración en `main`) |
| Cuatro entidades de negocio relacionadas | RF-NEG-01 exige modelo persistente, no cuatro pantallas o entidades Core | Verificación y posible ampliación backend separada; este plan no certifica su cumplimiento |
| Motivo del rechazo | No está en la proyección de solicitudes listadas | Ampliar DTO si debe permanecer consultable tras recarga |
| Permisos efectivos | Identidad no devuelve capacidades concedidas | Manejar 403 y evitar inferencias de autorización irrevocables en UI |
| Catálogo/disponibilidad de espacios | No hay endpoints dedicados | Usar contrato de espacio textual; catálogo/calendario requiere otro alcance |

## Reglas de implementación y cierre de cada PR

1. Un bloque funcional por rama; commits con propósito único. Incluir tipos, servicios, UI, pruebas relevantes y documentación del bloque no rompe la atomicidad si forman una sola entrega coherente. Separar refactorizaciones ajenas.
2. Organizar por funcionalidad bajo `features/`, con componentes y servicios propios; compartir transporte/configuración/UI donde exista reutilización real. Mantener la arquitectura headless: React consume API, sin EF, SMTP, credenciales de proveedor ni reglas autoritativas de servidor.
3. Reutilizar sesión en memoria; sin localStorage, IndexedDB, cookies JavaScript o refresh tokens inventados. Limpiar datos de funcionalidades al logout. Ignorar o cancelar respuestas antiguas al cambiar sesión, filtros o entidad.
4. Formularios en español con etiquetas, foco visible, errores por campo, progreso y bloqueo de doble envío. Incluir estados cargando, vacío, error y éxito en cada consulta.
5. Ejecutar `npm test`, `npm run lint` y `npm run build`. Añadir pruebas significativas para contratos, autorización visible, estados y concurrencia nueva; no confundir mocks con integración real.
6. Ejecutar el recorrido específico del bloque contra API .NET local y navegador, con cuentas de prueba: Estándar activo, inactivo, usuario sin permiso y Administrador distinto del solicitante; usar otro Administrador si se prueba autoaprobación. Confirmar códigos HTTP sin guardar credenciales/tokens en evidencias.
7. Documentar lo observado, lo no probado y cualquier dependencia backend. No declarar todo el módulo aprobado si solo compiló.

## Próximo paso concreto

**Estado del cierre de primera fase (referencia histórica de 13 bloques):** integrado en `main` (`5f1b8fa`, PR #17; detalle en [docs/cierre-funcional-frontend.md](cierre-funcional-frontend.md)).

**Estado del Bloque 14 (`feature/frontend-audit`, `RF-AUD-07`):** **Implementado, pendiente de revisión.**

1. Revisar el Bloque 14 (`feature/frontend-audit`, consulta administrativa de auditoría en `/admin/auditoria`) y validar su integración en `main`, conservando `RF-NEG-01` como pendiente del backend.
2. **Siguiente fase (tras integrar el Bloque 14):** rediseño visual y simplificación de textos de experiencia de usuario, retirando rutas `/api/...`, términos técnicos de DTO y códigos `RF-XX`/`RD-XX` visibles en las pantallas anteriores.
