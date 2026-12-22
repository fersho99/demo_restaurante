# Plantilla web para restaurantes

Página pública, carrito y pedidos. Un solo código para todos los clientes; cada restaurante tiene su propia publicación y su propio proyecto de Supabase. El diseño y el contrato con el tablero están en [docs/propuesta.md](docs/propuesta.md).

## Verla en esta computadora

Requiere Node 22 o posterior. No necesita cuenta de Supabase: levanta una base local con el esquema y los datos de ejemplo.

```
npm install
npm run demo
```

Abre http://localhost:3000. Cada arranque empieza con la base recién creada. Para verla desde un teléfono en la misma red, usa `npm run demo:telefono` y abre la dirección "Network" que aparece en la terminal.

## Cómo está organizado

```
src/app/        rutas; solo arman módulos
src/modulos/    una carpeta por función: menu, pedido, promociones, sucursal, portada
src/ui/         piezas sin conocimiento del restaurante: botón, cantidad
src/config/     qué incluye cada versión contratada
src/lib/        Supabase, formato de precios, WhatsApp
supabase/       esquema, permisos y datos de ejemplo
herramientas/   base local y medición móvil
pruebas/        base de datos y recorridos en navegador
```

- Las consultas a la base viven en `consultas.ts` de cada módulo. Los pedidos se crean solo en el servidor.
- `pedido` se usa desde su `index.ts`.
- El tablero va en `src/app/(tablero)/`, con sus propios módulos.

## Dar de alta un restaurante

1. Crea un proyecto de Supabase y ejecuta en orden las migraciones de `supabase/migrations/`.
2. Llena `negocio`, `horarios`, `mesas`, `categorias` y `platillos`. No ejecutes `supabase/seed.sql` en un cliente real; sirve como guía. Pon `es_demo = false`: quita el aviso de demo y permite que los buscadores la encuentren.
3. Sube las fotos al bucket `menu`.
4. Publica el proyecto con las variables de `.env.example`. `SUPABASE_SECRET_KEY` y `REVALIDAR_SECRETO` nunca llevan el prefijo `NEXT_PUBLIC_`.
5. En Supabase, crea un webhook para `INSERT`, `UPDATE` y `DELETE` de `negocio`, `horarios`, `categorias`, `platillos` y `promociones`: `POST https://<sitio>/api/revalidar` con el encabezado `Authorization: Bearer <REVALIDAR_SECRETO>`.
6. Haz un pedido de prueba y confirma que llega al tablero.

### Seguridad antes de abrir al público

- En Supabase, Authentication: desactiva el registro público, pide contraseñas de 12 caracteres o más y activa la verificación en dos pasos del encargado.
- Genera `REVALIDAR_SECRETO` con `node -e "console.log(crypto.randomUUID() + crypto.randomUUID())"`. Con menos de 24 caracteres, la web lo rechaza.
- Publica solo con HTTPS y activa el límite de peticiones del hosting para `/api/` y `/pedido`.
- Fuera de Vercel, el proxy debe sobrescribir `X-Real-IP` y `X-Forwarded-For`. Si no, el límite por conexión se puede burlar.
- Usa claves distintas para cada restaurante y nunca subas un archivo `.env`.

El aviso de privacidad del ejemplo es provisional; cada restaurante necesita el suyo.

## Comprobar

```
npm run tipos
npm run lint
npm test
npm run e2e
```

`npm run e2e` usa el Chrome instalado. Para medir la velocidad móvil, deja corriendo la versión de producción y ejecuta `node herramientas/medir-movil.mjs http://localhost:3000/`.
