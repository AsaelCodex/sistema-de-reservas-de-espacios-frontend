# AGENTS.md — Frontend de ReservaX

## 1. Propósito y alcance

ReservaX es un sistema académico de reservas de espacios y equipos para
Programación III del ITLA. Este repositorio (`sistema-de-reservas-de-espacios-frontend`)
contiene exclusivamente la aplicación independiente de frontend en React 19,
TypeScript y Vite que consume la API de ASP.NET Core (.NET 10), alojada en un
repositorio separado.

Antigravity trabaja en este repositorio de frontend. OpenCode trabaja en el
repositorio de backend. La separación entre ambos se sostiene mediante el
contrato HTTP.

Este archivo se ubica en la raíz del repositorio del frontend y constituye su
guía operativa principal.

## 2. Fuentes de verdad y niveles de evidencia

Al estar el backend en un repositorio independiente, toda decisión o integración
debe distinguir tres niveles de información:

1. **Requisitos oficiales de referencia:**
   - `docs/Requerimientos_Core_PIII.pdf` y `docs/requerimientos-core.md`
     (contrastando cualquier diferencia con el PDF).
   - Decisiones e instrucciones explícitas del usuario en la tarea activa.
2. **Estado histórico documentado (copias de referencia en `docs/`):**
   - `docs/contrato-negocio.md`, `docs/maquina-de-estados.md`,
     `docs/gestion-permisos.md` y `docs/matriz-requisitos.md`.
   - Documentan la arquitectura y pruebas alcanzadas en entregas previas del
     backend, pero no sustituyen la verificación del código actual del servidor.
3. **Contrato vigente comprobado vs. contratos pendientes:**
   - Solo se consideran comprobados los endpoints, códigos HTTP y campos JSON
     explícitamente especificados en la documentación técnica vigente o
     verificados contra la API en ejecución.
   - Si falta el esquema exacto de un DTO de petición o respuesta (por ejemplo,
     nombres de propiedades con o sin `ñ`), debe registrarse como contrato
     pendiente y no inventarse en el frontend.

No inventar requisitos, endpoints, propiedades ni permisos.
Si documentación y comportamiento real de la API difieren, registrar la
discrepancia; no cambiar silenciosamente el significado del requisito ni
declarar terminado el flujo. Usar identificadores RD-XX y RF-XX en tareas y
evidencia cuando corresponda.

## 3. Base conocida y verificación inicial

### Estado de este repositorio (frontend)

- Plantilla base en React 19, TypeScript (~6.0), Vite 8, ESLint 10 y pruebas
  sobre el ejecutor nativo de Node (`node --test`).
- Infraestructura inicial en la rama `feature/frontend-base`: configuración de
  conexión, cliente HTTP sobre `fetch`, gestión de sesión exclusivamente en
  memoria (`AuthProvider`) y contratos de autenticación respaldados por
  evidencia documental.
- Flujo de acceso en `feature/frontend-login`: pantalla `/login` accesible en
  español, integración con `POST /api/sesiones` y `GET /api/usuarios/yo`,
  vista protegida mínima en `/` con nombre, rol y cierre de sesión
  (`DELETE /api/sesiones`).
- Bloque 01 en `feature/frontend-navigation`: layout autenticado con navegación
  adaptable, identidad (`id`, `nombre`, `correo`, `rol`), declaración de rutas
  públicas/autenticadas/administrativas, vistas de acceso denegado y ruta
  inexistente, y consolidación del contrato vigente en
  `docs/contrato-api-frontend.md`.
- Bloque 02 en `feature/frontend-registration`: pantallas públicas `/registro`
  y `/activar`, creación de usuario (`POST /api/usuarios`), canje mediante
  confirmación explícita (`GET /api/activaciones?token=...`) y reenvío público
  (`POST /api/activaciones/reenviar`).
- Bloque 03 en `feature/frontend-password-recovery`: pantallas públicas
  `/recuperar-contrasena` y `/restablecer-contrasena`, solicitud de código
  (`POST /api/recuperacion-contrasena` con `{ correo }` y respuesta neutral)
  y canje (`POST /api/recuperacion-contrasena/cambio` con
  `{ correo, codigo, contrasenaNueva }` sin `ñ`).
- Bloque 04 en `feature/frontend-profile`: pantalla protegida `/perfil`
  (muestra `nombre`, `correo` y `rol` de `GET /api/usuarios/yo` y permite
  refrescar la identidad desde la API sin editar nombre ni correo) y cambio
  de contraseña propia (`PUT /api/usuarios/yo/contrasena` autenticado con
  `{ contraseñaActual, contraseñaNueva }` con `ñ`, invalidando la sesión
  local correspondiente tras el éxito sin invocar `DELETE /api/sesiones` y
  mostrando confirmación en `/login`).
