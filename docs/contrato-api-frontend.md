# Contrato HTTP de la API para el Frontend de ReservaX

Este documento consolida el contrato HTTP verificado a partir de `docs/ReservaX_Plan_Frontend.md`, `AGENTS.md`, `docs/contrato-negocio.md`, `docs/gestion-permisos.md`, `docs/maquina-de-estados.md` y `docs/requerimientos-core.md`.

La aplicación de frontend en React consume exclusivamente esta API HTTP. No se copian servicios ni reglas autoritativas de negocio en C# al navegador: toda autorización y validación definitiva ocurre en el servidor (RD-02, RD-06, RD-07).

---

## 1. Convenciones generales de transporte y sesión

- **Autenticación:** `POST /api/sesiones` devuelve `{ token, vencimiento }` (`201 Created`). El token es opaco (no asumir JWT) y se mantiene exclusivamente en memoria (`AuthProvider` / `sessionStore`).
- **Cabecera de sesión:** Las operaciones autenticadas bajo `/api` envían `Authorization: Bearer <token>`. El token nunca se adjunta a rutas fuera de `/api`.
- **Claves JSON con y sin `ñ`:** El backend serializa y recibe nombres específicos según el DTO:
  - Con `ñ`: `contraseña` (`POST /api/sesiones`, `POST /api/usuarios`), `contraseñaActual` y `contraseñaNueva` (`PUT /api/usuarios/yo/contrasena`).
  - Sin `ñ`: `contrasenaNueva` (`POST /api/recuperacion-contrasena/cambio`).
  - Nunca recortar (`trim`) ni transformar contraseñas en cliente.
- **Códigos de estado transversales:**
  - `400 Bad Request`: error de validación o regla de entrada (`{ mensaje }` o `{ errors }` / `{ errores }`).
  - `401 Unauthorized`: en petición autenticada invalida únicamente la sesión asociada al token utilizado y redirige a `/login`; en login (`POST /api/sesiones`) representa credenciales rechazadas sin alterar otra sesión.
  - `403 Forbidden`: permiso o rol insuficiente, cuenta inactiva o cuenta bloqueada temporalmente. Conserva la sesión activa cuando ocurre en una operación autenticada.
  - `404 Not Found`: recurso inexistente (`{ mensaje }` o `{ error }` en detalle de cola de correos).
  - `409 Conflict`: conflicto de estado, duplicado o solapamiento de horario.
  - `413 Payload Too Large`: archivo excede el límite configurado en subida de documentos.
  - `422 Unprocessable Entity`: imposibilidad de evaluar pronóstico climático para la fecha/horario de la reserva.
  - `500–599` (`502`, `503`, `504`): error o indisponibilidad temporal del servidor o proveedor externo. El cliente HTTP descarta siempre el cuerpo del servidor en respuestas `5xx` y presenta un mensaje público seguro (RD-08).
- **Fechas y horas:**
  - `fecha` de reserva (`YYYY-MM-DD`) y horarios (`horaInicio`, `horaFin` compatibles con `TimeSpan`, ej. `09:00:00`) se tratan como valores de calendario sin conversión a UTC que desplace el día.
  - Instantes UTC (`vencimiento`, `creadaEn`, etc.) incluyen zona explícita ISO-8601 y se muestran en `America/Santo_Domingo`.
- **Enrutamiento SPA y fallback en producción:**
  - En despliegues detrás de un reverse proxy (Nginx, IIS, Caddy), enrutar `/api/*` directamente al backend de ASP.NET Core antes del fallback de la SPA (`try_files $uri /index.html` solo para rutas de cliente), de modo que el fallback de rutas SPA nunca absorba llamadas a `/api/*`.

---

## 2. Control de acceso, sesión y perfil

