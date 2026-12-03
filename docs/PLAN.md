# Plan de Ejecución — Cabelleros (barber-admin)

> Plan accionable derivado de [CODE_WIKI.md](./CODE_WIKI.md). La wiki describe el estado
> *as-is*; este documento define el *to-be*: qué construir, en qué orden y con qué criterio de
> "hecho". Se actualiza al cerrar cada tarea.

## Cómo usar este plan

- **Estados:** ⛔ Bloqueante · ⬜ Pendiente · 🟨 En progreso · ✅ Hecho.
- **Prioridad:** `P0` bloquea a otras tareas · `P1` núcleo del flujo · `P2` mejora.
- Cada tarea incluye: **Objetivo**, **Entregables**, **Criterios de aceptación**,
  **Dependencias** y **Archivos** afectados.
- Criterios de aceptación = condiciones verificables (no ambiguas).

## Visión de fases

```
Fase 0  Prerrequisitos técnicos (P0)  ──►  bloquea todo lo demás
        ├─ 0.1 Sesión / autenticación fuerte
        ├─ 0.2 Seguridad (contraseña admin + hash de PIN)
        ├─ 0.3 Estrategia de esquema / migraciones
        └─ 0.4 Validación de entrada (zod)
                 │
                 ▼
Fase 1  Tarea 5 · Gestión de Barberos y Acuerdos Salariales (UI)
Fase 2  Tarea 6 · Panel de Barbero (Registro Rápido 1-tap)
Fase 3  Tarea 7 · Dashboard de Admin y Reportes (+ cuadre de caja)
Fase 4  Tarea 9 · Roles y protección de rutas (nueva)
Fase 5  Tarea 8 · Pruebas y Verificación Local Completa
```

---

## Fase 0 — Prerrequisitos técnicos `[P0]` ✅

Ninguna tarea de UI debe empezar sin cerrar esta fase: las pantallas de admin/barbero dependen de
*saber quién es el usuario* y de una base de datos coherente.

### 0.1 Sesión y autenticación fuerte

- **Objetivo:** que el servidor conozca `userId`, `shopId` y `role` por sesión, no por parámetros.
- **Entregables:**
  - Emisión de sesión en `POST /api/auth/login` (cookie `httpOnly` firmada o JWT).
  - Helper `getSession()` para leer la sesión en Route Handlers y páginas.
  - Deriva `shopId`/`role` de la sesión; deja de aceptarlos como query/body.
  - Logout (`DELETE`/`POST /api/auth/logout`).
- **Criterios de aceptación:**
  - [x] Tras login, el navegador recibe una cookie de sesión; recargar mantiene la sesión.
  - [x] Un handler sin sesión válida responde `401`.
  - [x] El `shopId` usado por la API proviene de la sesión (no manipulable por el cliente).
  - [x] Logout invalida la sesión.
- **Dependencias:** ninguna.
- **Archivos:** `src/lib/session.ts` (nuevo), `src/app/api/auth/login/route.ts`,
  `src/app/login/page.tsx`, todos los `route.ts`.

### 0.2 Seguridad de credenciales

- **Objetivo:** eliminar el login de admin sin contraseña y el PIN en texto plano.
- **Entregables:**
  - Columna `password_hash` en `users` (solo admin) + `pin_hash` para barberos.
  - Hashing con `bcrypt` (o `scrypt` nativo de Node).
  - Login de admin valida contraseña; login de barbero compara hash del PIN.
  - `seed.ts` siembra credenciales ya hasheadas.
- **Criterios de aceptación:**
  - [x] Login admin con contraseña incorrecta → `401`.
  - [x] `pin_code` en claro no existe en la base; el PIN se compara por hash.
  - [x] El seed sigue permitiendo entrar (PIN `1234`/`5678` documentados como dev).
- **Dependencias:** 0.3 (cambio de esquema).
- **Archivos:** `src/db/schema.ts`, `drizzle/` (migraciones), `src/db/seed.ts`,
  `src/app/api/auth/login/route.ts`, `src/app/api/barbers/route.ts`.

### 0.3 Estrategia de esquema / migraciones

- **Objetivo:** una sola fuente de verdad del esquema (`schema.ts` + migraciones Drizzle).
- **Entregables:**
  - Flujo de migraciones `drizzle-kit generate` + `migrate`.
  - Retirar el DDL manual de `init.ts` (completado).
  - Índices en `cuts_log(shop_id)`, `(barber_id)`, `(created_at)`.
- **Criterios de aceptación:**
  - [x] `npm run db:migrate` crea/actualiza el esquema de forma idempotente.
  - [x] Cambiar un campo en `schema.ts` no requiere editar DDL a mano.
  - [x] Existen los índices planificados.
