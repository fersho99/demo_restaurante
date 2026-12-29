# Plantilla de restaurantes: diseño y contrato

La web del cliente ya está programada. Cómo arrancarla está en el [README](../README.md); de dónde salen las fotos, en [fotos.md](fotos.md).

- Esquema: `supabase/migrations/`, seis archivos que se aplican en orden, **antes** de publicar la web que los usa
- Datos de ejemplo: `supabase/seed.sql`, después `supabase/demo-menu-ampliado.sql` y al final `supabase/demo-mesas.sql`
- Boceto aprobado: `docs/boceto-pagina.html`

Marca ficticia del demo: Siete Sahuaros, asador en Hermosillo.

## Páginas

| Ruta | Qué hace | Acción principal | Básico | Avanzado |
|---|---|---|---|---|
| `/` | Portada con recorrido, menú, promociones, reservaciones, ubicación y horario | Agregar (en Básico, pedir por WhatsApp) | Sí, sin fotos, recorrido, promociones ni reservaciones | Sí |
| `/pedido` | Forma de entrega, datos, notas y aviso de privacidad | Enviar pedido | No | Sí |
| `/pedido/[token]` | Confirmación con folio, estado y resumen | Enviar por WhatsApp | No | Sí |
| `/m/[codigo]` | Cuenta de la mesa: Wi-Fi, menú, pedir, ver la cuenta, pedir ayuda y avisar cómo se va a pagar | Enviar a cocina | No | Sí |
| `/mesero` | Personal: avisos con sonido, mesas, agregar platillos, cobrar, cambiar y cerrar. Pide cuenta | Atender el aviso | No | Sí |
| `/cocina` | Personal: pedidos por preparar con sonido, platillos agotados y entrega de lo que no va a una mesa. Pide cuenta | Empezar o terminar un pedido | No | Sí |
| `/aviso-de-privacidad` | Texto del aviso | Ninguna | Sí | Sí |

El pedido se revisa en un panel que se abre sobre la página, con cantidades y notas por platillo. En celular, una barra inferior muestra el total mientras se elige.

Navegación:

- Básico: Menú, Ubicación.
- Avanzado: Menú, Promociones, Reservar, Ubicación y horario, Mi pedido.
- Premier: no se programa. Sucursales, hora de recogida, reportes y lealtad van solo en la presentación de ventas.

La versión se lee de `negocio.version`. No basta con ocultar enlaces: en Básico las rutas de pedido responden 404 y la base rechaza pedidos.

## Cómo viaja un pedido

1. El cliente arma el pedido. Se guarda en su teléfono, así que recargar no lo borra.
2. Al enviar, el servidor de la web llama a `crear_pedido`. La base calcula precios, revisa agotados, mesa y aviso, y guarda todo o nada.
3. El tablero lo recibe en tiempo real como `recibido`.
4. La pantalla de confirmación ofrece "Enviar por WhatsApp" con el mensaje ya escrito.

WhatsApp no se envía solo. Un enlace de WhatsApp siempre necesita que el cliente toque enviar; hacerlo automático requiere la API de WhatsApp Business, que tiene costo y trámite. El pedido ya está en el tablero aunque el cliente no toque ese botón.

### Mesa por QR

Cada mesa tiene un código al azar y su página, `/m/<código>`. Ahí se pide sin pagar en línea, porque el mesero cobra en la mesa. Ver "Cuenta por mesa". `?mesa=5` se retiró: cualquiera podía adivinarlo y pedir sin pagar. El sitio público ahora solo recibe pedidos para recoger y a domicilio.

### Agotado al momento

1. Cuando cambia el menú, un webhook de Supabase pide a la web regenerar la portada. No hay que volver a publicar el sitio ni hacer nada desde el tablero.
2. Las páginas ya abiertas vuelven a consultar disponibilidad y precio al regresar a la pestaña y al abrir el pedido.
3. `crear_pedido` tiene la última palabra: un platillo agotado nunca entra.

La portada también se regenera cada hora, para que cambien las promociones de un día a otro.

## Esquema

```mermaid
erDiagram
  categorias ||--o{ platillos : agrupa
  platillos ||--o{ promociones : tiene
  mesas ||--o{ pedidos : recibe
  mesas ||--|| mesa_codigos : se_abre_con
  mesas ||--o{ cuentas : tiene
  cuentas ||--o{ comensales : reune
  cuentas ||--o{ pedidos : suma
  comensales ||--o{ pedidos : pide
  mesas ||--o{ solicitudes : avisa
  cuentas ||--o{ cuenta_cobros : recibe
  reservaciones |o--o| cuentas : descuenta
  personal ||--o{ mesero_mesas : atiende
  pedidos ||--|{ pedido_partidas : contiene
  platillos ||--o{ pedido_partidas : aparece_en
  pedidos ||--|{ pedido_eventos : registra
  personal }o--|| auth_users : es
```

