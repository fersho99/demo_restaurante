-- El dueño elige quién cobra las mesas: meseros y caja, o solo caja.
-- Con "solo caja" el mesero no puede registrar cobros y el aviso de pago del cliente llega a caja, no a los meseros.
-- El encargado y el dueño siempre pueden cobrar. Un negocio que ya existe queda como estaba.

alter table public.negocio add column cobra_mesero boolean not null default true;
comment on column public.negocio.cobra_mesero is 'Falso: solo caja cobra las mesas.';

create function privado.solo_caja() returns boolean
language sql stable security definer set search_path = '' as $$ select not cobra_mesero from public.negocio; $$;

-- ---------------------------------------------------------------------------
-- Reglas
-- ---------------------------------------------------------------------------

create or replace function public.registrar_cobro(datos jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_yo uuid := privado.exigir_mesero();
begin
  if privado.solo_caja() and not privado.es_encargado() then raise exception 'solo_caja' using errcode = '42501'; end if;
  return privado.registrar_cobro(datos, v_yo);
end;
$$;

create or replace function public.atender_solicitud(p_solicitud bigint, p_estado text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_yo uuid := privado.exigir_mesero();
begin
  if privado.solo_caja() and exists (select 1 from public.solicitudes where id = p_solicitud and tipo = 'cobro') then
    raise exception 'solo_caja' using errcode = '42501';
  end if;
  return privado.atender_solicitud(p_solicitud, p_estado, v_yo);
end;
$$;

create function public.panel_cobro(p_mesero boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_dueno();
  if p_mesero is null then raise exception 'datos_invalidos'; end if;
  update public.negocio set cobra_mesero = p_mesero where true;
  -- Si un mesero ya iba a cobrar, el aviso vuelve a quedar pendiente para caja.
  if not p_mesero then
    update public.solicitudes set estado = 'pendiente', en_camino_en = null, atendida_por = null where tipo = 'cobro' and estado = 'en_camino';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lo que ve cada pantalla
-- ---------------------------------------------------------------------------

alter function public.mesa_estado(text, uuid) set schema privado;
alter function privado.mesa_estado(text, uuid) rename to mesa_base;
create function public.mesa_estado(p_codigo text, p_llave uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select privado.mesa_base(p_codigo, p_llave) || jsonb_build_object('en_caja', privado.solo_caja());
$$;

alter function public.mesero_estado() set schema privado;
alter function privado.mesero_estado() rename to mesero_base;
create function public.mesero_estado() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v      jsonb := privado.mesero_base();
  v_caja boolean := privado.solo_caja();
begin
  v := jsonb_set(v, '{yo,cobra}', to_jsonb(not v_caja or privado.es_encargado()));
  if not v_caja then return v; end if;
  return jsonb_set(v, '{avisos}', (
    select coalesce(jsonb_agg(a.aviso order by a.orden), '[]') from jsonb_array_elements(v -> 'avisos') with ordinality a(aviso, orden) where a.aviso ->> 'tipo' <> 'cobro'));
end;
$$;
comment on function public.mesero_estado() is 'Mesas, cuentas abiertas y avisos sin resolver. La pantalla la consulta cada pocos segundos.';

create or replace function public.mostrador_estado() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb := privado.mostrador_base();
begin
  if jsonb_typeof(v -> 'caja') = 'object' then
    v := jsonb_set(v, '{caja,solo_caja}', to_jsonb(privado.solo_caja()));
  end if;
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

alter function public.panel_estado() set schema privado;
alter function privado.panel_estado() rename to panel_con_sala;
create function public.panel_estado() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb := privado.panel_con_sala();
begin
  return v || jsonb_build_object('cobro', jsonb_build_object(
    'mesero', not privado.solo_caja(),
    'hay_caja', exists (select 1 from public.personal where activo and rol::text in ('caja', 'mostrador'))));
end;
$$;
comment on function public.panel_estado() is 'Ventas, servicio, mesas y quién cobra. Solo para el dueño. No incluye datos de clientes.';

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

revoke all on function
  privado.solo_caja(), privado.mesa_base(text, uuid), privado.mesero_base(), privado.panel_con_sala()
  from public, anon, authenticated, service_role;
revoke all on function
  public.mesa_estado(text, uuid), public.mesero_estado(), public.panel_estado(), public.panel_cobro(boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.mesa_estado(text, uuid) to service_role;
grant execute on function public.mesero_estado(), public.panel_estado(), public.panel_cobro(boolean) to authenticated;
