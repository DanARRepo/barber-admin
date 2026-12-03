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
12. [Estado del plan y roadmap (9 tareas)](#12-estado-del-plan-y-roadmap-9-tareas)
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
- Autenticación: login con **sesión** (cookie `httpOnly` firmada), contraseña de admin y PIN
  hasheados; handlers derivan `shopId`/`role` de la sesión.
- UI: **login**, **dashboard de administración** (`/admin`), **gestión de barberos**
  (`/admin/barbers`) y **panel de barbero** (`/barber`) implementados; las rutas de ambos paneles
  están protegidas por middleware de sesión y rol.

---

## 2. Arquitectura

Cabelleros sigue el patrón de **Next.js App Router**, donde el frontend (páginas React) y el
backend (Route Handlers) conviven en el mismo proyecto y acceden a una base SQLite compartida a
través de Drizzle ORM.

### 2.1 Diagrama de alto nivel

```
┌─────────────────────────────────────────────────────────────────┐
│                        Navegador (Cliente)                        │
│   /  (home)   /login?type=admin|barber&shop=<slug>               │
│   /admin (admin) /admin/barbers (gestión) /barber (barbero)      │
└───────────────────────────────┬───────────────────────────────────┘
                                │ fetch() JSON / navegación
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Next.js (App Router, servidor)                 │
│                                                                   │
│   Páginas (React/TSX)            Route Handlers (API)             │
│   ├─ app/page.tsx                ├─ POST       /api/auth/login    │
│   ├─ app/login/page.tsx          ├─ POST       /api/auth/logout   │
│   ├─ app/admin/page.tsx          ├─ GET /api/reports/close       │
│   ├─ app/admin/barbers/page.tsx  ├─ GET|POST|PUT /api/barbers     │
│   ├─ app/barber/page.tsx         ├─ GET|POST      /api/services   │
│   └─ app/layout.tsx              ├─ GET|POST      /api/cuts      │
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
- Todas las consultas de la API filtran por el `shopId` de la **sesión** (cookie firmada); el
  cliente no lo envía.
- El login resuelve primero el shop por `slug` (`shops.slug`) y luego busca el usuario dentro de
  ese shop; el `shopId` resuelto se guarda en la sesión.

> ✅ La multi-tenencia es *fuerte*: el `shopId` se deriva de la sesión autenticada y no es
> manipulable por el cliente (ver [sección 14](#14-observaciones-técnicas-y-deuda-técnica)).

### 2.3 Ciclo de una petición (ejemplo: registrar un corte)

1. El barbero autenticado hace `POST /api/cuts` con `{ serviceId, paymentMethod }`.
2. El handler lee la sesión (si no hay, `401`) y toma `barberId`/`shopId` de ella, no del body.
3. Valida el payload con `zod` y recupera el `service` (precio) y el `barber` (esquema salarial).
4. Calcula `barberEarnings` y `adminEarnings` según `salaryType`.
5. Inserta la fila en `cuts_log` con `id = cut-<uuid>` y `createdAt = new Date()`.
6. Devuelve `{ success, id, priceCharged, barberEarnings, adminEarnings }`.

---

## 3. Estructura de directorios

```
barber-admin/
├── drizzle.config.ts          # Config de drizzle-kit (schema, dialecto, salida)
├── drizzle/                   # Migraciones SQL generadas + snapshots (meta/)
├── docs/                      # Documentación (CODE_WIKI.md, PLAN.md)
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
    │   ├── admin/
    │   │   ├── page.tsx       # Dashboard de admin y cierre de caja (Tarea 7)
    │   │   └── barbers/
    │   │       └── page.tsx   # Gestión de barberos y acuerdos (Tarea 5)
    │   ├── barber/
    │   │   └── page.tsx       # Panel de barbero: registro 1-tap (Tarea 6)
    │   └── api/               # Route Handlers (backend)
    │       ├── auth/login/route.ts
    │       ├── auth/logout/route.ts
    │       ├── barbers/route.ts
    │       ├── services/route.ts
    │       ├── cuts/route.ts
    │       ├── reports/close/route.ts
    │       └── export/route.ts
    ├── middleware.ts          # Protege /admin y /barber según sesión y rol
    ├── db/                    # Capa de datos
    │   ├── index.ts           # Conexión Drizzle + better-sqlite3
    │   ├── schema.ts          # Definición de tablas (fuente de verdad)
    │   ├── migrate.ts         # Runner de migraciones (drizzle-kit migrator)
    │   └── seed.ts            # Datos iniciales (shop, admin, barberos, servicios)
    └── lib/                   # Utilidades de servidor
        ├── session.ts         # Emite/lee sesión por cookie firmada
        ├── session-shared.ts  # Nombre de cookie, secreto fallback y tipo de sesión
        ├── session-token.ts   # Verifica el token con Web Crypto para middleware
        ├── password.ts        # Hash/verify de credenciales (scrypt)
        ├── reporting-date.ts  # Fechas diarias en America/Bogota
        └── validation.ts      # Esquemas zod de entrada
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

### 5.3 [migrate.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/db/migrate.ts) — Migraciones

Ejecuta las migraciones generadas por `drizzle-kit` desde `drizzle/` sobre `sqlite.db`. El esquema
de `schema.ts` es la fuente de verdad; para agregar cambios se genera una migración y luego se
aplica con `npm run db:migrate`.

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

- **Sesión:** desde la Fase 0, todos los handlers (salvo `POST /api/auth/login`) exigen una
  sesión válida vía `getSession()`; sin sesión responden `401`. El `shopId` y el `role` **se
  derivan de la sesión**, no del cliente.
- **Autorización:** los endpoints de administración (`barbers`, `services` POST, `export`,
  `reports/close`) comprueban `role === 'admin'` y responden `403` en caso contrario; un barbero
  solo opera sobre sus propios datos (sus cortes).
- **Rutas de página:** `src/middleware.ts` valida sesión y rol antes de permitir `/admin` o
  `/barber`; los Route Handlers mantienen sus propias comprobaciones de autorización.
- **Validación:** los cuerpos se validan con esquemas `zod`
  ([validation.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/lib/validation.ts)),
  devolviendo `400` con el detalle del campo inválido antes de tocar la base.
- **IDs:** generados con `crypto.randomUUID()` y prefijo por tipo (`user-barber-`, `srv-`, `cut-`).
- **Errores:** mensajes en español; códigos `400` (validación), `401` (no autenticado),
  `403` (no autorizado), `404` (no encontrado), `500` (servidor). Cada handler envuelve la lógica
  en `try/catch` con `console.error`.

### 6.2 `POST /api/auth/login`
Archivo: [auth/login/route.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/api/auth/login/route.ts)

- **Body:** `{ type: 'admin'|'barber', email?, password?, pinCode?, shopSlug='cabelleros' }`
- **Lógica:**
  1. Valida el cuerpo con `loginSchema` (discriminated union por `type`).
  2. Busca el shop por `slug`.
  3. `admin`: busca usuario por `shopId + email + role='admin'` y verifica `password` contra
     `password_hash` (scrypt).
  4. `barber`: recorre los barberos del shop y verifica `pinCode` contra `pin_hash`.
  5. Emite la sesión con `createSession()` (cookie httpOnly firmada, TTL 12h).
- **Respuestas:** `{ success: true, user, shop }` (sin credenciales) o `400`/`401`/`404`/`500`.

> El login establece una **sesión** (cookie `cabelleros_session`); el cliente redirige por rol
> (admin → `/admin`, barbero → `/barber`) pero no persiste credenciales.

### 6.3 `/api/barbers` — Gestión de barberos
Archivo: [barbers/route.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/api/barbers/route.ts)

| Método | Params | Body | Descripción |
|--------|--------|------|-------------|
| `GET` | — | — | Lista los barberos (`role='barber'`) del shop de la sesión. Requiere admin |
| `POST` | — | `{ name, email?, pinCode, salaryType?, salaryValue? }` | Crea barbero. Exige `name` y `pinCode`. Defaults: `salaryType='percentage'`, `salaryValue=50`; email opcional, almacenado como `NULL` si no se ingresa. Requiere admin |
| `PUT` | — | `{ id, name?, email?, pinCode?, salaryType?, salaryValue? }` | Actualiza parcialmente; `email: null` permite borrarlo. Exige `id`. Requiere admin |

**Función clave:** construcción del `update` con **spread condicional** para aplicar solo los
campos enviados (el PIN se guarda hasheado con `hashSecret`):

```ts
.set({
  ...(name && { name }),
  ...(email !== undefined && { email: email?.trim() || null }),
  ...(pinCode && { pinHash: hashSecret(pinCode) }),
  ...(salaryType && { salaryType }),
  ...(salaryValue !== undefined && { salaryValue }),
})
```

> Backend de la **Tarea 5**, con su interfaz en
> [admin/barbers/page.tsx](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/admin/barbers/page.tsx).

### 6.4 `/api/services` — Catálogo de servicios
Archivo: [services/route.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/api/services/route.ts)

| Método | Params | Body | Descripción |
|--------|--------|------|-------------|
| `GET` | — | — | Lista los servicios del shop de la sesión |
| `POST` | — | `{ name, description?, durationMins?, price }` | Crea servicio (requiere admin). Exige `name` y `price` |

> No existe `PUT`/`DELETE` para servicios (edición/borrado pendiente).

### 6.5 `/api/cuts` — Registro de cortes
Archivo: [cuts/route.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/api/cuts/route.ts)

| Método | Params | Body | Descripción |
|--------|--------|------|-------------|
| `GET` | `?barberId` | — | Lista los cortes del shop de la sesión (con `barber` y `service`), por `createdAt DESC`. Un barbero solo ve los suyos; `barberId` filtra para el admin |
| `POST` | — | `{ barberId?, serviceId, paymentMethod='cash' }` | Registra un corte y calcula ganancias. Un barbero solo registra a su nombre (`barberId` se fuerza a la sesión) |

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

> **Modelo `fixed` (decisión documentada):** el barbero con sueldo fijo acumula **0 de ganancia por
> corte** y el shop retiene el **100%**. El monto fijo (`salaryValue`) **no se usa** en ningún
> cálculo ni se descuenta de la utilidad: la liquidación del sueldo fijo se hará **fuera de este
> flujo** (módulo de nómina futuro). Por tanto, el "ingreso del shop" en reportes es **margen
> bruto**, no utilidad neta. El **cuadre de caja** (efectivo vs transferencia) no se ve afectado:
> mide el dinero cobrado, independiente del tipo de acuerdo.

### 6.6 `GET /api/export` — Exportación CSV
Archivo: [export/route.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/api/export/route.ts)

- **Params:** `?date=AAAA-MM-DD` (opcional; por defecto el día actual en `America/Bogota`).
- **Lógica:** requiere admin; exporta los cortes del shop de la sesión y del día seleccionado, con
  `barber` y `service`. Los textos se escapan para CSV y las fechas se muestran en hora Colombia.
- **Cabeceras:** `Content-Type: text/csv; charset=utf-8`,
  `Content-Disposition: attachment; filename="reporte_cortes_<fecha>.csv"`.

**Columnas del CSV:**
`ID, Fecha, Barbero, Servicio, MetodoPago, Total, GananciaBarbero, GananciaAdmin`

### 6.7 `GET /api/reports/close` — Agregación diaria
Archivo: [reports/close/route.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/api/reports/close/route.ts)

- **Params:** `?date=AAAA-MM-DD` (opcional; por defecto el día actual en `America/Bogota`).
- **Autorización:** requiere sesión de administrador y limita la consulta al `shopId` de la sesión.
- **Respuesta:** totales de cortes, monto cobrado, comisión de barberos e ingreso bruto del local;
  agregados de efectivo/transferencia y desglose de esos montos por barbero.
- Las filas históricas sin método de pago se cuentan como efectivo, igual que en el CSV.
- Fechas inválidas responden `400`; el rango diario es desde medianoche local hasta la siguiente
  medianoche en `America/Bogota`.

---

## 7. Frontend (`src/app`)

### 7.1 [layout.tsx](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/layout.tsx) — Layout raíz

- Define `metadata` (título y descripción).
- `<html lang="es">`, `body` con `antialiased min-h-screen bg-slate-50 text-slate-900`.
- Importa `globals.css`.

### 7.2 [page.tsx](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/page.tsx) — Home

Marcador de posición: muestra el título "Cabelleros" y el texto "Sistema de Gestión de Barbería
en desarrollo...". El dashboard de administración vive en `/admin` y el panel de barbero en
`/barber`.

### 7.3 [login/page.tsx](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/login/page.tsx) — Login

Componente cliente (`'use client'`) que:

1. Lee `?type` (`admin` | `barber`, default `admin`) y `?shop` (default `cabelleros`) con
   `useSearchParams()` (envuelto en `<Suspense>` como exige Next 15).
2. Renderiza:
   - **Admin:** campo *Correo Electrónico* + campo *Contraseña*.
   - **Barbero:** campo *Código PIN* + selector de **Tienda** (hoy con una sola opción).
3. En `handleSubmit`, hace `fetch('/api/auth/login', { method:'POST', ... })` con el payload
   correspondiente al tipo.
4. Si `data.success`, navega a `/admin` (si `data.user.role === 'admin'`) o a `/barber`
   (barbero) con `router.push(...)`, y llama `router.refresh()`.
5. Ofrece un enlace "Cambiar a Administrador/Barbero" que alterna `?type=`.
6. Maneja estado de `loading` y muestra el `error` devuelto por la API.

> La sesión se establece vía cookie `httpOnly` emitida por el servidor (ver
> [session.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/lib/session.ts)); el
> cliente no almacena credenciales. El selector de tienda está preparado para multi-tenant pero
> hoy solo lista "Barbería Cabelleros".

### 7.4 [admin/barbers/page.tsx](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/admin/barbers/page.tsx) — Gestión de Barberos (Tarea 5)

Componente cliente que implementa la interfaz de administración de barberos:

1. Carga el listado con `GET /api/barbers` al montar; si responde `401`, redirige a `/login`.
2. Tabla con **Barbero** (nombre + correo) y **Acuerdo** (porcentaje por corte o monto fijo).
3. Botón **+ Nuevo barbero** y botón **Editar** por fila → abren un formulario modal (mismo
   componente para crear y editar).
4. Formulario: nombre, correo (opcional), PIN, tipo de acuerdo (`percentage`/`fixed`) y valor.
   - Validación en cliente: nombre obligatorio, PIN mín. 4 dígitos (solo en creación; en edición
     vacío = no cambiar), correo válido, valor numérico positivo y porcentaje ≤ 100.
   - El correo puede omitirse o borrarse; en base de datos queda `NULL` (no se inventa uno).
     El salario fijo se captura en COP con separador de miles y sin centavos; el porcentaje sigue
     siendo un valor entre 0 y 100.
   - Envía `POST /api/barbers` (crear) o `PUT /api/barbers` (editar, solo con los campos
     enviados). Muestra el error del servidor (p. ej. correo duplicado → `400`).
5. Botón **Cerrar sesión** → `POST /api/auth/logout` y redirección a `/login`.

### 7.5 [barber/page.tsx](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/barber/page.tsx) — Panel de Barbero (Tarea 6)

Componente cliente optimizado para uso táctil (tablet/móvil):

1. Al montar carga en paralelo `GET /api/services` y `GET /api/cuts`; si cualquiera responde
   `401`, redirige a `/login`.
2. Cabecera con la **Ganancia de hoy** (suma de `barberEarnings` de los cortes desde
   `startOfToday()`), el número de cortes y lo facturado.
3. Grid táctil de servicios; al tocar uno se abre un modal de confirmación donde se elige el
   **método de pago** (Efectivo / Transferencia).
4. Confirmar envía `POST /api/cuts` con `{ serviceId, paymentMethod }` (sin `barberId`: lo impone
   el servidor desde la sesión) y recarga los datos para refrescar la ganancia del día.
5. Botón **Cerrar sesión** → `POST /api/auth/logout` y redirección a `/login`.

### 7.6 [admin/page.tsx](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/admin/page.tsx) — Dashboard de Admin (Tarea 7)

Dashboard de cierre diario que:

1. Consulta `GET /api/reports/close?date=…` al entrar y al cambiar la fecha; incluye acción de
   recarga y redirección al login si no hay sesión.
2. Presenta cobro total, número de cortes, comisión de barberos e ingreso bruto del local.
3. Desglosa efectivo y transferencias, más totales por barbero.
4. Exporta el CSV del mismo día mediante `GET /api/export?date=…`.
5. Explicita que el ingreso bruto no descuenta los sueldos fijos ni otros gastos.

### 7.7 [middleware.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/middleware.ts) — Protección por rol (Tarea 9)

- Se ejecuta únicamente en `/admin/:path*` y `/barber/:path*`.
- Sin cookie válida, o con firma incorrecta/token vencido, redirige a `/login`.
- Si el rol no corresponde a la ruta, redirige al panel permitido (`admin` → `/admin`,
  `barber` → `/barber`).
- Verifica la misma cookie HMAC-SHA256 de `session.ts` con Web Crypto, compatible con el runtime
  Edge de Middleware; las APIs conservan sus controles de sesión y rol.

---

## 8. Lógica de negocio clave

### 8.1 Cálculo de comisiones/ganancias

Centralizado en `POST /api/cuts`. Puntos a tener presentes:

- El precio se toma del **servicio** (`service.price`), no del payload del cliente.
- `salaryType = 'percentage'`: reparto porcentual barbero/shop.
- `salaryType = 'fixed'`: la barbería retiene el **100%** del corte y el barbero acumula **0 por
  corte**. El monto fijo (`salaryValue`) **no se usa** hoy y **no se descuenta** de la utilidad: la
  liquidación del sueldo fijo queda **fuera de este flujo** (módulo de nómina futuro, decisión
  documentada). En consecuencia, el "ingreso shop" refleja **margen bruto**, no utilidad neta.
- Fallback sin `salaryType`: reparto 50/50.

### 8.2 Cuadre de caja (Efectivo vs. Transferencia)

- Cada corte guarda `paymentMethod` (`'cash'` | `'transfer'`).
- El cuadre mide **dinero cobrado** por método y **no depende** del `salaryType`: un corte de
  25.000 entró 25.000 a la caja, sea el barbero `percentage` o `fixed`.
- El endpoint `GET /api/reports/close?date=…` agrega cobros por método y barbero para el día
  seleccionado en `America/Bogota`; el dashboard y el CSV comparten el mismo rango diario.

### 8.3 Multi-tenancy

- Aislamiento por `shopId` en todas las consultas.
- `shopSlug` (`shops.slug`) se usa en el login.
- El `shopId` **se deriva de la sesión** (cookie firmada), no de parámetros del cliente.

---

## 9. Dependencias

### 9.1 Dependencias de ejecución (`dependencies`)

| Paquete | Versión | Uso |
|---------|---------|-----|
| `next` | 15.0.3 | Framework (App Router) |
| `react` / `react-dom` | 19.0.0 | UI |
| `drizzle-orm` | ^0.36.4 | ORM sobre SQLite |
| `better-sqlite3` | ^11.5.0 | Driver SQLite sincrónico |
| `lucide-react` | ^0.460.0 | Iconografía del dashboard de administración |
| `@types/better-sqlite3` | ^7.6.11 | Tipos del driver |

### 9.2 Dependencias de desarrollo (`devDependencies`)

| Paquete | Uso |
|---------|-----|
| `typescript` | Compilación/tipado |
| `drizzle-kit` | Generación de migraciones/config |
| `tsx` | Ejecutar scripts TS (`db:migrate`, `db:seed`, `verify:local`) |
| `eslint`, `eslint-config-next` | Reglas Next.js/TypeScript para `npm run lint` |
| `tailwindcss`, `postcss`, `autoprefixer` | Estilos |
| `@types/node`, `@types/react`, `@types/react-dom` | Tipos |

### 9.3 Grafo de dependencias internas

```
app/login/page.tsx ──fetch──► app/api/auth/login/route.ts ──► db (index) ──► schema
app/api/barbers/route.ts ───────────────────────────────────► db ──► schema
app/api/services/route.ts ──────────────────────────────────► db ──► schema
app/api/cuts/route.ts ──────────────────────────────────────► db ──► schema
app/api/export/route.ts ────────────────────────────────────► db ──► schema
app/api/reports/close/route.ts ──────────────────────────────► db ──► schema
db/migrate.ts ──► db (index)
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
| `verify:local` | `tsx scripts/verify-local.ts` | Prueba end-to-end contra el servidor local |
| `db:generate` | `drizzle-kit generate` | Genera una migración desde el schema |
| `db:migrate` | `tsx src/db/migrate.ts` | Aplica migraciones |
| `db:seed` | `tsx src/db/seed.ts` | Inserta datos iniciales |
| `setup` | `npm run db:migrate && npm run db:seed` | Migra + siembra |

---

## 11. Cómo ejecutar el proyecto

### Requisitos

- Node.js 18+ (recomendado 20+).
- `better-sqlite3` compila módulos nativos; se necesita toolchain de build (Xcode CLT en macOS).

### Pasos

```bash
# 1. Instalar dependencias (Next 15 + React 19 requiere la resolución legacy del repo)
npm install --legacy-peer-deps

# 2. Aplicar migraciones y sembrar datos (crea sqlite.db)
npm run setup        # equivale a: npm run db:migrate && npm run db:seed

# 3. Desarrollo
npm run dev          # http://localhost:3000

# 4. (Opcional) Producción
npm run build && npm run start
```

### Credenciales sembradas

| Rol | Acceso |
|-----|--------|
| Administrador | `admin@cabelleros.com` / `admin123` (credenciales de desarrollo) |
| Barbero (Carlos) | PIN `1234` |
| Barbero (Mateo) | PIN `5678` |

Rutas: `/`, `/login?type=admin`, `/login?type=barber`, `/admin`, `/admin/barbers`, `/barber`.

### Pruebas rápidas de API

```bash
# Iniciar sesión de admin y guardar la cookie
curl -c cookies.txt -X POST localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"type":"admin","email":"admin@cabelleros.com","password":"admin123"}'

