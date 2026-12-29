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
src/modulos/    una carpeta por función: menu, pedido, mesa, mesero, cocina, mostrador, panel, promociones, sucursal, portada
src/ui/         piezas sin conocimiento del restaurante: botón, cantidad
src/config/     qué incluye cada versión contratada
src/lib/        Supabase, formato de precios, WhatsApp
supabase/       esquema, permisos y datos de ejemplo
herramientas/   base local y medición móvil
pruebas/        base de datos y recorridos en navegador
```

- Las consultas a la base viven en `consultas.ts` de cada módulo. Los pedidos se crean solo en el servidor.
- `pedido` se usa desde su `index.ts`.
- `personal` tiene lo común de las pantallas del equipo: entrar, sesión, sonido y consulta cada pocos segundos.

## Dar de alta un restaurante

1. Crea un proyecto de Supabase y ejecuta en orden las migraciones de `supabase/migrations/`.
2. Llena `negocio`, `horarios`, `mesas`, `categorias` y `platillos`. No ejecutes `supabase/seed.sql` en un cliente real; sirve como guía. Pon `es_demo = false`: quita el aviso de demo y permite que los buscadores la encuentren.
3. Sube las fotos al bucket `menu`.
4. Publica el proyecto con las variables de `.env.example`. `SUPABASE_SECRET_KEY` y `REVALIDAR_SECRETO` nunca llevan el prefijo `NEXT_PUBLIC_`.
5. En Supabase, crea un webhook para `INSERT`, `UPDATE` y `DELETE` de `negocio`, `horarios`, `dias_cerrados`, `categorias`, `platillos` y `promociones`: `POST https://<sitio>/api/revalidar` con el encabezado `Authorization: Bearer <REVALIDAR_SECRETO>`.
6. Pon el Wi-Fi para clientes en `wifi_clientes`. Sin esa fila, el botón no aparece.
7. Da de alta al dueño con `supabase/agregar-personal.sql`. Él da de alta a los demás desde `/panel`, en Equipo. Los meseros entran en `/mesero`, cocina en `/cocina`, recepción y caja en `/mostrador`, y el gerente en todas.
8. Con el dominio definitivo, saca los QR de las mesas (abajo).
9. Haz un pedido de prueba para recoger y otro desde una mesa, y confirma que llegan a cocina.

### QR y NFC de las mesas

1. En el editor SQL de Supabase, corre la última consulta de `supabase/operar-mesas.sql` y exporta el resultado como CSV. Guárdalo en `codigos-qr/`, que no se sube al repositorio.
2. `npm run qr -- codigos-qr/<archivo>.csv https://<sitio>`
3. Imprime `codigos-qr/mesas.pdf`, con cuatro tarjetas por hoja carta. `codigos-qr/direcciones.txt` trae la dirección de cada mesa para grabar los NFC.

Si cambia el dominio, hay que imprimir y grabar todo otra vez.

### Pantalla del mesero

- Está en `/mesero`. El gerente entra ahí mismo: toca su nombre para asignar mesas, y puede anular cobros o cerrar con saldo.
- Los avisos llegan con la pantalla abierta. Con el celular bloqueado no suenan.
- **En el demo local**, con `npm run demo` corriendo, entra con `mesero@local.test`, `mesera@local.test` o `encargado@local.test` y la contraseña `solo-en-local`. Esas cuentas solo existen en la base en memoria.
- **Sin la pantalla:** `supabase/operar-mesas.sql` trae cómo abrir una mesa, ver avisos, cobrar y cerrar.
- **Para probar solo al cliente** en el demo local: `npm run mesa -- direccion 5` da la dirección de la mesa y `npm run mesa -- abrir 5` la abre. También `voy`, `atender`, `cobrar` y `cerrar`.

### Pantalla de cocina

- Está en `/cocina`, pensada para una tableta acostada. Suena con cada pedido nuevo y repite cada 30 segundos hasta que alguien toca "Empezar".
- Al recargar la página, el navegador la deja muda hasta el primer toque. El botón dice "Activar sonido" mientras no pueda sonar.
- Lo de una mesa lo entrega el mesero con "Servido". Lo de llevar y a domicilio se marca "Entregado" ahí mismo.
- Al tocar el encabezado de un pedido se puede regresar un paso. El gerente ve además el teléfono, la dirección y el total, y puede cancelar.
- Los pedidos de hace más de 18 horas ya no aparecen.
- **En el demo local** entra con `cocina@local.test` o `encargado@local.test`, con la misma contraseña.

