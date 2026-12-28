# Plan: cuenta de la mesa por QR o NFC

Estado: **etapas 1 (cliente) y 2 (mesero) construidas el 22 de diciembre de 2026**. Falta la etapa 3, con celulares reales. Las decisiones están al final.

El cliente escanea su mesa, pide y avisa cuando quiere pagar. El mesero abre la mesa, sirve, cobra y se acerca cuando lo llaman. **En esta página no se paga.**

## Dónde vive

En este mismo proyecto, como módulo nuevo. Usa el mismo menú, precios, promociones, agotados y base. En otra carpeta habría que mantener dos menús.

- Ruta propia: `/m/[codigo]`, sin la portada ni la barra del sitio, para que cargue rápido.
- Código: `src/modulos/mesa/` (cuenta, comensales, ayuda, cobro) y `src/app/m/[codigo]/`.
- Se reutilizan `menu` y `pedido` (cálculo de precios). El módulo `pago` no se usa aquí.
- Se activa por restaurante con una capacidad en `src/config/versiones.ts`.

## Recorrido del cliente

1. **Escanea** el QR o acerca el celular al NFC. Los dos abren la misma dirección, única de esa mesa.
2. **Pantalla de carga** con el logo, solo lo que tarde en abrir. Sin espera fingida.
3. **Mesa por abrir:** si el mesero aún no la abre, ve "Avisamos a tu mesero" y puede consultar el menú y el Wi-Fi. Al abrirse, la pantalla cambia sola.
4. **Inicio de la mesa:** "Mesa 5", y dos botones juntos: **Wi-Fi** y **Menú**. Abajo, fijos: Mi cuenta y Solicitar ayuda.
5. **Se une** con su nombre. Si ya hay alguien, ve quiénes están y entra a la misma cuenta.
6. **¿Tienes reservación?** Folio y últimos 4 dígitos del teléfono. El anticipo aparece como descuento.
7. **Menú** en lista: foto, nombre, descripción corta, precio y botón para agregar. Categorías fijas arriba.
8. **Envía a cocina** lo suyo. Puede pedir más veces; todo se suma a la cuenta.
9. **Mi cuenta:** lo de todos, separado por persona, con el estado de cada platillo.
10. **Pide la cuenta** al final y dice cómo va a pagar. El mesero cobra y cierra la mesa.

### Wi-Fi

Una página web no puede conectar el celular sola. Se muestra la red y la contraseña con un botón para copiarla. En el soporte de la mesa puede ir también un QR de Wi-Fi, que sí conecta al escanearlo con la cámara.

### Pedir la cuenta

El cliente toca "Quiero pagar" y elige:

- **Con qué:** efectivo o tarjeta. En efectivo puede decir con cuánto paga, para que le lleven cambio.
- **Qué paga:** toda la cuenta, solo lo suyo o partes iguales. La página calcula el importe; no cobra nada.

El mesero recibe el aviso con mesa, importe y forma de pago, para ir por el dinero o llevar la terminal. El cliente ve "Tu mesero va en camino con la terminal". El mesero registra el cobro y cierra la mesa cuando el saldo queda en cero.

- El anticipo de la reservación se descuenta una sola vez. En "lo mío" y "partes iguales" se reparte entre todos.
- Se puede seguir pidiendo aunque alguien ya haya pagado. Si la cuenta quedó en cero, lo nuevo se reparte aparte: nadie vuelve a deber lo que ya pagó.
- Con una sola persona no se pregunta qué va a pagar.

### Solicitar ayuda

Botón siempre visible con motivos rápidos: atención, cubiertos o servilletas, algo salió mal. El cliente ve "Avisamos a tu mesero" y luego "Ya va en camino". Una sola solicitud abierta por mesa y motivo, para que no se repita.

## Lado del mesero

Pantalla para celular en `/mesero`, con cuenta de personal. Código en `src/modulos/mesero/`.

