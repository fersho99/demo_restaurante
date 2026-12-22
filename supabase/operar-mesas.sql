-- Hacer el trabajo del mesero desde el editor SQL de Supabase, por si su pantalla (/mesero) no está disponible.
-- No es una migración. Copia y corre una sola instrucción a la vez, cambiando el número de mesa.

-- Abrir la mesa 5. El celular del cliente cambia solo en unos segundos.
select privado.abrir_mesa((select id from public.mesas where numero = 5));

-- Ver los avisos pendientes de todas las mesas.
select m.numero as mesa, s.tipo, s.motivo, s.estado, s.forma_pago, s.importe, s.paga_con, c.nombre as pide, s.creado_en
from public.solicitudes s join public.mesas m on m.id = s.mesa_id left join public.comensales c on c.id = s.comensal_id
where s.estado in ('pendiente', 'en_camino') order by s.creado_en;

-- Avisar "voy en camino" a todo lo pendiente de la mesa 5.
select privado.atender_solicitud(id, 'en_camino') from public.solicitudes
where mesa_id = (select id from public.mesas where numero = 5) and tipo <> 'abrir' and estado = 'pendiente';

-- Dar por atendida la ayuda de la mesa 5.
select privado.atender_solicitud(id, 'atendida') from public.solicitudes
where mesa_id = (select id from public.mesas where numero = 5) and tipo = 'ayuda' and estado in ('pendiente', 'en_camino');

-- Registrar los cobros que pidió la mesa 5 (cuando ya se recibió el dinero).
select privado.registrar_cobro(jsonb_build_object('clave', gen_random_uuid(), 'cuenta_id', cuenta_id, 'solicitud_id', id, 'importe', importe, 'forma_pago', forma_pago))
from public.solicitudes
where mesa_id = (select id from public.mesas where numero = 5) and tipo = 'cobro' and estado in ('pendiente', 'en_camino');

-- Cerrar la mesa 5. Con saldo pendiente responde "saldo_pendiente"; para cerrarla de todos modos cambia false por true.
select privado.cerrar_cuenta(id, false) from public.cuentas
where mesa_id = (select id from public.mesas where numero = 5) and estado = 'abierta';

-- Códigos para los QR. Exporta el resultado como CSV y úsalo con: npm run qr -- <archivo.csv> <dirección del sitio>
-- No lo subas al repositorio ni lo compartas.
select n.nombre as negocio, m.numero, m.nombre, c.codigo
from public.negocio n, public.mesas m join public.mesa_codigos c on c.mesa_id = m.id where m.activa order by m.numero;
