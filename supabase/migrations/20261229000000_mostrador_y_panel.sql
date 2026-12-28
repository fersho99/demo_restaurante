-- Mostrador (recepción y caja) y panel del dueño.
-- Se corre una vez, después de 20261228000000. Lo que ya existía se conserva; solo se agregan columnas, tablas y funciones.

-- Quién entra a cada pantalla:
--   mostrador: recepción y caja. recepcion: solo reservaciones. caja: solo cobros. dueno: todo, y es el único que ve el panel.
alter type public.rol_personal add value 'mostrador';
alter type public.rol_personal add value 'recepcion';
alter type public.rol_personal add value 'caja';
alter type public.rol_personal add value 'dueno';
alter type public.estado_reservacion add value 'no_vino';

alter table public.negocio
  add column cupo_por_hora smallint check (cupo_por_hora between 1 and 2000);
comment on column public.negocio.cupo_por_hora is 'Cuántas personas con reservación pueden llegar en una misma hora. Vacío: sin límite.';
grant update (cupo_por_hora) on public.negocio to authenticated;

alter table public.reservaciones
  add column origen     text not null default 'web' check (origen in ('web', 'telefono')),
  add column nota       text check (char_length(nota) <= 200),
  add column mesa_id    bigint references public.mesas (id) on delete set null,
  add column llego_en   timestamptz,
  add column es_ejemplo boolean not null default false;
comment on column public.reservaciones.mesa_id is 'La mesa que les apartó recepción.';
comment on column public.reservaciones.llego_en is 'Ya están aquí. Si sigue sin sentarse, espera mesa.';
comment on column public.reservaciones.personas is 'Cuántas personas son.';
-- Los cambios de estado ahora pasan por las funciones de recepción, que revisan quién y desde qué estado.
drop policy "personal cambia el estado de reservaciones" on public.reservaciones;
revoke update (estado) on public.reservaciones from authenticated;

create table public.lista_espera (
  id          uuid primary key,
  nombre      text not null check (char_length(nombre) between 2 and 80 and nombre !~ '[[:cntrl:]]'),
  telefono    text check (telefono ~ '^[2-9][0-9]{9}$'),
  personas    smallint not null check (personas between 1 and 100),
  estado      text not null default 'esperando' check (estado in ('esperando', 'sentado', 'se_fue')),
  cuenta_id   uuid references public.cuentas (id) on delete set null,
  creado_en   timestamptz not null default now(),
  resuelto_en timestamptz,
  es_ejemplo  boolean not null default false
);
comment on table public.lista_espera is 'Quien llega sin reservación y todavía no tiene mesa.';
create index lista_espera_idx on public.lista_espera (creado_en) where estado = 'esperando';
create index lista_espera_cuenta_idx on public.lista_espera (cuenta_id);

create table public.caja_turnos (
  id                uuid primary key default gen_random_uuid(),
  abierto_por       uuid references auth.users (id) on delete set null,
  abierto_en        timestamptz not null default now(),
  fondo             numeric(10,2) not null check (fondo >= 0),
  cerrado_por       uuid references auth.users (id) on delete set null,
  cerrado_en        timestamptz,
  esperado_efectivo numeric(10,2),
  esperado_tarjeta  numeric(10,2),
  contado_efectivo  numeric(10,2) check (contado_efectivo >= 0),
  contado_tarjeta   numeric(10,2) check (contado_tarjeta >= 0),
  nota              text check (char_length(nota) <= 300),
  es_ejemplo        boolean not null default false,
  constraint corte_completo check (
    (cerrado_en is null) = (contado_efectivo is null) and (cerrado_en is null) = (contado_tarjeta is null)
    and (cerrado_en is null) = (esperado_efectivo is null) and (cerrado_en is null) = (esperado_tarjeta is null))
);
comment on table public.caja_turnos is 'Control interno de la caja. No es una factura ni sustituye la contabilidad.';
comment on column public.caja_turnos.fondo is 'Con cuánto efectivo empezó el cajón.';
create unique index caja_un_turno_idx on public.caja_turnos ((true)) where cerrado_en is null;
create index caja_turnos_cierre_idx on public.caja_turnos (cerrado_en desc);

-- Un cobro es de la cuenta de una mesa o de un pedido para llevar o a domicilio.
alter table public.cuenta_cobros
  alter column cuenta_id drop not null,
  add column pedido_id  uuid references public.pedidos (id) on delete restrict,
  add column turno_id   uuid references public.caja_turnos (id) on delete set null,
  add constraint cobro_de_algo check (num_nonnulls(cuenta_id, pedido_id) = 1);
create index cuenta_cobros_pedido_idx on public.cuenta_cobros (pedido_id);
create index cuenta_cobros_turno_idx on public.cuenta_cobros (turno_id);
create index cuenta_cobros_fecha_idx on public.cuenta_cobros (creado_en);
create index pedidos_fecha_idx on public.pedidos (creado_en);
comment on column public.pedidos.pago is 'al_recibir: falta cobrarlo. simulado: pago de demostración, no hubo cobro. pagado: la caja ya lo cobró.';

alter table public.cuentas
  add column mesero_id     uuid references auth.users (id) on delete set null,
  add column mesero_nombre text,
  add column es_ejemplo    boolean not null default false;
comment on column public.cuentas.mesero_id is 'A quién se le cuentan las ventas: quien la abrió, o quien atiende la mesa si la abrió recepción.';
comment on column public.cuentas.mesero_nombre is 'Copia del nombre: el historial no cambia si esa persona se va.';
create index cuentas_mesero_idx on public.cuentas (mesero_id);
alter table public.pedidos add column es_ejemplo boolean not null default false;

-- ---------------------------------------------------------------------------
-- Quién llama
-- ---------------------------------------------------------------------------

create function privado.tiene_rol(variadic p_roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.personal where usuario_id = (select auth.uid()) and activo and rol::text = any (p_roles));
$$;