`negocio` (una sola fila) y `horarios` guardan los datos generales. Cada columna que no es obvia lleva su comentario en el SQL.

### Quién puede hacer qué

En pantalla, el rol `encargado` se llama gerente.

| | Visitante | Cocina | Gerente |
|---|---|---|---|
| Ver menú, horarios, mesas y promociones activas | Sí | Sí | Sí |
| Ver lo oculto | No | Sí | Sí |
| Editar menú, promociones, mesas, horarios y datos del negocio | No | No | Sí |
| Ver pedidos | Solo el suyo, con su token | Sí | Sí |
| Cambiar el estado de un pedido | No | Sí | Sí |
| Cancelar un pedido | No | No | Sí |
| Marcar un platillo agotado | No | Sí | Sí |
| Cambiar importes o borrar pedidos | No | No | No |
| Cambiar la versión contratada | No | No | No, lo hace Onvexa |

Tener cuenta no basta: el usuario debe estar en `personal` y activo.

## Contrato para el tablero

**Estados:** `recibido`, `en_cocina`, `listo`, `entregado`, `cancelado`. La base no obliga un orden, para poder corregir un toque equivocado. El orden lo marca la interfaz.

**Escuchar pedidos nuevos:** suscribirse a `INSERT` y `UPDATE` de `pedidos`. El aviso no trae las partidas; hay que pedirlas por `pedido_id`:

```ts
supabase.from("pedidos")
  .select("*, mesas(numero, nombre), pedido_partidas(*)")
  .not("estado", "in", "(entregado,cancelado)")
  .order("creado_en");
```

**Cambiar estado:** actualizar solo `estado`. Cualquier otra columna da error de permisos. El historial con hora y autor se llena solo en `pedido_eventos`.

```ts
supabase.from("pedidos").update({ estado: "en_cocina" }).eq("id", id);
```

**Agotado y oculto son distintos:** `disponible = false` lo muestra como agotado. `activo = false` lo quita del menú.

**Destacados (cambió el 22 de diciembre):** ya no existen las columnas `hero_*`. Para marcar `destacado = true` deben tener valor `foco_x`, `foco_y` y `foco_ancho`: el centro y el ancho del platillo dentro de la foto de portada, de 0 a 1. Si falta uno, la base responde con el error `destacado_completo`. En el tablero basta con que el encargado toque el platillo sobre la foto. La portada hace el recorrido con dos o más destacados disponibles.

**Portada y lugar:** `negocio` tiene `portada_url`, `portada_alt`, `lugar_url`, `lugar_alt` y `lugar_titulo`, editables por el encargado. `color_oscuro` y `color_acento` solo los cambia Onvexa.

**Fotos:** carpeta `menu` de Storage, máximo 5 MB, en webp, avif, png o jpeg.

**Conexión desde el navegador:** `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` solo existen en el servidor. El tablero las lee en un componente de servidor y se las pasa al de cliente. `SUPABASE_SECRET_KEY` nunca se pasa.

**Primer usuario:** se crea en Authentication y se agrega así:

```sql
insert into public.personal (usuario_id, nombre, rol) values ('<id del usuario>', 'Encargado demo', 'encargado');
```

**No llamar desde el tablero:** `crear_pedido` y `consultar_pedido` son del servidor de la web.

### Errores de `crear_pedido`

`platillo_agotado`, `platillo_no_existe`, `precio_cambio`, `mesa_invalida`, `sin_domicilio`, `cerrado`, `pedidos_pausados`, `aviso_no_aceptado`, `version_sin_pedidos`, `datos_invalidos`, `demasiados_pedidos`, `pago_requerido`.

### Validaciones que el tablero debe respetar

La base las rechaza con el nombre de la regla:

| Regla | Qué pide |
|---|---|
| `foto_platillo`, `foto_promocion`, `fotos_negocio` | Dirección `https://` o `/demo/`. La web solo muestra fotos del bucket `menu` |
| `precio_razonable` | Menor a $100,000 |
| `textos_platillo` | Nombre de 1 a 80 caracteres, descripción de hasta 300 |
| `textos_promocion` | Título de 1 a 80, descripción de hasta 200 |
| `nombre_categoria` | De 1 a 60 |
| `telefono_negocio` | 10 dígitos, sin lada de país |
| `numero_de_mesa` | Menor a 10,000 |
| `aviso_para_pedidos` | Aviso de privacidad de al menos 100 caracteres para recibir pedidos |

