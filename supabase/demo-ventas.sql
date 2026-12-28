-- Ventas y reservaciones INVENTADAS para enseñar el panel y el mostrador. Solo funciona en un negocio marcado como demo.
-- Se corre completo el mismo día del demo, después de demo-mesas.sql. Se puede repetir: borra las anteriores y las vuelve a hacer.
-- Crea 8 semanas de historia, más lo que falta de hoy y mañana: el panel solo cuenta lo que ya pasó, así que va creciendo solo.
-- Todo queda marcado con es_ejemplo y el panel avisa "Incluye ventas de ejemplo".
-- Para quitarlas antes de usar el sistema de verdad, corre solo la PARTE 1.

-- PARTE 1: quitar los ejemplos anteriores.
delete from public.cuenta_cobros b using public.cuentas k where k.id = b.cuenta_id and k.es_ejemplo;
delete from public.cuenta_cobros b using public.pedidos p where p.id = b.pedido_id and p.es_ejemplo;
delete from public.pedidos where es_ejemplo;
delete from public.cuentas where es_ejemplo;
delete from public.caja_turnos where es_ejemplo;
delete from public.lista_espera where es_ejemplo;
delete from public.reservaciones r where es_ejemplo and not exists (select 1 from public.cuentas k where k.reservacion_id = r.id);

-- PARTE 2: crear los ejemplos.
do $$
declare
  n         public.negocio;
  v_hoy     date;
  v_dia     date;
  v_abre    time;
  v_cierra  time;
  v_horas   integer[];
  v_hora    integer;
  v_t       timestamptz;
  v_min     numeric;
  v_mesas   bigint[];
  v_quien   uuid[];
  v_nombres text[];
  v_i       integer;
  v_cuenta  uuid;
  v_pedido  uuid;
  v_total   numeric;
  v_paga    numeric;
  v_estado  public.estado_pedido;
  v_forma   public.forma_pago;
  v_fuertes uuid[];
  v_extras  uuid[];
  v_ids     uuid[];
