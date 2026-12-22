-- Reservaciones de mesa. Igual que los pedidos: solo entran por la función, desde el servidor de la web.

create type public.estado_reservacion as enum ('pendiente', 'confirmada', 'cumplida', 'cancelada');

alter table public.negocio
  add column acepta_reservaciones boolean not null default true,
  add column zonas_reserva text[] not null default '{Terraza,Salón interior}',
  add column reserva_texto text not null default 'Elige la terraza o el salón climatizado. Si vienen en grupo, dinos cuántos son y les preparamos el lugar.',
  add constraint reservas_negocio check (
    char_length(reserva_texto) <= 300 and cardinality(zonas_reserva) between 1 and 4 and array_position(zonas_reserva, null) is null);
comment on column public.negocio.zonas_reserva is 'Opciones que elige el cliente al reservar, de una a cuatro.';

create table public.reservaciones (
  id                uuid primary key default gen_random_uuid(),
  folio             bigint generated always as identity unique,
  estado            public.estado_reservacion not null default 'pendiente',
  cliente_nombre    text not null check (char_length(cliente_nombre) between 2 and 80 and cliente_nombre !~ '[[:cntrl:]]'),
  cliente_telefono  text not null check (cliente_telefono ~ '^[2-9][0-9]{9}$'),
  personas          smallint not null check (personas between 1 and 100),
  fecha             date not null,
  hora              time not null,
  zona              text not null check (char_length(zona) between 1 and 40),
  aviso_aceptado_en timestamptz not null default now(),
  aviso_version     text not null,
  clave_cliente     uuid not null unique,
  creado_en         timestamptz not null default now(),
  actualizado_en    timestamptz not null default now()
);
comment on column public.reservaciones.personas is 'La web manda 2, 4, 6 u 8. El 8 significa "8 o más": hay que preguntar cuántos son.';
comment on column public.reservaciones.clave_cliente is 'La genera el navegador. Evita reservaciones duplicadas al reintentar.';
create index reservaciones_fecha_idx on public.reservaciones (fecha, hora);
create index reservaciones_recientes_idx on public.reservaciones (creado_en desc);

create trigger reservaciones_actualizado before update on public.reservaciones
  for each row execute function privado.marcar_actualizacion();

create function public.crear_reservacion(datos jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c_desde    constant timestamptz := now() - interval '10 minutes';
  v_negocio  public.negocio;
  v_reserva  public.reservaciones;
  v_clave    uuid := (datos ->> 'clave_cliente')::uuid;
  v_origen   text := nullif(datos ->> 'origen', '');
  v_telefono text := nullif(trim(datos ->> 'telefono'), '');
  v_fecha    date := (datos ->> 'fecha')::date;
  v_hora     time := (datos ->> 'hora')::time;
  v_ahora    timestamp;
  v_dia      integer;
begin
  if v_clave is null or v_fecha is null or v_hora is null then
    raise exception 'datos_invalidos';
  end if;

  -- En fila: varios envíos al mismo tiempo no se saltan la cuenta ni se duplican.
  perform pg_advisory_xact_lock(hashtext('crear_reservacion'));
  select * into v_reserva from public.reservaciones where clave_cliente = v_clave;
  if found then
    return jsonb_build_object('folio', v_reserva.folio, 'repetida', true);
  end if;

  select * into strict v_negocio from public.negocio;
  if v_negocio.version = 'basico' or not v_negocio.acepta_reservaciones then raise exception 'reservas_pausadas'; end if;
  if (datos ->> 'acepta_aviso')::boolean is not true then raise exception 'aviso_no_aceptado'; end if;
  if (datos ->> 'zona') is null or not (datos ->> 'zona') = any (v_negocio.zonas_reserva) then raise exception 'zona_invalida'; end if;

  v_ahora := now() at time zone v_negocio.zona_horaria;
  if v_fecha + v_hora <= v_ahora or v_fecha > v_ahora::date + 90 then raise exception 'fecha_invalida'; end if;
  v_dia := extract(dow from v_fecha);
  if not exists (
    select 1 from public.horarios h
    where (h.dia = v_dia and v_hora >= h.abre and (v_hora < h.cierra or h.cierra < h.abre))
       or (h.dia = (v_dia + 6) % 7 and h.cierra < h.abre and v_hora < h.cierra)
  ) then raise exception 'cerrado'; end if;

  if (select count(*) from privado.envios where origen = v_origen and creado_en > c_desde) >= 20
     or (select count(*) from public.reservaciones
         where cliente_telefono = v_telefono and creado_en > c_desde and estado <> 'cancelada') >= 3 then
    raise exception 'demasiadas_reservas';
  end if;

  insert into public.reservaciones (cliente_nombre, cliente_telefono, personas, fecha, hora, zona, aviso_version, clave_cliente)
  values (trim(datos ->> 'nombre'), v_telefono, (datos ->> 'personas')::smallint, v_fecha, v_hora, datos ->> 'zona', v_negocio.aviso_version, v_clave)
  returning * into v_reserva;

  if v_origen is not null then
    delete from privado.envios where creado_en < now() - interval '1 day';
    insert into privado.envios (origen) values (left(v_origen, 64));
  end if;
  return jsonb_build_object('folio', v_reserva.folio, 'repetida', false);
end;
$$;

revoke all on function public.crear_reservacion(jsonb) from public, anon, authenticated;
grant execute on function public.crear_reservacion(jsonb) to service_role;

revoke all on public.reservaciones from anon, authenticated;
grant all on public.reservaciones to service_role;
grant select, update (estado) on public.reservaciones to authenticated;
grant update (acepta_reservaciones, zonas_reserva, reserva_texto) on public.negocio to authenticated;

alter table public.reservaciones enable row level security;
create policy "personal ve reservaciones" on public.reservaciones
  for select to authenticated using ((select privado.es_personal()));
create policy "personal cambia el estado de reservaciones" on public.reservaciones
  for update to authenticated using ((select privado.es_personal())) with check ((select privado.es_personal()));

alter publication supabase_realtime add table public.reservaciones;