-- El dueño puede lo mismo que el encargado.
create or replace function privado.es_encargado() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.personal where usuario_id = (select auth.uid()) and activo and rol::text in ('encargado', 'dueno'));
$$;
create or replace function privado.atiende_mesas() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.personal where usuario_id = (select auth.uid()) and activo and rol::text in ('encargado', 'dueno', 'mesero'));
$$;
create or replace function privado.exigir_cocina() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.tiene_rol('encargado', 'dueno', 'cocina') then raise exception 'sin_permiso' using errcode = '42501'; end if;
  return (select auth.uid());
end;
$$;
create function privado.exigir_recepcion() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.tiene_rol('encargado', 'dueno', 'mostrador', 'recepcion') then raise exception 'sin_permiso' using errcode = '42501'; end if;
  return (select auth.uid());
end;
$$;
create function privado.exigir_caja() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.tiene_rol('encargado', 'dueno', 'mostrador', 'caja') then raise exception 'sin_permiso' using errcode = '42501'; end if;
  return (select auth.uid());
end;
$$;

-- ---------------------------------------------------------------------------
-- De quién es cada venta y a qué turno entra cada cobro
-- ---------------------------------------------------------------------------

update public.cuentas k set mesero_id = p.usuario_id, mesero_nombre = p.nombre
from public.personal p where p.usuario_id = k.abierta_por;

create function privado.dar_mesero() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_quien public.personal;
begin
  if new.mesero_id is not null or new.mesero_nombre is not null then return new; end if;
  select * into v_quien from public.personal where usuario_id = new.abierta_por and activo and rol::text = 'mesero';
  if not found then
    -- La abrió recepción o el encargado: es de quien atiende la mesa, si es una sola persona.
    select p.* into v_quien from public.mesero_mesas a join public.personal p on p.usuario_id = a.usuario_id and p.activo
    where a.mesa_id = new.mesa_id
      and (select count(*) from public.mesero_mesas b join public.personal q on q.usuario_id = b.usuario_id and q.activo where b.mesa_id = new.mesa_id) = 1;
  end if;
  if v_quien.usuario_id is null then
    select * into v_quien from public.personal where usuario_id = new.abierta_por and activo and rol::text in ('encargado', 'dueno');
  end if;
  new.mesero_id := v_quien.usuario_id;
  new.mesero_nombre := v_quien.nombre;
  return new;
end;
$$;
create trigger cuentas_mesero before insert on public.cuentas for each row execute function privado.dar_mesero();

-- Si nadie la tenía, es del primer mesero que le agrega, le sirve o le cobra.
create function privado.tomar_cuenta() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_quien  uuid;
  v_cuenta uuid;
begin
  if tg_table_name = 'cuenta_cobros' then
    v_quien := new.cobrado_por;
    v_cuenta := new.cuenta_id;
  else
    v_quien := new.cambiado_por;
    select cuenta_id into v_cuenta from public.pedidos where id = new.pedido_id;
  end if;
  if v_quien is not null and v_cuenta is not null then
    update public.cuentas k set mesero_id = p.usuario_id, mesero_nombre = p.nombre
    from public.personal p
    where k.id = v_cuenta and k.mesero_id is null and k.mesero_nombre is null and p.usuario_id = v_quien and p.activo and p.rol::text = 'mesero';
  end if;
  return null;
end;
$$;
create trigger cobros_mesero after insert on public.cuenta_cobros for each row execute function privado.tomar_cuenta();
create trigger eventos_mesero after insert on public.pedido_eventos for each row execute function privado.tomar_cuenta();

create function privado.dar_turno() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.turno_id is null and new.creado_en > now() - interval '1 minute' then
    -- Compartido: si en ese momento se está haciendo el corte, el cobro espera y entra al turno siguiente.
    select id into new.turno_id from public.caja_turnos where cerrado_en is null for share;
  end if;
  return new;
end;
$$;
create trigger cobros_turno before insert on public.cuenta_cobros for each row execute function privado.dar_turno();

-- ---------------------------------------------------------------------------
-- Cupo de reservaciones
-- ---------------------------------------------------------------------------

create function privado.abre_a(p_fecha date, p_hora time) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.horarios h
    where (h.dia = extract(dow from p_fecha) and p_hora >= h.abre and (p_hora < h.cierra or h.cierra < h.abre))
       or (h.dia = (extract(dow from p_fecha)::int + 6) % 7 and h.cierra < h.abre and p_hora < h.cierra));
$$;

-- Lugares que quedan en esa hora. Vacío: no hay límite.
create function privado.libres(p_fecha date, p_hora time) returns integer
language sql stable security definer set search_path = '' as $$
  select case when n.cupo_por_hora is not null then greatest(0, n.cupo_por_hora - coalesce((
    select sum(r.personas) from public.reservaciones r
    where r.fecha = p_fecha and extract(hour from r.hora) = extract(hour from p_hora) and r.estado::text in ('pendiente', 'confirmada', 'cumplida')), 0))::integer end
  from public.negocio n;
$$;

-- Para la web: qué horas ya tienen reservaciones y cuánta gente cabe todavía. No dice de quién son.
create function public.cupo_reservas() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('fecha', x.fecha, 'hora', x.hora, 'libres', greatest(0, x.cupo - x.personas)) order by x.fecha, x.hora), '[]')
  from (
    select r.fecha, extract(hour from r.hora)::int as hora, sum(r.personas) as personas, n.cupo_por_hora as cupo
    from public.reservaciones r cross join public.negocio n
    where n.cupo_por_hora is not null and r.estado::text in ('pendiente', 'confirmada', 'cumplida')
      and r.fecha between (now() at time zone n.zona_horaria)::date and (now() at time zone n.zona_horaria)::date + 90
    group by 1, 2, n.cupo_por_hora) x;