- Bloque 05 en `feature/frontend-permissions`: pantallas protegidas `/permisos`
  (creación de solicitud `{ permiso: "CrearReserva" }` mediante
  `POST /api/solicitudes-permisos` y consulta propia
  `GET /api/solicitudes-permisos/mias`) y `/admin/permisos` (consulta de
  pendientes `GET /api/solicitudes-permisos/pendientes`, aprobación con
  aplicación inmediata a estado `Aplicada` en
  `PUT /api/solicitudes-permisos/{id}/aprobar`, rechazo con motivo obligatorio
  en `PUT /api/solicitudes-permisos/{id}/rechazar`, bloqueo visual y de
  servidor `403` ante auto-resolución `solicitanteId === usuario.id`, y
  normalización de `creadaEn` UTC serializada sin sufijo `Z` por EF Core).
- Bloque 06 en `feature/frontend-reservations`: pantallas protegidas `/reservas`
  (consulta de reservas propias `GET /api/reservas/mias`, presentación de fecha
  y horario como valores de calendario sin desplazamiento UTC, los cinco estados
  reales `Solicitada`, `Confirmada`, `Rechazada`, `Cancelada` y `Finalizada`, y
  cancelación con confirmación previa en `PUT /api/reservas/{id}/cancelar` solo
  para `Solicitada` o `Confirmada`) y `/reservas/nueva` (creación `POST /api/reservas`
  con `{ espacio, fecha, horaInicio, horaFin }` donde `espacio` es texto de
  hasta 200 caracteres y horario compatible con `TimeSpan` `00:00 <= HoraInicio < HoraFin < 24:00`,
  conservando sesión y formulario con enlace a `/permisos` ante `403` por falta
  de `CrearReserva`, y distinguiendo `400`, `401`, `403`, `404`, `409` y `503`).
- Bloque 07 en `feature/frontend-reservations-admin`: pantalla administrativa
  `/admin/reservas` accesible únicamente para `Administrador` sobre
  `GET /api/reservas` (en la misma proyección
  `{ id, usuarioId, espacio, fecha, horaInicio, horaFin, estado, creadaEn }` sin
  nombre ni correo del solicitante), confirmación explícita previa y recarga
  posterior desde la API para las transiciones `PUT /api/reservas/{id}/confirmar`
  (`Solicitada -> Confirmada`), `PUT /api/reservas/{id}/rechazar`
  (`Solicitada -> Rechazada`), `PUT /api/reservas/{id}/cancelar`
  (`Solicitada | Confirmada -> Cancelada`) y `PUT /api/reservas/{id}/finalizar`
  (`Confirmada -> Finalizada`) sin cuerpo JSON ni campo `motivo`, estados
  terminales sin acciones, prevención síncrona de doble envío y recarga del
  listado ante conflictos `409` o `404`.
- Bloque 08 en `feature/frontend-weather`: evaluación climática bajo demanda en
  `/reservas` (propietario) y `/admin/reservas` (`Administrador`) mediante
  `GET /api/reservas/{id}/evaluacion-climatica` sin llamadas automáticas por
  fila ni parámetros de ubicación en cliente, mostrando `reservaId`, `fecha`
  (`DateOnly` `"YYYY-MM-DD"`), `horaInicio`/`horaFin` (`TimeSpan` con precisión
  de hasta 7 dígitos), `zonaHoraria`, `ubicacion` (`{ nombre, latitud, longitud }`),
  `horasEvaluadas` (`{ hora, probabilidadLluvia }`), `probabilidadMaximaLluvia`,
  `umbralProbabilidadLluvia`, `advertenciaLluvia`, `orientacion` y `mensaje`,
  tratando `422` como fecha u horario no evaluable y `502`/`503`/`504` con la
  sanitización global de `5xx`, descartando respuestas obsoletas al cambiar de
  reserva o sesión y sin modificar el estado de la reserva.
- Bloque 09 en `feature/frontend-documents`: pantalla protegida `/documentos`
  sobre `GET /api/documentos`, `POST /api/documentos` (`multipart/form-data`,
  campo `archivo`), `GET /api/documentos/{id}/contenido` (descarga binaria
  `Blob` procesando errores HTTP antes de leer el binario) y
  `DELETE /api/documentos/{id}` (eliminación lógica `204` con confirmación),
  manejando `400`, `401`, `403`, `404`, `413` y `503`.
- Bloque 10 en `feature/frontend-notifications`: bandeja `/notificaciones`
  (`GET /api/notificaciones?leida=true|false` y `PUT /api/notificaciones/{id}/leida`)
  y sección de preferencia de correo en `/perfil`
  (`GET`/`PUT /api/usuarios/yo/notificaciones-correo` con `{ habilitado }`).