El nombre, la dirección y las notas los escribe cualquier persona: muéstralos siempre como texto, nunca como HTML. Si se exportan a Excel, antepón un apóstrofo a lo que empiece con `=`, `+`, `-` o `@`.

## Cuenta por mesa (nuevo, 22 de diciembre)

Migraciones `20261226000000_cuenta_por_mesa.sql` y `20261227000000_pantalla_mesero.sql`. El plan completo está en [plan-mesas.md](plan-mesas.md).

### Qué cambia para el tablero de cocina

Casi nada. Cada envío desde una mesa entra a `pedidos` como siempre, con `tipo_entrega = 'mesa'` y su `mesa_id`. La misma consulta y la misma suscripción siguen funcionando.

- **`pedidos.cuenta_id` y `comensal_id`:** una mesa puede mandar varios pedidos a la misma cuenta. Para agruparlos, usa `cuenta_id`, no la mesa. `cliente_nombre` trae quién lo pidió.
- **`pedido_partidas.compartida`:** el platillo es para toda la mesa. Conviene mostrarlo.
- **El cliente ve cada cambio de `estado`:** `en_cocina` aparece como "Preparándose", `listo` como "Listo para servir" y `entregado` como "En tu mesa".
- **Cancelar** solo puede hacerlo el encargado. Lo quita de la cuenta y corrige los cobros que estén pendientes.
- En una mesa, `pago` queda como `al_recibir`: el cobro se registra en `cuenta_cobros`, no en el pedido.
- **El mesero también manda pedidos:** entran igual, con `cuenta_id`. Sin `comensal_id` son para toda la mesa, y `cliente_nombre` dice "Mesa 5".
- **Si cambian de mesa,** se actualiza `mesa_id` en los pedidos que faltan servir. Conviene escuchar ese cambio.
- **`listo` le avisa al mesero** que pase por él. Al tocar "Servido", el pedido queda como `entregado`.
- **Rol nuevo `mesero` en `personal`:** ve pedidos y puede cambiar su estado, igual que cocina. No edita el menú.

### Pantalla de cocina (28 de diciembre)

Migración `20261228000000_pantalla_cocina.sql`. Código en `src/modulos/cocina/`. Se llaman con la sesión de la persona; la base revisa que sea `cocina` o `encargado` activo.

| Función | Qué hace |
|---|---|
| `cocina_estado()` | Pedidos por preparar o entregar y platillos del menú. Teléfono, dirección y total solo van al encargado |
| `cocina_avanzar(p_pedido, p_de, p_a)` | Mueve un pedido un paso, hacia adelante o hacia atrás. `p_de` evita que dos tabletas lo muevan dos veces |
| `cocina_tachar(p_partida, p_hecha)` | Tacha un platillo mientras se prepara. No cambia el estado |
| `cocina_disponible(p_platillo, p_disponible)` | Marca agotado o disponible. Es lo único del menú que cocina puede cambiar |

**Errores:** `sin_permiso`, `solo_encargado`, `pedido_invalido`, `pedido_cambio`, `lo_lleva_mesero`, `cuenta_cerrada`, `platillo_no_existe`, `datos_invalidos`.

### Quién puede hacer qué

| | Visitante | Cocina | Mesero | Gerente |
|---|---|---|---|---|
| Ver una cuenta | Solo con el código de su mesa, y desde la web | Sí | Sí | Sí |
| Abrir mesa, atender avisos y registrar cobros | No | No | Sí | Sí |
| Agregar platillos, cambiar de mesa y marcar servido | No | No | Sí | Sí |
| Anular un cobro mal registrado | No | No | No | Sí |
| Cerrar una cuenta en cero | No | No | Sí | Sí |
| Cerrar con saldo pendiente | No | No | No | Sí |
| Ver y cambiar códigos de mesa | No | No | No | Sí |
| Editar el Wi-Fi y asignar mesas | No | No | No | Sí |

Las tablas de cuentas no se escriben directo: solo cambian con las funciones. Las que empiezan con `mesa_` son del servidor de la web; no las llames desde el tablero.

## Menú, Equipo y Mi página (nuevo, 29 de diciembre)

Migración `20270102000000_menu_equipo_pagina.sql`. Código en `src/modulos/panel/`. Se llaman con la sesión de la persona; la base revisa el puesto.