### Mostrador: recepción y caja

- Está en `/mostrador`. Quien tiene el rol `mostrador` ve las dos partes; `recepcion` y `caja` ven solo la suya.
- **Recepción:** cada reservación llega con su mesa apartada y se puede cambiar. Si esa mesa sigue ocupada media hora antes, avisa y propone otra donde quepan. También confirma, anota por teléfono, da mesa, marca quién llegó o no vino y lleva la lista de espera. Al sentar a alguien se abre su cuenta con el anticipo ya abonado. Suena cuando entra una reservación por confirmar.
- **Lugares:** la página ofrece una hora solo si hay una mesa donde quepa el grupo. No junta mesas: un grupo más grande que la mesa más grande se anota por teléfono. Recepción puede pasarse si lo decide.
- Mientras ninguna mesa tenga asientos, se usa `negocio.cupo_por_hora`: cuántas personas con reservación caben por hora de llegada. Vacío es sin límite.
- **Caja:** cobra mesas y pedidos para llevar, y al final del turno compara lo contado con lo registrado. Es control interno, no factura ni punto de venta fiscal. Un corte no se puede cambiar. **Registrar gasto** resta el efectivo que sale del cajón (gas, hielo) con su motivo y el nombre de quien lo registró; se puede anular mientras la caja siga abierta y queda en la lista. El dueño los ve en `/panel`. Requiere la migración `20270101000000_gastos_caja.sql`.
- Cancelar una reservación con anticipo no devuelve el dinero: la pantalla recuerda hacerlo.

### Panel del dueño y el gerente

- Está en `/panel` y se actualiza cada minuto. El dueño ve todo. El gerente (en la base, el rol `encargado`) ve Menú, Equipo y Página, pero no ventas ni mesas. Menú, Equipo y Mi página requieren la migración `20270102000000_menu_equipo_pagina.sql`.
- **Menú:** categorías y platillos con precio, foto, lugar en la lista, agotado y oculto. Nada se borra, para conservar las ventas. Los cambios se ven en la página al momento. La foto se reduce en el navegador antes de subirla.
- **Equipo:** se da de alta con nombre, usuario y puesto, sin necesidad de correo. La contraseña temporal se muestra una sola vez y al entrar cada quien elige la suya. Quitar el acceso surte efecto al momento y se puede devolver. Solo el dueño nombra gerentes, y nadie nombra dueños desde ahí.
- **Mi página:** horario (hasta dos turnos por día), días cerrados, promociones, teléfono y dirección, textos, foto del lugar y Wi-Fi. Cerrar un día impide reservar, pero no cancela las reservaciones que ya había: el panel dice cuántas son.
- La foto de portada, los colores y el dominio los cambia Onvexa.
- Una venta cuenta desde que se pide, menos lo cancelado; por eso lo vendido y lo cobrado pueden ser distintos mientras hay mesas abiertas.
- **Mesas:** ahí se agregan, corrigen y desactivan, con número, asientos y zona, y se elige cuánto tiempo se aparta cada una (2, 3 o 4 horas, o todo el turno). La que no se puede reservar queda para quien llega sin reservación. El QR de una mesa nueva se genera con `npm run qr`.
- **Quién cobra las mesas:** meseros y caja, o solo caja. Con "Solo caja" el mesero no puede registrar cobros, el aviso de pago suena en `/mostrador` y el celular del cliente le dice que pase a la caja. El gerente y el dueño siempre pueden cobrar.
- "Descargar para el contador" baja un renglón por día del periodo elegido, para abrir en Excel.
- **Ventas de ejemplo:** `supabase/demo-ventas.sql` crea 8 semanas inventadas en un negocio demo. Se corre el mismo día del demo y se quita con su PARTE 1. Mientras existan, el panel lo avisa.
- **En el demo local** entra con `mostrador@local.test`, `recepcion@local.test`, `caja@local.test` o `dueno@local.test`, con la misma contraseña.

### Seguridad antes de abrir al público

- En Supabase, Authentication: desactiva el registro público, pide contraseñas de 12 caracteres o más y activa la verificación en dos pasos del dueño y del gerente.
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