- Bloque 11 en `feature/frontend-users-admin`: pantalla administrativa
  `/admin/usuarios` sobre `GET /api/usuarios`, `PUT /api/usuarios/{id}/rol`,
  `PUT /api/usuarios/{id}/estado` (bloqueando autodesactivación) y
  `PUT /api/usuarios/{id}/contrasena` (restablecimiento forzado RF-CA-13),
  actualizando la identidad con `GET /api/usuarios/yo` al cambiar el rol propio.
- Bloque 12 en `feature/frontend-mail-queue`: pantalla administrativa
  `/admin/correos` sobre `GET /api/correos` (hasta 200 registros) y
  `GET /api/correos/{id}` (incluyendo manejo controlado de `404` con `{ error }`),
  con refresco manual, leyenda de estados y panel de detalle.
- Bloque 13 en `feature/frontend-reports`: pantalla protegida `/reportes` sobre
  `GET /api/reportes/solicitudes-por-estado` y `GET /api/reportes/reservas-por-espacio`
  con fechas obligatorias `desde`/`hasta` (`YYYY-MM-DD`, `desde <= hasta`),
  alcance personal (`Estandar`) o global (`Administrador`) y tablas accesibles.
- Cierre funcional de la primera fase (referencia histórica en `main` `5f1b8fa` /
  PR #17 sobre los 13 bloques originales en `e12059c`, contrastado contra backend
  `5118e18`): documentado como referencia histórica en `docs/cierre-funcional-frontend.md`.