- **Dependencias:** ninguna (habilita 0.2 y cambios futuros de datos).
- **Archivos:** `drizzle.config.ts`, `drizzle/` (salida), `src/db/migrate.ts`, `package.json`.

### 0.4 Validación de entrada (zod)

- **Objetivo:** rechazar payloads inválidos en el borde del sistema.
- **Entregables:**
  - Esquemas zod por endpoint (`login`, `barbers`, `services`, `cuts`).
  - Respuesta `400` con detalle del campo inválido.
- **Criterios de aceptación:**
  - [x] Body faltante o de tipo incorrecto → `400` (sin tocar la base).
  - [x] Los tipos del handler se derivan del esquema zod.
- **Dependencias:** 0.1.
- **Archivos:** `src/lib/validation.ts` (nuevo), `package.json` (dep `zod`), `route.ts`.

---

## Fase 1 — Tarea 5 · Gestión de Barberos y Acuerdos Salariales `[P1]` ✅

- **Objetivo:** interfaz visual para administrar barberos, PINs y esquemas de comisión.
- **Entregables:**
  - Página `/admin/barbers`: listar barberos del shop.
  - Formulario crear/editar: nombre, email, PIN, `salaryType` (percentage/fixed), `salaryValue`.
  - Consumo de `GET/POST/PUT /api/barbers` (ya existentes).
- **Criterios de aceptación:**
  - [x] Crear un barbero lo muestra en el listado y puede iniciar sesión con su PIN.
  - [x] Editar `salaryType`/`salaryValue` altera el reparto del siguiente corte registrado.
  - [x] Guardar con PIN vacío → validación visible (no `500`).
- **Dependencias:** 0.1, 0.2, 0.4.
- **Archivos:** `src/app/admin/barbers/page.tsx` (nuevo), `src/lib/validation.ts`,
  `src/app/api/barbers/route.ts`, `src/app/login/page.tsx`.

## Fase 2 — Tarea 6 · Panel de Barbero (Registro Rápido de Cortes) `[P1]` ✅

- **Objetivo:** pantalla táctil de 1-tap para registrar cortes y ver ganancias del día.
- **Entregables:**
  - Página `/barber`: grid de servicios (grande, táctil).
  - Selección de método de pago (Efectivo / Transferencia).
  - Confirmación → `POST /api/cuts` (el `barberId` lo fuerza el servidor desde la sesión).
  - Contador de ganancias acumuladas del día (lee `GET /api/cuts` de la sesión).
- **Criterios de aceptación:**
  - [x] Registrar un corte toma ≤2 toques (servicio + método) + confirmar.
  - [x] Tras registrar, la ganancia del día se actualiza en pantalla.
  - [x] El corte aparece en `cuts_log` con `paymentMethod` y montos correctos.
- **Dependencias:** 0.1 (sesión del barbero); API `cuts` ya existente.
- **Archivos:** `src/app/barber/page.tsx` (nuevo), `src/app/login/page.tsx` (redirect a `/barber`),
  `src/app/api/cuts/route.ts` (reuso).

## Fase 3 — Tarea 7 · Dashboard de Admin y Reportes `[P1]` ✅

- **Objetivo:** vista principal con métricas globales, cuadre de caja y desglose por barbero.
- **Entregables:**
  - Endpoint de agregación `GET /api/reports/close?date=…` (por método de pago y por barbero,
    usando el día de `America/Bogota`).
  - Página `/admin`: métricas del día (cortes, ingresos totales, comisión barberos, ingreso bruto
    del shop).
  - Cuadre de caja: **Efectivo vs Transferencia**.
  - Desglose por barbero.
  - Botón "Exportar CSV" → `GET /api/export?date=…`, con el mismo día del dashboard.
- **Criterios de aceptación:**
  - [x] Los totales del dashboard coinciden con `cuts_log` para el día (verificación cruzada).
  - [x] El cuadre separa Efectivo y Transferencia y su suma = total del día.
  - [x] El desglose por barbero suma el total del día.
  - [x] El CSV descargado contiene las filas esperadas para la fecha seleccionada.
- **Nota de alcance (sueldo `fixed`):** el dashboard reporta **margen bruto** (`adminEarnings`) y
  **no** descuenta el sueldo fijo de los barberos con `salaryType='fixed'` (su `salaryValue` no se
  usa hoy). El **cuadre de caja** (efectivo vs transferencia) es independiente del tipo de acuerdo:
  mide el dinero cobrado. La liquidación de sueldos fijos se abordará en un **módulo de nómina
  futuro** (fuera del alcance de este plan).
