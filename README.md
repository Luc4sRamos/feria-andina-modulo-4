# Feria Andina

Aplicación web full stack para la gestión de productos y pedidos de cooperativas, organizada en dos paquetes independientes:

- **`api`**: API REST con Node.js, Express 5 y TypeScript. Expone catálogo de productos y gestión de pedidos con autenticación JWT y roles `comprador` / `cooperativa`.
- **`web`**: interfaz con React 19, TypeScript, Vite y Redux Toolkit. Incluye el catálogo de productos y el cálculo del carrito.

> **Persistencia actual:** la API trabaja sobre archivos JSON en `api/data/` (`cooperativas.json`, `usuarios.json`, `productos.json`, `pedidos.json`, `pedido_items.json`) con transacciones simuladas y persistencia en disco. El modelo relacional objetivo para PostgreSQL está documentado en [`docs/api-pedidos.md`](docs/api-pedidos.md).

## Stack tecnológico

| Paquete | Runtime / Framework | Dependencias principales | Tests |
|---|---|---|---|
| `api` | Node.js + Express 5 + TypeScript 5.8 | `jsonwebtoken`, `tsx` | Vitest + Supertest |
| `web` | React 19 + Vite 6 + TypeScript 5.8 | `@reduxjs/toolkit`, `react-redux` | Vitest + Testing Library + jsdom |

## Estructura de carpetas

```text
.
├── api/
│   ├── data/                  # Tablas JSON usadas como persistencia actual
│   ├── src/
│   │   ├── config/            # Acceso a datos y transacciones (baseDatos.ts)
│   │   ├── controladores/     # Adaptación HTTP -> servicios
│   │   ├── middlewares/       # Autenticación, roles, validación y errores
│   │   ├── repositorios/      # Lectura/escritura sobre las tablas de datos
│   │   ├── rutas/             # Routers de Express (/api/productos, /api/pedidos)
│   │   ├── servicios/         # Reglas de negocio
│   │   ├── tipos/             # Tipos e interfaces del dominio
│   │   ├── validaciones/      # Validadores de body, params y query
│   │   ├── app.ts             # Instancia de Express (exportada para tests)
│   │   └── server.ts          # Arranque del servidor y lectura de PORT
│   ├── test/
│   │   ├── integracion/       # Pruebas HTTP con Supertest
│   │   └── unitarias/         # Pruebas de servicios y validaciones
│   ├── eslint.config.mjs
│   ├── package.json
│   ├── tsconfig.json
│   └── tsconfig.build.json
├── web/
│   ├── src/
│   │   ├── carrito/           # Cálculo de totales del carrito
│   │   ├── catalogo/          # Componentes, slice de Redux y estilos del catálogo
│   │   ├── hooks/             # Hooks tipados de Redux
│   │   ├── store/             # Configuración del store
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── test/
│   │   ├── carrito/
│   │   ├── catalogo/
│   │   └── setup.ts
│   ├── index.html
│   ├── package.json
│   ├── vite.config.ts
│   ├── vitest.config.ts
│   └── tsconfig.json
├── docs/                      # Contrato REST, bitácoras y comparativas
├── .github/
├── AGENTS.md
└── README.md
```

## Requisitos

- Node.js y npm.
- No hay un `package.json` raíz ni un campo `engines`: las dependencias declaradas corresponden a Vite 6, Vitest 3 y Express 5, por lo que se recomienda **Node.js 20 o superior** (probado con tipos de Node 22).

## Instalación

Las dependencias se instalan por separado en cada paquete:

```bash
cd api
npm install

cd ../web
npm install
```

## Variables de entorno

No existe un archivo `.env.example` en el repositorio y las dependencias no incluyen `dotenv`, por lo que las variables deben definirse en el entorno del proceso (shell, IDE o sistema operativo) antes de iniciar la API.

| Variable | Paquete | Obligatoria | Valor por defecto | Descripción |
|---|---|---|---|---|
| `PORT` | `api` | No | `3000` | Puerto HTTP en el que escucha el servidor. |
| `JWT_SECRET` | `api` | Sí para endpoints protegidos | — | Secreto usado para verificar tokens JWT Bearer. Si no está definida, se usa `AUTH_SECRET`. Sin secreto, los endpoints protegidos responden `401`. |
| `AUTH_SECRET` | `api` | No | — | Alternativa de `JWT_SECRET` como secreto JWT. |
| `DATA_DIR` | `api` | No | `api/data` | Directorio desde donde se leen y escriben las tablas JSON. Pensado para aislar datos en pruebas. |