- Bloque 14 en `feature/frontend-audit` (integrado en `main`, `182e018` / PR #18):
  pantalla administrativa de solo lectura `/admin/auditoria` sobre `GET /api/auditoria`
  (`RF-AUD-07`), con filtros opcionales `usuarioId` (GUID con guiones distinto de cero),
  `entidad` (`Documento`, `SolicitudPermiso`, `Usuario`) y rango inclusivo de días UTC
  `desde`/`hasta` (independientes o combinados con `desde <= hasta`, omitiendo vacíos),
  consulta explícita y actualización manual, distinción entre filtros editados y aplicados,
  tabla accesible con horas en `America/Santo_Domingo`, despliegue local de `valorAnterior`
  y `valorNuevo` como texto plano sin interpretar HTML y trazabilidad de IDs.
- Fase de experiencia de usuario (`UX-01` a `UX-04`, integrada en `main` `5369b1a` y
  documentada en `docs/ReservaX_Plan_UX.md`): renovación visual en tema claro institucional,
  simplificación de textos y mejoras de accesibilidad sin alterar contratos HTTP.
- Cierre final previo a `v1.0.0` en `feature/cierre-final-frontend`
  (`docs/cierre-final-frontend.md`): corrección del aviso de restablecimiento forzado
  (`CF-FE-01`), alineación de `tests/admin-usuarios.browser.mjs` (`CF-FE-02`), resolución
  controlada de avisos de dependencias (`CF-FE-03`) y regresión integrada contra el backend
  vigente `0a27b97`.

### Estado del backend (histórico vs. vigente en `0a27b97`)

- **Evidencia histórica inicial (entregas tempranas del servidor):** documentaba
  como implementados control de acceso, administración de usuarios, solicitudes de
  permisos, reservas y cola de correos, y como pendientes documentos, notificaciones,
  reportes, auditoría y `RF-NEG-01` (454 casos aprobados en suites históricas del
  backend, no ejecutadas desde este repositorio).
- **Referencia histórica de primera fase (`5118e18`, contraste previo al cierre):**
  ya exponía evaluación climática, documentos, notificaciones, preferencia de correo,
  detalle de correos, reportes agregados, restablecimiento forzado y consulta de
  auditoría (`GET /api/auditoria`), mientras `RF-NEG-01` figuraba aún pendiente.
- **Estado vigente verificado en el cierre del backend (`0a27b97`, repositorio hermano `sistema-de-reservas-de-espacios`):**
  - Incorpora `CoreHost` independiente (`RD-03`), las cuatro entidades relacionadas del
    módulo de negocio (`RF-NEG-01`: `Reserva`, `Espacio`, `TipoEspacio` y `Ubicacion`,
    conservando `espacio` como texto en el contrato HTTP de `POST /api/reservas`),
    restablecimiento forzado con transacción de seguridad independiente del encolado
    (`RF-CA-13` / `CF-BE-03`), validaciones obligatorias y medianoche explícita en
    reservas (`CF-BE-04`), saneamiento HTTP y de logs (`CF-BE-05`), preservación de
    fecha civil ante desfase horario (`CF-BE-06`) y recepción externa verificada en Gmail.
  - Permanece fuera del contrato HTTP actual (ampliación opcional): endpoints de catálogo
    o disponibilidad pública de espacios y ampliación de proyecciones de lectura en
    listados de solicitudes/reservas si se requieren campos adicionales.

La cola de correos no equivale a una bandeja de notificaciones.
Las métricas de pruebas mencionadas en documentos previos son evidencia histórica
del repositorio del servidor, no resultados de ejecución de este repositorio.

Al empezar cada tarea, revisar rama, cambios locales y contrato vigente.
No borrar ni sobrescribir trabajo ajeno para obtener un árbol limpio.

## 4. Responsabilidades y límites

### Antigravity: frontend

- Pantallas, componentes, navegación y estilos.
- Integración HTTP, formularios y validación para facilitar el uso.
- Presentación de estados, errores y acciones según la sesión.
- Accesibilidad, adaptación móvil y pruebas del alcance implementado.

### OpenCode: backend

- Entidades, persistencia, migraciones y reglas de negocio.
- Autenticación, autorización, disponibilidad y transiciones.
- Cambios de endpoints, DTOs y configuración del servidor.

No modificar el backend para acomodar una pantalla sin una tarea explícita.
Si falta una capacidad, describir la necesidad, el contrato esperado y el
flujo bloqueado para que se atienda en backend. Continuar el trabajo de
frontend que no dependa de ella.
No conectar el navegador directamente a SQL Server.

## 5. Tecnología y organización

React y TypeScript son la base acordada para este frontend.
Antes de inicializarlo, comprobar si ya existe una aplicación y reutilizar
sus herramientas, gestor de paquetes, lockfile y convenciones.
Si aún no existe, proponer una configuración mínima y explicitar las
herramientas adicionales elegidas; no tratarlas como decisiones ya acordadas.

Organización inicial sugerida, adaptable a la estructura existente:

- `src/app/`: arranque, rutas y proveedores compartidos.
- `src/features/auth/`: acceso y recuperación de cuenta.
- `src/features/reservas/`: creación y seguimiento de reservas.
- `src/features/permisos/`: solicitudes y resolución.
- `src/features/usuarios/`: administración de usuarios.
- `src/features/correos/`: consulta administrativa de la cola.
- `src/shared/api/`: cliente HTTP y tratamiento común de errores.
- `src/shared/ui/`: componentes reutilizables de presentación.
- `src/shared/config/`: configuración pública y validada.

No colocar llamadas HTTP dispersas en los componentes visuales.
Definir tipos que correspondan a los JSON reales. TypeScript no valida
por sí solo los datos recibidos durante la ejecución.
Evitar `any` sin justificación y dependencias que no resuelvan una necesidad.
No crear abstracciones, sistemas de estado o capas adicionales por anticipación.

## 6. Contrato HTTP de referencia

Confirmar rutas, campos y respuestas en la API antes de utilizarlos.
Los roles son Administrador y Estándar; el valor técnico de este último
puede ser `Estandar`. Respetar los valores realmente serializados.

| Método y ruta | Uso | Acceso |
| --- | --- | --- |
| POST `/api/usuarios` | Registro | Público |
| GET `/api/activaciones?token=...` | Activación | Público |
| POST `/api/activaciones/reenviar` | Reenviar activación | Público |
| POST `/api/sesiones` | Iniciar sesión | Público |
| DELETE `/api/sesiones` | Cerrar sesión | Autenticado |
| GET `/api/usuarios/yo` | Consultar identidad y rol | Autenticado |
| PUT `/api/usuarios/yo/contrasena` | Cambiar contraseña propia | Autenticado |
| POST `/api/recuperacion-contrasena` | Solicitar recuperación | Público |
| POST `/api/recuperacion-contrasena/cambio` | Canjear código | Público |
| GET `/api/usuarios` | Listar usuarios | Administrador |
| PUT `/api/usuarios/{id}/rol` | Cambiar rol | Administrador |
| PUT `/api/usuarios/{id}/estado` | Cambiar estado | Administrador |
| PUT `/api/usuarios/{id}/contrasena` | Solicitar reset forzado | Administrador |
| POST `/api/solicitudes-permisos` | Solicitar permiso | Autenticado |
| GET `/api/solicitudes-permisos/mias` | Consultar propias | Autenticado |
| GET `/api/solicitudes-permisos/pendientes` | Consultar pendientes | Administrador |
| PUT `/api/solicitudes-permisos/{id}/aprobar` | Aprobar y aplicar | Administrador |
| PUT `/api/solicitudes-permisos/{id}/rechazar` | Rechazar con motivo | Administrador |
| POST `/api/reservas` | Crear reserva | Autenticado con permiso |
| GET `/api/reservas/mias` | Consultar propias | Autenticado |
| GET `/api/reservas` | Consultar para gestión | Administrador |
| PUT `/api/reservas/{id}/confirmar` | Confirmar | Administrador |
| PUT `/api/reservas/{id}/rechazar` | Rechazar | Administrador |
| PUT `/api/reservas/{id}/cancelar` | Cancelar | Propietario o Administrador |
| PUT `/api/reservas/{id}/finalizar` | Finalizar | Administrador |
| GET `/api/reservas/{id}/evaluacion-climatica` | Evaluación climática de reserva | Propietario o Administrador |
| GET `/api/documentos` | Listar documentos visibles | Autenticado |
| POST `/api/documentos` | Subir documento (`multipart/form-data`, campo `archivo`) | Autenticado |
| GET `/api/documentos/{id}/contenido` | Descargar contenido de documento | Propietario o Administrador |
| DELETE `/api/documentos/{id}` | Eliminar documento lógicamente | Propietario o Administrador |
| GET `/api/notificaciones` | Listar notificaciones propias (`?leida=true\|false`) | Autenticado |
| PUT `/api/notificaciones/{id}/leida` | Marcar notificación como leída | Autenticado |
| GET `/api/usuarios/yo/notificaciones-correo` | Consultar preferencia de correo | Autenticado |
| PUT `/api/usuarios/yo/notificaciones-correo` | Actualizar preferencia de correo | Autenticado |
| GET `/api/correos` | Consultar cola | Administrador |
| GET `/api/correos/{id}` | Consultar detalle de correo en cola | Administrador |
| GET `/api/reportes/solicitudes-por-estado` | Reporte Core (`?desde=YYYY-MM-DD&hasta=YYYY-MM-DD`) | Autenticado |
| GET `/api/reportes/reservas-por-espacio` | Reporte negocio (`?desde=YYYY-MM-DD&hasta=YYYY-MM-DD`) | Autenticado |
| GET `/api/auditoria` | Consulta de historial de auditoría (`?usuarioId=...&entidad=...&desde=...&hasta=...`, `RF-AUD-07`) | Administrador |

El detalle completo de DTOs y limitaciones consolidadas se encuentra en
`docs/contrato-api-frontend.md`.

El login devuelve `token` y `vencimiento`; consultar `/api/usuarios/yo`
para obtener la identidad y el rol. Es un token opaco, no asumir JWT.
Las llamadas protegidas utilizan `Authorization: Bearer <token>`.
Los nombres JSON pueden contener `ñ` (por ejemplo, `contraseña`);
no renombrarlos sin un adaptador explícito y comprobado.

### Estado del contrato de acceso (comprobado vs. pendiente)

- **Comprobado en documentación del proyecto y plan actualizado (`docs/ReservaX_Plan_Frontend.md`, `docs/contrato-api-frontend.md`):**
  - `POST /api/sesiones` recibe `{ correo, contraseña }` (sin recortar ni transformar
    `contraseña`) y devuelve `201` con `{ token, vencimiento }` (fecha ISO-8601 con
    zona explícita); ante rechazo devuelve `401` (credenciales incorrectas), `403`
    (cuenta inactiva o bloqueada según el mensaje de la API) o `400` (validación).
  - `DELETE /api/sesiones` revoca la sesión activa enviada en `Authorization: Bearer <token>`.
  - `GET /api/usuarios/yo` requiere sesión válida y devuelve `{ id, nombre, correo, rol }`
    (`"Administrador"` o `"Estandar"`/`"Estándar"`). El cliente valida que `id` esté
    presente para acciones de propietario y restricciones sobre el propio usuario.
  - `POST /api/usuarios` recibe `{ nombre, correo, contraseña }`.
  - `GET /api/activaciones?token=...` y `POST /api/activaciones/reenviar` (`{ correo }`)
    se consumen con `auth: false` a través del proxy `/api`; la pantalla de React
    permanece en `/activar?token=...` (sin interceptar `/activar` en Vite) y el backend
    genera enlaces con `APP_PUBLIC_BASE_URL=http://localhost:5173`.
  - `PUT /api/usuarios/yo/contrasena` recibe `{ contraseñaActual, contraseñaNueva }` e
    invalida las sesiones del usuario en el servidor.
  - `POST /api/recuperacion-contrasena` recibe `{ correo }` y
    `POST /api/recuperacion-contrasena/cambio` recibe `{ correo, codigo, contrasenaNueva }`
    (clave `contrasenaNueva` sin `ñ`).
  - `POST /api/solicitudes-permisos` recibe `{ permiso: "CrearReserva" }` (`201` con
    `{ id, permiso, estado: "Pendiente", mensaje }`; `409` solicitud pendiente duplicada;
    `400` permiso ya otorgado explícitamente o inválido); `GET /api/solicitudes-permisos/mias`
    y `GET /api/solicitudes-permisos/pendientes` devuelven arreglos de
    `{ id, solicitanteId, permiso, estado, creadaEn }` (con `creadaEn` serializado como
    `DateTime` UTC de SQL Server sin sufijo `Z`, normalizado en cliente a UTC para
    presentarse en `America/Santo_Domingo`); `PUT /api/solicitudes-permisos/{id}/aprobar`
    devuelve `200` con `{ id, estado: "Aplicada", mensaje }` y
    `PUT /api/solicitudes-permisos/{id}/rechazar` recibe `{ motivo }` y devuelve `200`
    con `{ id, estado: "Rechazada", motivo, mensaje }` (`403` si `solicitanteId === usuario.id`,
    `404` si no existe, `409` si ya fue resuelta).
  - `POST /api/reservas` recibe `{ espacio, fecha, horaInicio, horaFin }`
    (`espacio` texto obligatorio de hasta 200 caracteres, `fecha` de calendario y
    `horaInicio < horaFin` compatibles con `TimeSpan` dentro de `00:00..24:00`) y
    devuelve `201` con la proyección directa `{ id, usuarioId, espacio, fecha, horaInicio, horaFin, estado, creadaEn }`
    (donde `fecha` se serializa como `"YYYY-MM-DDT00:00:00"`, `horaInicio`/`horaFin` como
    `TimeSpan` `"HH:mm:ss"` o `"HH:mm:ss.fffffff"` con fracción opcional de hasta 7 dígitos,
    y `creadaEn` como UTC con o sin sufijo `Z`), o códigos `400`, `401`, `403`, `409` o `503`
    (`docs/contrato-negocio.md`); `GET /api/reservas/mias` y `GET /api/reservas` (solo
    `Administrador`, ordenadas por `Fecha`, `HoraInicio` e `Id`) devuelven arreglos con esa
    misma proyección; `PUT /api/reservas/{id}/confirmar` (`Solicitada -> Confirmada`, solo
    `Administrador`), `PUT /api/reservas/{id}/rechazar` (`Solicitada -> Rechazada`, solo
    `Administrador`), `PUT /api/reservas/{id}/cancelar` (`Solicitada | Confirmada -> Cancelada`,
    propietario o `Administrador`) y `PUT /api/reservas/{id}/finalizar` (`Confirmada -> Finalizada`,
    solo `Administrador`) se invocan sin cuerpo JSON y devuelven `200` con la proyección de la
    reserva actualizada (`401` sin sesión válida, `403` por rol o condición incumplida, `404` si
    no existe, `409` si la transición está prohibida o el estado ya cambió);
    `GET /api/reservas/{id}/evaluacion-climatica` (propietario o `Administrador`) devuelve `200`
    con `{ reservaId, fecha: "YYYY-MM-DD", horaInicio, horaFin, zonaHoraria, ubicacion: { nombre, latitud, longitud }, probabilidadMaximaLluvia, umbralProbabilidadLluvia, advertenciaLluvia, horasEvaluadas: [{ hora, probabilidadLluvia }], orientacion, mensaje }`,
    `400` ante datos inválidos, `401` sin sesión válida, `403` si otro usuario `Estandar` intenta
    evaluar una reserva ajena, `404` si la reserva no existe, `422` si la fecha es pasada, el
    horario ya inició, está fuera del horizonte o la cobertura horaria es incompleta, y
    `502`/`503`/`504` ante indisponibilidad o error del proveedor climático (conservando la
    sanitización global de `5xx` en el cliente).
  - `GET /api/auditoria` (`RF-AUD-07`, reservado a `Administrador`, filtros opcionales `usuarioId`, `entidad` en `{ Documento, SolicitudPermiso, Usuario }`, `desde` y `hasta` en `YYYY-MM-DD`, días UTC inclusivos): devuelve `200` con arreglo de `{ id, usuarioId, accion, tipoEntidad, entidadId, fechaUtc, valorAnterior, valorNuevo }` ordenado por `fechaUtc` descendente y `id` ascendente (`400` con `{ mensaje }` ante filtro inválido, `401` sin sesión, `403` para Estándar). Integrado en `main` (`/admin/auditoria`, Bloque 14).
- **Ampliaciones opcionales fuera del contrato HTTP vigente:**
  - Endpoints de catálogo o disponibilidad pública de espacios (`RF-NEG-01` ya persiste las cuatro entidades relacionadas en el backend `0a27b97`, conservando `espacio` como texto en `POST /api/reservas`).
  - Ampliación opcional de proyecciones de lectura en listados de solicitudes (`motivoRechazo`, `aprobadorId`, `resueltaEn`), identidad (permisos efectivos) y listado global de reservas (nombre/correo del propietario).

## 7. Conexión, sesión y seguridad

### Estrategia de conexión

- **Desarrollo local:** Se utiliza el proxy de Vite exclusivamente para `/api`
  hacia el destino definido en `VITE_DEV_API_PROXY_TARGET` (por defecto
  `http://localhost:5000`), manteniendo `VITE_API_BASE_URL` vacío para que el
  cliente HTTP emita rutas relativas (`/api/...`) y aproveche el proxy.
  No se intercepta `/activar` en el proxy de Vite para no bloquear la futura
  pantalla `/activar` del navegador.
- **Producción:**
  - Si frontend y API comparten dominio tras un reverse proxy (Nginx, IIS,
    Caddy, CloudFront), mantener `VITE_API_BASE_URL` vacío y enrutar `/api/*`
    hacia el backend en el servidor web.
  - Configurar fallback de rutas SPA hacia `/index.html` únicamente para rutas
    de cliente (incluyendo `/activar`), excluyendo explícitamente `/api/*` para
    que el servidor estático no absorba respuestas ni errores de la API.
  - Si se despliegan en orígenes distintos, definir `VITE_API_BASE_URL` con el
    origen absoluto de la API (`https://...`) y habilitar CORS en ASP.NET Core
    permitiendo el origen del frontend, métodos `GET, POST, PUT, DELETE` y
    cabeceras `Authorization` y `Content-Type`.
  - Nunca combinar una URL absoluta en `VITE_API_BASE_URL` durante el desarrollo
    local si se pretende usar el proxy de Vite.

### Manejo de sesión

La sesión se mantiene exclusivamente en memoria (`AuthProvider`) mediante el
token opaco devuelto por el servidor:

- Recargar la pestaña o abrir una nueva requiere iniciar sesión de nuevo.
- Mantener el token en memoria evita exponerlo en `localStorage`, `sessionStorage`,
  `IndexedDB` o cookies legibles por script, pero **no elimina por sí mismo el
  riesgo de XSS** (código malicioso ejecutado en el mismo contexto podría
  realizar peticiones mientras la pestaña esté abierta).
- No se implementan cookies, refresh tokens ni persistencia local.
- La identidad y el rol se obtienen del servidor (`GET /api/usuarios/yo`).
- Las rutas protegidas mejoran la experiencia; no sustituyen RD-06.
- El servidor decide la autorización en cada operación.
- El token solo se adjunta a operaciones autenticadas dirigidas a la API.
- Ante un 401 en una llamada autenticada, invalidar únicamente la sesión
  correspondiente al token utilizado y solicitar acceso nuevamente. Un 401 en
  login se presenta como credenciales rechazadas sin alterar una sesión ajena.
- Un 403 no cierra automáticamente la sesión: se presenta el rechazo de permisos.
- Cerrar sesión mediante la API (`DELETE /api/sesiones`) y limpiar siempre el
  estado sensible del cliente; si la revocación remota falla, informar el fallo
  sin afirmar éxito en el servidor.
- Nunca registrar tokens, contraseñas, códigos ni enlaces de recuperación.
- Las variables incluidas en el bundle del navegador son públicas:
  nunca colocar allí credenciales, claves privadas ni cadenas de conexión.
- No renderizar HTML externo sin una necesidad y tratamiento explícitos.

## 8. Reglas para permisos y reservas

El catálogo actual contiene `CrearReserva`. El Administrador tiene el
permiso implícito en la implementación revisada. No inventar otros permisos.
`/api/usuarios/yo` no expone el catálogo de permisos otorgados; no asumirlo.

Una solicitud de permiso nace Pendiente. Aprobar aplica el permiso y deja
el estado final Aplicada. Rechazar exige motivo. Nadie resuelve su propia
solicitud. La máquina de permisos es independiente de la de reservas.

Transiciones de reserva conocidas:

| Desde | Acción / destino | Quién |
| --- | --- | --- |
| Solicitada | Confirmar / Confirmada | Administrador |
| Solicitada | Rechazar / Rechazada | Administrador |
| Solicitada | Cancelar / Cancelada | Propietario o Administrador |
| Confirmada | Finalizar / Finalizada | Administrador |
| Confirmada | Cancelar / Cancelada | Propietario o Administrador |

Rechazada, Cancelada y Finalizada son terminales.
La interfaz presenta las acciones pertinentes; el backend conserva la
validación definitiva. No trasladar el motor de transiciones a React.
Después de una acción, actualizar con la respuesta del servidor o recargar
el recurso. Manejar conflictos si otra sesión cambió el estado.

Para crear reserva se envían `espacio`, `fecha`, `horaInicio` y `horaFin`.
No enviar propietario, rol, estado inicial o fecha de creación como autoridad.
En la base actual, `espacio` es texto; no simular un catálogo real.
No existe una consulta pública de disponibilidad: un calendario construido
solo con reservas propias no prueba que un horario esté libre.
El servidor comprueba conflictos al crear; manejar 409 y 503 por separado.
No agregar restricciones nuevas, como prohibir fechas pasadas, sin requisito.

## 9. Limitaciones detectadas que el frontend no debe ocultar

- RF-CA-13: en el backend `0a27b97`, el restablecimiento forzado confirma primero
  la transacción de seguridad (bloqueo de la credencial anterior, revocación de
  sesiones, invalidación de códigos previos y auditoría) y ejecuta después el
  encolado del correo en una transacción independiente. La API devuelve HTTP 200
  con `{ id, mensaje }` diferenciando ambos resultados; la pantalla `/admin/usuarios`
  presenta `mensaje` como texto plano sin deducir el encolado a partir del código HTTP.
- El listado de solicitudes revisado no devuelve motivo de rechazo,
  resolutor ni fecha de resolución. Solicitar ampliación si la pantalla
  necesita esos datos; no inventarlos ni mostrarlos como vacíos definitivos.
- Sin SMTP configurado, los correos se escriben como `.eml` en el servidor.
  Un mensaje encolado no demuestra recepción en el buzón del destinatario.
- Las funcionalidades pendientes no deben aparecer como terminadas.
  Los mocks solo se usan de forma explícita y separada de la integración real.

## 10. Experiencia de usuario y presentación

- Interfaz en español, con terminología coherente: reserva y solicitud de
  permiso son conceptos diferentes.
- Formularios con etiquetas, mensajes asociados y navegación por teclado.
- Diseño adaptable a móvil y escritorio; foco visible y contraste legible.
- Cada consulta contempla carga, vacío, éxito y error.
- Cada envío muestra progreso y evita dobles envíos accidentales.
- Pedir confirmación para acciones sensibles, especialmente cancelar,
  rechazar, cambiar roles, desactivar y forzar restablecimiento.
- Mostrar errores comprensibles sin trazas, SQL ni rutas internas.
- Manejar respuestas `{ mensaje }`, errores de validación y fallos de red;
  no asumir que todas las respuestas son JSON o tienen la misma forma.
- Tratar fecha y horario de reserva como valores de calendario, evitando
  desplazamientos por convertir una fecha sin zona en un instante UTC.
  Mostrar los instantes de registro UTC en America/Santo_Domingo.
- No afirmar paginación o filtros del servidor si solo existen en el cliente.

## 11. Flujo de trabajo y Git

Antes de cambios relevantes:

1. Revisar instrucciones, rama y estado de trabajo.
2. Leer el contrato y los requisitos del alcance.
3. Identificar archivos afectados y explicar el enfoque brevemente.
4. Implementar una tarea acotada siguiendo las convenciones existentes.
5. Verificar funcionalidad, integración y presentación.
6. Entregar cambios y evidencia para revisión.

Trabajar en ramas `feature/frontend-<alcance>` o según indique la tarea.
No cambiar de rama con trabajo ajeno sin resolver su preservación.
No hacer commits, push, PR ni merge salvo autorización del usuario.
Los PR son manuales por defecto y requieren QA antes del merge.

Si se autorizan commits, usar asuntos imperativos, descriptivos y de hasta
50 caracteres, con un cambio coherente por commit.
La descripción del PR explica qué cambia, por qué, cómo probarlo y qué
queda fuera. No mezclar rediseños y cambios funcionales independientes.

## 12. Verificación y definición de terminado

Usar los scripts reales del proyecto para comprobar tipos, lint, pruebas y
build; no inventar comandos ni afirmar que se ejecutaron si no fue así.
Agregar pruebas de comportamiento para lógica de integración o flujos
relevantes; evitar pruebas que solo repitan la implementación.

Para acceso, permisos y reservas, comprobar según el alcance:

- Éxito, validación, rechazo por rol, sesión vencida y fallo de red.
- Respuesta 409 por conflicto y 503 cuando corresponda.
- Aislamiento entre usuarios y acciones administrativas.
- Navegación directa y recarga de rutas.
- Uso en móvil y con teclado.
- Recorrido real: registro → activación → login → solicitud de permiso →
  aprobación por otra cuenta → reserva → gestión de su estado.

Una pantalla con datos simulados no equivale a integración terminada.
No declarar cumplido un requisito solo porque el frontend compile.

Cada entrega informa:

- Qué cambió y qué archivos se tocaron.
- Qué verificaciones se ejecutaron y sus resultados reales.
- Qué depende del backend o de una decisión pendiente.
- Cómo reproducir la prueba manual.

## 13. Estado y siguiente etapa

La primera fase funcional de los 13 bloques (referencia histórica en
`docs/cierre-funcional-frontend.md`), el Bloque 14 (`/admin/auditoria`,
`RF-AUD-07`) y la fase completa de experiencia de usuario (`UX-01` a `UX-04`,
`docs/ReservaX_Plan_UX.md`) están integrados en `main` (`5369b1a`). El cierre
final previo a `v1.0.0` (`feature/cierre-final-frontend`,
`docs/cierre-final-frontend.md`) incorpora la corrección de `RF-CA-13`
(`CF-FE-01`), la actualización del script de navegador (`CF-FE-02`) y la
regresión integral contrastada contra el cierre del backend en `main`
(`0a27b97`, que ya persiste las cuatro entidades de `RF-NEG-01` manteniendo
`espacio` como texto en el contrato HTTP). Siguiente paso: revisión manual,
PR y etiquetado de `v1.0.0`.
