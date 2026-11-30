# Contexto del Proyecto
- **Stack:** Next.js, TypeScript, Drizzle ORM, Tailwind CSS
- **Comandos clave:** `npm run dev` | `npm run build` | `npm run lint`
- **Archivos clave:** API en `src/app/api/`, base de datos en `src/db/schema.ts`

## Estado Actual
- **Completado:** Proyecto movido a `cabelleros/barber-admin`. El remoto `origin` apunta a `git@github.com:DanARRepo/barber-admin.git` (repo vacío en GitHub). Rama `main`, sin commits. 22 archivos del proyecto preparados; `node_modules` y `sqlite.db` fuera del índice.
- **Decisiones tomadas:** La carpeta del repo es `barber-admin`, dentro de `cabelleros`. `.gitignore` se respeta: dependencias y la base local no se suben.
- **Descartado:** Ningún aspecto descartado

## Pendientes
- [ ] Revisar y completar cualquier endpoint API faltante
- [ ] Configurar tipos y validaciones en los routes handlers
- [ ] Probar flujos de login (admin y barber)
- [ ] Verificar exportación CSV funciona correctamente

## Reglas de Sesión
- Lee únicamente los archivos necesarios para la tarea actual.
- Antes de cerrar sesión o limpiar el chat, actualiza **Estado Actual** y **Pendientes** en este archivo.