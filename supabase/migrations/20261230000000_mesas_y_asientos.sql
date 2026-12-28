-- Mesas con asientos y zona, y reservaciones según las mesas que de verdad hay.
-- Se corre una vez, después de 20261229000000. Mientras ninguna mesa tenga asientos, todo sigue como antes (negocio.cupo_por_hora).

alter table public.mesas
  add column asientos   smallint check (asientos between 1 and 60),
  add column zona       text check (char_length(zona) <= 40),
  add column reservable boolean not null default true;
comment on column public.mesas.asientos is 'Cuántas personas caben. Sin este dato, la mesa no se ofrece para reservar.';
comment on column public.mesas.reservable is 'En falso, la mesa queda para quien llega sin reservación.';

alter table public.negocio
  add column reserva_minutos smallint not null default 180 check (reserva_minutos in (0, 120, 180, 240));
comment on column public.negocio.reserva_minutos is 'Cuánto se aparta la mesa de una reservación. 0: todo el turno, comida (hasta las 6 p.m.) o cena.';

create index reservaciones_mesa_idx on public.reservaciones (mesa_id, fecha) where mesa_id is not null;

-- ---------------------------------------------------------------------------
-- Qué mesa está libre y cuál se aparta
-- ---------------------------------------------------------------------------

create function privado.por_mesas() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.mesas where activa and reservable and asientos is not null);
$$;

-- Si dos reservaciones no pueden usar la misma mesa. El día del restaurante termina a las 5 a.m.
create function privado.chocan(a timestamp, b timestamp, p_minutos integer) returns boolean
language sql immutable set search_path = '' as $$
  select case when p_minutos > 0 then abs(extract(epoch from a - b)) < p_minutos * 60
    else abs(extract(epoch from a - b)) < 7200
      or ((a - interval '5 hours')::date = (b - interval '5 hours')::date
        and ((a - interval '5 hours')::time < '13:00') = ((b - interval '5 hours')::time < '13:00')) end;
$$;

-- Hasta cuándo se cuenta con que siga ocupada. Nadie sabe cuándo se van: mientras la cuenta siga abierta, por lo menos media hora más.
create function privado.ocupada_hasta(p_mesa bigint) returns timestamp
language sql stable security definer set search_path = '' as $$
  select greatest(k.abierta_en + make_interval(mins => coalesce(nullif(n.reserva_minutos, 0), 180)), now() + interval '30 minutes') at time zone n.zona_horaria
  from public.cuentas k cross join public.negocio n where k.mesa_id = p_mesa and k.estado = 'abierta';
$$;