| Método y ruta | Acceso | Entrada (Request) | Respuesta / Notas verificadas |
| --- | --- | --- | --- |
| `POST /api/usuarios` | Público | `{ nombre, correo, contraseña }` | Crea cuenta en estado inactivo y rol `Estandar`, encolando correo de activación (`201`/`200`; `400` validación; `409` correo duplicado). No inicia sesión automáticamente. |
| `GET /api/activaciones?token=...` | Público | Query `token` | Activa la cuenta con token de un solo uso (`auth: false`, usando el proxy `/api`). La pantalla de React se sirve en `/activar?token=...` sin interceptar `/activar` en Vite, y el backend genera enlaces usando `APP_PUBLIC_BASE_URL=http://localhost:5173`. El canje se ejecuta mediante confirmación explícita del usuario y luego se limpia `?token` de la URL. |
| `POST /api/activaciones/reenviar` | Público | `{ correo }` | Reenvía enlace de activación (`auth: false`, usando el proxy `/api`) con respuesta pública idéntica exista o no el correo e invalida el token previo. |
| `POST /api/sesiones` | Público | `{ correo, contraseña }` | `201` con `{ token, vencimiento }` (ISO-8601 con zona explícita). `401` credenciales inválidas; `403` cuenta inactiva (RF-CA-15) o bloqueada 15 min tras 5 intentos fallidos (RF-CA-19). |
| `DELETE /api/sesiones` | Autenticado | Cabecera `Authorization: Bearer <token>` | Revoca la sesión activa (`204`/`200`). El cliente limpia siempre la memoria local e informa si la revocación remota falla. |
| `GET /api/usuarios/yo` | Autenticado | — | `200` con `{ id, nombre, correo, rol }` donde `rol` es `"Administrador"` o `"Estandar"`/`"Estándar"`. `id` es obligatorio en el cliente para validaciones de propietario y restricciones sobre la propia cuenta. No incluye catálogo de permisos concedidos. |
| `PUT /api/usuarios/yo/contrasena` | Autenticado | `{ contraseñaActual, contraseñaNueva }` | Cambia la contraseña propia (`auth: true`, ambas claves con `ñ`, sin recortar ni transformar contraseñas ni enviar confirmación) validando la actual y la política mínima (8+ caracteres, letras y números). En `200` (`{ mensaje }`), el backend invalida las sesiones del usuario (RF-CA-12, RF-CA-22), por lo que el cliente limpia la sesión local correspondiente (sin invocar `DELETE /api/sesiones`), redirige a `/login` y presenta confirmación. En `400` (`{ mensaje }` / `{ errors }`) conserva la sesión activa y muestra el rechazo; en `401` aplica la invalidación centralizada. |
| `POST /api/recuperacion-contrasena` | Público | `{ correo }` | Inicia recuperación (`auth: false`) con respuesta pública neutral (`200` con `{ mensaje }`) exista o no el correo y encola código de 6 dígitos de un solo uso; `400` si el correo no tiene formato válido. |
| `POST /api/recuperacion-contrasena/cambio` | Público | `{ correo, codigo, contrasenaNueva }` | Canjea el código (`auth: false`, clave `contrasenaNueva` sin `ñ` sin recortar ni transformar, `codigo` tratado como texto para conservar ceros iniciales). En `200` (`{ mensaje }`) actualiza contraseña e invalida sesiones previas (RF-CA-12). En `400` (`{ mensaje }` / `{ errors }`) rechaza código inválido, vencido, ya usado, superado en intentos o contraseña que incumpla política / igual a la anterior. |
| `GET /api/usuarios/yo/notificaciones-correo` | Autenticado | — | `200` con `{ habilitado: boolean }` o `401` si no hay una sesión válida. |
| `PUT /api/usuarios/yo/notificaciones-correo` | Autenticado | `{ habilitado: boolean }` | `200` con `{ habilitado: boolean }`, `400` si falta un booleano válido y `401` si no hay una sesión válida. |

---

## 3. Solicitudes de permisos (Core)

Catálogo vigente en el servidor: `CrearReserva`. El rol `Administrador` posee el permiso de forma implícita en la implementación actual (`docs/gestion-permisos.md` D-GP-07).