| | Gerente | Dueño |
|---|---|---|
| Ver ventas, caja y mesas en `/panel` | No | Sí |
| Editar menú, promociones, horario, días cerrados, contacto, textos y Wi-Fi | Sí | Sí |
| Dar de alta meseros, cocina, recepción y caja | Sí | Sí |
| Dar de alta o cambiar gerentes | No | Sí |
| Dar de alta o cambiar dueños | No | No, lo hace Onvexa con `agregar-personal.sql` |

- Funciones: `panel_guardar_categoria`, `panel_guardar_platillo`, `panel_guardar_promocion`, `panel_guardar_horario`, `panel_cerrar_dia`, `panel_guardar_contacto`, `panel_guardar_local`, `panel_guardar_wifi`, `panel_revisar_alta`, `panel_alta`, `panel_guardar_persona` y `panel_pedir_clave`.
- **Usuario sin correo:** Supabase Auth pide uno, así que la cuenta se crea como `<usuario>@equipo.internal`, un dominio reservado que nadie puede registrar. No se envían correos.
- **Clave secreta:** solo crea la cuenta o cambia su contraseña, y siempre después de que la base revisó a quien lo pide.
- **Contraseña temporal:** `personal.clave_temporal` lo indica. Ninguna pantalla abre sesión hasta que la persona elige la suya.
- **Fotos:** `POST /panel/foto`. Se revisa el tamaño y el contenido del archivo, y el almacén revisa el puesto. Las fotos que se cambian no se borran del almacén.

## Seguridad

- **Mesas:** el código tiene 80 bits al azar y no aparece en ninguna consulta pública. Cada celular guarda una llave que la página no puede leer; la base solo conserva su huella. Al cerrar la cuenta, la llave deja de servir. Una reservación se puede intentar 5 veces por cuenta.
- **Mesero y cocina:** la sesión va en dos cookies que la página no puede leer y que solo viajan a su pantalla, `/mesero` o `/cocina`. Dura 16 horas. El servidor llama a la base con la sesión de la persona, nunca con la clave secreta. Quitarle el acceso en `personal` surte efecto al momento.
- **Pedidos masivos:** en 10 minutos se aceptan hasta 3 por teléfono, 10 por mesa y 20 por conexión. Ese último es alto porque los clientes comparten el Wi-Fi del local. No se guarda la IP, solo una huella cifrada que se borra al recibir pedidos del día siguiente.
- **Datos del cliente:** se validan en el servidor y otra vez en la base. Se quitan caracteres invisibles, y el nombre siempre queda en una línea.
- **Pedidos ajenos:** solo se ven con su llave aleatoria. Esa página no se guarda en caché ni se indexa.
- **Cabeceras:** política de contenido, HSTS, bloqueo de marcos y permisos del navegador, en `next.config.ts`. La política permite scripts en línea porque la página es estática; si algún día se agregan scripts de terceros, hay que declararlos ahí.
- **Puertos:** `npm run dev` y `npm run demo` solo se abren a la propia computadora. `npm run demo:telefono` abre la web a la red local, nunca la base.

Después de aprobarlo, el esquema solo crece: se agregan columnas o tablas, no se renombran ni se quitan.

## Reservaciones (nuevo, 22 de diciembre)

Migración `20261223000000_reservaciones.sql`. La web llama a `crear_reservacion` desde el servidor; nadie más puede insertar.