create function privado.mesa_libre(p_mesa bigint, p_momento timestamp, p_excepto uuid default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(privado.ocupada_hasta(p_mesa) <= p_momento, true) and not exists (
    select 1 from public.reservaciones r cross join public.negocio n
    where r.mesa_id = p_mesa and r.id is distinct from p_excepto and r.estado::text in ('pendiente', 'confirmada')
      and r.fecha between p_momento::date - 1 and p_momento::date + 1 and privado.chocan(r.fecha + r.hora, p_momento, n.reserva_minutos));
$$;

-- La más chica donde quepan, para no gastar una grande. En la zona que prefieren, si ahí no sobran muchos asientos.
create function privado.mesa_para(p_momento timestamp, p_personas integer, p_zona text, p_excepto uuid default null) returns bigint
language sql stable security definer set search_path = '' as $$
  select m.id from public.mesas m
  where m.activa and m.reservable and m.asientos >= p_personas and privado.mesa_libre(m.id, p_momento, p_excepto)
  order by (m.zona is not distinct from p_zona and m.asientos <= greatest(p_personas + 2, 4)) desc, m.asientos, (m.zona is not distinct from p_zona) desc, m.numero
  limit 1;
$$;

-- Busca mesa a las reservaciones que se quedaron sin una.
create function privado.acomodar() returns void
language plpgsql security definer set search_path = '' as $$
declare r public.reservaciones;
begin
  if not privado.por_mesas() then return; end if;
  perform pg_advisory_xact_lock(hashtext('crear_reservacion'));
  for r in select x.* from public.reservaciones x cross join public.negocio n
    where x.mesa_id is null and x.estado::text in ('pendiente', 'confirmada') and x.fecha + x.hora > now() at time zone n.zona_horaria
    order by x.fecha, x.hora, x.creado_en for update of x skip locked
  loop
    update public.reservaciones set mesa_id = privado.mesa_para(r.fecha + r.hora, r.personas, r.zona, r.id) where id = r.id;
  end loop;
end;
$$;

create function privado.apartar_mesa() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.estado::text not in ('pendiente', 'confirmada') or not privado.por_mesas() then return new; end if;
  -- Un cambio entre pendiente y confirmada conserva su mesa.
  if tg_op = 'UPDATE' and old.estado::text in ('pendiente', 'confirmada') then return new; end if;
  perform pg_advisory_xact_lock(hashtext('crear_reservacion'));
  if new.mesa_id is null or not privado.mesa_libre(new.mesa_id, new.fecha + new.hora, new.id) then
    new.mesa_id := privado.mesa_para(new.fecha + new.hora, new.personas, new.zona, new.id);
  end if;
  return new;
end;
$$;
create trigger reservaciones_mesa before insert or update of estado on public.reservaciones
  for each row execute function privado.apartar_mesa();

-- Al cancelar o no venir, la mesa que se libera sirve para quien se quedó sin una.
create function privado.al_liberar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.acomodar();
  return null;
end;
$$;
create trigger reservaciones_acomodar after update of estado on public.reservaciones
  for each row when (old.estado in ('pendiente', 'confirmada') and new.estado in ('cancelada', 'no_vino')) execute function privado.al_liberar();

-- ---------------------------------------------------------------------------
-- Lo que se ofrece en la página
-- ---------------------------------------------------------------------------

-- El grupo más grande que cabe a esa hora. Vacío: no hay límite.
create or replace function privado.libres(p_fecha date, p_hora time) returns integer
language sql stable security definer set search_path = '' as $$
  select case
    when privado.por_mesas() then coalesce((
      select max(m.asientos) from public.mesas m where m.activa and m.reservable and m.asientos is not null and privado.mesa_libre(m.id, p_fecha + p_hora)), 0)::integer
    when n.cupo_por_hora is not null then greatest(0, n.cupo_por_hora - coalesce((
      select sum(r.personas) from public.reservaciones r
      where r.fecha = p_fecha and extract(hour from r.hora) = extract(hour from p_hora) and r.estado::text in ('pendiente', 'confirmada', 'cumplida')), 0))::integer end
  from public.negocio n;
$$;

create function public.horas_reserva(p_fecha date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'maximo', (select max(asientos) from public.mesas where activa and reservable),
    'lugares', coalesce((
      select jsonb_object_agg(to_char(h.hora, 'HH24:MI'), l.libres)
      from (select (time '00:00' + make_interval(mins => i * 30))::time as hora from generate_series(0, 47) i) h
      cross join lateral (select privado.libres(p_fecha, h.hora) as libres) l
      where privado.abre_a(p_fecha, h.hora) and l.libres is not null), '{}'));
$$;
comment on function public.horas_reserva(date) is 'Por cada media hora del día, cuántas personas caben juntas. Sin datos de clientes. Sustituye a cupo_reservas.';

-- ---------------------------------------------------------------------------
-- Recepción
-- ---------------------------------------------------------------------------

create or replace function public.recepcion_dar_mesa(p_reserva uuid, p_mesa bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.reservaciones;
begin
  perform privado.exigir_recepcion();
  -- Una a la vez, para que dos personas no aparten la misma mesa.
  perform 1 from public.mesas where id = p_mesa and activa for update;
  if p_mesa is not null and not found then raise exception 'mesa_invalida'; end if;
  select * into v from public.reservaciones where id = p_reserva for update;
  if not found then raise exception 'reservacion_invalida'; end if;
  if v.estado::text not in ('pendiente', 'confirmada') then raise exception 'reservacion_cambio'; end if;
  perform pg_advisory_xact_lock(hashtext('crear_reservacion'));
  -- Puede estar ocupada en este momento: recepción sabe si ya se van.
  if exists (select 1 from public.reservaciones r cross join public.negocio n where r.mesa_id = p_mesa and r.id <> v.id
      and r.estado::text in ('pendiente', 'confirmada') and r.fecha between v.fecha - 1 and v.fecha + 1
      and privado.chocan(r.fecha + r.hora, v.fecha + v.hora, n.reserva_minutos)) then
    raise exception 'mesa_apartada';
  end if;
  update public.reservaciones set mesa_id = p_mesa where id = v.id;
end;
$$;

alter function public.mostrador_estado() set schema privado;
alter function privado.mostrador_estado() rename to mostrador_base;

create function public.mostrador_estado() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb := privado.mostrador_base();
begin
  if jsonb_typeof(v -> 'recepcion') <> 'object' then return v; end if;
  return jsonb_set(v, '{recepcion}', (v -> 'recepcion') || jsonb_build_object(
    'por_mesas', privado.por_mesas(),
    'dura', (select reserva_minutos from public.negocio),
    'mesas', (
      select coalesce(jsonb_agg(x.mesa || jsonb_build_object('asientos', m.asientos, 'zona', m.zona, 'reservable', m.reservable,
        'hasta', to_char(privado.ocupada_hasta(m.id), 'YYYY-MM-DD"T"HH24:MI')) order by m.numero), '[]')
      from jsonb_array_elements(v -> 'recepcion' -> 'mesas') x(mesa) join public.mesas m on m.id = (x.mesa ->> 'id')::bigint)));
end;
$$;

-- ---------------------------------------------------------------------------
-- El dueño administra sus mesas
-- ---------------------------------------------------------------------------

alter function public.panel_estado() set schema privado;
alter function privado.panel_estado() rename to panel_base;

create function public.panel_estado() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb := privado.panel_base();
begin
  return v || jsonb_build_object('sala', (select jsonb_build_object(
    'zonas', n.zonas_reserva, 'dura', n.reserva_minutos,
    'mesas', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'numero', m.numero, 'nombre', m.nombre, 'asientos', m.asientos, 'zona', m.zona,
        'reservable', m.reservable, 'activa', m.activa) order by m.numero), '[]') from public.mesas m),
    'sin_mesa', (select count(*) from public.reservaciones r where r.mesa_id is null and r.estado::text in ('pendiente', 'confirmada')
      and r.fecha + r.hora > now() at time zone n.zona_horaria)) from public.negocio n));