| Método y ruta | Acceso | Entrada (Request) | Respuesta / Notas verificadas |
| --- | --- | --- | --- |
| `POST /api/solicitudes-permisos` | Autenticado | `{ permiso: "CrearReserva" }` | `201` crea solicitud en estado `Pendiente` y devuelve `{ id, permiso, estado, mensaje }`. `409` ante solicitud `Pendiente` existente (`{ mensaje }`); `400` ante permiso ya otorgado explícitamente o permiso inválido (`{ mensaje }`). |
| `GET /api/solicitudes-permisos/mias` | Autenticado | — | `200` con arreglo de solicitudes propias en proyección `{ id, solicitanteId, permiso, estado, creadaEn }`. EF Core / SQL Server serializa `creadaEn` como `DateTime` UTC sin sufijo `Z` (`"YYYY-MM-DDTHH:mm:ss.fffffff"`); el cliente normaliza el instante como UTC para formatearlo en `America/Santo_Domingo`. |
| `GET /api/solicitudes-permisos/pendientes` | Administrador | — | `200` con arreglo de solicitudes en estado `Pendiente` en proyección `{ id, solicitanteId, permiso, estado, creadaEn }` (`403` si el usuario es `Estandar`). |
| `PUT /api/solicitudes-permisos/{id}/aprobar` | Administrador | — | `200` con `{ id, estado: "Aplicada", mensaje }`: aprueba, otorga el permiso y persiste estado final `Aplicada`. `403` si el administrador intenta aprobar su propia solicitud (`solicitanteId === usuario.id`, RF-GP-07). `404` si no existe; `409` si ya no está `Pendiente`. |
| `PUT /api/solicitudes-permisos/{id}/rechazar` | Administrador | `{ motivo }` | `200` con `{ id, estado: "Rechazada", motivo, mensaje }`: rechaza solicitud `Pendiente` dejando estado `Rechazada`. Exige `motivo` no vacío (`400`). `403` si intenta rechazar su propia solicitud (RF-GP-07); `404` si no existe; `409` si ya no está `Pendiente`. |

> **Limitación registrada del contrato de lectura:** La proyección de los listados de solicitudes (`GET /mias` y `GET /pendientes`) no incluye `motivoRechazo`, `aprobadorId` ni `resueltaEn` (aunque `PUT /rechazar` sí devuelve `motivo` en la respuesta inmediata de la operación). No inventar estos campos en las tablas de listado.

---

## 4. Reservas y evaluación climática (Negocio)

Estados de reserva: `Solicitada`, `Confirmada`, `Rechazada` (terminal), `Cancelada` (terminal) y `Finalizada` (terminal).

Proyección verificada de lectura y operación (`ReservasController.Proyectar`):

```json
{
  "id": "08896832-adce-4531-a797-12bc6a553f3f",
  "usuarioId": "8ea6c871-3de3-4abe-a203-ee83415045ba",
  "espacio": "LAB B06",
  "fecha": "2027-03-15T00:00:00",
  "horaInicio": "09:00:00",
  "horaFin": "11:00:00",
  "estado": "Solicitada",
  "creadaEn": "2026-11-30T20:16:42.9486599Z"
}
```

- `fecha` se serializa como `DateTime` sin zona (`"YYYY-MM-DDT00:00:00"` porque `CrearReservaService` persiste `fecha.Date`). El cliente extrae exclusivamente la porción de calendario `YYYY-MM-DD` sin construir un `Date` local ni aplicar conversiones UTC.
- `horaInicio` y `horaFin` se serializan como `TimeSpan` de .NET (`"HH:mm:ss"` o `"HH:mm:ss.fffffff"` con fracción opcional de hasta 7 dígitos cuando existen ticks subsegundo). El cliente admite y conserva las fracciones de hasta 7 dígitos sin truncarlas y compara los horarios con precisión de ticks (`100 ns`).
- `creadaEn` se serializa con sufijo `Z` en la respuesta inmediata de `POST /api/reservas` (`DateTime.UtcNow` con `DateTimeKind.Utc`) y sin sufijo `Z` al leerse desde SQL Server/EF Core en `GET /api/reservas/mias`, `GET /api/reservas` y `PUT /api/reservas/{id}/confirmar|rechazar|cancelar|finalizar` (`DateTimeKind.Unspecified`); el cliente normaliza ambos a UTC para presentarlos en `America/Santo_Domingo`.