curl -b cookies.txt 'localhost:3000/api/reports/close?date=2026-12-03'
curl -b cookies.txt 'localhost:3000/api/export?date=2026-12-03' -o reporte.csv
```

### Verificación end-to-end

Con `npm run dev` activo, ejecuta `npm run verify:local` en otra terminal. El script recorre el
flujo de login, cortes percentage/fixed, permisos, cierre diario y CSV; requiere una base preparada
con `npm run setup`. Consulta la [guía de verificación local](./VERIFICACION_LOCAL.md) para alcance,
variables opcionales y política de limpieza.

---

## 12. Estado del plan y roadmap (9 tareas)

> El plan de ejecución accionable (fases, criterios de aceptación, dependencias y ruta crítica)
> vive en [PLAN.md](./PLAN.md). Esta sección resume el estado *as-is* del plan.

Resumen del estado del plan. Las tareas **5–8** provienen del plan del proyecto; la tarea **9**
añade la protección de rutas, y las tareas **1–4** se derivan de lo implementado. Complementado con los pendientes declarados en
[CLAUDE.md](file:///Users/daniel/Documents/cabelleros/barber-admin/CLAUDE.md).

| # | Tarea | Estado | Evidencia / Pendiente |
|---|-------|--------|-----------------------|
| 1 | Fundamentos del proyecto (Next.js + Tailwind + Drizzle + SQLite) | ✅ Completado | `package.json`, `tsconfig`, `drizzle.config.ts` |
| 2 | Modelo de datos multi-tenant | ✅ Completado | `src/db/schema.ts` |
| 3 | Inicialización y seed de la base | ✅ Completado | Migraciones `drizzle/` + `src/db/migrate.ts`, `src/db/seed.ts` |
| 4 | Autenticación (admin por email+contraseña / barbero por PIN) | ✅ Completado | `api/auth/login/route.ts` + [session.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/lib/session.ts) (cookie firmada) |
| 5 | Gestión de Barberos y Acuerdos Salariales | ✅ Completado | UI [admin/barbers/page.tsx](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/admin/barbers/page.tsx) + API `api/barbers` (GET/POST/PUT) |
| 6 | Panel de Barbero (Registro Rápido de Cortes) | ✅ Completado | UI [barber/page.tsx](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/barber/page.tsx) (grid táctil + método de pago + ganancia del día) sobre `api/cuts` |
| 7 | Dashboard de Admin y Reportes | ✅ Completado | UI `/admin`, endpoint `api/reports/close` y CSV por fecha |
| 8 | Pruebas y Verificación Local Completa | ✅ Completado | `npm run verify:local` (16 controles), `npm run lint` y `npm run build` |
| 9 | Roles y protección de rutas | ✅ Completado | Middleware para `/admin` y `/barber`, valida sesión y rol |

### 12.1 Detalle de las tareas (según el plan)

- **Tarea 1–4 — Núcleo técnico** `[✅ Completado]`
  - Fundamentos (stack), modelo de datos multi-tenant, inicialización/seed de la base y API de
    autenticación (admin por correo, barbero por PIN).
- **Tarea 5 — Gestión de Barberos y Acuerdos Salariales** `[✅ Completado]`
  - Backend: API `/api/barbers` (GET, POST, PUT) con sesión de admin; alta/edición de nombre,
    correo, PIN (hasheado) y acuerdo salarial (porcentaje vs fijo).
  - Frontend: página `/admin/barbers` con listado y formulario modal de crear/editar.
- **Tarea 6 — Panel de Barbero (Registro Rápido de Cortes)** `[✅ Completado]`
  - Frontend: página `/barber` con grid táctil de servicios, selector de método de pago
    (Efectivo / Transferencia), confirmación vía `POST /api/cuts` y ganancia acumulada del día.
  - El `barberId`/`shopId` provienen de la sesión; el login del barbero redirige a `/barber`.
- **Tarea 7 — Dashboard de Admin y Reportes** `[✅ Completado]`
  - Dashboard `/admin` con métricas diarias, efectivo vs transferencia y desglose por barbero.
  - `GET /api/reports/close` agrega cortes por fecha en zona `America/Bogota`; el CSV exporta
    esa misma fecha seleccionada.
- **Tarea 8 — Pruebas y Verificación Local Completa** `[✅ Completado]`
  - Guía reproducible en `docs/VERIFICACION_LOCAL.md` y script `npm run verify:local`.
  - 16 controles pasan; los datos QA temporales se limpian aun cuando falla una aserción.
- **Tarea 9 — Roles y protección de rutas** `[✅ Completado]`
  - Middleware valida cookie firmada, expiración y rol; redirige sesiones inválidas al login y
    roles incorrectos a su panel permitido.

**Pendientes declarados (CLAUDE.md):**
- [ ] Revisar y completar endpoints API faltantes.
- [x] Configurar tipos y validaciones en los route handlers.
- [x] Probar flujos de login (admin y barbero).
- [x] Verificar que la exportación CSV funcione correctamente.

---

## 13. Mejoras propuestas al plan

Las siguientes correcciones/ampliaciones hacen el plan más preciso, verificable y alineado con el
código real. Se marcan por prioridad.

### 13.1 Reformulación del plan (tareas revisadas)

| # | Tarea (revisada) | Entregable verificable |
|---|------------------|------------------------|
| 1 | Fundamentos del proyecto | `npm run dev` levanta la app; `npm run build` pasa |
| 2 | Modelo de datos multi-tenant | `schema.ts` + migraciones Drizzle coherentes |
| 3 | Base inicial y seed idempotente | `npm run setup` crea `sqlite.db` reproducible |
| 4 | Autenticación + **sesión** | Login admin/barbero **con persistencia de sesión (cookie/JWT)** |
| 5 | Gestión de barberos y salarios | CRUD barberos + UI de PINs y esquemas (percentage/fixed) |
| 6 | Panel de barbero (1-tap) | Registro de corte en ≤2 toques + ganancias acumuladas del día |
| 7 | Dashboard de Admin y Reportes | Vista principal con métricas globales + cuadre de caja por método de pago + desglose por barbero (CSV ya en backend) |
| 8 | Pruebas y Verificación Local Completa | Guía local + `npm run verify:local`, lint y build |
| 9 | **(Nueva) Roles y protección de rutas** | Middleware que impide acceso del barbero a rutas admin |

### 13.2 Mejoras concretas propuestas

1. **Sesión y multi-tenancy (Tarea 4):** ✅ cookie `httpOnly` firmada; `shopId` y `role` se
   derivan de la sesión.
2. **Credenciales:** ✅ contraseña de admin y PIN de barbero almacenados con hash `scrypt`.
3. **Migraciones y validación:** ✅ `drizzle-kit` y esquemas `zod` aplicados en los handlers.
4. **Índices de cortes:** ✅ índices para `shop_id`, `barber_id` y `created_at`.
5. **Cuadre de caja (Tarea 7):** ✅ `GET /api/reports/close?date`, limitado al shop de la sesión,
   agrega por método de pago y barbero.
6. **Zona horaria del reporte:** ✅ dashboard y CSV comparten fecha diaria de `America/Bogota`.
7. **CRUD de servicios:** añadir `PUT`/`DELETE` a `/api/services` (pendiente).
8. **Pruebas end-to-end (Tarea 8):** ✅ `npm run verify:local` cubre login, ambos acuerdos,
   métodos de pago, permisos, cierre diario y contenido CSV.

---

## 14. Observaciones técnicas y deuda técnica

| Área | Observación | Estado / Impacto |
|------|-------------|------------------|
| Seguridad | Sesión por cookie firmada; contraseña de admin y PIN hasheados; APIs con autorización y rutas con middleware por rol (Fases 0 y 4) | ✅ Resuelto |
| Multi-tenant | `shopId` derivado de la sesión en todos los handlers (Fase 0) | ✅ Resuelto |
| Esquema | Migraciones `drizzle-kit`; `init.ts` retirado (Fase 0) | ✅ Resuelto |
| Defaults | `$defaultFn(() => new Date())` por fila (Fase 0) | ✅ Resuelto |
| Validación | Esquemas `zod` en los handlers (Fase 0) | ✅ Resuelto |
| Rendimiento | Índices en `cuts_log(shop_id, barber_id, created_at)` (Fase 0) | ✅ Resuelto |
| Modelo `fixed` | El barbero con sueldo fijo acumula 0 por corte y el shop retiene el 100%; `salaryValue` **no se usa** ni se descuenta de la utilidad → el ingreso shop es margen bruto. Nómina fuera de alcance (módulo futuro) | Medio (regla de negocio documentada) |
| API | Sin `PUT`/`DELETE` en servicios | Medio |
| Export | CSV diario con fecha en zona `America/Bogota`; exporta el día seleccionado | ✅ Resuelto |
| Nómina | Los sueldos `fixed` no se liquidan ni descuentan del margen bruto | Medio (módulo futuro) |
| Código muerto | `lucide-react` está usado en el dashboard de admin | ✅ En uso |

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

> **Mantenimiento:** esta wiki refleja el estado del código al cierre de la Fase 3. Actualícese al
> cerrar cada tarea del roadmap.
