## Resumen
<!-- Describe brevemente qué cambia y por qué es necesario. -->

## Tipo de cambio
- [ ] Nueva funcionalidad (`feat`)
- [ ] Corrección de error (`fix`)
- [ ] Estilo / UI / Diseño (`Cambios visuales` / `UI`)
- [ ] Refactorización (`refactor`)
- [ ] Pruebas (`test`)
- [ ] Documentación / Chore (`docs` / `chore`)

## Evidencia visual (UI / UX)
<!-- Obligatorio si hay cambios visuales. Agrega capturas o videos (antes/después). -->

| Antes | Después |
| :---: | :---: |
| *Imagen o enlace* | *Imagen o enlace* |

## Cómo probarlo
<!-- Indica pasos concretos para este cambio. -->

**Entorno necesario**
- Backend: <!-- requerido / no requerido; URL si aplica -->
- Usuario de prueba: <!-- rol, estado y permisos necesarios; sin credenciales -->
- Datos previos: <!-- datos necesarios o “ninguno” -->

**Pasos**
1. Instala las dependencias con `npm ci`.
2. Inicia el frontend con `npm run dev`.
3. Navega a <!-- ruta -->.
4. <!-- Acción que debe realizar el revisor -->.

**Resultados esperados**
- <!-- Resultado observable del recorrido principal -->
- <!-- Resultado ante un error o acceso no permitido relevante -->

**Verificaciones ejecutadas**
- [ ] `npm test`
- [ ] `npm run lint`
- [ ] `npm run build`
- [ ] Recorrido en navegador contra la API real, si corresponde.

**Pendientes o limitaciones**
<!-- Indica lo no verificado y el motivo, o “ninguno”. -->

## Checklist de calidad frontend
- [ ] Comportamiento revisado en escritorio y móvil, si hay cambios visuales.
- [ ] Estados de carga, vacío, error y éxito revisados, según corresponda.
- [ ] Pruebas relevantes añadidas o actualizadas cuando el cambio lo requiere.