| Método y ruta | Acceso | Entrada (Request) | Respuesta / Notas verificadas |
| --- | --- | --- | --- |
| `POST /api/reservas` | Autenticado con permiso `CrearReserva` | `{ espacio, fecha, horaInicio, horaFin }` | `201` crea reserva en estado `Solicitada` con propietario tomado de la sesión y devuelve directamente la proyección `{ id, usuarioId, espacio, fecha, horaInicio, horaFin, estado, creadaEn }` (sin envoltorio `{ reserva }`). `espacio` es texto libre obligatorio de hasta 200 caracteres (`EspacioReserva.LongitudMaxima = 200`, normalizado en el servidor con `Trim().ToUpperInvariant()`). `fecha`, `horaInicio` y `horaFin` son obligatorios (omitir `horaInicio` se rechaza con `400`, mientras que `00:00:00` explícito es válido), la fecha conserva sus componentes civiles incluso si se envía con desfase horario, y el horario debe cumplir `00:00 <= HoraInicio < HoraFin < 24:00` (`400` normalizado a `{ mensaje }` sin exponer tipos internos CLR). `401` sin sesión válida; `403` sin permiso `CrearReserva`; `409` conflicto de horario (`{ mensaje }`); `503` bloqueo de aplicación por fecha no adquirido (`sp_getapplock`). |
| `GET /api/reservas/mias` | Autenticado | — | `200` con arreglo de reservas propias en la proyección `{ id, usuarioId, espacio, fecha, horaInicio, horaFin, estado, creadaEn }`, ordenadas por `Fecha`, `HoraInicio` e `Id`. |
| `GET /api/reservas` | Administrador | — | `200` con arreglo de todas las reservas del sistema en la proyección `{ id, usuarioId, espacio, fecha, horaInicio, horaFin, estado, creadaEn }`, ordenadas por `Fecha`, `HoraInicio` e `Id` (sin nombre ni correo del usuario ni filtros/paginación remotos). `401` sin sesión válida; `403` si el rol no es `Administrador`. |
| `PUT /api/reservas/{id}/confirmar` | Administrador | — | `200` sin cuerpo de entrada y con la proyección de la reserva actualizada (`Solicitada -> Confirmada`). `401` sin sesión; `403` si no es `Administrador`; `404` si no existe; `409` si el estado actual no es `Solicitada`. |
| `PUT /api/reservas/{id}/rechazar` | Administrador | — | `200` sin cuerpo de entrada (no existe campo `motivo` en `ReservasController.PutRechazar`) y con la proyección de la reserva actualizada (`Solicitada -> Rechazada`). `401` sin sesión; `403` si no es `Administrador`; `404` si no existe; `409` si el estado actual no es `Solicitada`. |
| `PUT /api/reservas/{id}/cancelar` | Propietario o Administrador | — | `200` sin cuerpo de entrada y con la proyección de la reserva actualizada (`Solicitada \| Confirmada -> Cancelada`). `401` sin sesión; `403` si un usuario Estándar intenta cancelar una reserva ajena; `404` si no existe; `409` si la reserva ya está en un estado terminal (`Rechazada`, `Cancelada`, `Finalizada`). |
| `PUT /api/reservas/{id}/finalizar` | Administrador | — | `200` sin cuerpo de entrada y con la proyección de la reserva actualizada (`Confirmada -> Finalizada`). `401` sin sesión; `403` si no es `Administrador`; `404` si no existe; `409` si el estado actual no es `Confirmada`. |
| `GET /api/reservas/{id}/evaluacion-climatica` | Propietario o Administrador | — | `200` con la proyección `{ reservaId, fecha: "YYYY-MM-DD", horaInicio, horaFin, zonaHoraria, ubicacion: { nombre, latitud, longitud }, probabilidadMaximaLluvia, umbralProbabilidadLluvia, advertenciaLluvia, horasEvaluadas: [{ hora, probabilidadLluvia }], orientacion, mensaje }` (`ReservasController.ProyectarEvaluacion`, donde `fecha` es `DateOnly` `"YYYY-MM-DD"` y `horaInicio`/`horaFin`/`hora` son `TimeSpan` `"HH:mm:ss"` o `"HH:mm:ss.fffffff"`, evaluando las horas completas que intersectan `[horaInicio, horaFin)` sin modificar la reserva). `400` si la reserva tiene datos de horario inválidos; `401` sin sesión válida; `403` si un usuario `Estandar` consulta una reserva ajena; `404` si la reserva no existe; `422` (`{ mensaje }`) cuando la fecha es pasada, el horario ya inició, está fuera del horizonte o la cobertura horaria es incompleta; `502`/`503`/`504` ante falta de configuración, fallo o timeout del proveedor climático (el cliente conserva la sanitización global de `5xx` sin exponer cuerpos internos). |