$$;

-- Igual que antes, más el cupo.
create or replace function public.crear_reservacion(datos jsonb) returns jsonb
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
  v_personas integer := (datos ->> 'personas')::integer;
  v_libres   integer;
  v_ahora    timestamp;
  v_anticipo numeric;
begin
  if v_clave is null or v_fecha is null or v_hora is null then
    raise exception 'datos_invalidos';
  end if;

  -- En fila: varios envíos al mismo tiempo no se saltan la cuenta, no se duplican ni rebasan el cupo.
  perform pg_advisory_xact_lock(hashtext('crear_reservacion'));
  select * into v_reserva from public.reservaciones where clave_cliente = v_clave;
  if found then
    return jsonb_build_object('folio', v_reserva.folio, 'anticipo', v_reserva.anticipo, 'repetida', true);
  end if;

  select * into strict v_negocio from public.negocio;
  if v_negocio.version = 'basico' or not v_negocio.acepta_reservaciones then raise exception 'reservas_pausadas'; end if;
  if (datos ->> 'acepta_aviso')::boolean is not true then raise exception 'aviso_no_aceptado'; end if;
  if (datos ->> 'zona') is null or not (datos ->> 'zona') = any (v_negocio.zonas_reserva) then raise exception 'zona_invalida'; end if;

  v_ahora := now() at time zone v_negocio.zona_horaria;
  if v_fecha + v_hora <= v_ahora or v_fecha > v_ahora::date + 90 then raise exception 'fecha_invalida'; end if;
  if not privado.abre_a(v_fecha, v_hora) then raise exception 'cerrado'; end if;
  v_libres := privado.libres(v_fecha, v_hora);
  if v_personas > v_libres then raise exception 'sin_lugar' using detail = v_libres::text; end if;

  if (select count(*) from privado.envios where origen = v_origen and creado_en > c_desde) >= 20
     or (select count(*) from public.reservaciones
         where cliente_telefono = v_telefono and creado_en > c_desde and estado <> 'cancelada') >= 3 then
    raise exception 'demasiadas_reservas';
  end if;

  -- Al final: solo se pide pagar una reservación que sí se puede guardar. El detalle lleva el total vigente.
  v_anticipo := v_personas * v_negocio.anticipo_por_persona;
  if v_anticipo > 0 and (datos ->> 'pago' is distinct from 'simulado' or (datos ->> 'anticipo_visto')::numeric is distinct from v_anticipo) then
    raise exception 'anticipo_requerido' using detail = v_anticipo::text;
  end if;

  insert into public.reservaciones (cliente_nombre, cliente_telefono, personas, fecha, hora, zona, aviso_version, clave_cliente, anticipo, pago)
  values (trim(datos ->> 'nombre'), v_telefono, v_personas::smallint, v_fecha, v_hora, datos ->> 'zona', v_negocio.aviso_version, v_clave,
    coalesce(v_anticipo, 0), case when v_anticipo > 0 then 'simulado'::public.estado_pago end)
  returning * into v_reserva;

  if v_origen is not null then
    delete from privado.envios where creado_en < now() - interval '1 day';
    insert into privado.envios (origen) values (left(v_origen, 64));
  end if;
  return jsonb_build_object('folio', v_reserva.folio, 'anticipo', v_reserva.anticipo, 'repetida', false);
end;
$$;

