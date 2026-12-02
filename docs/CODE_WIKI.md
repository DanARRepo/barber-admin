# Code Wiki — Cabelleros (barber-admin)

> Documentación técnica integral del repositorio. Cubre arquitectura, módulos, modelo de
> datos, API, lógica de negocio, dependencias, ejecución y estado del plan.
> Generada a partir del análisis directo del código fuente en `src/`.

## Índice

1. [Visión general](#1-visión-general)
2. [Arquitectura](#2-arquitectura)
3. [Estructura de directorios](#3-estructura-de-directorios)
4. [Modelo de datos](#4-modelo-de-datos)
5. [Capa de base de datos (`src/db`)](#5-capa-de-base-de-datos-srcdb)
6. [Capa API (`src/app/api`)](#6-capa-api-srcappapi)
7. [Frontend (`src/app`)](#7-frontend-srcapp)
8. [Lógica de negocio clave](#8-lógica-de-negocio-clave)
9. [Dependencias](#9-dependencias)
10. [Configuración del proyecto](#10-configuración-del-proyecto)
11. [Cómo ejecutar el proyecto](#11-cómo-ejecutar-el-proyecto)
12. [Estado del plan y roadmap (8 tareas)](#12-estado-del-plan-y-roadmap-8-tareas)
13. [Mejoras propuestas al plan](#13-mejoras-propuestas-al-plan)
14. [Observaciones técnicas y deuda técnica](#14-observaciones-técnicas-y-deuda-técnica)
15. [Glosario](#15-glosario)

---

## 1. Visión general

**Cabelleros** es una aplicación web ligera y modular de gestión para la barbería "Cabelleros",
diseñada con **arquitectura multi-tenant** desde su base, es decir, preparada para alojar varias
barberías (shops) dentro de una misma instancia.

**Objetivo funcional**

- Registro rápido de cortes por parte de los barberos (acceso por PIN en tablet/móvil).
- Control de comisiones y sueldos (esquema por porcentaje o fijo).
- Cuadre de caja diferenciando **Efectivo** vs. **Transferencia**.
- Reportes exportables a **CSV** para el administrador.

**Stack**

| Capa | Tecnología |
|------|-----------|
| Framework | Next.js 15 (App Router) |
| Lenguaje | TypeScript |
| UI | React 19 + Tailwind CSS |
| Persistencia | SQLite (`better-sqlite3`) vía Drizzle ORM |
| Herramientas DB | `drizzle-kit` (config), `tsx` (scripts) |

**Estado actual (resumen)**

- Backend/API y capa de datos: implementados para *shops, users (admin/barber), services, cuts_log*.
- Autenticación: endpoint de login funcional pero **sin gestión de sesión**.
- UI: solo pantalla de **login** y una home de marcador. Los paneles de Administrador y Barbero
  están **pendientes** (ver [sección 12](#12-estado-del-plan-y-roadmap-8-tareas)).

---

## 2. Arquitectura

Cabelleros sigue el patrón de **Next.js App Router**, donde el frontend (páginas React) y el
backend (Route Handlers) conviven en el mismo proyecto y acceden a una base SQLite compartida a
través de Drizzle ORM.

### 2.1 Diagrama de alto nivel

```
┌─────────────────────────────────────────────────────────────────┐
│                        Navegador (Cliente)                        │
│   /  (home)        /login?type=admin|barber&shop=<slug>           │
└───────────────────────────────┬───────────────────────────────────┘
                                │ fetch() JSON / navegación
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Next.js (App Router, servidor)                 │
│                                                                   │
│   Páginas (React/TSX)            Route Handlers (API)             │
│   ├─ app/page.tsx                ├─ POST /api/auth/login          │
│   ├─ app/login/page.tsx          ├─ GET|POST|PUT /api/barbers     │
│   └─ app/layout.tsx              ├─ GET|POST      /api/services   │
│                                  ├─ GET|POST      /api/cuts      │
│                                  └─ GET           /api/export    │
└───────────────────────────────┬───────────────────────────────────┘
                                │  db.query / db.insert / db.update
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│              Drizzle ORM  ──►  better-sqlite3  ──►  sqlite.db     │
│   Tablas: shops · users · services · cuts_log                     │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 Modelo multi-tenant

El aislamiento por barbería se apoya en las siguientes decisiones del código:

- Cada entidad de negocio (`users`, `services`, `cuts_log`) tiene una columna `shop_id` que
  referencia `shops.id`.
- Todas las consultas de la API filtran por `shopId`. En ausencia del parámetro, se usa el valor
  por defecto **`shop-cabelleros-1`** (hardcodeado en cada handler).
- El login resuelve primero el shop por `slug` (`shops.slug`) y luego busca el usuario dentro de
  ese shop.

> ⚠️ La multi-tenencia actual es *soft*: el `shopId` viaja como parámetro de query/body y no se
> deriva de una sesión autenticada. Ver [sección 14](#14-observaciones-técnicas-y-deuda-técnica).

### 2.3 Ciclo de una petición (ejemplo: registrar un corte)

1. El cliente hace `POST /api/cuts` con `{ shopId, barberId, serviceId, paymentMethod }`.
2. El handler valida `barberId` y `serviceId`.
3. Recupera el `service` (precio) y el `barber` (esquema salarial) desde Drizzle.
4. Calcula `barberEarnings` y `adminEarnings` según `salaryType`.
5. Inserta la fila en `cuts_log` con `id = cut-<uuid>` y `createdAt = new Date()`.
6. Devuelve `{ success, id, priceCharged, barberEarnings, adminEarnings }`.

---

## 3. Estructura de directorios

```
barber-admin/
├── drizzle.config.ts          # Config de drizzle-kit (schema, dialecto, salida)
├── next-env.d.ts              # Tipos generados por Next.js
├── package.json               # Dependencias y scripts (dev/build/start/db:*)
├── postcss.config.js          # tailwindcss + autoprefixer
├── tailwind.config.ts         # Rutas de contenido y tema
├── tsconfig.json              # TS + alias @/* -> ./src/*
├── CLAUDE.md                  # Contexto de sesión del proyecto (notas internas)
├── .gitignore                 # node_modules y sqlite.db excluidos
└── src/
    ├── app/                   # App Router
    │   ├── layout.tsx         # Layout raíz (metadata, <html lang="es">)
    │   ├── page.tsx           # Home (marcador de posición)
    │   ├── globals.css        # Tailwind base + variables de tema
    │   ├── login/
    │   │   └── page.tsx       # Pantalla de login (admin | barbero)
    │   └── api/               # Route Handlers (backend)
    │       ├── auth/login/route.ts
    │       ├── barbers/route.ts
    │       ├── services/route.ts
    │       ├── cuts/route.ts
    │       └── export/route.ts
    └── db/                    # Capa de datos
        ├── index.ts           # Conexión Drizzle + better-sqlite3
        ├── schema.ts          # Definición de tablas (fuente de verdad)
        ├── init.ts            # Creación de tablas (SQL crudo)
        └── seed.ts            # Datos iniciales (shop, admin, barberos, servicios)
```

---

## 4. Modelo de datos

Definido en [src/db/schema.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/db/schema.ts).

### 4.1 Diagrama entidad-relación

```
        ┌──────────┐
        │  shops   │  id (PK), name, slug (UNIQUE), created_at
        └────┬─────┘
             │ 1
             │
     ┌───────┴────────┬───────────────────┐
     │ N              │ N                 │ N
┌────▼─────┐    ┌─────▼─────┐      ┌──────▼──────┐
│  users   │    │ services  │      │  cuts_log   │
│ id (PK)  │    │ id (PK)   │      │  id (PK)    │
│ shop_id  │    │ shop_id   │      │  shop_id    │
│ role     │    │ name      │      │  barber_id ─┼──► users.id
│ pin_code │    │ price     │      │  service_id ┼──► services.id
│ salary_* │    └───────────┘      │  price_charged
└────┬─────┘                       │  barber_earnings
     │ 1                           │  admin_earnings
     │                             │  payment_method
     └───────────────── N ─────────┤  created_at
        (barber_id)                └─────────────┘
```

### 4.2 Tablas y campos

#### `shops` — Barberías (tenants)

| Campo | Tipo | Restricciones | Descripción |
|-------|------|---------------|-------------|
| `id` | text | PK | Identificador del shop (p. ej. `shop-cabelleros-1`) |
| `name` | text | NOT NULL | Nombre comercial |
| `slug` | text | UNIQUE, NOT NULL | Identificador legible usado en el login |
| `createdAt` | integer (timestamp) | default `new Date()` | Fecha de creación |

#### `users` — Usuarios (admin y barberos)

| Campo | Tipo | Restricciones | Descripción |
|-------|------|---------------|-------------|
| `id` | text | PK | Identificador (`user-admin-1`, `user-barber-<uuid>`) |
| `shopId` | text | FK → `shops.id` | Shop al que pertenece |
| `name` | text | NOT NULL | Nombre del usuario |
| `email` | text | UNIQUE, NOT NULL | Correo (requerido incluso para barberos) |
| `pinCode` | text | — | PIN de acceso del barbero |
| `role` | text | NOT NULL | `'admin'` \| `'barber'` |
| `salaryType` | text | — | `'percentage'` \| `'fixed'` |
| `salaryValue` | real | — | Valor de la comisión (% o monto fijo) |

#### `services` — Catálogo de servicios

| Campo | Tipo | Restricciones | Descripción |
|-------|------|---------------|-------------|
| `id` | text | PK | Identificador (`srv-1`, `srv-<uuid>`) |
| `shopId` | text | FK → `shops.id` | Shop propietario |
| `name` | text | NOT NULL | Nombre del servicio |
| `description` | text | — | Descripción |
| `durationMins` | integer | — | Duración estimada en minutos |
| `price` | real | NOT NULL | Precio de venta |

#### `cuts_log` — Registro de cortes (núcleo transaccional)

| Campo | Tipo | Restricciones | Descripción |
|-------|------|---------------|-------------|
| `id` | text | PK | `cut-<uuid>` |
| `shopId` | text | FK → `shops.id` | Shop del corte |
| `barberId` | text | FK → `users.id` | Barbero que realizó el corte |
| `serviceId` | text | FK → `services.id` | Servicio prestado |
| `paymentMethod` | text | — | `'cash'` \| `'transfer'` |
| `priceCharged` | real | NOT NULL | Precio cobrado (snapshot) |
| `barberEarnings` | real | NOT NULL | Ganancia del barbero |
| `adminEarnings` | real | NOT NULL | Ganancia del shop |
| `createdAt` | integer (timestamp) | default `new Date()` | Fecha del corte |

> `priceCharged`, `barberEarnings` y `adminEarnings` se **persisten como snapshot**, de modo que
> cambios posteriores en precios o esquemas salariales no alteran el histórico.

---

## 5. Capa de base de datos (`src/db`)

### 5.1 [index.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/db/index.ts) — Conexión

Instancia única de `better-sqlite3` sobre el archivo `sqlite.db` en la raíz y la envuelve con
Drizzle, exponiendo `db` (con el `schema` para habilitar `db.query.*`):

```ts
const sqlite = new Database('sqlite.db');
export const db = drizzle(sqlite, { schema });
```

**Responsabilidad:** punto único de acceso a la base para toda la API.

### 5.2 [schema.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/db/schema.ts) — Definición de tablas

Es la **fuente de verdad** del esquema (la que consume `drizzle-kit`). Exporta las tablas
`shops`, `users`, `services`, `cutsLog`.

### 5.3 [init.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/db/init.ts) — Creación de tablas

Función `init()` que ejecuta `CREATE TABLE IF NOT EXISTS` mediante SQL crudo (`db.run(sql\`...\`)`)
para las cuatro tablas. Ejecutada vía script `npm run db:init`.

> ⚠️ El DDL está **duplicado** respecto a `schema.ts`. Si se cambia un campo en uno, debe
> replicarse manualmente en el otro. Ver [mejoras](#14-observaciones-técnicas-y-deuda-técnica).

### 5.4 [seed.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/db/seed.ts) — Datos iniciales

Función `seed()` que inserta (con `onConflictDoNothing()` para idempotencia):

- **Shop:** `shop-cabelleros-1` / slug `cabelleros`.
- **Admin:** `Administrador Principal` (`admin@cabelleros.com`, role `admin`).
- **Barberos:**
  - Carlos El Barbero — PIN `1234`, `percentage 50`.
  - Mateo El Fino — PIN `5678`, `percentage 60`.
- **Servicios:** 4 servicios (Corte Clásico, Corte + Barba, Servicio Sencillo, Barba Completa) con
  precios en la moneda local (p. ej. 25.000, 40.000, 15.000, 20.000).

Ejecutado vía `npm run db:seed`.

---

## 6. Capa API (`src/app/api`)

Todos los handlers son **Route Handlers** de Next.js (App Router), con firma
`export async function <METHOD>(request: Request)` y retorno `NextResponse.json(...)`.

### 6.1 Convenciones comunes

- **Tenant:** `shopId` se lee de query (`searchParams`) o body, con *fallback*
  `'shop-cabelleros-1'`.
- **IDs:** generados con `crypto.randomUUID()` y prefijo por tipo (`user-barber-`, `srv-`, `cut-`).
- **Errores:** mensajes en español; códigos `400` (validación), `401` (credenciales),
  `404` (no encontrado), `500` (servidor). Cada handler envuelve la lógica en `try/catch` con
  `console.error`.

### 6.2 `POST /api/auth/login`
Archivo: [auth/login/route.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/api/auth/login/route.ts)

- **Body:** `{ type: 'admin'|'barber', email?, pinCode?, shopSlug='cabelleros' }`
- **Lógica:**
  1. Busca el shop por `slug`.
  2. `admin`: busca usuario con `shopId + email + role='admin'`.
  3. `barber`: busca usuario con `shopId + pinCode + role='barber'`.
- **Respuestas:** `{ success: true, user, shop }` o `404`/`401`/`400`/`500`.

> Nota: el login **no implementa contraseña para el admin** (solo email) ni **sesión/token**.
> El cliente hace `router.push('/')` pero no persiste el usuario.

### 6.3 `/api/barbers` — Gestión de barberos
Archivo: [barbers/route.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/api/barbers/route.ts)

| Método | Params | Body | Descripción |
|--------|--------|------|-------------|
| `GET` | `?shopId` | — | Lista los usuarios con `role='barber'` del shop |
| `POST` | — | `{ shopId?, name, email?, pinCode, salaryType?, salaryValue? }` | Crea barbero. Exige `name` y `pinCode`. Defaults: `salaryType='percentage'`, `salaryValue=50`, email autogenerado |
| `PUT` | — | `{ id, name?, pinCode?, salaryType?, salaryValue? }` | Actualiza parcialmente. Exige `id` |

**Función clave:** construcción del `update` con **spread condicional** para aplicar solo los
campos enviados:

```ts
.set({
  ...(name && { name }),
  ...(pinCode && { pinCode }),
  ...(salaryType && { salaryType }),
  ...(salaryValue !== undefined && { salaryValue: Number(salaryValue) }),
})
```

> Este es el módulo backend de la **Tarea 5** (acuerdos salariales). Falta la interfaz visual.

### 6.4 `/api/services` — Catálogo de servicios
Archivo: [services/route.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/api/services/route.ts)

| Método | Params | Body | Descripción |
|--------|--------|------|-------------|
| `GET` | `?shopId` | — | Lista los servicios del shop |
| `POST` | — | `{ shopId?, name, description?, durationMins?, price }` | Crea servicio. Exige `name` y `price`. Defaults: `durationMins=30`, `description=''` |

> No existe `PUT`/`DELETE` para servicios (edición/borrado pendiente).

### 6.5 `/api/cuts` — Registro de cortes
Archivo: [cuts/route.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/api/cuts/route.ts)

| Método | Params | Body | Descripción |
|--------|--------|------|-------------|
| `GET` | `?shopId&barberId` | — | Lista cortes con relaciones `barber` y `service`, ordenados por `createdAt DESC`. `barberId` es filtro opcional |
| `POST` | — | `{ shopId?, barberId, serviceId, paymentMethod='cash' }` | Registra un corte y calcula ganancias |

**Lógica de cálculo (POST):**

```
priceCharged = service.price

if barber.salaryType === 'percentage':
    barberEarnings = priceCharged * (salaryValue ?? 50) / 100
    adminEarnings  = priceCharged - barberEarnings
elif barber.salaryType === 'fixed':
    barberEarnings = 0
    adminEarnings  = priceCharged          # el sueldo fijo se paga aparte
else:                                      # fallback
    barberEarnings = adminEarnings = priceCharged * 0.5
```

> El esquema **`fixed`** asigna 0 de ganancia por corte (el sueldo fijo no se descuenta aquí).
> Conviene confirmar/documentar esta regla con el negocio.

### 6.6 `GET /api/export` — Exportación CSV
Archivo: [export/route.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/api/export/route.ts)

- **Params:** `?shopId`
- **Lógica:** recupera todos los cortes con `barber` y `service`, y genera un CSV en memoria.
- **Cabeceras:** `Content-Type: text/csv; charset=utf-8`,
  `Content-Disposition: attachment; filename="reporte_cortes_cabelleros.csv"`.

**Columnas del CSV:**
`ID, Fecha, Barbero, Servicio, MetodoPago, Total, GananciaBarbero, GananciaAdmin`

---

## 7. Frontend (`src/app`)

### 7.1 [layout.tsx](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/layout.tsx) — Layout raíz

- Define `metadata` (título y descripción).
- `<html lang="es">`, `body` con `antialiased min-h-screen bg-slate-50 text-slate-900`.
- Importa `globals.css`.

### 7.2 [page.tsx](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/page.tsx) — Home

Marcador de posición: muestra el título "Cabelleros" y el texto "Sistema de Gestión de Barbería
en desarrollo...". **Aquí debería vivir el dashboard del admin / panel del barbero** según el rol.

### 7.3 [login/page.tsx](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/login/page.tsx) — Login

Componente cliente (`'use client'` implícito por hooks) que:

1. Lee `?type` (`admin` | `barber`, default `admin`) y `?shop` (default `cabelleros`) con
   `useSearchParams()`.
2. Renderiza:
   - **Admin:** campo *Correo Electrónico*.
   - **Barbero:** campo *Código PIN* + selector de **Tienda** (hoy con una sola opción).
3. En `handleSubmit`, hace `fetch('/api/auth/login', { method:'POST', ... })` con el payload
   correspondiente al tipo.
4. Si `data.success`, navega a `/` con `router.push('/')`.
5. Ofrece un enlace "Cambiar a Administrador/Barbero" que alterna `?type=`.

> No almacena el usuario/rol resultante (carece de contexto de sesión). El selector de tienda
> está preparado para multi-tenant pero hoy solo lista "Barbería Cabelleros".

---

## 8. Lógica de negocio clave

### 8.1 Cálculo de comisiones/ganancias

Centralizado en `POST /api/cuts`. Puntos a tener presentes:

- El precio se toma del **servicio** (`service.price`), no del payload del cliente.
- `salaryType = 'percentage'`: reparto porcentual barbero/shop.
- `salaryType = 'fixed'`: la barbería retiene el 100% del corte; el sueldo fijo se liquidaría fuera
  de este flujo (posible módulo de nómina futuro).
- Fallback sin `salaryType`: reparto 50/50.

### 8.2 Cuadre de caja (Efectivo vs. Transferencia)

- Cada corte guarda `paymentMethod` (`'cash'` | `'transfer'`).
- Aún **no existe** un endpoint/reporte de cierre de caja que agregue por método y por día; el
  dato ya se captura y se expone en el CSV. Es un candidato natural para un endpoint
  `/api/reports/close` (ver [mejoras](#13-mejoras-propuestas-al-plan)).

### 8.3 Multi-tenancy

- Aislamiento por `shopId` en todas las consultas.
- `shopSlug` (`shops.slug`) se usa en el login.
- El `shopId` viaja como parámetro; **no** se deriva de la sesión.

---

## 9. Dependencias

### 9.1 Dependencias de ejecución (`dependencies`)

| Paquete | Versión | Uso |
|---------|---------|-----|
| `next` | 15.0.3 | Framework (App Router) |
| `react` / `react-dom` | 19.0.0 | UI |
| `drizzle-orm` | ^0.36.4 | ORM sobre SQLite |
| `better-sqlite3` | ^11.5.0 | Driver SQLite sincrónico |
| `lucide-react` | ^0.460.0 | Iconografía (aún sin uso en `src/`) |
| `@types/better-sqlite3` | ^7.6.11 | Tipos del driver |

### 9.2 Dependencias de desarrollo (`devDependencies`)

| Paquete | Uso |
|---------|-----|
| `typescript` | Compilación/tipado |
| `drizzle-kit` | Generación de migraciones/config |
| `tsx` | Ejecutar scripts TS (`db:init`, `db:seed`) |
| `tailwindcss`, `postcss`, `autoprefixer` | Estilos |
| `@types/node`, `@types/react`, `@types/react-dom` | Tipos |

### 9.3 Grafo de dependencias internas

```
app/login/page.tsx ──fetch──► app/api/auth/login/route.ts ──► db (index) ──► schema
app/api/barbers/route.ts ───────────────────────────────────► db ──► schema
app/api/services/route.ts ──────────────────────────────────► db ──► schema
app/api/cuts/route.ts ──────────────────────────────────────► db ──► schema
app/api/export/route.ts ────────────────────────────────────► db ──► schema
db/init.ts ──► db (index)
db/seed.ts ──► db (index), schema
```

Alias de importación: `@/*` → `./src/*` (definido en
[tsconfig.json](file:///Users/daniel/Documents/cabelleros/barber-admin/tsconfig.json)).

---

## 10. Configuración del proyecto

| Archivo | Propósito |
|---------|-----------|
| [package.json](file:///Users/daniel/Documents/cabelleros/barber-admin/package.json) | Dependencias y scripts |
| [tsconfig.json](file:///Users/daniel/Documents/cabelleros/barber-admin/tsconfig.json) | `strict: true`, `moduleResolution: bundler`, alias `@/*` |
| [next-env.d.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/next-env.d.ts) | Tipos de Next (autogenerado) |
| [drizzle.config.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/drizzle.config.ts) | `schema: ./src/db/schema.ts`, `out: ./drizzle`, dialecto `sqlite`, `url: sqlite.db` |
| [tailwind.config.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/tailwind.config.ts) | Contenido `src/pages`, `src/components`, `src/app` |
| [postcss.config.js](file:///Users/daniel/Documents/cabelleros/barber-admin/postcss.config.js) | `tailwindcss` + `autoprefixer` |
| [.gitignore](file:///Users/daniel/Documents/cabelleros/barber-admin/.gitignore) | Excluye `node_modules`, `sqlite.db`, `.next`, `.env*` |

**Scripts (`npm run …`):**

| Script | Comando | Descripción |
|--------|---------|-------------|
| `dev` | `next dev` | Servidor de desarrollo |
| `build` | `next build` | Build de producción |
| `start` | `next start` | Servidor de producción |
| `lint` | `next lint` | Lint |
| `db:init` | `tsx src/db/init.ts` | Crea las tablas |
| `db:seed` | `tsx src/db/seed.ts` | Inserta datos iniciales |
| `setup` | `npm run db:init && npm run db:seed` | Inicializa + siembra |

---

## 11. Cómo ejecutar el proyecto

### Requisitos

- Node.js 18+ (recomendado 20+).
- `better-sqlite3` compila módulos nativos; se necesita toolchain de build (Xcode CLT en macOS).

### Pasos

```bash
# 1. Instalar dependencias
npm install

# 2. Inicializar base de datos y sembrar datos (crea sqlite.db)
npm run setup        # equivale a: npm run db:init && npm run db:seed

# 3. Desarrollo
npm run dev          # http://localhost:3000

# 4. (Opcional) Producción
npm run build && npm run start
```

### Credenciales sembradas

| Rol | Acceso |
|-----|--------|
| Administrador | `admin@cabelleros.com` (login con email) |
| Barbero (Carlos) | PIN `1234` |
| Barbero (Mateo) | PIN `5678` |

Rutas: `/` (home), `/login?type=admin`, `/login?type=barber`.

### Pruebas rápidas de API

```bash
curl -X POST localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"type":"barber","pinCode":"1234","shopSlug":"cabelleros"}'

curl 'localhost:3000/api/services?shopId=shop-cabelleros-1'

curl -X POST localhost:3000/api/cuts \
  -H 'Content-Type: application/json' \
  -d '{"barberId":"user-barber-1","serviceId":"srv-1","paymentMethod":"cash"}'

curl 'localhost:3000/api/export?shopId=shop-cabelleros-1' -o reporte.csv
```

---

## 12. Estado del plan y roadmap (8 tareas)

> El plan de ejecución accionable (fases, criterios de aceptación, dependencias y ruta crítica)
> vive en [PLAN.md](./PLAN.md). Esta sección resume el estado *as-is* del plan.

Resumen del estado del plan (8 tareas). Las tareas **5–8** provienen del plan del proyecto; las
tareas **1–4** se derivan de lo implementado. Complementado con los pendientes declarados en
[CLAUDE.md](file:///Users/daniel/Documents/cabelleros/barber-admin/CLAUDE.md).

| # | Tarea | Estado | Evidencia / Pendiente |
|---|-------|--------|-----------------------|
| 1 | Fundamentos del proyecto (Next.js + Tailwind + Drizzle + SQLite) | ✅ Completado | `package.json`, `tsconfig`, `drizzle.config.ts` |
| 2 | Modelo de datos multi-tenant | ✅ Completado | `src/db/schema.ts` |
| 3 | Inicialización y seed de la base | ✅ Completado | `src/db/init.ts`, `src/db/seed.ts` |
| 4 | API de autenticación (admin por email / barbero por PIN) | ✅ Backend | `api/auth/login/route.ts` (sin sesión) |
| 5 | Gestión de Barberos y Acuerdos Salariales | ⚠️ Parcial | Backend `api/barbers` (GET/POST/PUT) listo; **falta UI** de barberos, PINs y esquemas de comisión |
| 6 | Panel de Barbero (Registro Rápido de Cortes) | ⏳ Pendiente UI | Backend `api/cuts` listo; falta **pantalla táctil 1-tap** (servicio + método de pago + ganancias del día) |
| 7 | Dashboard de Admin y Reportes | ⚠️ Parcial | Backend `api/export` (CSV) listo; **falta** la vista principal con métricas globales, cuadre de caja por método de pago y desglose por barbero |
| 8 | Pruebas y Verificación Local Completa | ⏳ Pendiente | Flujo de prueba **end-to-end** (registro de cortes, cálculo automático de comisiones y descarga del CSV) |

### 12.1 Detalle de las tareas (según el plan)

- **Tarea 1–4 — Núcleo técnico** `[✅ Completado]`
  - Fundamentos (stack), modelo de datos multi-tenant, inicialización/seed de la base y API de
    autenticación (admin por correo, barbero por PIN).
- **Tarea 5 — Gestión de Barberos y Acuerdos Salariales** `[⚠️ Parcial]`
  - Backend: API `/api/barbers` (GET, POST, PUT) lista.
  - Pendiente: interfaz visual para administrar barberos, PINs y esquemas de comisiones
    (porcentaje vs fijo).
- **Tarea 6 — Panel de Barbero (Registro Rápido de Cortes)** `[⏳ Pendiente UI]`
  - Pendiente: pantalla táctil de 1-tap para seleccionar servicio, método de pago
    (Efectivo / Transferencia) y ver ganancias acumuladas del día.
- **Tarea 7 — Dashboard de Admin y Reportes** `[⚠️ Parcial]`
  - Backend: endpoint `/api/export` para descarga en CSV listo.
  - Pendiente: vista principal con métricas globales, cuadre de caja por método de pago y
    desglose por barbero.
- **Tarea 8 — Pruebas y Verificación Local Completa** `[⏳ Pendiente]`
  - Pendiente: flujo de prueba end-to-end (registro de cortes, cálculo automático de comisiones
    y descarga del CSV).

**Pendientes declarados (CLAUDE.md):**
- [ ] Revisar y completar endpoints API faltantes.
- [ ] Configurar tipos y validaciones en los route handlers.
- [ ] Probar flujos de login (admin y barbero).
- [ ] Verificar que la exportación CSV funcione correctamente.

---

## 13. Mejoras propuestas al plan

Las siguientes correcciones/ampliaciones hacen el plan más preciso, verificable y alineado con el
código real. Se marcan por prioridad.

### 13.1 Reformulación del plan (tareas revisadas)

| # | Tarea (revisada) | Entregable verificable |
|---|------------------|------------------------|
| 1 | Fundamentos del proyecto | `npm run dev` levanta la app; `npm run build` pasa |
| 2 | Modelo de datos multi-tenant | `schema.ts` + `init.ts` coherentes; sin duplicar DDL |
| 3 | Base inicial y seed idempotente | `npm run setup` crea `sqlite.db` reproducible |
| 4 | Autenticación + **sesión** | Login admin/barbero **con persistencia de sesión (cookie/JWT)** |
| 5 | Gestión de barberos y salarios | CRUD barberos + UI de PINs y esquemas (percentage/fixed) |
| 6 | Panel de barbero (1-tap) | Registro de corte en ≤2 toques + ganancias acumuladas del día |
| 7 | Dashboard de Admin y Reportes | Vista principal con métricas globales + cuadre de caja por método de pago + desglose por barbero (CSV ya en backend) |
| 8 | Pruebas y Verificación Local Completa | Flujo end-to-end reproducible: registro de cortes → cálculo de comisiones → descarga del CSV |
| 9 | **(Nueva) Roles y protección de rutas** | Middleware que impide acceso del barbero a rutas admin |

### 13.2 Mejoras concretas propuestas

1. **Sesión real (Tarea 4):** hoy el login solo devuelve el usuario. Añadir cookie `httpOnly`
   firmada (o JWT) y derivar `shopId`/`role` de la sesión en cada handler, en lugar de aceptarlos
   como parámetros. Esto convierte la multi-tenencia en *fuerte*.
2. **Contraseña de admin:** el login de admin valida solo por email. Añadir hash de contraseña
   (p. ej. `bcrypt`) y campo dedicado.
3. **Hash de PIN:** almacenar `pinCode` como hash en lugar de texto plano.
4. **Eliminar duplicación de DDL:** usar migraciones de `drizzle-kit`
   (`drizzle-kit generate` / `migrate`) y retirar el DDL manual de `init.ts`, o generar `init.ts`
   desde el schema.
5. **Cuadre de caja (Tarea 7):** nuevo `GET /api/reports/close?shopId&date` que agregue por
   `paymentMethod` y sume `barberEarnings`/`adminEarnings` por barbero, para alimentar las
   métricas globales del dashboard.
6. **Validación de entrada:** introducir `zod` en los handlers (coherente con el pendiente
   "configurar validaciones").
7. **Índices:** añadir índices en `shop_id`, `barber_id`, `service_id`, `created_at` de
   `cuts_log` para consultas por día/barbero.
8. **CRUD completo de servicios:** añadir `PUT`/`DELETE` a `/api/services`.
9. **Zona horaria del CSV:** `toLocaleString()` usa la zona del servidor; fijar una zona
   (p. ej. `America/Bogota`) o exportar ISO 8601 para evitar ambigüedad.
10. **UI pendiente (Tareas 5, 6, 7):** priorizar el panel de barbero (bloquea el flujo operativo
    diario) y luego el dashboard del admin con reportes.
11. **Pruebas end-to-end (Tarea 8):** dejar un flujo de verificación reproducible; checklist de
    casos: (a) login admin y barbero, (b) registro de corte por cada `salaryType`
    (`percentage` / `fixed`), (c) cuadre Efectivo vs Transferencia, (d) descarga y validación del
    CSV.

---

## 14. Observaciones técnicas y deuda técnica

| Área | Observación | Impacto |
|------|-------------|---------|
| Seguridad | Login sin sesión; admin sin contraseña; PIN en texto plano | Alto |
| Multi-tenant | `shopId` viene del cliente, no de una sesión verificada | Alto (aislamiento) |
| Esquema | DDL duplicado entre `schema.ts` e `init.ts` | Medio (desincronización) |
| Defaults | `default(new Date())` evalúa la fecha en carga del módulo, no por fila → preferir `$defaultFn` | Bajo/Medio |
| Modelo `fixed` | El barbero con sueldo fijo acumula 0 de ganancia por corte | Medio (regla de negocio) |
| API | Sin `PUT`/`DELETE` en servicios; sin endpoint de cierre de caja | Medio |
| Validación | Sin validación de esquema (zod) en handlers | Medio |
| Rendimiento | Sin índices en columnas FK/fecha de `cuts_log` | Bajo (a escala) |
| Export | Escapado CSV ingenuo (no escapa `"` internas); zona horaria del servidor | Bajo |
| Código muerto | `lucide-react` en dependencias pero no usado en `src/` | Bajo |

---

## 15. Glosario

| Término | Significado |
|---------|-------------|
| **Shop / Tienda / Tenant** | Una barbería dentro de la instancia (tabla `shops`) |
| **Slug** | Identificador legible del shop (`shops.slug`), usado en el login |
| **Barbero** | Usuario con `role='barber'`, accede por PIN |
| **Admin** | Usuario con `role='admin'`, gestiona la barbería |
| **Corte** | Registro transaccional en `cuts_log` (una venta de servicio) |
| **salaryType** | Esquema de pago: `percentage` o `fixed` |
| **salaryValue** | Valor del esquema (% o monto fijo) |
| **paymentMethod** | `cash` (efectivo) o `transfer` (transferencia) |
| **Cuadre de caja** | Cierre diario conciliando efectivo vs. transferencia |
| **Route Handler** | Endpoint backend de Next.js App Router (`route.ts`) |
| **App Router** | Sistema de enrutado basado en carpetas de Next.js 13+ |

---

> **Mantenimiento:** este documento refleja el estado del código en la rama `main` al momento de
> su generación (12 archivos fuente en `src/`). Actualícese al cerrar cada tarea del roadmap.