---

## 5. Documentos, notificaciones, administración y reportes

| Módulo | Método y ruta | Acceso | Entrada / Notas verificadas |
| --- | --- | --- | --- |
| Documentos | `GET /api/documentos` | Autenticado | `200` con un arreglo de documentos activos propios o de todos los usuarios para el Administrador. |
| Documentos | `POST /api/documentos` | Autenticado | `multipart/form-data` con campo `archivo`. `201` con los metadatos directos, `400` por archivo inválido, `413` por tamaño excedido, `503` si el almacenamiento está indisponible. |
| Documentos | `GET /api/documentos/{id}/contenido` | Propietario o Administrador | `200` binario con `Content-Disposition` y el tipo de contenido. `403` por documento ajeno y `404` por documento inexistente, eliminado o contenido indisponible. El cliente procesa errores HTTP antes de leer el Blob. |
| Documentos | `DELETE /api/documentos/{id}` | Propietario o Administrador | Eliminación lógica (`204 No Content`). `403` por documento ajeno y `404` por documento inexistente o eliminado. |
| Notificaciones | `GET /api/notificaciones` | Autenticado | `200` con un arreglo de notificaciones propias. Sin `leida` devuelve todas. Acepta `leida=true` o `leida=false`, con `400` para un filtro inválido y `401` sin sesión válida. |
| Notificaciones | `PUT /api/notificaciones/{id}/leida` | Autenticado (destinatario) | Sin cuerpo. `200` con la proyección de la notificación leída, aunque ya estuviera leída. `401` sin sesión válida, `403` si es ajena y `404` si no existe. |
| Usuarios (Admin) | `GET /api/usuarios` | Administrador | `200` con arreglo de `{ id, nombre, correo, rol, activo }`. `id` es GUID, `rol` es `Administrador` o `Estandar` y `activo` es booleano. `401` sin sesión válida, `403` sin rol de administrador. |
| Usuarios (Admin) | `PUT /api/usuarios/{id}/rol` | Administrador | Cuerpo `{ rol }` con `Administrador` o `Estandar` (el servicio ignora mayúsculas y espacios exteriores). `200` con `{ id, rol, mensaje }`, `400` por rol inválido o ausente, `401` sin sesión, `403` sin rol de administrador, `404` si el usuario no existe. |
| Usuarios (Admin) | `PUT /api/usuarios/{id}/estado` | Administrador | Cuerpo `{ activo }` booleano obligatorio. `200` con `{ id, activo, mensaje }`, `400` si el valor falta o es inválido, `401` sin sesión, `403` sin rol de administrador o por autodesactivación, `404` si el usuario no existe. |
| Usuarios (Admin) | `PUT /api/usuarios/{id}/contrasena` | Administrador | Sin cuerpo. `200` con `{ id, mensaje }` al aplicar el restablecimiento forzado. La protección (bloqueo de credencial anterior, revocación de sesiones y auditoría) se confirma antes del encolado del correo; `mensaje` distingue entre encolado exitoso y protección aplicada sin encolado. `401` sin sesión, `403` sin rol de administrador y `404` si el usuario no existe. |
| Cola de correos | `GET /api/correos` | Administrador | `200` con un arreglo de hasta 200 registros, `401` sin sesión válida y `403` para Estándar. |
| Cola de correos | `GET /api/correos/{id}` | Administrador | `200` con la misma proyección del listado, `401`, `403` o `404` con `{ error: "El correo solicitado no existe." }` si el GUID no corresponde a un registro. |
| Reportes | `GET /api/reportes/solicitudes-por-estado` | Autenticado | Query obligatoria `?desde=YYYY-MM-DD&hasta=YYYY-MM-DD` (`desde <= hasta`, días UTC). Devuelve grupos por estado y total (propios para Estándar, globales para Administrador). |
| Reportes | `GET /api/reportes/reservas-por-espacio` | Autenticado | Query obligatoria `?desde=YYYY-MM-DD&hasta=YYYY-MM-DD` (fecha de calendario de reserva). Devuelve cantidad, horas totales, duración promedio por espacio y totales sobre reservas Confirmadas y Finalizadas. |
| Auditoría | `GET /api/auditoria` | Administrador | Query opcional `?usuarioId=<GUID>&entidad=Documento\|SolicitudPermiso\|Usuario&desde=YYYY-MM-DD&hasta=YYYY-MM-DD` (omitiendo parámetros vacíos; días UTC inclusivos). `200` con arreglo de `{ id, usuarioId, accion, tipoEntidad, entidadId, fechaUtc, valorAnterior, valorNuevo }` ordenado por `fechaUtc` descendente y `id` ascendente; `400` (`{ mensaje }`) por filtro inválido; `401` sin sesión; `403` para Estándar. Consumido en `/admin/auditoria` (Bloque 14). |