end;
$$;
comment on function public.panel_estado() is 'Ventas, servicio y mesas. Solo para el dueño. No incluye datos de clientes.';

create function privado.exigir_dueno() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.tiene_rol('dueno') then raise exception 'sin_permiso' using errcode = '42501'; end if;
end;
$$;

-- Sin id es una mesa nueva; su código para el QR se crea solo. Una mesa no se borra, se desactiva: su historial se conserva.
create function public.panel_guardar_mesa(datos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v        public.mesas;
  v_id     bigint := (datos ->> 'id')::bigint;
  v_numero integer := (datos ->> 'numero')::integer;
  v_lugar  smallint := (datos ->> 'asientos')::smallint;
  v_activa boolean := (datos ->> 'activa')::boolean;
  v_nombre text := nullif(trim(datos ->> 'nombre'), '');
begin
  perform privado.exigir_dueno();
  if v_numero is null or v_lugar is null or v_activa is null or (datos ->> 'reservable')::boolean is null or char_length(v_nombre) > 40 then raise exception 'datos_invalidos'; end if;
  if (datos ->> 'zona') is null or not (datos ->> 'zona') = any (select unnest(zonas_reserva) from public.negocio) then raise exception 'zona_invalida'; end if;
  if v_id is not null then
    select * into v from public.mesas where id = v_id for update;
    if not found then raise exception 'mesa_invalida'; end if;
    if v.activa and not v_activa and exists (select 1 from public.cuentas where mesa_id = v_id and estado = 'abierta') then raise exception 'mesa_ocupada'; end if;
  end if;
  begin
    if v_id is null then
      insert into public.mesas (numero, nombre, asientos, zona, reservable, activa)
      values (v_numero, v_nombre, v_lugar, datos ->> 'zona', (datos ->> 'reservable')::boolean, v_activa);
    else
      update public.mesas set numero = v_numero, nombre = v_nombre, asientos = v_lugar, zona = datos ->> 'zona', reservable = (datos ->> 'reservable')::boolean, activa = v_activa
      where id = v_id;
    end if;
  exception when unique_violation then raise exception 'numero_repetido';
  end;
  -- Quien ya no cabe, o se quedó sin mesa, busca otra.
  if v_id is not null and (not v_activa or v_lugar < v.asientos) then
    update public.reservaciones r set mesa_id = null from public.negocio n
    where r.mesa_id = v_id and r.estado::text in ('pendiente', 'confirmada') and r.fecha + r.hora > now() at time zone n.zona_horaria and (not v_activa or r.personas > v_lugar);
  end if;
  perform privado.acomodar();
end;
$$;

-- Lo ya reservado conserva su mesa; el tiempo nuevo cuenta para lo que sigue.
create function public.panel_apartar(p_minutos integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_dueno();
  if p_minutos is null or p_minutos not in (0, 120, 180, 240) then raise exception 'datos_invalidos'; end if;
  update public.negocio set reserva_minutos = p_minutos where true;
  perform privado.acomodar();
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

revoke all on function
  privado.por_mesas(), privado.chocan(timestamp, timestamp, integer), privado.ocupada_hasta(bigint), privado.mesa_libre(bigint, timestamp, uuid),
  privado.mesa_para(timestamp, integer, text, uuid), privado.acomodar(), privado.apartar_mesa(), privado.al_liberar(), privado.exigir_dueno(),
  privado.mostrador_base(), privado.panel_base()
  from public, anon, authenticated, service_role;
revoke all on function
  public.horas_reserva(date), public.mostrador_estado(), public.panel_estado(), public.panel_guardar_mesa(jsonb), public.panel_apartar(integer)
  from public, anon, authenticated, service_role;
grant execute on function public.horas_reserva(date) to service_role;
grant execute on function public.mostrador_estado(), public.panel_estado(), public.panel_guardar_mesa(jsonb), public.panel_apartar(integer) to authenticated;