-- Quien no vino no puede abonar su anticipo desde el celular sin que recepción lo reciba.
create or replace function public.mesa_usar_reservacion(p_codigo text, p_llave uuid, p_folio bigint, p_telefono text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_comensal public.comensales := privado.comensal_actual(p_codigo, p_llave);
  v_cuenta   public.cuentas;
  v_reserva  public.reservaciones;
  v_falla    text;
begin
  select * into strict v_cuenta from public.cuentas where id = v_comensal.cuenta_id;
  if (select count(*) from privado.intentos_reservacion where cuenta_id = v_cuenta.id) >= 5 then
    return jsonb_build_object('error', 'demasiados_intentos');
  end if;
  select * into v_reserva from public.reservaciones
  where folio = p_folio and right(cliente_telefono, 4) = p_telefono
    and fecha = (now() at time zone (select zona_horaria from public.negocio))::date
  for update;

  if v_reserva.id is null then
    insert into privado.intentos_reservacion (cuenta_id) values (v_cuenta.id);
    v_falla := 'reservacion_no_encontrada';
  elsif v_cuenta.reservacion_id = v_reserva.id then
    return jsonb_build_object('anticipo', v_reserva.anticipo, 'repetida', true);
  elsif v_cuenta.reservacion_id is not null then
    v_falla := 'cuenta_con_reservacion';
  elsif v_reserva.estado::text in ('cancelada', 'no_vino') then
    v_falla := 'reservacion_cancelada';
  elsif v_reserva.estado = 'cumplida' or exists (select 1 from public.cuentas where reservacion_id = v_reserva.id) then
    v_falla := 'reservacion_usada';
  elsif exists (select 1 from public.cuenta_cobros where cuenta_id = v_cuenta.id) then
    v_falla := 'cuenta_en_cobro';
  end if;
  if v_falla is not null then return jsonb_build_object('error', v_falla); end if;

  update public.cuentas set reservacion_id = v_reserva.id, anticipo = v_reserva.anticipo where id = v_cuenta.id;
  update public.reservaciones set estado = 'cumplida', llego_en = coalesce(llego_en, now()) where id = v_reserva.id;
  perform privado.recalcular_cobros(v_cuenta.id);
  return jsonb_build_object('anticipo', v_reserva.anticipo, 'repetida', false);
end;
$$;

-- ---------------------------------------------------------------------------
-- Recepción
-- ---------------------------------------------------------------------------

-- p_de es lo que se veía al tocar: si alguien más ya la movió, no se mueve dos veces.
create function public.recepcion_mover(p_reserva uuid, p_de text, p_a text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.reservaciones;
begin
  perform privado.exigir_recepcion();
  if p_a is null or p_a not in ('pendiente', 'confirmada', 'cancelada', 'no_vino') then raise exception 'datos_invalidos'; end if;
  select * into v from public.reservaciones where id = p_reserva for update;
  if not found then raise exception 'reservacion_invalida'; end if;
  if v.estado::text = p_a then return; end if;
  if v.estado::text is distinct from p_de or v.estado = 'cumplida' then raise exception 'reservacion_cambio'; end if;
  if p_a = 'no_vino' and v.fecha + v.hora > now() at time zone (select zona_horaria from public.negocio) then raise exception 'aun_no_es_hora'; end if;
  update public.reservaciones set estado = p_a::public.estado_reservacion where id = v.id;
end;
$$;

-- Por teléfono: queda confirmada y sin anticipo. Con forzar, recepción decide pasarse del cupo.
create function public.recepcion_anotar(datos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_negocio  public.negocio;
  v_fecha    date := (datos ->> 'fecha')::date;
  v_hora     time := (datos ->> 'hora')::time;
  v_personas smallint := (datos ->> 'personas')::smallint;
  v_libres   integer;
  v_ahora    timestamp;
begin
  perform privado.exigir_recepcion();
  if v_fecha is null or v_hora is null or v_personas is null then raise exception 'datos_invalidos'; end if;
  perform pg_advisory_xact_lock(hashtext('crear_reservacion'));
  if exists (select 1 from public.reservaciones where clave_cliente = (datos ->> 'clave')::uuid) then return; end if;
  select * into strict v_negocio from public.negocio;
  if (datos ->> 'zona') is null or not (datos ->> 'zona') = any (v_negocio.zonas_reserva) then raise exception 'zona_invalida'; end if;
  v_ahora := now() at time zone v_negocio.zona_horaria;
  if v_fecha + v_hora <= v_ahora or v_fecha > v_ahora::date + 90 then raise exception 'fecha_invalida'; end if;
  if not privado.abre_a(v_fecha, v_hora) then raise exception 'cerrado'; end if;
  v_libres := privado.libres(v_fecha, v_hora);
  if v_personas > v_libres and (datos ->> 'forzar')::boolean is not true then raise exception 'sin_lugar' using detail = v_libres::text; end if;
  insert into public.reservaciones (cliente_nombre, cliente_telefono, personas, fecha, hora, zona, nota, aviso_version, clave_cliente, estado, origen)
  values (trim(datos ->> 'nombre'), datos ->> 'telefono', v_personas, v_fecha, v_hora, datos ->> 'zona', nullif(trim(datos ->> 'nota'), ''),
    v_negocio.aviso_version, (datos ->> 'clave')::uuid, 'confirmada', 'telefono');
end;
$$;
comment on function public.recepcion_anotar(jsonb) is 'Quien contesta el teléfono informa del aviso de privacidad; aviso_version guarda cuál estaba vigente.';

create function public.recepcion_dar_mesa(p_reserva uuid, p_mesa bigint) returns void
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
  if exists (select 1 from public.reservaciones r where r.mesa_id = p_mesa and r.id <> v.id and r.fecha = v.fecha
      and r.estado::text in ('pendiente', 'confirmada') and abs(extract(epoch from r.hora - v.hora)) < 7200) then
    raise exception 'mesa_apartada';
  end if;
  update public.reservaciones set mesa_id = p_mesa where id = v.id;
end;
$$;

-- Con mesa, la abre a nombre de la reservación y abona el anticipo. Sin mesa, queda esperando.
create function public.recepcion_llego(p_reserva uuid, p_mesa bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_yo     uuid := privado.exigir_recepcion();
  v        public.reservaciones;
  v_cuenta jsonb;
begin
  select * into v from public.reservaciones where id = p_reserva for update;
  if not found then raise exception 'reservacion_invalida'; end if;
  if v.estado = 'cumplida' then return; end if;
  if v.estado = 'cancelada' then raise exception 'reservacion_cambio'; end if;
  if v.fecha <> (now() at time zone (select zona_horaria from public.negocio))::date then raise exception 'otro_dia'; end if;
  if p_mesa is null then
    update public.reservaciones set llego_en = coalesce(llego_en, now()), estado = 'confirmada' where id = v.id;
    return;
  end if;
  v_cuenta := privado.abrir_mesa(p_mesa, v_yo);
  if (v_cuenta ->> 'repetida')::boolean then raise exception 'mesa_ocupada'; end if;
  update public.cuentas set reservacion_id = v.id, anticipo = v.anticipo where id = (v_cuenta ->> 'cuenta_id')::uuid;
  update public.reservaciones set estado = 'cumplida', mesa_id = p_mesa, llego_en = coalesce(llego_en, now()) where id = v.id;
end;
$$;

create function public.recepcion_esperar(datos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_recepcion();
  insert into public.lista_espera (id, nombre, telefono, personas)
  values ((datos ->> 'clave')::uuid, trim(datos ->> 'nombre'), nullif(datos ->> 'telefono', ''), (datos ->> 'personas')::smallint)
  on conflict (id) do nothing;
end;
$$;

-- Sin mesa: ya no quiso esperar.
create function public.recepcion_sentar(p_espera uuid, p_mesa bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_yo     uuid := privado.exigir_recepcion();
  v        public.lista_espera;
  v_cuenta jsonb;
begin
  select * into v from public.lista_espera where id = p_espera for update;
  if not found then raise exception 'espera_invalida'; end if;
  if v.estado <> 'esperando' then return; end if;
  if p_mesa is not null then
    v_cuenta := privado.abrir_mesa(p_mesa, v_yo);
    if (v_cuenta ->> 'repetida')::boolean then raise exception 'mesa_ocupada'; end if;
  end if;
  update public.lista_espera set estado = case when p_mesa is null then 'se_fue' else 'sentado' end,
    cuenta_id = (v_cuenta ->> 'cuenta_id')::uuid, resuelto_en = now() where id = v.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Caja
-- ---------------------------------------------------------------------------

create function public.caja_cobrar_cuenta(datos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo uuid := privado.exigir_caja();
begin
  perform privado.registrar_cobro(datos, v_yo);
end;
$$;

create function public.caja_cerrar_cuenta(p_cuenta uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo uuid := privado.exigir_caja();
begin
  perform privado.cerrar_cuenta(p_cuenta, false, v_yo);
end;
$$;

-- Lo que no es de una mesa se cobra completo.
create function public.caja_cobrar_pedido(p_pedido uuid, p_forma public.forma_pago, p_clave uuid, p_total numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_yo uuid := privado.exigir_caja();
  v    public.pedidos;
begin
  select * into v from public.pedidos where id = p_pedido for update;
  if not found or v.cuenta_id is not null or p_clave is null or p_forma is null then raise exception 'pedido_invalido'; end if;
  if exists (select 1 from public.cuenta_cobros where clave = p_clave and pedido_id = p_pedido) then return; end if;
  if v.estado = 'cancelado' then raise exception 'pedido_cancelado'; end if;
  if v.pago <> 'al_recibir' then raise exception 'ya_pagado'; end if;
  if v.total is distinct from p_total then raise exception 'pedido_cambio'; end if;
  insert into public.cuenta_cobros (pedido_id, importe, forma_pago, cobrado_por, clave) values (v.id, v.total, p_forma, v_yo, p_clave);
  update public.pedidos set pago = 'pagado' where id = v.id;
end;
$$;

create function public.caja_entregar(p_pedido uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_caja();
  update public.pedidos set estado = 'entregado' where id = p_pedido and cuenta_id is null and estado = 'listo';
end;
$$;

-- El encargado corrige un cobro mal registrado, de una mesa o de un pedido.
create or replace function privado.anular_cobro(p_cobro uuid, p_usuario uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cuenta uuid;
  v_pedido uuid;
begin
  select c.cuenta_id, c.pedido_id into v_cuenta, v_pedido from public.cuenta_cobros c where c.id = p_cobro;
  if not found then raise exception 'cobro_invalido'; end if;
  if v_pedido is not null then
    perform 1 from public.pedidos where id = v_pedido for update;
  else
    perform 1 from public.cuentas where id = v_cuenta and estado = 'abierta' for update;
    if not found then raise exception 'cuenta_cerrada'; end if;
  end if;
  update public.cuenta_cobros set anulado_en = now(), anulado_por = p_usuario where id = p_cobro and anulado_en is null;
  if not found then return jsonb_build_object('repetido', true); end if;
  if v_pedido is not null then
    update public.pedidos set pago = 'al_recibir' where id = v_pedido;
  else
    update public.cuentas set saldado_folio = null where id = v_cuenta;
    update public.cuenta_cobros set saldado = false where cuenta_id = v_cuenta;
    perform privado.recalcular_cobros(v_cuenta);
  end if;
  return jsonb_build_object('repetido', false);
end;
$$;

create function privado.del_turno(p_turno uuid, out efectivo numeric, out tarjeta numeric)
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(importe) filter (where forma_pago = 'efectivo'), 0), coalesce(sum(importe) filter (where forma_pago = 'tarjeta'), 0)
  from public.cuenta_cobros where turno_id = p_turno and anulado_en is null;
$$;

create function public.caja_abrir(p_fondo numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_yo    uuid := privado.exigir_caja();
  v_turno uuid;
begin
  if p_fondo is null or p_fondo < 0 then raise exception 'datos_invalidos'; end if;
  perform pg_advisory_xact_lock(hashtext('caja_turno'));
  if exists (select 1 from public.caja_turnos where cerrado_en is null) then raise exception 'caja_abierta'; end if;
  insert into public.caja_turnos (abierto_por, fondo) values (v_yo, p_fondo) returning id into v_turno;
  -- Lo cobrado desde el último corte, con la caja sin abrir, entra a este turno.
  update public.cuenta_cobros set turno_id = v_turno
  where turno_id is null and creado_en > greatest(now() - interval '18 hours', (select max(cerrado_en) from public.caja_turnos))
    and creado_en <= now()
    and not exists (select 1 from public.cuentas k where k.id = cuenta_id and k.es_ejemplo)
    and not exists (select 1 from public.pedidos p where p.id = pedido_id and p.es_ejemplo);
end;
$$;

create function public.caja_corte(p_turno uuid, p_efectivo numeric, p_tarjeta numeric, p_nota text) returns void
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
  update public.caja_turnos set cerrado_por = v_yo, cerrado_en = now(), esperado_efectivo = v.fondo + t.efectivo, esperado_tarjeta = t.tarjeta,
    contado_efectivo = p_efectivo, contado_tarjeta = p_tarjeta, nota = nullif(trim(p_nota), '') where id = p_turno;
end;
$$;

-- ---------------------------------------------------------------------------
-- Todo lo que ve el mostrador en una sola consulta. Cada parte solo le llega a quien le toca.
-- ---------------------------------------------------------------------------

create function public.mostrador_estado() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_yo        uuid := (select auth.uid());
  v_recepcion boolean := privado.tiene_rol('encargado', 'dueno', 'mostrador', 'recepcion');
  v_caja      boolean := privado.tiene_rol('encargado', 'dueno', 'mostrador', 'caja');
  v_negocio   public.negocio;
  v_ahora     timestamp;
begin
  if not (v_recepcion or v_caja) then raise exception 'sin_permiso' using errcode = '42501'; end if;
  select * into strict v_negocio from public.negocio;
  v_ahora := now() at time zone v_negocio.zona_horaria;
  return jsonb_build_object(
    'yo', (select jsonb_build_object('nombre', p.nombre, 'encargado', privado.es_encargado()) from public.personal p where p.usuario_id = v_yo),
    'recepcion', case when v_recepcion then jsonb_build_object(
      'hoy', v_ahora::date, 'cupo', v_negocio.cupo_por_hora,
      'reservas', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', r.id, 'folio', r.folio, 'estado', r.estado, 'nombre', r.cliente_nombre, 'telefono', r.cliente_telefono, 'personas', r.personas,
          'fecha', r.fecha, 'hora', to_char(r.hora, 'HH24:MI'), 'zona', r.zona, 'nota', r.nota, 'anticipo', r.anticipo, 'origen', r.origen,
          'mesa_id', r.mesa_id, 'mesa', m.numero,
          'espera', case when r.llego_en is not null and r.estado <> 'cumplida' then floor(extract(epoch from now() - r.llego_en) / 60)::int end,
          'tarde', floor(extract(epoch from v_ahora - (r.fecha + r.hora)) / 60)::int
        ) order by r.fecha, r.hora, r.folio), '[]')
        from public.reservaciones r left join public.mesas m on m.id = r.mesa_id
        where r.fecha between v_ahora::date and v_ahora::date + 90 and r.estado <> 'cancelada'),
      'lista', (
        select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'nombre', l.nombre, 'telefono', l.telefono, 'personas', l.personas,
          'espera', floor(extract(epoch from now() - l.creado_en) / 60)::int) order by l.creado_en), '[]')
        from public.lista_espera l where l.estado = 'esperando' and l.creado_en > now() - interval '12 hours'),
      'mesas', (
        select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'numero', m.numero, 'nombre', m.nombre,
          'ocupada', exists (select 1 from public.cuentas k where k.mesa_id = m.id and k.estado = 'abierta'),
          'apartada', (select to_char(min(r.hora), 'HH24:MI') from public.reservaciones r
            where r.mesa_id = m.id and r.fecha = v_ahora::date and r.estado::text in ('pendiente', 'confirmada'))) order by m.numero), '[]')
        from public.mesas m where m.activa)) end,
    'caja', case when v_caja then jsonb_build_object(
      'cuentas', (
        select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'mesa', m.numero, 'mesero', k.mesero_nombre,
          'minutos', floor(extract(epoch from now() - k.abierta_en) / 60)::int,
          'total', t.total, 'anticipo', t.anticipo, 'cobrado', t.cobrado, 'saldo', t.saldo,
          'piden', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'quien', c.nombre, 'importe', s.importe, 'forma', s.forma_pago, 'paga_con', s.paga_con) order by s.id), '[]')
            from public.solicitudes s left join public.comensales c on c.id = s.comensal_id
            where s.cuenta_id = k.id and s.tipo = 'cobro' and s.estado in ('pendiente', 'en_camino'))) order by m.numero), '[]')
        from public.cuentas k join public.mesas m on m.id = k.mesa_id cross join lateral privado.totales(k.id) t
        where k.estado = 'abierta' and t.total > 0),
      'pedidos', (
        select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'folio', p.folio, 'nombre', p.cliente_nombre, 'telefono', p.cliente_telefono,
          'direccion', p.direccion, 'entrega', p.tipo_entrega, 'estado', p.estado, 'pago', p.pago, 'total', p.total,
          'minutos', floor(extract(epoch from now() - p.creado_en) / 60)::int,
          'partidas', (select coalesce(jsonb_agg(jsonb_build_object('nombre', d.nombre_platillo, 'cantidad', d.cantidad) order by d.id), '[]') from public.pedido_partidas d where d.pedido_id = p.id)
        ) order by p.creado_en, p.folio), '[]')
        from public.pedidos p
        where p.cuenta_id is null and p.tipo_entrega <> 'mesa' and p.creado_en > now() - interval '18 hours'
          and p.estado <> 'cancelado' and (p.estado <> 'entregado' or p.pago = 'al_recibir')),
      'turno', (
        select jsonb_build_object('id', c.id, 'abrio', (select nombre from public.personal where usuario_id = c.abierto_por),
          'desde', to_char(c.abierto_en at time zone v_negocio.zona_horaria, 'HH24:MI'), 'fondo', c.fondo, 'efectivo', t.efectivo, 'tarjeta', t.tarjeta,
          'cobros', (select coalesce(jsonb_agg(x.cobro), '[]') from (
            select jsonb_build_object('id', b.id, 'importe', b.importe, 'forma', b.forma_pago, 'hora', to_char(b.creado_en at time zone v_negocio.zona_horaria, 'HH24:MI'),
              'quien', (select nombre from public.personal where usuario_id = b.cobrado_por), 'mesa', m.numero, 'pedido', p.folio,
              'anulable', b.pedido_id is not null or k.estado = 'abierta', 'anulado', b.anulado_en is not null) as cobro
            from public.cuenta_cobros b left join public.cuentas k on k.id = b.cuenta_id left join public.mesas m on m.id = k.mesa_id left join public.pedidos p on p.id = b.pedido_id
            where b.turno_id = c.id order by b.creado_en desc limit 100) x))
        from public.caja_turnos c cross join lateral privado.del_turno(c.id) t where c.cerrado_en is null),
      'ultimo', (
        select jsonb_build_object('cerro', (select nombre from public.personal where usuario_id = c.cerrado_por),
          'hora', to_char(c.cerrado_en at time zone v_negocio.zona_horaria, 'HH24:MI'), 'fecha', (c.cerrado_en at time zone v_negocio.zona_horaria)::date,
          'efectivo', c.contado_efectivo, 'tarjeta', c.contado_tarjeta,
          'dif_efectivo', c.contado_efectivo - c.esperado_efectivo, 'dif_tarjeta', c.contado_tarjeta - c.esperado_tarjeta)
        from public.caja_turnos c where c.cerrado_en is not null order by c.cerrado_en desc limit 1)) end);