- Sus mesas, con aviso y sonido cuando piden ayuda. Marca "voy" y "atendida".
- Si nadie responde en 2 minutos, avisa a todos los meseros y al encargado.
- Platillos listos para llevar, con sonido.
- Abrir, cambiar de mesa y cerrar cuentas; registrar pagos en efectivo o terminal.
- Agregar platillos para alguien o para toda la mesa.
- El encargado asigna qué mesas atiende cada mesero, anula cobros mal registrados y cierra con saldo pendiente.

Una mesa sin asignar le avisa a todos. La pantalla consulta cada 3.5 segundos y repite el sonido cada 30 mientras nadie atienda. **Límite:** con el celular bloqueado o la página cerrada no suena; por eso mantiene la pantalla encendida.

## Base de datos

El esquema solo crece; lo que ya usa el tablero no cambia.

| Tabla | Para qué |
|---|---|
| `mesa_codigos` | Código aleatorio en la dirección. En tabla aparte porque el público puede leer `mesas`. Se puede cambiar si se filtra |
| `wifi_clientes` | Red y contraseña. Solo se entregan con el código de una mesa |
| `cuentas` | Una abierta por mesa: apertura, estado, reservación ligada |
| `comensales` | Personas de la cuenta. Cada celular tiene su llave privada |
| `pedidos` + `cuenta_id`, `comensal_id` | Cada envío a cocina sigue siendo un pedido normal |
| `pedido_partidas` + `compartida` | Se reparte entre todos |
| `solicitudes` | Abrir mesa, ayuda o cobro: motivo, forma de pago, importe, estado y quién la atendió |
| `cuenta_cobros` | Lo que registra el mesero: importe, efectivo o terminal, y quién cobró |
| `mesero_mesas` | Asignación, y rol `mesero` en `personal` |

La base calcula totales, partes y saldo. El celular nunca manda importes que se crean sin revisar. Abrir, cobrar y cerrar solo lo puede hacer el personal.

## Riesgos y cómo se cubren

| Riesgo | Solución |
|---|---|
| Alguien guarda el enlace y pide desde su casa | El mesero acepta la mesa una vez al abrirse. El enlace deja de servir para pedir al cerrar la cuenta. **Queda un riesgo:** quien lo guardó puede entrar si la mesa está abierta con otros clientes. Se vería su nombre en la cuenta; si pasa, el encargado cambia el código |
| Entrar a la cuenta de otra mesa | Código aleatorio, no el número de mesa. `?mesa=5` se podía adivinar y ya se retiró |
| Usar el folio de otra reservación | Los folios son consecutivos: se pide también el teléfono. Solo sirve el mismo día y una vez |
| Se van sin pagar | El mesero ve el saldo pendiente de sus mesas |
| Clientes sin celular, sin batería o que no quieren usarlo | El mesero agrega a la misma cuenta desde su pantalla |
| Dos personas piden pagar lo mismo | La base avisa lo que ya está pedido o cobrado y muestra solo el saldo |
| Se cae la conexión | Reintentar no duplica pedidos ni pagos |

## QR y NFC

- **Tarjeta:** NTAG213 o NTAG215 (13.56 MHz). Con la dirección basta la más pequeña. Para mesas de metal, versión "on-metal".
- **No sirven** las de 125 kHz (EM, EM4100, TK4100): el celular no las detecta y no guardan una dirección.
- **Programarlas:** con el celular y una app como NFC Tools: Escribir, Agregar registro, URL, y acercar la tarjeta.
- **Bloquearlas** para que nadie las cambie, solo con la dirección definitiva. No se puede deshacer.
- **Dominio primero:** si cambia después, hay que reprogramar todas y reimprimir los QR.
- Siempre QR y NFC juntos: no todos los celulares tienen NFC o lo traen encendido.
- Los QR de todas las mesas salen listos para imprimir con `npm run qr` (ver README). La descarga desde una pantalla se hace con la del encargado.
- El NFC normal se puede copiar. Existe NTAG 424 DNA, que cambia la dirección en cada toque, pero con la aceptación del mesero no hace falta al inicio.

