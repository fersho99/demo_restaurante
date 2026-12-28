-- Ejemplos para la cuenta por mesa. Se corre después de la migración 20261230000000 y de demo-menu-ampliado.sql.
-- Se puede repetir, por ejemplo el día del demo: deja lista una reservación de hoy y la mesa 7 con gente.

insert into public.wifi_clientes (red, clave) values ('Siete Sahuaros Clientes', 'mezquite2027')
on conflict (id) do nothing;

-- Asientos y zona de las 8 mesas. La 1 y la 2 quedan para quien llega sin reservación.
update public.mesas m set asientos = v.asientos, zona = n.zonas_reserva[least(v.zona, cardinality(n.zonas_reserva))], reservable = v.numero > 2
from (values (1, 2, 2), (2, 4, 2), (3, 4, 2), (4, 4, 2), (5, 6, 2), (6, 10, 2), (7, 6, 1), (8, 8, 1)) v(numero, asientos, zona), public.negocio n
where n.es_demo and m.numero = v.numero and m.asientos is null;
-- Las reservaciones que ya estaban reciben su mesa.
select privado.acomodar();

-- Reservación de hoy: su folio sale al final. Teléfono terminado en 0005, anticipo de $400.
insert into public.reservaciones (cliente_nombre, cliente_telefono, personas, fecha, hora, zona, aviso_version, clave_cliente, estado, anticipo, pago)
select 'Cliente Siete', '6620000005', 4, (now() at time zone n.zona_horaria)::date, '20:00', 'Terraza', 'demo-1', gen_random_uuid(), 'confirmada', 400, 'simulado'
from public.negocio n
where n.es_demo and not exists (
  select 1 from public.reservaciones r
  where r.cliente_telefono = '6620000005' and r.estado = 'confirmada' and r.fecha = (now() at time zone n.zona_horaria)::date);

-- Mesa 7 abierta, con dos personas y algo para compartir.
do $$
declare
  v_mesa   bigint;
  v_codigo text;
  v_ana    uuid := gen_random_uuid();
  v_beto   uuid := gen_random_uuid();
  v_caso   record;
begin
  select m.id, c.codigo into v_mesa, v_codigo from public.mesas m join public.mesa_codigos c on c.mesa_id = m.id where m.numero = 7;
  if not (select es_demo from public.negocio) or v_mesa is null
     or exists (select 1 from public.cuentas where mesa_id = v_mesa and estado = 'abierta') then return; end if;
  perform privado.abrir_mesa(v_mesa);
  perform public.mesa_unirse(v_codigo, v_ana, 'Ana');
  perform public.mesa_unirse(v_codigo, v_beto, 'Beto');
  for v_caso in
    select v_ana as llave, 'entregado' as estado, '[["nachos-gratinados",1,true],["agua-de-pina",1,false]]'::jsonb as platos
    union all select v_beto, 'en_cocina', '[["t-bone-rebanado",1,false],["toronjada-mineral",1,false]]'
  loop
    update public.pedidos set estado = v_caso.estado::public.estado_pedido
    where folio = (public.mesa_pedir(v_codigo, v_caso.llave, (
      select jsonb_build_object('clave_cliente', gen_random_uuid(), 'total_visto', sum(m.precio * (x ->> 1)::int),
        'partidas', jsonb_agg(jsonb_build_object('platillo_id', m.id, 'cantidad', (x ->> 1)::int, 'compartida', x -> 2)))
      from jsonb_array_elements(v_caso.platos) x join public.menu_publico m on m.slug = x ->> 0)) ->> 'folio')::bigint;
  end loop;
end;
$$;

select r.folio as folio_de_hoy, right(r.cliente_telefono, 4) as ultimos_4, r.anticipo
from public.reservaciones r, public.negocio n
where r.cliente_telefono = '6620000005' and r.estado = 'confirmada' and r.fecha = (now() at time zone n.zona_horaria)::date;