begin
  select * into n from public.negocio limit 1;
  if not n.es_demo then raise notice 'Este negocio no es un demo: no se creó nada.'; return; end if;
  perform setseed(0.42);
  v_hoy := (now() at time zone n.zona_horaria)::date;
  select array_agg(id order by numero) into v_mesas from public.mesas where activa;
  -- Los que ya tienen cuenta conservan su nombre; los demás son inventados.
  select array_agg(x.id order by x.orden, x.nombre), array_agg(x.nombre order by x.orden, x.nombre) into v_quien, v_nombres from (
    (select usuario_id as id, nombre, 0 as orden from public.personal where activo and rol::text = 'mesero' order by creado_en, nombre limit 3)
    union all
    select null, y.nombre, 1 from (values ('Luis'), ('Sofía'), ('Damián')) y(nombre)
    where not exists (select 1 from public.personal p where p.activo and p.rol::text = 'mesero' and p.nombre = y.nombre)) x;
  -- El orden decide qué se vende más.
  select array_agg(p.id order by md5(p.slug)) filter (where c.slug !~ 'bebida|acompanar|postre'),
         array_agg(p.id order by md5(p.slug)) filter (where c.slug ~ 'bebida|acompanar|postre')
  into v_fuertes, v_extras from public.platillos p join public.categorias c on c.id = p.categoria_id and c.activa where p.activo;
  if v_mesas is null or v_fuertes is null or v_extras is null then raise exception 'Faltan mesas o platillos: corre antes seed.sql y demo-menu-ampliado.sql.'; end if;

  for v_dia in select generate_series(v_hoy - 56, v_hoy + 1, interval '1 day')::date loop
    select min(abre), max(cierra) into v_abre, v_cierra from public.horarios where dia = extract(dow from v_dia);
    if v_abre is null then continue; end if;
    select array_agg(h) into v_horas from unnest(array[8,9,9,10,10,11,12,13,13,13,14,14,14,14,15,15,16,17,18,19,19,20,20,20,21,21,22]) h
    where h >= extract(hour from v_abre) and h < extract(hour from v_cierra);

    for v_i in 1 .. round((case extract(dow from v_dia) when 5 then 40 when 6 then 44 when 0 then 30 else 28 end) * (0.92 + random() * 0.16) * (1 + (v_dia - v_hoy) * 0.001)) loop
      v_hora := v_horas[1 + floor(random() * cardinality(v_horas))];
      v_t := (v_dia + make_time(v_hora, floor(random() * 60)::int, floor(random() * 60))) at time zone n.zona_horaria;
      v_estado := case when random() < 0.02 then 'cancelado' else 'entregado' end;
      v_forma := case when random() < 0.55 then 'tarjeta' else 'efectivo' end;
      v_cuenta := null;
      v_paga := 0;

      if random() < 0.72 then
        declare
          v_m integer := 1 + floor(random() * 1.35)::int;
        begin
          v_m := least(case when random() < 0.3 then 3 else v_m end, cardinality(v_nombres));
          insert into public.cuentas (mesa_id, estado, abierta_en, cerrada_en, saldo_al_cerrar, mesero_id, mesero_nombre, es_ejemplo)
          values (v_mesas[1 + floor(random() * cardinality(v_mesas))], 'cerrada', v_t - interval '6 minutes', v_t + interval '65 minutes', 0, v_quien[v_m], v_nombres[v_m], true)
          returning id into v_cuenta;
          if random() < 0.6 then
            insert into public.solicitudes (mesa_id, cuenta_id, tipo, estado, motivo, creado_en, en_camino_en, atendida_en, atendida_por)
            select mesa_id, id, 'ayuda', 'atendida', 'atencion', v_t + interval '25 minutes',
              v_t + interval '25 minutes' + make_interval(secs => (array[35, 60, 130])[v_m] + random() * 90), v_t + interval '32 minutes', mesero_id
            from public.cuentas where id = v_cuenta;
          end if;
        end;
      end if;

      -- Una mesa a veces vuelve a pedir.
      for v_vuelta in 1 .. case when v_cuenta is not null and random() < 0.35 then 2 else 1 end loop
        if v_vuelta = 2 then v_t := v_t + interval '22 minutes'; v_estado := 'entregado'; end if;
        insert into public.pedidos (estado, tipo_entrega, mesa_id, cuenta_id, cliente_nombre, cliente_telefono, direccion, subtotal, costo_envio, aviso_version, clave_cliente, creado_en, pago, es_ejemplo)
        select v_estado, e.tipo, k.mesa_id, v_cuenta,
          (array['Cliente de ejemplo', 'Ramona', 'Gilberto', 'Yolanda', 'Efraín', 'Dora'])[case when v_cuenta is null then 2 + floor(random() * 5)::int else 1 end],
          case when v_cuenta is null then '66200001' || lpad(floor(random() * 100)::text, 2, '0') end,
          case when e.tipo = 'domicilio' then 'Calle de ejemplo 12, Centro' end, 0, case when e.tipo = 'domicilio' then 40 else 0 end,
          'demo', gen_random_uuid(), v_t, case when v_cuenta is null then (case when random() < 0.5 then 'simulado' else 'pagado' end)::public.estado_pago else 'al_recibir' end, true
        from (select (case when v_cuenta is not null then 'mesa' when random() < 0.6 then 'recoger' else 'domicilio' end)::public.tipo_entrega as tipo) e
        left join public.cuentas k on k.id = v_cuenta
        returning id into v_pedido;

        v_ids := array[v_fuertes[1 + floor(power(random(), 1.7) * cardinality(v_fuertes))], v_extras[1 + floor(power(random(), 1.5) * cardinality(v_extras))]];
        if random() < 0.7 then v_ids := v_ids || v_fuertes[1 + floor(power(random(), 1.7) * cardinality(v_fuertes))]; end if;
        if random() < 0.6 then v_ids := v_ids || v_extras[1 + floor(power(random(), 1.5) * cardinality(v_extras))]; end if;
        insert into public.pedido_partidas (pedido_id, platillo_id, nombre_platillo, precio_unitario, cantidad)
        select v_pedido, p.id, p.nombre, p.precio, count(*) from unnest(v_ids) u(id) join public.platillos p on p.id = u.id group by p.id;
        update public.pedidos set subtotal = (select sum(importe) from public.pedido_partidas where pedido_id = v_pedido) where id = v_pedido returning total into v_total;

        -- El historial lo escribió un disparador con la hora de ahora.
        v_min := 8 + random() * 8 + case when v_hora in (14, 20) then random() * 9 else random() * 3 end;
        delete from public.pedido_eventos where pedido_id = v_pedido;
        insert into public.pedido_eventos (pedido_id, estado, creado_en)
        select v_pedido, e.estado::public.estado_pedido, v_t + make_interval(secs => (e.min * 60)::double precision)
        from (values ('recibido', 0::numeric), ('en_cocina', 1.5), ('listo', v_min), ('entregado', v_min + 2)) e(estado, min) where v_estado = 'entregado'
        union all select v_pedido, 'recibido', v_t where v_estado = 'cancelado'
        union all select v_pedido, 'cancelado', v_t + interval '4 minutes' where v_estado = 'cancelado';
        if v_estado <> 'cancelado' then v_paga := v_paga + v_total; end if;
      end loop;

      if v_paga > 0 and (v_cuenta is not null or exists (select 1 from public.pedidos where id = v_pedido and pago = 'pagado')) then
        insert into public.cuenta_cobros (cuenta_id, pedido_id, importe, forma_pago, cobrado_por, clave, creado_en)
        select v_cuenta, case when v_cuenta is null then v_pedido end, v_paga, v_forma, (select mesero_id from public.cuentas where id = v_cuenta), gen_random_uuid(),
          v_t + case when v_cuenta is null then interval '20 minutes' else interval '38 minutes' end;
      end if;
    end loop;

    -- Corte de los días que ya terminaron.
    if v_dia < v_hoy then
      insert into public.caja_turnos (abierto_en, fondo, cerrado_en, esperado_efectivo, esperado_tarjeta, contado_efectivo, contado_tarjeta, nota, es_ejemplo)
      select (v_dia + v_abre) at time zone n.zona_horaria, 1000, (v_dia + v_cierra + interval '20 minutes') at time zone n.zona_horaria, 1000 + s.e, s.t,
        1000 + s.e - case when v_dia = v_hoy - 1 then 50 when random() < 0.15 then 20 else 0 end, s.t, case when v_dia = v_hoy - 1 then 'Se dio mal un cambio' end, true
      from (select coalesce(sum(importe) filter (where forma_pago = 'efectivo'), 0) as e, coalesce(sum(importe) filter (where forma_pago = 'tarjeta'), 0) as t
        from public.cuenta_cobros where anulado_en is null and (creado_en at time zone n.zona_horaria)::date = v_dia) s;
    end if;
  end loop;

  -- Un cobro de ejemplo no entra al turno que esté abierto de verdad.
  update public.cuenta_cobros b set turno_id = null
  where turno_id is not null and (exists (select 1 from public.cuentas k where k.id = b.cuenta_id and k.es_ejemplo) or exists (select 1 from public.pedidos p where p.id = b.pedido_id and p.es_ejemplo));

  -- Reservaciones de hoy y mañana. Las que ya pasaron quedan como atendidas, menos una que no vino.
  insert into public.reservaciones (cliente_nombre, cliente_telefono, personas, fecha, hora, zona, aviso_version, clave_cliente, estado, anticipo, pago, origen, nota, llego_en, es_ejemplo)
  select r.nombre, '66200002' || lpad(row_number() over ()::text, 2, '0'), r.personas, d.fecha, r.hora::time, n.zonas_reserva[1 + r.zona % cardinality(n.zonas_reserva)], 'demo', gen_random_uuid(),
    (case when d.paso and r.nombre = 'Rosa' then 'no_vino' when d.paso then 'cumplida' else r.estado end)::public.estado_reservacion,
    case when r.origen = 'web' then r.personas * 100 else 0 end, case when r.origen = 'web' then 'simulado'::public.estado_pago end, r.origen, r.nota,
    case when d.paso and r.nombre <> 'Rosa' then d.momento end, true
  from (values
    ('Rosa', 2, '10:00', 0, 'confirmada', 'web', null), ('Pilar', 5, '13:30', 1, 'confirmada', 'telefono', 'Silla para bebé'), ('Julián', 4, '14:30', 0, 'confirmada', 'web', null),
    ('Teresa', 3, '15:00', 1, 'confirmada', 'web', null), ('Marcela', 6, '20:00', 0, 'pendiente', 'web', null), ('Ignacio', 12, '20:30', 1, 'pendiente', 'web', null),
    ('Octavio', 8, '20:00', 0, 'confirmada', 'telefono', 'Es cumpleaños'), ('Norma', 8, '20:30', 1, 'confirmada', 'web', null), ('Rubén', 9, '19:00', 0, 'confirmada', 'web', null),
    ('Elisa', 4, '19:30', 1, 'confirmada', 'web', null), ('Hugo', 2, '21:00', 0, 'confirmada', 'web', null)
  ) r(nombre, personas, hora, zona, estado, origen, nota)
  cross join lateral (select f.fecha, (f.fecha + r.hora::time) at time zone n.zona_horaria as momento, (f.fecha + r.hora::time) at time zone n.zona_horaria < now() as paso
    from (values (v_hoy), (v_hoy + 1)) f(fecha)) d
  where exists (select 1 from public.horarios h where h.dia = extract(dow from d.fecha) and r.hora::time >= h.abre and r.hora::time < h.cierra);

  update public.negocio set cupo_por_hora = 40 where es_demo and cupo_por_hora is null;
end;
$$;

select (select count(*) from public.pedidos where es_ejemplo) as pedidos_de_ejemplo, (select count(*) from public.reservaciones where es_ejemplo) as reservaciones_de_ejemplo;
