-- Pago antes de enviar, para que no lleguen a cocina pedidos que nadie va a recoger.
-- Por ahora es una simulación para el demo: no hay pasarela ni se guarda ningún dato de tarjeta.

create type public.estado_pago as enum ('al_recibir', 'simulado', 'pagado');

alter table public.pedidos add column pago public.estado_pago not null default 'al_recibir';
comment on column public.pedidos.pago is 'simulado: pago de demostración, no hubo cobro. pagado: reservado para cuando exista una pasarela real.';

alter table public.negocio
  add column pago_anticipado boolean not null default false,
  add constraint pago_solo_en_demo check (not pago_anticipado or es_demo);
comment on column public.negocio.pago_anticipado is 'Pide pagar los pedidos para recoger y a domicilio antes de enviarlos. Lo define Onvexa.';
comment on constraint pago_solo_en_demo on public.negocio is 'Un negocio real no puede operar con pagos simulados. Se quita al integrar una pasarela.';

create or replace function public.crear_pedido(datos jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  -- La red del restaurante y las redes celulares comparten IP entre muchos clientes: ese tope es alto.
  c_por_origen   constant integer := 20;
  c_por_telefono constant integer := 3;
  c_por_mesa     constant integer := 10;
  c_desde        constant timestamptz := now() - interval '10 minutes';
  v_origen       text := nullif(datos ->> 'origen', '');
  v_telefono     text := nullif(trim(datos ->> 'telefono'), '');
  v_resultado    jsonb;
  v_nuevo        boolean;
  v_simulado     boolean := false;
begin
  -- Reintentar un pedido ya guardado no cuenta.
  v_nuevo := not exists (select 1 from public.pedidos where clave_cliente = (datos ->> 'clave_cliente')::uuid);
  if v_nuevo then
    -- En fila: varios envíos al mismo tiempo no se saltan la cuenta.
    perform pg_advisory_xact_lock(hashtext('crear_pedido'));

    if (select count(*) from privado.envios where origen = v_origen and creado_en > c_desde) >= c_por_origen then
      raise exception 'demasiados_pedidos' using detail = 'origen';
    end if;
    if (select count(*) from public.pedidos
        where cliente_telefono = v_telefono and creado_en > c_desde and estado <> 'cancelado') >= c_por_telefono then
      raise exception 'demasiados_pedidos' using detail = 'telefono';
    end if;
    if datos ->> 'tipo_entrega' = 'mesa'
       and (select count(*) from public.pedidos p join public.mesas m on m.id = p.mesa_id
            where m.numero = (datos ->> 'mesa')::integer and p.creado_en > c_desde) >= c_por_mesa then
      raise exception 'demasiados_pedidos' using detail = 'mesa';
    end if;
  end if;

  -- En la mesa se paga en el restaurante; lo demás no entra a cocina sin pago.
  if v_nuevo and datos ->> 'tipo_entrega' <> 'mesa' and exists (select 1 from public.negocio where pago_anticipado) then
    if datos ->> 'pago' is distinct from 'simulado' then raise exception 'pago_requerido'; end if;
    v_simulado := true;
  end if;

  v_resultado := privado.guardar_pedido(datos);

  if v_simulado then
    update public.pedidos set pago = 'simulado' where id = (v_resultado ->> 'id')::uuid;
  end if;

  if v_origen is not null and not (v_resultado ->> 'repetido')::boolean then
    delete from privado.envios where creado_en < now() - interval '1 day';
    insert into privado.envios (origen) values (left(v_origen, 64));
  end if;
  return v_resultado;
end;
$$;

create or replace function public.consultar_pedido(token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'folio', p.folio, 'estado', p.estado, 'pago', p.pago, 'tipo_entrega', p.tipo_entrega, 'mesa', m.numero,
    'subtotal', p.subtotal, 'costo_envio', p.costo_envio, 'total', p.total, 'creado_en', p.creado_en,
    'partidas', (
      select jsonb_agg(jsonb_build_object('nombre', d.nombre_platillo, 'cantidad', d.cantidad,
        'importe', d.importe, 'notas', d.notas) order by d.id)
      from public.pedido_partidas d where d.pedido_id = p.id
    )
  )
  from public.pedidos p left join public.mesas m on m.id = p.mesa_id
  where p.token_seguimiento = token;
$$;