- **Dependencias:** 0.1, 0.4; datos de Fase 2 para verificación.
- **Archivos:** `src/app/api/reports/close/route.ts` (nuevo), `src/app/api/export/route.ts`,
  `src/app/admin/page.tsx` (nuevo), `src/lib/reporting-date.ts`, `src/app/login/page.tsx`.

## Fase 4 — Tarea 9 · Roles y protección de rutas (nueva) `[P1]` ✅

- **Objetivo:** impedir que un barbero acceda a rutas de admin y viceversa.
- **Entregables:**
  - `src/middleware.ts` que valida la sesión y el rol por prefijo de ruta.
  - Redirecciones: sin sesión → `/login`; rol incorrecto → su panel.
- **Criterios de aceptación:**
  - [x] Barbero autenticado que visita `/admin` es redirigido a `/barber`.
  - [x] Usuario sin sesión válida que visita `/admin` o `/barber` va a `/login`.
  - [x] Admin puede acceder a `/admin`; barbero solo a `/barber`.
- **Dependencias:** 0.1.
- **Archivos:** `src/middleware.ts`, `src/lib/session-shared.ts`,
  `src/lib/session-token.ts`, `src/lib/session.ts`.

## Fase 5 — Tarea 8 · Pruebas y Verificación Local Completa `[P2]` ✅

- **Objetivo:** flujo end-to-end reproducible (cortes → comisiones → CSV).
- **Entregables:**
  - Guía reproducible en `docs/VERIFICACION_LOCAL.md`.
  - Script `npm run verify:local` que prueba el flujo contra la base local sin borrar datos
    existentes; crea y limpia usuarios/cortes temporales.
- **Criterios de aceptación:**
  - [x] `npm run setup && npm run dev` permite completar el flujo sin errores.
  - [x] Corte con `salaryType=percentage` reparte según `salaryValue`.
  - [x] Corte con `salaryType=fixed` deja `barberEarnings=0` y `adminEarnings=priceCharged`.
  - [x] El CSV exportado refleja los cortes de prueba con sus montos.
  - [x] `npm run lint` y `npm run build` pasan sin errores.
- **Dependencias:** Fases 0–4.
- **Archivos:** `docs/VERIFICACION_LOCAL.md`, `scripts/verify-local.ts`, `package.json`,
  `package-lock.json`, `.eslintrc.json`.

---

## Resumen de dependencias y secuencia

| ID | Tarea | Prioridad | Depende de | Bloquea |
|----|-------|-----------|------------|---------|
| 0.1 | Sesión / auth fuerte | P0 | — | 0.2, 0.4, 1, 2, 3, 4, 5 |
| 0.2 | Seguridad de credenciales | P0 | 0.3 | 1 |
| 0.3 | Migraciones / esquema | P0 | — | 0.2 |
| 0.4 | Validación (zod) | P0 | 0.1 | 1, 3 |
| 1 | Tarea 5 · UI Barberos | P1 | 0.1, 0.2, 0.4 | 3 |
| 2 | Tarea 6 · Panel Barbero | P1 | 0.1 | 3 |
| 3 | Tarea 7 · Dashboard + Reportes | P1 | 0.1, 0.4, 1/2 | 5 |
| 4 | Tarea 9 · Roles / middleware | P1 | 0.1 | 5 |
| 5 | Tarea 8 · Pruebas E2E | P2 | 0–4 | — |

**Ruta crítica:** `0.3 → 0.2 → 0.1 → 0.4 → (1 ∥ 2) → 3 → 5`.

## Definición de "Hecho" (DoD) global

Una tarea se considera ✅ Hecho cuando:

1. Cumple **todos** sus criterios de aceptación.
2. `npm run build` y `npm run lint` pasan sin errores.
3. No introduce regresiones en el flujo de las tareas previas.
4. La wiki ([CODE_WIKI.md](./CODE_WIKI.md)) y este plan se actualizan si cambia el
   comportamiento o el estado.

## Riesgos y supuestos

- **Riesgo:** `better-sqlite3` es sincrónico y mono-instancia; válido para local/una barbería,
  revisar si se escala a varios tenants en la nube.
- **Resuelto (Fase 0):** la migración a sesión se completó **antes** de las UIs, evitando
  retrabajos en los handlers.
- **Regla de negocio — sueldo `fixed`:** el barbero con sueldo fijo acumula **0 por corte** y el
  shop retiene el **100%**; el `salaryValue` fijo **no se usa ni se descuenta** de la utilidad, por
  lo que el "ingreso shop" es **margen bruto**. El **cuadre de caja no se ve afectado** (mide el
  dinero cobrado). La liquidación de sueldos queda **fuera de alcance** (módulo de nómina futuro).
- **Supuesto:** un admin por shop para esta etapa; multiusuario admin queda fuera de alcance.
