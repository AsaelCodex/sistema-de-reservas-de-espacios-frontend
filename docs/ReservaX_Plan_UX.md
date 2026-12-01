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
| **UX-02** | `feature/frontend-ux-auth-profile` | Simplificación visual y de textos en acceso público (`/login`, `/registro`, `/activar`, `/recuperar-contrasena`, `/restablecer-contrasena`) y `/perfil` (incluyendo preferencia de correo) | UX-01 revisado e integrado | Implementado, pendiente de revisión visual |
| **UX-03** | `feature/frontend-ux-workspace` | Renovación visual y de textos en `/reservas`, `/reservas/nueva`, evaluación climática, `/documentos`, `/notificaciones` y `/reportes` | UX-01 revisado e integrado | Pendiente |
| **UX-04** | `feature/frontend-ux-admin` | Renovación visual y de textos en `/admin/permisos`, `/admin/reservas`, `/admin/usuarios`, `/admin/correos` y `/admin/auditoria`, revisión transversal y cierre de fase UX | UX-02 y UX-03 integrados | Pendiente |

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

**Estado:** Implementado, pendiente de revisión visual.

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

## Próximo paso concreto

1. Revisar visual y funcionalmente **UX-02** en la rama `feature/frontend-ux-auth-profile` (pantallas públicas de acceso, `/perfil` y evidencia en [docs/evidencia/ux-02/](evidencia/ux-02/README.md)).
2. Una vez validado e integrado UX-02 en `main`, continuar con **UX-03** (`feature/frontend-ux-workspace`); las etapas UX-03 y UX-04 continúan pendientes.
