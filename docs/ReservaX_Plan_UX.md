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
| **UX-01** | `feature/frontend-ux-foundation` | Base visual y tokens CSS, layout con navegación lateral (escritorio) y menú accesible (móvil), nota de sesión en `/login`, renovación de Inicio (`/`) y Mis permisos (`/permisos`) | Bloque 14 integrado en `main` | Implementado, pendiente de revisión visual |
| **UX-02** | `feature/frontend-ux-auth-profile` | Simplificación visual y de textos en acceso público (`/login`, `/registro`, `/activar`, `/recuperar-contrasena`, `/restablecer-contrasena`) y `/perfil` (incluyendo preferencia de correo) | UX-01 revisado e integrado | Pendiente |
| **UX-03** | `feature/frontend-ux-workspace` | Renovación visual y de textos en `/reservas`, `/reservas/nueva`, evaluación climática, `/documentos`, `/notificaciones` y `/reportes` | UX-01 revisado e integrado | Pendiente |
| **UX-04** | `feature/frontend-ux-admin` | Renovación visual y de textos en `/admin/permisos`, `/admin/reservas`, `/admin/usuarios`, `/admin/correos` y `/admin/auditoria`, revisión transversal y cierre de fase UX | UX-02 y UX-03 integrados | Pendiente |

## UX-01. Base visual, navegación, Inicio y Mis permisos

**Estado:** Implementado, pendiente de revisión visual.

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

## Próximo paso concreto

1. Revisar las correcciones de foco/accesibilidad del menú móvil y las capturas en [docs/evidencia/ux-01/](evidencia/ux-01/README.md) para validar el cierre de **UX-01** en `feature/frontend-ux-foundation`.
2. Tras la aprobación final de **UX-01**, publicar PR e integrar `feature/frontend-ux-foundation` en `main` antes de iniciar **UX-02** (`feature/frontend-ux-auth-profile`).
