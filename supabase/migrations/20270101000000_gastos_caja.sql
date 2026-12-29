-- Gastos pagados con efectivo del cajón (gas, hielo, un proveedor), y los asientos y la zona de cada mesa para el plano del mesero.
-- Un gasto se resta de lo que debe haber en el cajón y del corte. Se puede anular mientras la caja siga abierta, pero no se borra: queda quién lo registró y quién lo anuló.
-- Se corre una vez, después de 20261231000000.

create table public.caja_gastos (
  id             uuid primary key,
  turno_id       uuid not null references public.caja_turnos (id),
  importe        numeric(10, 2) not null check (importe > 0),
  motivo         text not null check (char_length(motivo) between 2 and 80),
  registrado_por uuid references auth.users (id) on delete set null,
  creado_en      timestamptz not null default now(),
  anulado_en     timestamptz,
  anulado_por    uuid references auth.users (id) on delete set null
);
comment on table public.caja_gastos is 'Efectivo que salió del cajón y en qué se fue. El id lo pone la pantalla, para que un reintento no lo registre dos veces.';
create index caja_gastos_turno_idx on public.caja_gastos (turno_id);
create index caja_gastos_fecha_idx on public.caja_gastos (creado_en);

create function privado.gastado(p_turno uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(importe), 0) from public.caja_gastos where turno_id = p_turno and anulado_en is null;
$$;

create function privado.nombre_de(p_usuario uuid) returns text
language sql stable security definer set search_path = '' as $$ select nombre from public.personal where usuario_id = p_usuario; $$;

-- ---------------------------------------------------------------------------
-- Caja
-- ---------------------------------------------------------------------------

create function public.caja_gasto(datos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_yo      uuid := privado.exigir_caja();
  v_id      uuid := (datos ->> 'clave')::uuid;
  v_importe numeric := round((datos ->> 'importe')::numeric, 2);
  v_motivo  text := trim(datos ->> 'motivo');
  v         public.caja_turnos;
begin
  if v_id is null or v_importe is null or v_importe <= 0 or v_motivo is null or char_length(v_motivo) not between 2 and 80 then raise exception 'datos_invalidos'; end if;
  -- Con el turno apartado, ni un corte ni otro gasto pueden colarse entre revisar y guardar.
  select * into v from public.caja_turnos where cerrado_en is null for update;
  if exists (select 1 from public.caja_gastos where id = v_id) then return; end if;
  if v.id is null then raise exception 'caja_cerrada'; end if;
  if v_importe > v.fondo + (select efectivo from privado.del_turno(v.id)) - privado.gastado(v.id) then raise exception 'sin_efectivo'; end if;
  insert into public.caja_gastos (id, turno_id, importe, motivo, registrado_por) values (v_id, v.id, v_importe, v_motivo, v_yo);
end;
$$;

create function public.caja_anular_gasto(p_gasto uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_yo    uuid := privado.exigir_caja();
  v_turno uuid := (select turno_id from public.caja_gastos where id = p_gasto);
begin
  if v_turno is null then raise exception 'gasto_invalido'; end if;
  perform 1 from public.caja_turnos where id = v_turno and cerrado_en is null for update;
  -- Después del corte ya se contó el dinero: cambiarlo movería un resultado que alguien firmó.
  if not found then raise exception 'caja_cerrada'; end if;
  update public.caja_gastos set anulado_en = now(), anulado_por = v_yo where id = p_gasto and anulado_en is null;
end;
$$;

create or replace function public.caja_corte(p_turno uuid, p_efectivo numeric, p_tarjeta numeric, p_nota text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_yo uuid := privado.exigir_caja();
  v    public.caja_turnos;
  t    record;
begin
  if p_efectivo is null or p_efectivo < 0 or p_tarjeta is null or p_tarjeta < 0 then raise exception 'datos_invalidos'; end if;
  select * into v from public.caja_turnos where id = p_turno for update;
  if not found then raise exception 'turno_invalido'; end if;
  if v.cerrado_en is not null then return; end if;
  select * into t from privado.del_turno(p_turno);
  update public.caja_turnos set cerrado_por = v_yo, cerrado_en = now(), esperado_efectivo = v.fondo + t.efectivo - privado.gastado(p_turno), esperado_tarjeta = t.tarjeta,
    contado_efectivo = p_efectivo, contado_tarjeta = p_tarjeta, nota = nullif(trim(p_nota), '') where id = p_turno;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lo que ve cada pantalla
-- ---------------------------------------------------------------------------

alter function public.mostrador_estado() set schema privado;
alter function privado.mostrador_estado() rename to mostrador_con_cobro;
create function public.mostrador_estado() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v       jsonb := privado.mostrador_con_cobro();
  v_turno uuid := (v #>> '{caja,turno,id}')::uuid;
begin
  if v_turno is null then return v; end if;
  return jsonb_set(v, '{caja,turno}', (v #> '{caja,turno}') || jsonb_build_object(
    'gastado', privado.gastado(v_turno),
    'gastos', (
      select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'importe', g.importe, 'motivo', g.motivo, 'hora', to_char(g.creado_en at time zone n.zona_horaria, 'HH24:MI'),
        'quien', privado.nombre_de(g.registrado_por), 'anulado', g.anulado_en is not null, 'anulo', privado.nombre_de(g.anulado_por)) order by g.creado_en desc), '[]')
      from public.caja_gastos g cross join public.negocio n where g.turno_id = v_turno)));
end;
$$;
comment on function public.mostrador_estado() is 'Reservaciones, lista de espera, cuentas por cobrar, turno de caja y sus gastos. La pantalla la consulta cada pocos segundos.';

alter function public.panel_estado() set schema privado;
alter function privado.panel_estado() rename to panel_con_cobro;
create function public.panel_estado() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v      jsonb := privado.panel_con_cobro();
  v_zona text := (select zona_horaria from public.negocio);
begin
  return jsonb_set(v, '{rangos}', (
    select jsonb_agg(x.r || jsonb_build_object('gastos', (
      select jsonb_build_object(
        'importe', coalesce(sum(g.importe) filter (where g.anulado_en is null), 0),
        'lista', coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'importe', g.importe, 'motivo', g.motivo, 'fecha', (g.creado_en at time zone v_zona)::date,
          'hora', to_char(g.creado_en at time zone v_zona, 'HH24:MI'), 'quien', privado.nombre_de(g.registrado_por),
          'anulado', g.anulado_en is not null, 'anulo', privado.nombre_de(g.anulado_por)) order by g.creado_en desc), '[]'))
      from public.caja_gastos g
      where g.creado_en >= ((v ->> 'hoy')::date - ((x.r ->> 'dias')::integer - 1))::timestamp at time zone v_zona)) order by x.orden)
    from jsonb_array_elements(v -> 'rangos') with ordinality x(r, orden)));
