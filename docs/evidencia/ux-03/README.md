# Evidencia visual — UX-03

Capturas antes y después tomadas en Google Chrome contra la API local de ReservaX (`127.0.0.1:5137` vía proxy de Vite) en escritorio (`1280×800`) y móvil (`375×812`). Ninguna captura incluye contraseñas, tokens de sesión ni credenciales del proveedor climático.

## Mis reservas (`/reservas`)

- Escritorio (antes): [ux03-before-reservas-desktop.png](ux03-before-reservas-desktop.png)
- Escritorio (después): [ux03-after-reservas-desktop.png](ux03-after-reservas-desktop.png)
- Móvil (antes): [ux03-before-reservas-mobile.png](ux03-before-reservas-mobile.png)
- Móvil (después): [ux03-after-reservas-mobile.png](ux03-after-reservas-mobile.png)

## Nueva reserva (`/reservas/nueva`)

- Escritorio (antes): [ux03-before-nueva-reserva-desktop.png](ux03-before-nueva-reserva-desktop.png)
- Escritorio (después): [ux03-after-nueva-reserva-desktop.png](ux03-after-nueva-reserva-desktop.png)

## Evaluación climática bajo demanda (`WeatherEvaluationPanel`)

- Escritorio (después, pronóstico real `200 OK` en `/reservas`): [ux03-after-clima-desktop.png](ux03-after-clima-desktop.png)

## Documentos (`/documentos`)

- Escritorio (antes): [ux03-before-documentos-desktop.png](ux03-before-documentos-desktop.png)
- Escritorio (después): [ux03-after-documentos-desktop.png](ux03-after-documentos-desktop.png)
- Móvil (después): [ux03-after-documentos-mobile.png](ux03-after-documentos-mobile.png)

## Notificaciones (`/notificaciones`)

- Escritorio (antes): [ux03-before-notificaciones-desktop.png](ux03-before-notificaciones-desktop.png)
- Escritorio (después): [ux03-after-notificaciones-desktop.png](ux03-after-notificaciones-desktop.png)

## Reportes (`/reportes`)

- Escritorio (antes): [ux03-before-reportes-desktop.png](ux03-before-reportes-desktop.png)
- Escritorio (después): [ux03-after-reportes-desktop.png](ux03-after-reportes-desktop.png)
- Móvil (después): [ux03-after-reportes-mobile.png](ux03-after-reportes-mobile.png)

## Resumen de verificación

- **Evidencia real contra la API local (`127.0.0.1:5137` vía proxy Vite):**
  - `/reservas/nueva`: foco automático en el primer campo inválido (`#reserva-espacio-input`), bloqueo síncrono de doble envío (1 sola petición `POST /api/reservas` -> `201`), y conflicto real de horario (`409`) conservando los datos del formulario.
  - `/reservas`: `0` llamadas climáticas automáticas al cargar el listado; consulta climática bajo demanda (`1` petición `GET /api/reservas/{id}/evaluacion-climatica` -> `200 OK` real con ubicación `ITLA, La Caleta, Santo Domingo Este`, probabilidad máxima `20%`, umbral `60%` y detalle por hora); confirmación de cancelación con foco en «Volver sin cancelar», retorno de foco al botón de fila al cancelar y transición real a estado `Cancelada` (`PUT /api/reservas/{id}/cancelar` -> `200`).
  - `/documentos`: foco en el selector de archivo al enviar vacío; subida con bloqueo síncrono de doble envío (1 sola petición `POST /api/documentos` -> `201`), descarga binaria real (`GET /api/documentos/{id}/contenido` -> `200`), confirmación de eliminación mostrando nombre y tamaño del archivo con foco en «Volver sin eliminar», retorno de foco al botón de la fila al cancelar y eliminación real (`DELETE /api/documentos/{id}` -> `204`).
  - `/notificaciones`: `0` peticiones de marcado automático al abrir la bandeja; filtros `Todas`, `No leídas` y `Leídas`; marcado explícito real (`PUT /api/notificaciones/{id}/leida` -> `200`) conservando el filtro `No leídas` y fechas en hora de Santo Domingo.
  - `/reportes`: alcance global para `Administrador`, consulta real de ambos reportes (`Solicitudes de permisos por estado` y `Reservas por espacio`), aviso visible de diferencia entre rango editado y rango aplicado, totales y unidades (`h`) sin recalcular agregados.
  - Revisión transversal: `0` errores de consola, `0` excepciones no controladas, ausencia de rutas `/api/`, códigos `RF`/`RD`, `DTO` o `TimeSpan` en las cinco pantallas, nombres accesibles por fila y sin desbordamiento horizontal en escritorio (`1280×800`), móvil (`375×812`) ni zoom al 200 % (`640×400`).
- **Evidencia simulada (intercepción controlada CDP Fetch y pruebas unitarias):**
  - Fallos `503` en `GET /api/reservas/mias` y `GET /api/documentos` comprobando que se muestra la alerta de error sin presentar el estado vacío como ausencia confirmada de registros.
  - Respuesta `403` en `POST /api/reservas` comprobando la conservación del formulario y el enlace comprensible «Ir a Mis permisos» sin afirmar que el historial demuestre acceso vigente.
  - Suite de 104 pruebas unitarias (`npm test`) cubriendo precisión de horarios `TimeSpan`, calendarios sin desplazamiento UTC, descarga segura con revocación de URL temporal, respuestas tardías, concurrencia y sanitización de errores `5xx`.
- **No verificado en vivo en esta ejecución:**
  - Sesión real con rol `Estandar` sin permiso `CrearReserva` (cubierta mediante simulación controlada `403` en navegador y pruebas unitarias de `reservasService.test.ts` y `reportesService.test.ts` para el alcance personal).
