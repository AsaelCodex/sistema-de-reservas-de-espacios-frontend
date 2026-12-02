# ReservaX — Frontend

* **Estudiante:** Asael Abreu
* **Stack:** React 19 · TypeScript (~6.0) · Vite 8 · ESLint 10 · Node Test (`node --test`)
* **Materia:** Programación III · ITLA · 2026-C-3
* **Backend:** [Sistema de Reservas de Espacios](https://github.com/AsaelCodex/sistema-de-reservas-de-espacios.git "Ir al repositorio del backend")

Aplicación frontend independiente (SPA headless) del sistema académico de reservas de espacios y equipos **ReservaX**. Consume exclusivamente la API HTTP de ASP.NET Core (.NET 10) alojada en el repositorio separado `sistema-de-reservas-de-espacios`.

---

## Requisitos previos

* **Node.js 24** (entorno comprobado: `Node.js 24.21.0`; recomendado para ejecutar el desarrollo, compilación y `node --test` sobre archivos TypeScript) y **npm**.
* **Docker Desktop / Docker Compose** (para levantar la API .NET y SQL Server desde el repositorio de backend en entorno local).

---

## Instalación

```bash
npm install
```

---

## Configuración

Copia el archivo de ejemplo y ajusta únicamente variables públicas (no almacenes secretos, credenciales ni claves de proveedores en el frontend, RD-10):

```bash
cp .env.example .env.local
```

Variables soportadas:

| Variable | Uso | Valor habitual en desarrollo |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Origen absoluto de la API para despliegues con CORS (`https://...`), sin barra final ni `/api`. Debe quedar **vacío** cuando se usa el proxy local de Vite o un reverse proxy en producción. | *(vacío)* |
| `VITE_DEV_API_PROXY_TARGET` | Destino del proxy de Vite para las rutas `/api/*` durante `npm run dev`. | `http://localhost:5137` (API en Docker) o `http://localhost:5000` |

Notas de conexión comprobadas:

* Vite solo redirige `/api/*` cuando `VITE_API_BASE_URL` está vacío; **no intercepta `/activar`** para preservar la pantalla pública `/activar?token=...`.
* En producción detrás de un reverse proxy, enruta `/api/*` hacia ASP.NET Core antes del fallback SPA hacia `/index.html`.
* La sesión vive exclusivamente en memoria (`AuthProvider` / `sessionStore`): recargar la pestaña (`F5`) o abrir otra pestaña requiere volver a iniciar sesión.

---

## Comandos disponibles

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Inicia el servidor de desarrollo de Vite (`http://localhost:5173`). |
| `npm test` | Ejecuta las pruebas automatizadas con `node --test` (105 pruebas en 7 suites). |
| `npm run lint` | Ejecuta ESLint sobre todo el repositorio. |
| `npm run build` | Verifica tipos con `tsc -b` y genera el bundle de producción con `vite build`. |
| `npm run preview` | Sirve localmente el bundle compilado en `dist/`. |

---

## Ejecución conjunta con el backend

Comprobado contra el backend en el repositorio hermano `sistema-de-reservas-de-espacios` (cierre final en `main` `0a27b97`; primera fase histórica en `5118e18`):

1. **Levantar SQL Server y la API en Docker** desde el repositorio del backend (configurando `.env` a partir de su `.env.example` y definiendo `APP_PUBLIC_BASE_URL=http://localhost:5173` para que los correos de activación apunten a la pantalla de React):

   ```bash
   # En el repositorio del backend (sistema-de-reservas-de-espacios)
   docker compose up --build -d
   ```

   La API queda expuesta en `http://127.0.0.1:5137` (`127.0.0.1:5137->8080/tcp`). Sin configuración SMTP, los correos encolados se escriben como archivos `.eml` dentro del volumen `/app/correo-salida` del contenedor `sistema-reservas-api-1`. Opcionalmente, el backend incluye `docker-compose.smtp.yml` con Mailpit en `http://localhost:8025` para capturar envíos SMTP locales.

2. **Levantar el frontend** apuntando el proxy `/api` al puerto `5137`:

   ```bash
   # Con VITE_API_BASE_URL vacío y VITE_DEV_API_PROXY_TARGET=http://127.0.0.1:5137 en .env.local
   npm run dev
   ```

3. **Abrir la aplicación** en `http://localhost:5173`.

### Pruebas de navegador existentes

El repositorio incluye dos scripts reproducibles contra Vite (`127.0.0.1:5173`), Chrome con depuración remota (`127.0.0.1:9241`) y el contenedor `sistema-reservas-api-1`:

* `node tests/admin-usuarios.browser.mjs`
* `node tests/reportes.browser.mjs`

---

## Documentación técnica del repositorio

* [AGENTS.md](AGENTS.md) — Guía operativa, arquitectura y reglas de trabajo del frontend.
* [docs/contrato-api-frontend.md](docs/contrato-api-frontend.md) — Contrato HTTP consolidado con la API vigente.
* [docs/ReservaX_Plan_Frontend.md](docs/ReservaX_Plan_Frontend.md) — Plan por bloques y registro histórico de entregas.
* [docs/cierre-funcional-frontend.md](docs/cierre-funcional-frontend.md) — Informe histórico de cierre funcional de la primera fase (13 bloques originales).
* [docs/ReservaX_Plan_UX.md](docs/ReservaX_Plan_UX.md) — Plan y evidencia de la fase de experiencia de usuario (UX-01 a UX-04).
* [docs/cierre-final-frontend.md](docs/cierre-final-frontend.md) — Informe de cierre final previo a `v1.0.0`, matriz de requisitos, hallazgos `CF-FE-XX` y veredicto.