end;
$$;
comment on function public.panel_estado() is 'Ventas, servicio, gastos de caja, mesas y quién cobra. Solo para el dueño. No incluye datos de clientes.';

alter function public.mesero_estado() set schema privado;
alter function privado.mesero_estado() rename to mesero_con_cobro;
create function public.mesero_estado() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb := privado.mesero_con_cobro();
begin
  return jsonb_set(v, '{mesas}', (
    select coalesce(jsonb_agg(x.mesa || jsonb_build_object('asientos', m.asientos, 'zona', m.zona) order by x.orden), '[]')
    from jsonb_array_elements(v -> 'mesas') with ordinality x(mesa, orden) join public.mesas m on m.id = (x.mesa ->> 'id')::bigint));
end;
$$;
comment on function public.mesero_estado() is 'Mesas con su lugar en el plano, cuentas abiertas y avisos sin resolver. La pantalla la consulta cada pocos segundos.';

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

revoke all on public.caja_gastos from anon, authenticated;
grant all on public.caja_gastos to service_role;
-- Sin políticas: el personal solo llega por las funciones.
alter table public.caja_gastos enable row level security;

revoke all on function
  privado.gastado(uuid), privado.nombre_de(uuid), privado.mostrador_con_cobro(), privado.panel_con_cobro(), privado.mesero_con_cobro()
  from public, anon, authenticated, service_role;
revoke all on function
  public.caja_gasto(jsonb), public.caja_anular_gasto(uuid), public.mostrador_estado(), public.panel_estado(), public.mesero_estado()
  from public, anon, authenticated, service_role;
grant execute on function
  public.caja_gasto(jsonb), public.caja_anular_gasto(uuid), public.mostrador_estado(), public.panel_estado(), public.mesero_estado()
  to authenticated;