- **Para el tablero:** leer `reservaciones` ordenadas por `fecha, hora`, escuchar `INSERT` y `UPDATE` por tiempo real y cambiar el estado solo con las funciones de recepción (`recepcion_mover`, `recepcion_llego`); ya no se edita directo. Estados: `pendiente`, `confirmada`, `cumplida`, `no_vino`, `cancelada`. Todas entran como `pendiente`.
- `personas` es la cantidad exacta: de 1 a 20 en la página y hasta 100 desde recepción (antes, 8 significaba "8 o más").
- El encargado puede editar en `negocio`: `acepta_reservaciones` (en falso se oculta la sección), `zonas_reserva` (de una a cuatro) y `reserva_texto`.
- Se puede reservar desde hoy hasta 90 días, dentro del horario. La página ofrece cada media hora, hasta una hora antes de cerrar.
- Desde la migración `20261230000000`, cada reservación aparta una mesa (`reservaciones.mesa_id`): la más chica donde cabe el grupo. `mesas.asientos`, `mesas.zona` y `mesas.reservable` los edita el dueño en `/panel`, y `negocio.reserva_minutos` es cuánto se aparta. Una cuenta abierta cuenta como mesa ocupada aunque pase de ese tiempo. El restaurante sigue confirmando cada reservación.
- Desde la migración `20261231000000`, `negocio.cobra_mesero` dice si los meseros cobran o solo caja. Lo elige el dueño y lo hace cumplir la base.
- Desde la migración `20270101000000`, `caja_gastos` guarda el efectivo que sale del cajón durante un turno. El corte lo resta de lo esperado. Nadie escribe directo en la tabla: solo por las funciones `caja_gasto` y `caja_anular_gasto`.
- Sin asientos registrados se usa `negocio.cupo_por_hora`, que limita cuántas personas llegan por hora.
- **Anticipo** (migración `20261225000000_anticipo_reservaciones.sql`): con `negocio.anticipo_por_persona` mayor a cero, la reservación solo se guarda si el pago simulado pasa. El encargado edita ese monto y `anticipo_texto` (condiciones); solo funciona con `es_demo`.
- **Para el tablero:** mostrar `reservaciones.anticipo` y `pago` para descontarlo de la cuenta. El personal no puede cambiarlos.
- Errores: `reservas_pausadas`, `aviso_no_aceptado`, `zona_invalida`, `fecha_invalida`, `cerrado`, `demasiadas_reservas`, `datos_invalidos`, `anticipo_requerido` (el detalle trae el total).

## Pago antes de enviar (nuevo, 22 de diciembre)

Migración `20261224000000_pago_anticipado.sql`. **Es una simulación para el demo: no cobra y no pide datos de tarjeta.**

- Con `negocio.pago_anticipado` activo, los pedidos para recoger y a domicilio solo se guardan si el pago pasa. Si la tarjeta se rechaza, no llega nada a la base. En la mesa se paga al final, con el mesero.
- **Para el tablero:** mostrar `pedidos.pago`: `al_recibir` (falta cobrar), `simulado` (demo, no hubo cobro) o `pagado` (reservado para una pasarela real). El personal no puede cambiarlo.
- Solo se puede activar en un negocio con `es_demo`. Así un cliente real no opera con pagos falsos.
- `crear_pedido` agrega el error `pago_requerido`.
- **Falta para vender:** pasarela, confirmación del cobro por webhook, reembolsos y qué pasa si cancela el restaurante.

## Menú

La primera categoría muestra un platillo en grande y el resto en renglones; las de en medio se leen como carta, con la foto al pasar el cursor (en celular, en miniatura); la última va compacta.

## Portada

Una sola fotografía de la mesa llena la pantalla. Al bajar, la cámara se acerca a cada platillo destacado y muestra su nombre, precio y botón.

- La primera foto es ligera y aparece sin esperar al código. La versión con más detalle y la animación se cargan después.
- En celular el recorrido mide cerca de tres pantallas; en escritorio, cinco.
- Con movimiento reducido, o con menos de dos destacados, queda la portada fija.
- El nombre del restaurante ajusta su tamaño para llenar el ancho.
- El texto de los botones se elige solo, claro u oscuro, según el color del restaurante.
- Las promociones comparten la primera foto que tengan. La de hoy va primero. Las de otros días se anuncian, pero no se pueden agregar.

### Reglas de diseño para todas las pantallas

No usar: flechas en los botones, puntos entre palabras, etiquetas o pastillas arriba de los títulos, fondos crema, una palabra en cursiva en el título, destellos, todo en tarjetas, tarjetas con icono en fila, secciones numeradas, puntos verdes que parpadean, brillos borrosos detrás del título, bordes de color a la izquierda, secciones que aparecen al bajar, fondos de puntitos, datos inventados ni frases de dos palabras.

Fondo blanco, sin esquinas redondas, sombras ni líneas divisorias. Una sola acción fuerte por pantalla, en una barra de orilla a orilla; las demás van como texto subrayado. En las pantallas del personal, el rojo es lo que nadie ha atendido.

## Calendario

| Fecha | Entrega |
|---|---|
| 22 dic | Web programada y probada con la base local |
| 23 y 24 dic | Proyecto de Supabase, primera publicación y prueba en teléfonos reales |
| 26 al 28 dic | Envío del pedido, probado contra el tablero de cocina |
| 29 y 30 dic | Correcciones de la prueba en teléfonos y contenido definitivo |
| 31 dic y 2 ene | Repetir medición y accesibilidad ya publicado |
| 3 ene | Ensayo completo y correcciones |
| 4 ene | Demo |

## Fuera de alcance

Cobros reales en línea, Mercado Pago, inventario y punto de venta. El pago del demo es una simulación.