## Etapas

1. **Cliente:** base completa, código por mesa, QR, inicio, Wi-Fi, menú, unirse, enviar a cocina, cuenta compartida, reservación, ayuda y pedir la cuenta.
2. **Mesero:** abrir mesa, avisos, asignación, cobrar y cerrar.
3. **Pruebas:** varios celulares en una mesa, Android y iPhone, red lenta, NFC real.

## Funciones del mesero

Se llaman con la sesión del mesero (`supabase.rpc`). La base revisa que sea `mesero` o `encargado` activo.

| Función | Qué hace |
|---|---|
| `abrir_mesa(p_mesa)` | Abre la cuenta y atiende el aviso. Si ya estaba abierta, devuelve la misma |
| `atender_solicitud(p_solicitud, p_estado)` | `en_camino`, `atendida` o `cancelada`. Solo la ayuda se marca como `atendida`; abrir y cobrar se atienden con su función |
| `registrar_cobro(datos)` | `{cuenta_id, importe, forma_pago, clave, solicitud_id, comensal_id}`. `clave` es un UUID que se genera una vez por cobro y se repite al reintentar. `solicitud_id` y `comensal_id` son opcionales |
| `mesero_estado()` | Todo lo que muestra la pantalla: mesas, cuentas, avisos y, para el encargado, el equipo |
| `mesero_pedir(p_cuenta, datos)` | `{clave_cliente, comensal_id, total_visto, partidas}`. Sin `comensal_id` es para toda la mesa |
| `entregar_pedido(p_pedido)` | Lo marca como servido |
| `cambiar_mesa(p_cuenta, p_mesa)` | La mesa nueva debe estar libre. El código anterior les sigue sirviendo solo a quienes ya estaban en la cuenta |
| `anular_cobro(p_cobro)` | Solo encargado. El cobro se conserva marcado, pero ya no suma |
| `asignar_mesa(p_usuario, p_mesa, p_asignar)` | Solo encargado |
| `consultar_cuenta(p_cuenta)` | Total, anticipo, cobrado, saldo y lo que toca a cada persona |
| `cerrar_cuenta(p_cuenta, p_con_saldo)` | Con saldo pendiente solo la cierra el encargado, con `p_con_saldo = true` |
| `cambiar_codigo_mesa(p_mesa)` | Solo encargado. Hay que volver a imprimir el QR y grabar el NFC |

**Escuchar:** `INSERT` y `UPDATE` de `solicitudes` y `cuentas` por tiempo real. Los avisos sin resolver son los de `estado` `pendiente` o `en_camino`. `creado_en` sirve para avisar a todos después de 2 minutos.

**Errores:** `sin_permiso`, `solo_encargado`, `mesa_invalida`, `mesa_ocupada`, `cobro_invalido`, `cuenta_invalida`, `cuenta_cerrada`, `solicitud_invalida`, `solicitud_cerrada` (otro ya la atendió o el cliente la canceló), `solicitud_sin_resolver`, `excede_saldo` y `saldo_pendiente` (los dos traen el saldo en el detalle), `datos_invalidos`, `version_sin_mesas`.

## Fuera de esta entrega

Pagos en la página (ni simulados), factura, impresora de cocina, punto de venta, inventario y app para instalar.

## Decisiones aprobadas

1. El mesero abre la mesa.
2. La pantalla del mesero se hace en este proyecto, después de la del cliente. El tablero de cocina, el mostrador (recepción y caja) y el panel del dueño también se hacen aquí desde el 28 de diciembre.
3. Se paga al final. El cliente avisa si pagará en efectivo o con tarjeta; no hay pagos en la página por el momento.
4. Va en la versión Avanzado para el demo.