Ejemplo de ejecución con variables en PowerShell:

```powershell
cd api
$env:PORT = "3000"
$env:JWT_SECRET = "un-secreto-local"
npm run dev
```

El frontend no requiere variables de entorno: Vite hace proxy de `/api` hacia `http://localhost:3000` (configurado en `web/vite.config.ts`).

## Ejecución local

En dos terminales distintas:

```bash
# Terminal 1 - API
cd api
npm run dev
```

```bash
# Terminal 2 - Frontend
cd web
npm run dev
```

Luego abrí la URL que imprima Vite (por defecto `http://localhost:5173`). Las peticiones a `/api` desde el front se redirigen automáticamente a la API en el puerto `3000`.

## Scripts disponibles

### `api`

| Script | Comando | Descripción |
|---|---|---|
| `npm run dev` | `tsx watch src/server.ts` | Ejecuta la API en modo desarrollo con recarga automática. |
| `npm start` | `tsx src/server.ts` | Inicia la API sin watch. |
| `npm run build` | `tsc -p tsconfig.build.json` | Compila TypeScript a `dist/`. |
| `npm test` | `vitest run` | Ejecuta la suite de tests una vez. |
| `npm run typecheck` | `tsc --noEmit` | Verifica tipos sin emitir archivos. |
| `npm run lint` | `eslint src test` | Analiza el código con ESLint. |

### `web`

| Script | Comando | Descripción |
|---|---|---|
| `npm run dev` | `vite` | Inicia el servidor de desarrollo con proxy hacia la API. |
| `npm run build` | `vite build` | Genera el build de producción en `dist/`. |
| `npm run preview` | `vite preview` | Sirve localmente el build generado. |
| `npm test` | `vitest run` | Ejecuta la suite de tests una vez. |
| `npm run typecheck` | `tsc --noEmit` | Verifica tipos sin emitir archivos. |
| `npm run lint` | `tsc --noEmit` | Alias de `typecheck` (el paquete no tiene ESLint configurado). |

## API REST

Base URL local: `http://localhost:3000/api`. Todos los errores se responden con formato `{ "error": string }`, incluidas las rutas inexistentes (`404`).

| Método | Ruta | Autenticación | Descripción |
|---|---|---|---|
| `GET` | `/api/productos` | Pública | Lista productos con filtros y paginación por query. |
| `POST` | `/api/pedidos` | JWT · rol `comprador` | Crea un pedido, valida stock y los descuenta de forma atómica. |
| `GET` | `/api/pedidos` | JWT | Lista pedidos del usuario autenticado; filtro opcional `?estado=recibido\|preparado\|entregado`. |
| `GET` | `/api/pedidos/:id` | JWT | Obtiene el detalle de un pedido si pertenece al comprador o a la cooperativa autenticada. |
| `PATCH` | `/api/pedidos/:id/estado` | JWT · rol `cooperativa` | Cambia el estado del pedido (`recibido` → `preparado` → `entregado`). |

Los endpoints protegidos esperan el encabezado `Authorization: Bearer <token>`. El contrato detallado, códigos de error y modelo de datos están en [`docs/api-pedidos.md`](docs/api-pedidos.md).

## Tests y calidad

```bash
# API: unitarias e integración
cd api
npm test
npm run typecheck
npm run lint

# Web: catálogo y carrito
cd web
npm test
npm run typecheck
```

Los tests de la API que escriben datos usan `DATA_DIR` apuntando a un directorio temporal para no modificar `api/data/`.

## Documentación

- [`docs/api-pedidos.md`](docs/api-pedidos.md): modelo de datos, contrato REST de pedidos y estrategia de tests.
- [`docs/bitacora-m2.md`](docs/bitacora-m2.md), [`docs/bitacora-m3.md`](docs/bitacora-m3.md), [`docs/bitacora-m4.md`](docs/bitacora-m4.md): bitácoras de cada módulo.
- [`docs/comparativa-m1.md`](docs/comparativa-m1.md): comparativa del módulo 1.
- [`AGENTS.md`](AGENTS.md): convenciones y reglas para agentes de IA que trabajan en el repositorio.
