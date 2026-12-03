# Verificación local

La verificación automatizada recorre autenticación, registro de cortes, reparto de comisiones,
cierre diario y exportación CSV contra la instancia local de la aplicación.

## Ejecución

1. Prepara el esquema y los usuarios de desarrollo:

   ```bash
   npm run setup
   ```

2. Inicia la aplicación en una terminal:

   ```bash
   npm run dev
   ```

3. En otra terminal, desde la raíz del repo:

   ```bash
   npm run verify:local
   ```

El script usa `http://localhost:3000` y `sqlite.db`. `VERIFY_BASE_URL` permite elegir otra URL,
pero sólo se aceptan hosts locales (`localhost`, `127.0.0.1` o `::1`). Las credenciales de admin
por defecto son las de desarrollo del seed; se pueden reemplazar con `VERIFY_ADMIN_EMAIL`,
`VERIFY_ADMIN_PASSWORD` y `VERIFY_SHOP_SLUG`.

## Cobertura

- Login correcto de admin y barberos, además de contraseña y PIN incorrectos.
- Creación temporal de un barbero `percentage` (40 %) y otro `fixed`, ambos sin correo.
- Registro de cortes por sesión de barbero: 40/60 para porcentaje y 0/100 para sueldo fijo.
- Aislamiento de cortes por barbero y autorización de endpoints de administración.
- Conciliación del cierre diario contra los valores previos de la base, incluyendo efectivo,
  transferencia, comisiones e ingreso bruto del local.
- Exportación CSV del día y presencia de los IDs de los cortes de prueba.
- Acceso de cada rol a su ruta protegida.

Los usuarios temporales y sus cortes se eliminan al terminar, incluso si falla una aserción. El
script no borra datos existentes; ejecútalo sobre una base local y evita registrar otros cortes
simultáneamente para que la comparación del cierre sea determinista.

La verificación completa de calidad es:

```bash
npm run verify:local
npm run lint
npm run build
```