### Administración de usuarios

En el backend `5118e18`, `CambioRolService` permite cambiar el propio rol y conserva las sesiones. La autorización y `GET /api/usuarios/yo` consultan el rol vigente del usuario. `CambioEstadoService` revoca las sesiones al desactivar. Reactivar permite iniciar sesión de nuevo.

`RestablecerContrasenaService` confirma primero la transacción de seguridad (marca el restablecimiento forzado pendiente, revoca las sesiones, invalida códigos anteriores y registra `ForzarRestablecimiento`) y ejecuta después, en una transacción separada, la emisión y encolado del código. El inicio de sesión rechaza la contraseña anterior mientras el restablecimiento esté pendiente, aunque falle el encolado del correo. La API conserva HTTP `200` con `{ id, mensaje }` distinguiendo el resultado real del encolado, y la pantalla `/admin/usuarios` presenta `mensaje` como texto plano sin deducir que el correo se encoló únicamente a partir del código HTTP `200`.

### Proyección y límites de documentos

`DocumentosController` proyecta cada elemento de `GET` y el objeto directo de `POST` como `{ id, nombreOriginal, tipo, tamanoBytes, fechaSubidaUtc, usuarioId, eliminado }`. Ambos identificadores son GUID y `fechaSubidaUtc` se interpreta como UTC, incluido el valor leído de SQL Server sin sufijo `Z`. Las cuatro operaciones requieren Bearer y devuelven `401` cuando falta una sesión válida.

