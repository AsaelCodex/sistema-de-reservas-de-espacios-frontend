# ReservaX — Plan de experiencia de usuario (UX)

Fecha de elaboración: 1 de diciembre de 2026.  
Base funcional: 14 bloques funcionales integrados en `main` (`182e018`, PR #18 sobre Bloque 14).  
El plan funcional y su evidencia histórica se conservan íntegros en [docs/ReservaX_Plan_Frontend.md](ReservaX_Plan_Frontend.md) y [docs/cierre-funcional-frontend.md](cierre-funcional-frontend.md).

## Propósito y principios

Esta fase renueva la presentación visual, la navegación y la redacción de la interfaz sin alterar contratos HTTP, reglas de negocio, autenticación en memoria, concurrencia ni rutas existentes:

- **Tema claro institucional:** fondo gris suave, superficies blancas, azul institucional principal y colores de estado accesibles con variables CSS compartidas (colores, espaciados, tipografía, bordes y foco).
- **Lenguaje comprensible:** retirar rutas `/api/...`, nombres técnicos de DTO, referencias a «Core» y códigos `RF-XX`/`RD-XX` de la interfaz de usuario, conservando esa información en la documentación técnica.
- **Jerarquía limpia:** evitar tarjetas anidadas innecesarias, párrafos extensos y decoración que compita con las acciones.
- **Accesibilidad y adaptación:** operación completa por teclado, foco visible consistente, contraste legible y comportamiento correcto en escritorio y móvil.
- **Sin dependencias nuevas:** reutilizar React, TypeScript, Vite y CSS nativo del repositorio, sin añadir bibliotecas de componentes ni un segundo tema.

## Etapas acordadas

| Etapa | Rama | Alcance principal | Dependencia | Estado |
|---|---|---|---|---|
| **UX-01** | `feature/frontend-ux-foundation` | Base visual y tokens CSS, layout con navegación lateral (escritorio) y menú accesible (móvil), nota de sesión en `/login`, renovación de Inicio (`/`) y Mis permisos (`/permisos`) | Bloque 14 integrado en `main` | Validado |
| **UX-02** | `feature/frontend-ux-auth-profile` | Simplificación visual y de textos en acceso público (`/login`, `/registro`, `/activar`, `/recuperar-contrasena`, `/restablecer-contrasena`) y `/perfil` (incluyendo preferencia de correo) | UX-01 revisado e integrado | Validado |
| **UX-03** | `feature/frontend-ux-workspace` | Renovación visual y de textos en `/reservas`, `/reservas/nueva`, evaluación climática, `/documentos`, `/notificaciones` y `/reportes` | UX-01 revisado e integrado | Validado |
| **UX-04** | `feature/frontend-ux-admin` | Renovación visual y de textos en `/admin/permisos`, `/admin/reservas`, `/admin/usuarios`, `/admin/correos` y `/admin/auditoria`, revisión transversal y cierre de fase UX | UX-02 y UX-03 integrados | Validado |

## UX-01. Base visual, navegación, Inicio y Mis permisos

**Estado:** Validado.

### Alcance implementado

- **Base visual (`src/index.css`, `src/App.css`):** tema claro institucional único (`color-scheme: light`) con variables compartidas para colores, superficies, bordes, tipografía, espaciados, radios, foco y estados semánticos accesibles, conservando alias de compatibilidad para el resto de pantallas.
- **Layout y navegación (`src/app/components/AppLayout.tsx`, `src/features/auth/components/LoginView.tsx`):**
  - Navegación lateral fija en escritorio (`>= 960px`) y barra superior con menú deslizable accesible en móvil (`< 960px`), operando con teclado (`Tab` / `Shift+Tab` contenidos en el panel, `Escape` cerrando y devolviendo el foco al botón de menú).
  - Separación visual entre secciones personales (**Mi espacio**) y **Administración** según el rol.
  - Identidad del usuario, indicador de página activa (`aria-current="page"`) y cierre de sesión.
  - Retiro de la etiqueta «Sesión en memoria» de la cabecera; en `/login`, nota breve explicando que al recargar la página será necesario iniciar sesión nuevamente.
- **Inicio (`src/features/auth/components/HomeView.tsx`):**
  - Sustitución del catálogo técnico de módulos y números de bloque por accesos útiles: **Nueva reserva**, **Mis reservas**, **Mis solicitudes**, **Documentos** y **Notificaciones**, además de la sección **Administración** únicamente para `Administrador`.
  - Sin estadísticas ni contadores inventados ni anuncios de funciones pendientes.
- **Mis permisos (`src/features/permisos/components/MyPermissionsView.tsx`, `src/features/permisos/types/permisos.ts`):**
  - Encabezado «Solicitudes para crear reservas» con subtítulo «Solicita autorización para reservar espacios y consulta tus solicitudes.».
  - Sustitución del campo fijo `CrearReserva` por texto comprensible y acción «Solicitar autorización».
  - Presentación de `CrearReserva` como «Crear reservas» únicamente en la interfaz (`formatearNombrePermisoVisible`), conservando `CrearReserva` en el contrato HTTP.
  - Listado titulado «Mis solicitudes», sin notas técnicas de endpoints, DTOs, Core ni `RF`/`RD`, y aclarando que el historial no garantiza por sí solo que el permiso siga vigente.
  - Conservación íntegra de validaciones, estados de carga, vacío, error y bloqueo síncrono de doble envío.

### Verificaciones ejecutadas

- **Local (`npm test`, `npm run lint`, `npm run build`, `git diff --check`):** 104 pruebas aprobadas (0 fallos), 0 errores de ESLint, compilación TypeScript + Vite exitosa y diff sin problemas de espacios en blanco.
- **Verificación real en Chrome contra API .NET en Docker (`127.0.0.1:5137` vía proxy Vite):**
  - Login con nota de recarga visible; acceso con rol `Administrador` y con cuenta temporal `Estandar` creada y activada por HTTP/`.eml` (desactivada al finalizar).
  - Navegación diferenciada por rol, indicador `aria-current="page"`, cierre de sesión limpio y ausencia de «Sesión en memoria», rutas `/api/`, códigos `RF`/`RD` o números de bloque en Inicio y Mis permisos.
  - Menú móvil en `375×812`: estado cerrado con `inert` y `aria-hidden="true"` en el panel fuera de pantalla; al abrir con teclado (`Enter`) aplica `role="dialog"`, `aria-modal="true"`, bloqueo de scroll de fondo (`overflow: hidden`) e `inert`/`aria-hidden` sobre cabecera, enlace de salto y contenido principal; foco inicial en «Cerrar»; trampa circular `Tab`/`Shift+Tab` dentro del panel; cierre con `Escape`, botón «Cerrar» y clic en fondo devolviendo el foco al botón `Menú`; al seleccionar con `Enter` tanto otra ruta como la ruta actual cierra el panel y traslada el foco a `#contenido-principal` tras actualizar la vista; al cambiar el ancho a escritorio (`1280×800`) con el panel abierto y foco en «Cerrar», elimina las restricciones modales y traslada el foco al enlace activo visible (evitando dejarlo en el botón «Cerrar» oculto). Sin desbordamiento horizontal (`scrollWidth <= innerWidth`) en Inicio, Mis permisos, `/reservas`, `/reportes` y `/admin/auditoria`.
  - Flujo completo de Mis permisos con cuenta `Estandar`: estado vacío, doble envío síncrono (1 sola petición `POST /api/solicitudes-permisos` con `{ permiso: "CrearReserva" }`), listado mostrando «Crear reservas» y estado `Pendiente`, y rechazo `409` real ante solicitud duplicada.
  - Contraste medido en navegador (WCAG AA >= 4.5): título `16.49:1`, subtítulo `7.00:1`, insignia de rol `6.16:1` y enlace activo `6.16:1`. `0` errores de consola y `0` excepciones.
  - Evidencia visual antes/después guardada en [docs/evidencia/ux-01/](evidencia/ux-01/README.md).
- **Verificación simulada (claramente separada):**
  - En Chrome mediante intercepción controlada (`CDP Fetch`): estado de carga (`estado-carga-mis-permisos`) con respuesta demorada y estado de error `503` sanitizado (`alerta-error-lista-mis-permisos`) en `/permisos`.
  - En pruebas unitarias de Node (`src/features/permisos/permisosService.test.ts`): validación de `formatearNombrePermisoVisible` conservando `PERMISO_CREAR_RESERVA = 'CrearReserva'`.

## UX-02. Pantallas de acceso público y perfil

**Estado:** Validado.

### Alcance implementado

- **Estilos compartidos (`src/App.css`):** estilos acotados para los bloques de siguiente paso en acceso público (`.auth-step-box`), paneles separados de perfil (`.profile-panel-header`, `.profile-details`, `.profile-form`, `.email-pref-bar`), ajuste de texto largo (`overflow-wrap: anywhere`) y apilado limpio en móvil y zoom al 200 %, sin alterar vistas fuera de UX-02 ni añadir dependencias.
- **Acceso público (`/login`, `/registro`, `/activar`, `/recuperar-contrasena`, `/restablecer-contrasena`):**
  - Retiro de códigos `RF-XX`/`RD-XX`, rutas `/api/...`, nombres de DTO y jerga técnica de toda la interfaz visible.
  - Una única acción principal identificable (`.btn-primary`) por pantalla y estado, con mensajes de éxito que explican el siguiente paso.
  - Foco automático en el primer campo inválido al intentar enviar (validación local y errores de campo del servidor) y atributos `autocomplete` adecuados (`name`, `email`, `current-password`, `new-password`, `one-time-code`).
  - Preservación íntegra de la nota de recarga en `/login`, requisitos de contraseña sin recortar ni transformar valores, confirmación explícita y limpieza de `?token` en `/activar` sin consumir el enlace al abrir o recargar, respuesta neutral en `/recuperar-contrasena` y código como texto (incluidos ceros iniciales) sin inicio de sesión automático en `/restablecer-contrasena`.
- **Perfil y preferencia de correo (`/perfil`, `ProfileView.tsx`, `EmailPreference.tsx`):**
  - Reorganización en tres paneles independientes con la base visual de UX-01 (`.page-stack` + `.surface-panel`): **Datos de la cuenta** (solo lectura con refresco manual), **Avisos por correo electrónico** y **Cambiar contraseña** (única acción principal de la vista).
  - Aclaración explícita de que la preferencia de correo afecta solo los avisos por correo mientras las notificaciones internas y los correos de activación o recuperación continúan activos, conservando el último valor confirmado si falla el guardado.
  - Preservación de la invalidación local de la sesión correspondiente tras cambiar contraseña y la confirmación en `/login`.

### Verificaciones ejecutadas

- **Local (`npm test`, `npm run lint`, `npm run build`, `git diff --check`):** 104 pruebas aprobadas (0 fallos), 0 errores de ESLint, compilación TypeScript + Vite exitosa y diff sin errores de espacios en blanco.
- **Verificación real en Chrome contra API .NET en Docker (`127.0.0.1:5137` vía proxy Vite):**
  - Registro de cuenta temporal `Estandar` con doble envío síncrono (1 sola petición `POST /api/usuarios`) y sin inicio de sesión automático.
  - Rechazo real `403` (`cuenta_inactiva`) en `/login` antes de activar; apertura y recarga de `/activar?token=...` sin llamadas automáticas a `/api/activaciones`; canje explícito con 1 petición, limpieza de `?token` en la URL y confirmación de éxito.
  - Rechazo real `401` (`credenciales_invalidas`) y acceso válido en `/login`; nota de recarga visible.
  - `/perfil`: identidad de solo lectura con rol formateado (`Estándar`), actualización manual, cambio y persistencia real de la preferencia de correo al navegar y volver, y cambio de contraseña propia con invalidación de sesión, confirmación en `/login` e inicio de sesión posterior con la nueva contraseña.
  - Recuperación con respuesta neutral en `/recuperar-contrasena`, canje del código de 6 dígitos en `/restablecer-contrasena` sin inicio de sesión automático e inicio de sesión exitoso con la contraseña restablecida.
  - Foco automático en el primer campo inválido en `/login`, `/registro`, `/recuperar-contrasena` y `/perfil`; verificación de `type="text"`, `inputMode="numeric"` y `autoComplete="one-time-code"` en código de recuperación; ausencia de jerga técnica y exactamente 1 acción principal por vista; sin desbordamiento horizontal en escritorio (`1280×800`), móvil (`375×812`) y zoom al 200 % (`640×400`), con `0` errores de consola y `0` excepciones.
  - Evidencia visual antes/después guardada en [docs/evidencia/ux-02/](evidencia/ux-02/README.md).
- **Verificación simulada (claramente separada):**
  - En Chrome mediante intercepción controlada (`CDP Fetch`): fallo `503` al guardar preferencia de correo en `/perfil` comprobando que se conserva el último valor confirmado (`Deshabilitados`), y respuesta `403` de cuenta bloqueada temporalmente (`cuenta_bloqueada`) en `/login`.
  - En pruebas unitarias (`src/features/auth/sessionStore.test.ts` y `src/features/notificaciones/notificacionesService.test.ts`): protección frente a respuestas tardías, cancelación, preservación de ceros iniciales y sanitización de errores `5xx`.
- **Casos no verificados en vivo:**
  - Bloqueo temporal real de 15 minutos tras 5 intentos fallidos consecutivos en base de datos (cubierto por simulación controlada y pruebas unitarias para no dejar cuentas bloqueadas en el entorno local).

## UX-03. Espacio de trabajo: Reservas, Clima, Documentos, Notificaciones y Reportes

**Estado:** Validado.

### Alcance implementado

- **Estilos acotados (`src/App.css`, `src/features/reportes/reportes.css`):** reutilización de los tokens, superficies (`.page-stack`, `.page-intro`, `.surface-panel`), botones, alertas y tablas de UX-01, añadiendo clases acotadas para cabecera con acción principal (`.workspace-page-header`), paneles de confirmación (`.workspace-confirm-panel`), tarjetas de resumen climático (`.weather-summary-grid`), lista de notificaciones con diferenciación visual y textual (`.notificacion-item-header`, `.notificacion-footer`) y tablas responsivas de reportes (`.reporte-data-table`), sin afectar pantallas administrativas de UX-04 ni añadir dependencias.
- **Reservas (`/reservas`, `/reservas/nueva`):**
  - Jerarquía limpia priorizando espacio, fecha, horario, estado y acciones con nombres accesibles por fila; acción principal «Nueva reserva» visible en cabecera y en el estado vacío.
  - Formulario simplificado manteniendo espacio como texto libre (sin catálogo, disponibilidad previa ni capacidad inventados), sin restricciones de fecha u horario ajenas al contrato, preservando la precisión de horarios y fechas de calendario sin desplazamiento UTC.
  - Foco automático en el primer campo inválido, confirmación de cancelación con retorno de foco al cancelar, bloqueo síncrono de doble envío, protección frente a respuestas tardías y enlace comprensible «Ir a Mis permisos» ante falta de autorización sin afirmar que el historial demuestre acceso vigente.
  - Separación estricta entre carga, vacío y error para no mostrar estado vacío cuando falla la consulta.
- **Evaluación climática (`WeatherEvaluationPanel.tsx`):**
  - Renovación del panel reutilizado en `/reservas` y `/admin/reservas` (sin rediseñar el resto de `/admin/reservas`), destacando probabilidad máxima de lluvia, umbral, fecha y horario evaluados, ubicación del servidor, orientación y tabla horaria bajo demanda.
  - Aclaración explícita de que el pronóstico orienta y no modifica la reserva, preservando el manejo controlado de fechas no evaluables (`422`) y proveedor no disponible (`502`/`503`/`504`) sin exponer detalles internos.
- **Documentos (`/documentos`, `documentos.ts`, `documentosService.ts`):**
  - Paneles separados para subir y consultar documentos, priorizando nombre, tamaño, fecha en hora de Santo Domingo y acciones «Descargar» y «Eliminar» con nombres accesibles por fila.
  - Selección de archivo clara, resultado de subida legible, confirmación de eliminación nombrando el archivo con retorno de foco al cancelar, bloqueo de escrituras duplicadas, descarga binaria segura con liberación de URL temporal y sin inventar tipos permitidos ni límites configurables.
  - Separación estricta entre carga, vacío y error.
- **Notificaciones (`/notificaciones`):**
  - Filtros `Todas`, `No leídas` y `Leídas`, actualización manual y marcado explícito sin marcar automáticamente al abrir.
  - Diferenciación visual y textual entre `No leída` y `Leída`, mensajes presentados como texto plano seguro, fechas en hora de Santo Domingo, conservación del filtro tras marcar y descarte de respuestas obsoletas.
- **Reportes (`/reportes`):**
  - Títulos y columnas comprensibles, explicación de alcance personal o global según el rol, tablas accesibles con totales y unidades (`h`) sin recalcular agregados ni añadir gráficos.
  - Distinción visible entre rango editado y rango aplicado, fechas inclusivas y aclaración fiel de la diferencia entre fecha de calendario de reservas y fecha de creación UTC de solicitudes.

### Verificaciones ejecutadas

- **Local (`npm test`, `npm run lint`, `npm run build`, `git diff --check`):** 104 pruebas aprobadas (0 fallos), 0 errores de ESLint, compilación TypeScript + Vite exitosa y diff sin problemas de espacios en blanco.
- **Verificación real en Chrome contra la API local (`127.0.0.1:5137` vía proxy Vite):**
  - Creación de reserva con foco en primer campo inválido y doble envío bloqueado (1 petición `POST /api/reservas` -> `201`), conflicto real `409` conservando el formulario, listado sin llamadas climáticas automáticas, evaluación climática real bajo demanda (`200 OK`), confirmación de cancelación con retorno de foco y transición real a `Cancelada`.
  - Subida de documento con doble envío bloqueado (1 petición `POST /api/documentos` -> `201`), descarga binaria real (`200`), confirmación de eliminación con nombre del archivo y retorno de foco al cancelar, y eliminación real (`204`).
  - Bandeja de notificaciones sin marcado automático al abrir, cambio entre filtros y marcado explícito real (`200`) conservando el filtro `No leídas`.
  - Reportes con alcance global para `Administrador`, carga real de ambos reportes y aviso de rango editado frente a aplicado.
  - `0` errores de consola, `0` excepciones, sin jerga técnica visible y sin desbordamiento horizontal en escritorio (`1280×800`), móvil (`375×812`) y zoom al 200 % (`640×400`).
  - Evidencia visual antes/después guardada en [docs/evidencia/ux-03/](evidencia/ux-03/README.md).
- **Verificación simulada (claramente separada):**
  - En Chrome mediante intercepción controlada (`CDP Fetch`): fallos `503` en `/reservas` y `/documentos` confirmando que no se muestra el estado vacío ante error, y rechazo `403` en `/reservas/nueva` confirmando la conservación del formulario y el enlace «Ir a Mis permisos».
  - En pruebas unitarias de Node: contratos de reservas, clima, documentos, notificaciones y reportes.
- **Casos no verificados en vivo:**
  - Sesión real con rol `Estandar` sin permiso `CrearReserva` (cubierta por simulación `403` controlada y pruebas unitarias).

## UX-04. Administración y revisión transversal

**Estado:** Validado.

### Alcance implementado

- **Estilos acotados (`src/App.css`, `src/features/auditoria/auditoria.css`):** reutilización de tokens, superficies (`.page-stack`, `.page-intro`, `.surface-panel`), tablas responsivas, insignias de estado y alertas aprobadas en UX-01..03, añadiendo únicamente reglas acotadas para metadatos de confirmación administrativa (`.admin-confirm-meta`), tabla de reservas con horarios en dos líneas y detalle de IDs (`.admin-reservas-table`, `.admin-reserva-horario`, `.admin-detalle-ids-fila`), tarjetas de usuarios (`.usuario-card-*`), leyenda de correos (`.correos-leyenda`), ajuste de ancho completo en botones de barra en móvil (`<= 560px`) y migración de `auditoria.css` a los tokens vigentes, sin añadir dependencias ni cambiar el tema.
- **Gestión de permisos (`/admin/permisos`, `AdminPermissionsView.tsx`):**
  - Encabezado y tabla limpios priorizando permiso comprensible («Crear reservas» únicamente en presentación), solicitante (nombre y correo reales resueltos desde `listarUsuarios` con respaldo de ID y conservación de IDs de solicitud y solicitante), fecha en Santo Domingo, estado y acciones con nombres accesibles por fila.
  - Confirmación de aprobación y rechazo con foco inicial seguro («Cancelar» al aprobar, campo de motivo al rechazar), cierre con `Escape` y retorno de foco al botón disparador, motivo obligatorio de rechazo, prohibición de resolver solicitudes propias, actualización ante conflictos y bloqueo síncrono de doble envío.
  - Separación estricta de carga, error y vacío; sin inventar campos de resolución ausentes en el listado.
- **Gestión de reservas (`/admin/reservas`, `AdminReservationsView.tsx`):**
  - Priorización de espacio, fecha, horario en dos líneas (inicio y fin sin desplazamientos ni pérdida de precisión, conservando fracciones de hasta 7 dígitos), solicitante (nombre/correo reales con respaldo e IDs secundarios en detalle desplegable accesible «Ver IDs» / «Ocultar IDs»), estado, fecha de creación y acciones con nombres accesibles por fila, con desplazamiento horizontal contenido dentro de la tabla sin desbordar la página.
  - Conservación de todas las transiciones (`confirmar`, `rechazar`, `cancelar`, `finalizar`) y sus confirmaciones con foco inicial seguro, `Escape` y retorno de foco, sin añadir motivos ni catálogo/disponibilidad de espacios.
  - Conservación íntegra de la evaluación climática bajo demanda (`WeatherEvaluationPanel`) y separación estricta entre carga, error y vacío.
- **Usuarios (`/admin/usuarios`, `AdminUsersView.tsx`):**
  - Tarjetas limpias mostrando nombre, correo, rol, estado e identificador, distinguiendo cambio de rol, activación/desactivación y solicitud de restablecimiento de contraseña.
  - Diálogo de confirmación con foco inicial en «Cancelar» que identifica la cuenta (nombre, correo e ID) y explica las consecuencias reales de cada operación, incluyendo la pérdida inmediata de acceso administrativo al cambiar el rol propio a Estándar y el carácter en cola del correo de restablecimiento (sin afirmar recepción en buzón).
  - Conservación del bloqueo de autodesactivación y de la actualización de identidad al cambiar el rol propio; sin edición de nombre/correo ni exposición/solicitud de contraseñas.
- **Cola de correos (`/admin/correos`, `AdminMailQueueView.tsx`):**
  - Tabla responsiva priorizando destinatario, asunto, estado con insignia semántica, intentos fallidos, fechas de creación y envío en horario de Santo Domingo y acción «Ver detalle», con botón «Actualizar listado» / «Actualizando...» ajustado sin recorte en móvil.
  - Panel de detalle independiente con actualización propia, cierre con `Escape` y retorno de foco, conservación del identificador de correo dentro del detalle, manejo controlado de `404`, descarte de respuestas antiguas y leyenda clara indicando que `Enviado` confirma el transporte del servidor sin garantizar la recepción en el buzón.
  - Sin reenvío manual, cancelación, filtros remotos ni paginación inexistentes.
- **Auditoría (`/admin/auditoria`, `AdminAuditView.tsx`, `auditoria.css`):**
  - Paneles separados para filtros y resultados, explicando brevemente los filtros opcionales, las fechas independientes en días UTC inclusivos y las horas mostradas en horario de Santo Domingo.
  - Conservación de los tres IDs de trazabilidad (registro, usuario y entidad), despliegue local sin interpretación HTML y presentación textual literal de `valorAnterior` y `valorNuevo` (sin `JSON.parse`/`JSON.stringify` ni recortes), además de la distinción visible entre filtros editados y aplicados.
- **Revisión transversal (`AccessDeniedView.tsx`, `NotFoundView.tsx` y auditoría de vistas):**
  - Limpieza de `AccessDeniedView` y `NotFoundView` al diseño de superficies compartido, retirando códigos HTTP (`403`, `404`), `RD-06` y explicaciones internas.
  - Verificación en todo `src/**/*.tsx` de la ausencia de rutas `/api/...`, códigos `RF-XX`/`RD-XX`, números de bloque, `DTO` y `TimeSpan` en el contenido propio de la interfaz.

### Verificaciones ejecutadas

- **Local (`npm test`, `npm run lint`, `npm run build`, `git diff --check`):** 104 pruebas aprobadas (0 fallos), 0 errores de ESLint, compilación TypeScript + Vite exitosa y diff sin problemas de espacios en blanco.
- **Verificación real en Chrome contra la API local (`127.0.0.1:5137` vía proxy Vite):**
  - **Cuenta temporal `Estandar` (registrada por HTTP y activada vía `.eml`, desactivada al finalizar):** `0` enlaces administrativos visibles; `AccessDeniedView` al acceder directamente a `/admin/permisos`; `NotFoundView` en ruta inexistente; cierre de los dos pendientes de UX-03: rechazo real `403` al crear reserva sin permiso conservando sesión/formulario y mostrando «Ir a Mis permisos», y ambos reportes personales (`/reportes`) devolviendo alcance personal vacío (`0`) sin incluir registros ajenos.
  - **Cuenta `Administrador` inicial:** aprobación real (`Aplicada`) y rechazo real con motivo obligatorio (`Rechazada`) en `/admin/permisos` (mostrando «Crear reservas» y nombres/correos reales junto a los IDs); transiciones reales `Confirmada` y `Finalizada` en `/admin/reservas` (verificando además horarios en dos líneas, detalle desplegable «Ver IDs» y legibilidad de todas las columnas en `1280 px`); autodesactivación bloqueada, promoción de rol y solicitud de restablecimiento en `/admin/usuarios`; consulta y detalle independiente con `Escape` en `/admin/correos` y botón «Actualizar listado» sin recorte en `375 px`; filtros, aviso de edición y detalle literal en `/admin/auditoria`.
  - **Cambio de rol propio con cuenta temporal promovida a `Administrador`:** advertencia explícita en confirmación, actualización inmediata de sesión a `Estándar`, retirada de los 5 enlaces administrativos y presentación de `AccessDeniedView` sin comprometer al Administrador inicial.
  - **Calidad transversal:** `0` errores de consola, `0` excepciones no controladas, `0` jerga técnica visible y `0` desbordamientos horizontales en escritorio (`1280×800`), móvil (`375×812`) y zoom al 200 % (`640×400`).
  - Evidencia visual antes/después (incluyendo capturas de viewport) guardada en [docs/evidencia/ux-04/](evidencia/ux-04/README.md).
- **Verificación simulada (claramente separada):**
  - En Chrome mediante intercepción controlada (`CDP Fetch`): respuesta `404` en `GET /api/correos/{id}` verificando el mensaje «El correo solicitado no existe.» en el detalle de correos; prueba de longitudes máximas en `/admin/reservas` (espacio de 200 caracteres, nombre/correo extensos y fracciones `09:00:00.1234567` / `11:30:59.9876543`) con desplazamiento interno en tabla y `0` desbordamiento de página en `1280 px`, `375 px` y `200 %`; y estado «Actualizando...» en `/admin/correos` a `375 px` confirmando ajuste íntegro dentro del botón (`scrollWidth === clientWidth`).
  - En pruebas unitarias de Node (`npm test`): concurrencia, respuestas tardías, doble envío, errores HTTP y preservación textual de auditoría.
- **Límites y alcances fuera de esta fase:**
  - `RF-NEG-01` (cuatro entidades relacionadas de negocio y catálogo/disponibilidad de espacios) permanece pendiente en el backend; validar UX-04 no certifica ese requisito ni da por cerradas futuras ampliaciones funcionales del frontend.

## Balance de la fase UX

- **Etapas validadas:** UX-01 (Validado), UX-02 (Validado), UX-03 (Validado, con sus dos pendientes de cuenta `Estandar` verificados en vivo durante UX-04) y UX-04 (Validado).
- **Pendientes concretos de integración de la fase UX:**
  1. Publicar el PR de `feature/frontend-ux-admin` e integrarlo en `main`.
- **Pendientes del backend y límites vigentes (fuera del alcance de la fase UX):**
  - **`RF-NEG-01` (cuatro entidades relacionadas de negocio y catálogo/disponibilidad de espacios):** permanece pendiente en el backend; completar el rediseño UX no certifica este requisito ni cierra el proyecto completo.
  - Ampliaciones opcionales de proyecciones de lectura en listados (como campos de resolución en solicitudes o nombres embebidos sin consulta adicional) siguen sujetas a futuras decisiones del backend.

## Próximo paso concreto

1. Publicar el PR de `feature/frontend-ux-admin` (UX-04 validado) e integrarlo en `main`.
