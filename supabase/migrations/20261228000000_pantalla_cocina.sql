-- Pantalla de cocina: ver los pedidos, avanzarlos, tachar platillos y marcar lo que se acabó.
-- Se corre una vez, después de 20261227000000.

alter table public.pedido_partidas add column hecha boolean not null default false;
comment on column public.pedido_partidas.hecha is 'Cocina ya lo tachó. Solo le sirve a cocina; no cambia el estado del pedido.';

-- Cancelar cambia lo que debe el cliente: desde ahora solo lo hace el encargado.
drop policy "personal cambia estado" on public.pedidos;
create policy "personal cambia estado" on public.pedidos for update to authenticated
  using ((select privado.es_personal()) and (estado <> 'cancelado' or (select privado.es_encargado())))
  with check ((select privado.es_personal()) and (estado <> 'cancelado' or (select privado.es_encargado())));

create function privado.exigir_cocina() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.personal
    where usuario_id = (select auth.uid()) and activo and rol::text in ('encargado', 'cocina')
  ) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  return (select auth.uid());
end;
$$;

-- Todo lo que ve cocina en una sola consulta. Lo de hace más de 18 horas es de otro turno y no se muestra.
create function public.cocina_estado() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_yo        uuid := privado.exigir_cocina();
  v_encargado boolean := privado.es_encargado();
begin
  return jsonb_build_object(
    'yo', (select jsonb_build_object('nombre', p.nombre, 'encargado', v_encargado) from public.personal p where p.usuario_id = v_yo),
    'pedidos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'folio', p.folio, 'estado', p.estado, 'entrega', p.tipo_entrega, 'mesa', m.numero,
        'nombre', case when p.cuenta_id is null or p.comensal_id is not null then p.cliente_nombre end,
        'notas', p.notas, 'con_mesero', p.cuenta_id is not null,
        'minutos', floor(extract(epoch from now() - p.creado_en) / 60)::int,
        'atienden', (
          select coalesce(jsonb_agg(x.nombre order by x.nombre), '[]')
          from public.mesero_mesas a join public.personal x on x.usuario_id = a.usuario_id and x.activo
          where a.mesa_id = p.mesa_id and p.cuenta_id is not null),
        'partidas', (
          select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'nombre', d.nombre_platillo, 'cantidad', d.cantidad, 'notas', d.notas,
            'compartida', d.compartida or (p.cuenta_id is not null and p.comensal_id is null), 'hecha', d.hecha) order by d.id), '[]')
          from public.pedido_partidas d where d.pedido_id = p.id),
        -- Datos del cliente y cobro: solo para el encargado.
        'contacto', case when v_encargado then jsonb_build_object(
          'telefono', p.cliente_telefono, 'direccion', p.direccion, 'total', p.total, 'pago', p.pago) end
      ) order by p.creado_en, p.folio), '[]')
      from public.pedidos p
      left join public.mesas m on m.id = p.mesa_id
      left join public.cuentas k on k.id = p.cuenta_id
      where p.creado_en > now() - interval '18 hours'
        and (p.estado in ('recibido', 'en_cocina') or (p.estado = 'listo' and k.estado is distinct from 'cerrada'))),
    'platillos', (
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'nombre', x.nombre, 'categoria', c.nombre, 'disponible', x.disponible)
        order by c.orden, x.orden, x.nombre), '[]')
      from public.platillos x join public.categorias c on c.id = x.categoria_id
      where x.activo and c.activa));
end;
$$;
comment on function public.cocina_estado() is 'Pedidos por preparar o entregar y platillos del menú. La pantalla la consulta cada pocos segundos.';

-- p_de es lo que se veía al tocar: si alguien más ya lo movió, no se mueve dos veces.
create function public.cocina_avanzar(p_pedido uuid, p_de public.estado_pedido, p_a public.estado_pedido) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cuenta uuid;
  v        public.pedidos;
begin
  perform privado.exigir_cocina();
  -- La cuenta se aparta primero, igual que en las funciones del mesero.
  select cuenta_id into v_cuenta from public.pedidos where id = p_pedido;
  if not found then raise exception 'pedido_invalido'; end if;
  perform 1 from public.cuentas where id = v_cuenta for update;
  select * into v from public.pedidos where id = p_pedido for update;
  if v.estado = p_a then return jsonb_build_object('repetido', true); end if;
  if v.estado is distinct from p_de then raise exception 'pedido_cambio'; end if;

  if p_a = 'cancelado' then
    if not privado.es_encargado() then raise exception 'solo_encargado' using errcode = '42501'; end if;
    if exists (select 1 from public.cuentas where id = v_cuenta and estado = 'cerrada') then raise exception 'cuenta_cerrada'; end if;
  elsif (p_de, p_a) in (('listo', 'entregado'), ('entregado', 'listo')) then
    -- Lo de una mesa lo entrega su mesero, desde su pantalla.
    if v_cuenta is not null then raise exception 'lo_lleva_mesero'; end if;
  elsif (p_de, p_a) not in (('recibido', 'en_cocina'), ('en_cocina', 'recibido'), ('en_cocina', 'listo'), ('listo', 'en_cocina')) then
    raise exception 'datos_invalidos';
  end if;
  update public.pedidos set estado = p_a where id = p_pedido;
  return jsonb_build_object('repetido', false);
end;
$$;

create function public.cocina_tachar(p_partida bigint, p_hecha boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_cocina();
  update public.pedido_partidas d set hecha = p_hecha
  from public.pedidos p
  where d.id = p_partida and p.id = d.pedido_id and p.estado = 'en_cocina';
end;
$$;

create function public.cocina_disponible(p_platillo uuid, p_disponible boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_cocina();
  update public.platillos set disponible = p_disponible where id = p_platillo and activo;
  if not found then raise exception 'platillo_no_existe'; end if;
end;
$$;
comment on function public.cocina_disponible(uuid, boolean) is 'Lo único del menú que cocina puede cambiar.';

revoke all on function privado.exigir_cocina() from public, anon, authenticated, service_role;
revoke all on function
  public.cocina_estado(), public.cocina_avanzar(uuid, public.estado_pedido, public.estado_pedido),
  public.cocina_tachar(bigint, boolean), public.cocina_disponible(uuid, boolean)
  from public, anon, authenticated, service_role;
grant execute on function
  public.cocina_estado(), public.cocina_avanzar(uuid, public.estado_pedido, public.estado_pedido),
  public.cocina_tachar(bigint, boolean), public.cocina_disponible(uuid, boolean)
  to authenticated;