El servidor requiere contenido no vacío, un nombre recortado de hasta 260 caracteres sin rutas ni caracteres de control y un tipo declarado de hasta 200 caracteres sin controles. El navegador asigna un tipo genérico al construir el multipart si el archivo seleccionado carece de tipo. El límite de tamaño lo determina `Documentos:TamanioMaximoBytes`, con 10 MiB predeterminados y confirmados en el contenedor local del Bloque 09. La pantalla presenta el rechazo `413` del servidor para respetar la configuración de cada despliegue. El recorrido y los resultados figuran en el [plan del Bloque 09](ReservaX_Plan_Frontend.md#09-documentos).

### Bandeja y preferencia de correo

`NotificacionesController` devuelve `{ id, tipo, mensaje, leida, fechaCreacion, leidaEn }`. `id` es un GUID serializado como texto, `tipo` y `mensaje` son cadenas, `leida` es un booleano, `fechaCreacion` es un instante UTC y `leidaEn` es un instante UTC o `null` mientras la notificación siga sin leer. Las fechas ISO 8601 pueden llegar sin `Z` desde SQL Server o con `Z` al registrar la lectura. El cliente interpreta como UTC el valor sin sufijo y lo presenta en `America/Santo_Domingo`. El servidor ordena por fecha de creación descendente y por ID en empates. El marcado conserva la primera fecha de lectura.

| `tipo` | Destinatario |
| --- | --- |
| `SolicitudPermisoCreada` | Cada administrador activo |
| `SolicitudPermisoAprobada` | Solicitante de permiso |
| `SolicitudPermisoRechazada` | Solicitante de permiso |
| `ReservaConfirmada` | Propietario de la reserva |

`PreferenciaNotificacionesController` opera sobre el usuario de la sesión. El DTO de escritura distingue `false` de un valor ausente o nulo. La preferencia se aplica al correo de nuevas notificaciones y conserva la entrega interna, la cola existente y los correos de activación y recuperación. La evidencia del recorrido figura en el [plan del Bloque 10](ReservaX_Plan_Frontend.md#10-notificaciones-y-preferencia-de-correo).

### Cola de correos

RF-NOT-11, RD-06 y RD-08. `CorreosController` proyecta ambos GET con el mismo objeto.

| Campo | Tipo y significado |
| --- | --- |
| `id` | GUID del correo. El detalle también puede resolver registros fuera del límite del listado. |
| `destinatario`, `asunto` | Cadenas presentadas como texto plano. |
| `estado` | `Pendiente` mientras espera el primer intento o un reintento, `Enviado` al completar el transporte o `Fallido` al alcanzar tres fallos. El procesamiento y el reintento carecen de estados técnicos propios. |
| `intentos` | Entero que cuenta los intentos fallidos. Un envío exitoso conserva el número de fallos anteriores. |
| `fechaCreacion`, `fechaEnvio` | Instantes UTC de creación y envío. `fechaEnvio` es nullable. El cliente interpreta ISO-8601 sin sufijo como UTC y presenta ambos instantes en `America/Santo_Domingo`. |
| `ultimoError` | Cadena nullable. `ErrorPublicoCorreo.ParaConsulta` reemplaza cualquier error almacenado, incluso histórico, por «No se pudo enviar el correo.». La pantalla omite variantes desconocidas. |

El listado ordena por creación descendente y luego por identificador. Los GET devuelven exclusivamente los metadatos indicados. La pantalla usa un mensaje local para el `404` del detalle. El estado `Enviado` acredita que se completó el transporte del servidor, que puede consistir en escribir un archivo `.eml`. La recepción en el buzón queda fuera del alcance del estado.

### Reportes

RF-REP-01 a RF-REP-05, RF-NEG-08, RD-06 y RD-07. `ReportesController` valida la sesión Bearer y obtiene de ella el actor. Ambos reportes son globales para Administrador y propios para Estándar. El filtro de propietario se aplica antes de agrupar.

Ambos GET requieren `desde` y `hasta` en formato exacto `YYYY-MM-DD`, fechas reales entre `0001-01-01` y `9999-12-31` y `desde <= hasta`. Ambos límites son inclusivos y el servidor admite rangos de un solo día. No se identificó un máximo adicional de días. El `200` incluye las mismas cadenas de fecha.

| Endpoint | JSON de respuesta `200` y significado |
| --- | --- |
| `solicitudes-por-estado` | `{ desde, hasta, grupos: [{ estado, cantidad }], total }`. Filtra `CreadaEn` desde medianoche UTC hasta la medianoche UTC posterior a Hasta (exclusiva, excepto en el máximo de calendario). Agrupa por el estado actual `Pendiente`, `Aprobada`, `Rechazada` o `Aplicada` en orden del enum. Las cantidades y el total son enteros. |
| `reservas-por-espacio` | `{ desde, hasta, grupos: [{ espacio, cantidadReservas, horasTotales, duracionPromedioHoras }], totalReservas, totalHoras }`. Filtra por `Reserva.Fecha` como fecha de calendario y solo incluye `Confirmada` y `Finalizada`. Agrupa por espacio normalizado y ordena por nombre. Las cantidades son enteros. Los campos de duración son números en horas decimales. |

El servidor omite grupos sin registros. En un período vacío devuelve `grupos: []` y los totales en cero. Para reservas, suma diferencias de horario con precisión de ticks de 100 ns, calcula la media por espacio y redondea horas y medias a dos decimales con punto medio alejándose de cero. El total de horas se redondea a partir de la duración acumulada, por lo que puede diferir de la suma de los valores ya redondeados por espacio. La proyección no incluye un promedio global.

El controlador devuelve `400` por fechas ausentes o inválidas con `{ mensaje }`, `401` sin sesión válida, `403` si el actor es inválido y contempla `500` en su rama de error. El cliente común conserva la sesión ante `403`, invalida solo el token de la petición ante `401` y sanitiza los `5xx`.

### Auditoría

RF-AUD-07, RD-06 y RD-08. `AuditoriaController` (`GET /api/auditoria`) requiere rol `Administrador` (`[RequiereRol(NivelOperacion.Administrador)]`) y delega en `ConsultaHistorialAuditoriaService` y `ConsultaHistorialAuditoria`.

- **Filtros opcionales (`FiltrosAuditoriaRequest`, `ConvertEmptyStringToNull = false`, omitir parámetros vacíos):**
  - `usuarioId`: GUID con guiones (formato exacto `D`) distinto de `00000000-0000-0000-0000-000000000000`.
  - `entidad`: `Documento`, `SolicitudPermiso` o `Usuario`.
  - `desde` / `hasta`: `YYYY-MM-DD`, días UTC inclusivos (`desde` y `hasta` pueden enviarse de forma independiente o juntos con `desde <= hasta`; sin filtro superior si `hasta` es `9999-12-31`).
  - No existen filtros de acción, paginación remota, entidades adicionales ni endpoint de detalle.
- **Respuesta `200 OK`:** arreglo de `RegistroAuditoria` ordenado por `fechaUtc` descendente y `id` ascendente: `{ id, usuarioId, accion, tipoEntidad, entidadId, fechaUtc, valorAnterior, valorNuevo }`. `fechaUtc` se interpreta como UTC (con o sin `Z`) y se presenta en `America/Santo_Domingo`. `valorAnterior` y `valorNuevo` son cadenas (normalmente JSON serializado) que el frontend despliega localmente como texto plano sin interpretar HTML.
- **Errores:** `400` (`{ mensaje }`) ante filtros inválidos, `401` sin sesión válida, `403` para usuarios sin rol `Administrador`, y `5xx` sanitizados por el cliente HTTP.

---

## 6. Diferencias documentadas y alcances pendientes de backend

1. **Evolución respecto al estado histórico de `AGENTS.md` §3:** El backend actualizado sobre el que se planificó `docs/ReservaX_Plan_Frontend.md` ya incorpora endpoints para evaluación climática (`/api/reservas/{id}/evaluacion-climatica`), documentos (`/api/documentos`), notificaciones internas (`/api/notificaciones`), preferencia de correo (`/api/usuarios/yo/notificaciones-correo`), detalle de correo (`/api/correos/{id}`) y reportes (`/api/reportes/*`), los cuales figuraban como pendientes en la base histórica inicial.
2. **Transporte de activación y URL pública (resuelto en Bloque 02):** La pantalla de React atiende `/activar?token=...` (sin interceptar `/activar` en Vite), mientras que el canje público (`GET /api/activaciones?token=...`) y el reenvío (`POST /api/activaciones/reenviar` con `{ correo }`) viajan bajo `/api` con `auth: false`. El backend genera los enlaces de activación usando `APP_PUBLIC_BASE_URL=http://localhost:5173`.
3. **Auditoría (`RF-AUD-01` a `RF-AUD-07`):** En la revisión inicial del plan se registró como ausente (evidencia histórica de una versión previa del servidor). En el backend vigente `5118e18` (`AuditoriaController.cs` + `ConsultaHistorialAuditoriaService.cs`), `GET /api/auditoria` está implementado y ahora consumido por la pantalla administrativa `/admin/auditoria` (Bloque 14, `feature/frontend-audit`, pendiente de revisión), cubriendo `RF-AUD-07`.
4. **Restablecimiento administrativo (`RF-CA-13`):** en el backend `0a27b97`, el servicio confirma primero el bloqueo de la credencial anterior, la revocación de sesiones, la invalidación de códigos previos y la auditoría en una transacción independiente del encolado del correo. La respuesta conserva HTTP `200` con `{ id, mensaje }` diferenciando si el correo se encoló o si la protección se aplicó sin encolado; el frontend presenta `mensaje` como texto plano sin inferir encolado desde el código HTTP.
5. **Modelo de negocio y catálogo de espacios (`RF-NEG-01`):** el backend `0a27b97` ya persiste las cuatro entidades relacionadas (`Reserva`, `Espacio`, `TipoEspacio`, `Ubicacion`), conservando el contrato HTTP donde `espacio` se envía como texto en `POST /api/reservas`. No existen endpoints de catálogo de espacios ni calendario público de disponibilidad.
