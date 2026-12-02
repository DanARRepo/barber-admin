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
- Autenticación: login con **sesión** (cookie `httpOnly` firmada), contraseña de admin y PIN
  hasheados; handlers derivan `shopId`/`role` de la sesión.
- UI: **login**, **gestión de barberos** (`/admin/barbers`) y **panel de barbero** (`/barber`)
  implementados. Faltan el **dashboard del admin con reportes** y el **middleware de roles**
  (ver [sección 12](#12-estado-del-plan-y-roadmap-8-tareas)).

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
│   /admin/barbers (admin)      /barber (barbero)                  │
└───────────────────────────────┬───────────────────────────────────┘
                                │ fetch() JSON / navegación
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Next.js (App Router, servidor)                 │
│                                                                   │
│   Páginas (React/TSX)            Route Handlers (API)             │
│   ├─ app/page.tsx                ├─ POST       /api/auth/login    │
│   ├─ app/login/page.tsx          ├─ POST       /api/auth/logout   │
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
    │       └── export/route.ts
    ├── db/                    # Capa de datos
    │   ├── index.ts           # Conexión Drizzle + better-sqlite3
    │   ├── schema.ts          # Definición de tablas (fuente de verdad)
    │   ├── migrate.ts         # Runner de migraciones (drizzle-kit migrator)
    │   └── seed.ts            # Datos iniciales (shop, admin, barberos, servicios)
    └── lib/                   # Utilidades de servidor
        ├── session.ts         # Sesión por cookie firmada (HMAC-SHA256)
        ├── password.ts        # Hash/verify de credenciales (scrypt)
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

- **Sesión:** desde la Fase 0, todos los handlers (salvo `POST /api/auth/login`) exigen una
  sesión válida vía `getSession()`; sin sesión responden `401`. El `shopId` y el `role` **se
  derivan de la sesión**, no del cliente.
- **Autorización:** los endpoints de administración (`barbers`, `services` POST, `export`)
  comprueban `role === 'admin'` y responden `403` en caso contrario; un barbero solo opera sobre
  sus propios datos (sus cortes).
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
> (admin → `/admin/barbers`) pero no persiste credenciales.

### 6.3 `/api/barbers` — Gestión de barberos
Archivo: [barbers/route.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/api/barbers/route.ts)

| Método | Params | Body | Descripción |
|--------|--------|------|-------------|
| `GET` | — | — | Lista los barberos (`role='barber'`) del shop de la sesión. Requiere admin |
| `POST` | — | `{ name, email?, pinCode, salaryType?, salaryValue? }` | Crea barbero. Exige `name` y `pinCode`. Defaults: `salaryType='percentage'`, `salaryValue=50`, email autogenerado. Requiere admin |
| `PUT` | — | `{ id, name?, email?, pinCode?, salaryType?, salaryValue? }` | Actualiza parcialmente (solo campos enviados). Exige `id`. Requiere admin |

**Función clave:** construcción del `update` con **spread condicional** para aplicar solo los
campos enviados (el PIN se guarda hasheado con `hashSecret`):

```ts
.set({
  ...(name && { name }),
  ...(email && { email }),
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

- **Params:** —
- **Lógica:** requiere admin; recupera los cortes del shop de la sesión con `barber` y `service`, y
  genera un CSV en memoria.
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

Componente cliente (`'use client'`) que:

1. Lee `?type` (`admin` | `barber`, default `admin`) y `?shop` (default `cabelleros`) con
   `useSearchParams()` (envuelto en `<Suspense>` como exige Next 15).
2. Renderiza:
   - **Admin:** campo *Correo Electrónico* + campo *Contraseña*.
   - **Barbero:** campo *Código PIN* + selector de **Tienda** (hoy con una sola opción).
3. En `handleSubmit`, hace `fetch('/api/auth/login', { method:'POST', ... })` con el payload
   correspondiente al tipo.
4. Si `data.success`, navega a `/admin/barbers` (si `data.user.role === 'admin'`) o a `/barber`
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
- Aún **no existe** un endpoint/reporte de cierre de caja que agregue por método y por día; el
  dato ya se captura y se expone en el CSV. Es un candidato natural para un endpoint
  `/api/reports/close` (ver [mejoras](#13-mejoras-propuestas-al-plan) y Fase 3 del [PLAN](./PLAN.md)).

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
| 3 | Inicialización y seed de la base | ✅ Completado | Migraciones `drizzle/` + `src/db/migrate.ts`, `src/db/seed.ts` |
| 4 | Autenticación (admin por email+contraseña / barbero por PIN) | ✅ Completado | `api/auth/login/route.ts` + [session.ts](file:///Users/daniel/Documents/cabelleros/barber-admin/src/lib/session.ts) (cookie firmada) |
| 5 | Gestión de Barberos y Acuerdos Salariales | ✅ Completado | UI [admin/barbers/page.tsx](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/admin/barbers/page.tsx) + API `api/barbers` (GET/POST/PUT) |
| 6 | Panel de Barbero (Registro Rápido de Cortes) | ✅ Completado | UI [barber/page.tsx](file:///Users/daniel/Documents/cabelleros/barber-admin/src/app/barber/page.tsx) (grid táctil + método de pago + ganancia del día) sobre `api/cuts` |
| 7 | Dashboard de Admin y Reportes | ⚠️ Parcial | Backend `api/export` (CSV) listo; **falta** la vista principal con métricas globales, cuadre de caja por método de pago y desglose por barbero |
| 8 | Pruebas y Verificación Local Completa | ⏳ Pendiente | Flujo de prueba **end-to-end** (registro de cortes, cálculo automático de comisiones y descarga del CSV) |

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

| Área | Observación | Estado / Impacto |
|------|-------------|------------------|
| Seguridad | Sesión por cookie firmada; contraseña de admin y PIN hasheados; endpoints protegidos (Fase 0) | ✅ Resuelto |
| Multi-tenant | `shopId` derivado de la sesión en todos los handlers (Fase 0) | ✅ Resuelto |
| Esquema | Migraciones `drizzle-kit`; `init.ts` retirado (Fase 0) | ✅ Resuelto |
| Defaults | `$defaultFn(() => new Date())` por fila (Fase 0) | ✅ Resuelto |
| Validación | Esquemas `zod` en los handlers (Fase 0) | ✅ Resuelto |
| Rendimiento | Índices en `cuts_log(shop_id, barber_id, created_at)` (Fase 0) | ✅ Resuelto |
| Modelo `fixed` | El barbero con sueldo fijo acumula 0 por corte y el shop retiene el 100%; `salaryValue` **no se usa** ni se descuenta de la utilidad → el ingreso shop es margen bruto. Nómina fuera de alcance (módulo futuro) | Medio (regla de negocio documentada) |
| API | Sin `PUT`/`DELETE` en servicios; sin endpoint de cierre de caja | Medio |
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