end;
$$;
comment on function public.mostrador_estado() is 'Reservaciones, lista de espera, cuentas por cobrar y turno de caja. La pantalla la consulta cada pocos segundos.';

-- ---------------------------------------------------------------------------
-- Panel del dueño
-- ---------------------------------------------------------------------------

-- Los últimos p_dias, con hoy. Se compara con los mismos días de la semana, hasta esta misma hora.
create function privado.panel_rango(p_dias integer, p_zona text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_hoy   date := (now() at time zone p_zona)::date;
  v_ini   timestamptz := (v_hoy - (p_dias - 1))::timestamp at time zone p_zona;
  v_salto interval := make_interval(days => greatest(p_dias, 7));
begin
  return (
    with v as (
      select p.id, p.folio, p.total, p.cuenta_id, p.pago, p.creado_en, p.creado_en at time zone p_zona as local,
        coalesce(k.mesero_id::text, k.mesero_nombre, '') as quien, coalesce(x.nombre, k.mesero_nombre) as nombre
      from public.pedidos p left join public.cuentas k on k.id = p.cuenta_id left join public.personal x on x.usuario_id = k.mesero_id
      where p.creado_en >= v_ini and p.creado_en <= now() and p.estado <> 'cancelado'
    ),
    cobros as (
      select b.*, (b.creado_en at time zone p_zona)::date as dia from public.cuenta_cobros b where b.creado_en >= v_ini and b.creado_en <= now()
    ),
    respuesta as (
      select coalesce(s.atendida_por::text, k.mesero_nombre) as quien,
        percentile_cont(0.5) within group (order by extract(epoch from coalesce(s.en_camino_en, s.atendida_en) - s.creado_en)) as segundos
      from public.solicitudes s left join public.cuentas k on k.id = s.cuenta_id
      where s.creado_en >= v_ini and s.creado_en <= now() and s.estado in ('en_camino', 'atendida') and coalesce(s.en_camino_en, s.atendida_en) is not null
      group by 1
    ),
    cocina as (
      select v.local, extract(epoch from (select min(e.creado_en) from public.pedido_eventos e where e.pedido_id = v.id and e.estado = 'listo') - v.creado_en) / 60 as minutos from v
    )
    select jsonb_build_object(
      'dias', p_dias,
      'venta', (select coalesce(sum(total), 0) from v),
      'antes', (select sum(p.total) from public.pedidos p where p.creado_en >= v_ini - v_salto and p.creado_en <= now() - v_salto and p.estado <> 'cancelado'),
      'cuentas', (select count(distinct coalesce(cuenta_id, id)) from v),
      'efectivo', (select coalesce(sum(importe) filter (where forma_pago = 'efectivo'), 0) from cobros where anulado_en is null),
      'tarjeta', (select coalesce(sum(importe) filter (where forma_pago = 'tarjeta'), 0) from cobros where anulado_en is null),
      'en_linea', (select coalesce(sum(total) filter (where pago = 'simulado'), 0) from v),
      'horas', (select coalesce(jsonb_agg(jsonb_build_object('hora', h.hora, 'venta', h.venta) order by h.hora), '[]')
        from (select extract(hour from local)::int as hora, sum(total) as venta from v group by 1) h),
      'por_dia', (select jsonb_agg(jsonb_build_object('fecha', d.dia::date,
          'mesas', coalesce((select sum(total) from v where cuenta_id is not null and local::date = d.dia::date), 0),
          'llevar', coalesce((select sum(total) from v where cuenta_id is null and local::date = d.dia::date), 0),
          'efectivo', coalesce((select sum(importe) from cobros where anulado_en is null and forma_pago = 'efectivo' and dia = d.dia::date), 0),
          'tarjeta', coalesce((select sum(importe) from cobros where anulado_en is null and forma_pago = 'tarjeta' and dia = d.dia::date), 0),
          'en_linea', coalesce((select sum(total) from v where pago = 'simulado' and local::date = d.dia::date), 0)) order by d.dia)
        from generate_series(v_hoy - (p_dias - 1), v_hoy, interval '1 day') as d(dia)),
      'meseros', (select coalesce(jsonb_agg(jsonb_build_object('nombre', m.nombre, 'venta', m.venta, 'cuentas', m.cuentas, 'segundos', round(r.segundos::numeric)) order by m.venta desc), '[]')
        from (select quien, max(nombre) as nombre, sum(total) as venta, count(distinct cuenta_id) as cuentas from v where cuenta_id is not null group by quien) m
        left join respuesta r on r.quien = m.quien),
      'llevar', (select jsonb_build_object('venta', coalesce(sum(total), 0), 'cuentas', count(*)) from v where cuenta_id is null),
      'cocina', (select jsonb_build_object('pedidos', count(minutos), 'minutos', round((percentile_cont(0.5) within group (order by minutos))::numeric, 1),
          'lentos', count(*) filter (where minutos > 20),
          'hora_lenta', (select extract(hour from local)::int from cocina where minutos > 20 group by 1 order by count(*) desc, 1 limit 1)) from cocina),
      'platillos', (select coalesce(jsonb_agg(jsonb_build_object('nombre', x.nombre, 'cantidad', x.cantidad, 'venta', x.venta) order by x.venta desc), '[]')
        from (select d.nombre_platillo as nombre, sum(d.cantidad) as cantidad, sum(d.importe) as venta
          from v join public.pedido_partidas d on d.pedido_id = v.id group by 1 order by 3 desc limit 6) x),
      'cancelados', (select jsonb_build_object('n', count(*), 'importe', coalesce(sum(total), 0)) from public.pedidos p
        where p.creado_en >= v_ini and p.creado_en <= now() and p.estado = 'cancelado'),
      'anulados', (select jsonb_build_object('n', count(*), 'importe', coalesce(sum(importe), 0)) from cobros where anulado_en is not null),
      'sin_cobrar', (select jsonb_build_object('n', count(*), 'importe', coalesce(sum(saldo_al_cerrar), 0)) from public.cuentas where cerrada_en >= v_ini and saldo_al_cerrar > 0),
      'no_vinieron', (select count(*) from public.reservaciones where fecha between v_hoy - (p_dias - 1) and v_hoy and estado::text = 'no_vino')));
end;
$$;

create function public.panel_estado() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_zona text := (select zona_horaria from public.negocio);
  v_hoy  date := (now() at time zone v_zona)::date;
begin
  if not privado.tiene_rol('dueno') then raise exception 'sin_permiso' using errcode = '42501'; end if;
  return jsonb_build_object(
    'yo', (select jsonb_build_object('nombre', nombre) from public.personal where usuario_id = (select auth.uid())),
    'hoy', v_hoy, 'hora', to_char(now() at time zone v_zona, 'HH24:MI'),
    'ejemplos', exists (select 1 from public.pedidos where es_ejemplo),
    'rangos', jsonb_build_array(privado.panel_rango(1, v_zona), privado.panel_rango(7, v_zona), privado.panel_rango(28, v_zona)),
    'ahora', jsonb_build_object(
      'abiertas', (select jsonb_build_object('n', count(*), 'saldo', coalesce(sum(t.saldo), 0)) from public.cuentas k cross join lateral privado.totales(k.id) t where k.estado = 'abierta'),
      'lentos', (select coalesce(jsonb_agg(jsonb_build_object('mesa', m.numero, 'folio', p.folio, 'minutos', floor(extract(epoch from now() - p.creado_en) / 60)::int,
          'piezas', (select sum(cantidad) from public.pedido_partidas d where d.pedido_id = p.id)) order by p.creado_en), '[]')
        from public.pedidos p left join public.mesas m on m.id = p.mesa_id
        where p.estado in ('recibido', 'en_cocina') and p.creado_en between now() - interval '18 hours' and now() - interval '20 minutes'),
      'avisos', (select coalesce(jsonb_agg(jsonb_build_object('mesa', m.numero, 'minutos', floor(extract(epoch from now() - s.creado_en) / 60)::int) order by s.creado_en), '[]')
        from public.solicitudes s join public.mesas m on m.id = s.mesa_id
        where s.estado = 'pendiente' and s.creado_en between now() - interval '18 hours' and now() - interval '3 minutes'),
      'por_confirmar', (select jsonb_build_object('n', count(*), 'hora', to_char(min(hora), 'HH24:MI')) from public.reservaciones where fecha = v_hoy and estado = 'pendiente'),
      'agotados', (select coalesce(jsonb_agg(x.nombre order by x.nombre), '[]') from public.platillos x join public.categorias c on c.id = x.categoria_id and c.activa where x.activo and not x.disponible),
      'corte', (select jsonb_build_object('quien', (select nombre from public.personal where usuario_id = c.cerrado_por), 'hora', to_char(c.cerrado_en at time zone v_zona, 'HH24:MI'),
          'fecha', (c.cerrado_en at time zone v_zona)::date, 'diferencia', c.contado_efectivo - c.esperado_efectivo + c.contado_tarjeta - c.esperado_tarjeta, 'nota', c.nota)
        from public.caja_turnos c where c.cerrado_en > now() - interval '36 hours' order by c.cerrado_en desc limit 1)));
end;
$$;
comment on function public.panel_estado() is 'Ventas y servicio de hoy, 7 días y 4 semanas. Solo para el dueño. No incluye datos de clientes.';

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

revoke all on public.lista_espera, public.caja_turnos from anon, authenticated;
grant all on public.lista_espera, public.caja_turnos to service_role;
-- Sin políticas: el personal solo llega a estas tablas por las funciones.
alter table public.lista_espera enable row level security;
alter table public.caja_turnos  enable row level security;

revoke all on function
  privado.tiene_rol(text[]), privado.exigir_recepcion(), privado.exigir_caja(), privado.dar_mesero(), privado.tomar_cuenta(), privado.dar_turno(),
  privado.abre_a(date, time), privado.libres(date, time), privado.del_turno(uuid), privado.panel_rango(integer, text)
  from public, anon, authenticated, service_role;

revoke all on function
  public.cupo_reservas(), public.recepcion_mover(uuid, text, text), public.recepcion_anotar(jsonb), public.recepcion_dar_mesa(uuid, bigint),
  public.recepcion_llego(uuid, bigint), public.recepcion_esperar(jsonb), public.recepcion_sentar(uuid, bigint), public.caja_cobrar_cuenta(jsonb),
  public.caja_cerrar_cuenta(uuid), public.caja_cobrar_pedido(uuid, public.forma_pago, uuid, numeric), public.caja_entregar(uuid),
  public.caja_abrir(numeric), public.caja_corte(uuid, numeric, numeric, text), public.mostrador_estado(), public.panel_estado()
  from public, anon, authenticated, service_role;
grant execute on function public.cupo_reservas() to service_role;
grant execute on function
  public.recepcion_mover(uuid, text, text), public.recepcion_anotar(jsonb), public.recepcion_dar_mesa(uuid, bigint),
  public.recepcion_llego(uuid, bigint), public.recepcion_esperar(jsonb), public.recepcion_sentar(uuid, bigint), public.caja_cobrar_cuenta(jsonb),
  public.caja_cerrar_cuenta(uuid), public.caja_cobrar_pedido(uuid, public.forma_pago, uuid, numeric), public.caja_entregar(uuid),
  public.caja_abrir(numeric), public.caja_corte(uuid, numeric, numeric, text), public.mostrador_estado(), public.panel_estado()
  to authenticated;
