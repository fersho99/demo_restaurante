-- Cuenta compartida por mesa. El cliente entra con el código de su mesa, pide y avisa cómo va a pagar.
-- Aquí no se cobra nada en línea: el personal cobra en la mesa y lo registra.
-- Todo es nuevo o se agrega: nada de lo que ya usan la web o el tablero cambia de nombre ni se quita.

-- El valor nuevo no se puede usar en esta misma transacción: abajo siempre se compara como texto (rol::text).
alter type public.rol_personal add value if not exists 'mesero';

create type public.estado_cuenta    as enum ('abierta', 'cerrada');
create type public.tipo_solicitud   as enum ('abrir', 'ayuda', 'cobro');
create type public.estado_solicitud as enum ('pendiente', 'en_camino', 'atendida', 'cancelada');
create type public.forma_pago       as enum ('efectivo', 'tarjeta');

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

-- En su propia tabla y no en mesas: el público puede leer mesas completa.
create table public.mesa_codigos (
  mesa_id   bigint primary key references public.mesas (id) on delete cascade,
  codigo    text not null unique check (codigo ~ '^[0-9a-f]{20}$'),
  creado_en timestamptz not null default now()
);
comment on table public.mesa_codigos is 'Código al azar que va en el QR o NFC: /m/<codigo>. Solo lo ve el encargado.';
comment on column public.mesas.numero is 'El que ve el cliente. En el QR no viaja el número, sino el código de mesa_codigos.';

create table public.wifi_clientes (
  id             smallint primary key default 1 check (id = 1),
  red            text not null check (char_length(red) between 1 and 32),
  clave          text check (char_length(clave) between 8 and 63),
  actualizado_en timestamptz not null default now()
);
comment on table public.wifi_clientes is 'Wi-Fi para clientes. La web solo lo entrega con el código de una mesa. Sin fila, no se muestra.';
comment on column public.wifi_clientes.clave is 'Vacía si la red es abierta.';

create table public.cuentas (
  id              uuid primary key default gen_random_uuid(),
  folio           bigint generated always as identity unique,
  mesa_id         bigint not null references public.mesas (id) on delete restrict,
  estado          public.estado_cuenta not null default 'abierta',
  reservacion_id  uuid unique references public.reservaciones (id) on delete restrict,
  anticipo        numeric(10,2) not null default 0 check (anticipo >= 0),
  abierta_por     uuid references auth.users (id) on delete set null,
  abierta_en      timestamptz not null default now(),
  cerrada_por     uuid references auth.users (id) on delete set null,
  cerrada_en      timestamptz,
  saldo_al_cerrar numeric(10,2),
  constraint cierre_completo check ((estado = 'cerrada') = (cerrada_en is not null))
);
comment on column public.cuentas.anticipo is 'Copia del anticipo de la reservación. Se descuenta una sola vez.';
comment on column public.cuentas.saldo_al_cerrar is 'Mayor que cero si el encargado la cerró sin cobrar todo.';
create unique index cuentas_una_abierta_idx on public.cuentas (mesa_id) where estado = 'abierta';
create index cuentas_mesa_idx on public.cuentas (mesa_id, abierta_en desc);

create table public.comensales (
  id                uuid primary key default gen_random_uuid(),
  orden             bigint generated always as identity,
  cuenta_id         uuid not null references public.cuentas (id) on delete cascade,
  nombre            text not null check (char_length(nombre) between 2 and 40 and nombre !~ '[[:cntrl:]]'),
  llave_huella      text not null unique,
  aviso_aceptado_en timestamptz not null default now(),
  aviso_version     text not null,
  creado_en         timestamptz not null default now()
);
comment on column public.comensales.llave_huella is 'Huella de la llave privada de su celular. La llave no se guarda.';
create index comensales_cuenta_idx on public.comensales (cuenta_id, orden);

alter table public.pedidos
  add column cuenta_id   uuid references public.cuentas (id) on delete restrict,
  add column comensal_id uuid references public.comensales (id) on delete set null,
  add constraint cuenta_solo_en_mesa check (cuenta_id is null or tipo_entrega = 'mesa'),
  add constraint comensal_con_cuenta check (comensal_id is null or cuenta_id is not null);
comment on column public.pedidos.cuenta_id is 'Cuenta de la mesa a la que se suma. Vacía en pedidos para recoger y a domicilio.';
comment on column public.pedidos.comensal_id is 'Quién lo pidió desde su celular. Vacío si lo agregó el personal: se reparte entre todos.';
create index pedidos_cuenta_idx on public.pedidos (cuenta_id, creado_en);
create index pedidos_comensal_idx on public.pedidos (comensal_id);

alter table public.pedido_partidas add column compartida boolean not null default false;
comment on column public.pedido_partidas.compartida is 'Se reparte entre todos los de la mesa.';

create table public.solicitudes (
  id           bigint generated always as identity primary key,
  mesa_id      bigint not null references public.mesas (id) on delete restrict,
  cuenta_id    uuid references public.cuentas (id) on delete cascade,
  comensal_id  uuid references public.comensales (id) on delete set null,
  tipo         public.tipo_solicitud not null,
  estado       public.estado_solicitud not null default 'pendiente',
  motivo       text check (motivo in ('atencion', 'cubiertos', 'problema')),
  forma_pago   public.forma_pago,
  alcance      text check (alcance in ('todo', 'mio', 'iguales')),
  partes       smallint check (partes between 2 and 30),
  importe      numeric(10,2) check (importe > 0),
  paga_con     numeric(10,2),
  creado_en    timestamptz not null default now(),
  en_camino_en timestamptz,
  atendida_en  timestamptz,
  atendida_por uuid references auth.users (id) on delete set null,
  constraint solicitud_segun_tipo check (
    (tipo = 'ayuda') = (motivo is not null)
    and (tipo = 'cobro') = (forma_pago is not null and alcance is not null and importe is not null and cuenta_id is not null)
    and (coalesce(alcance, '') = 'iguales') = (partes is not null)
    and (paga_con is null or (forma_pago = 'efectivo' and paga_con >= importe)))
);
comment on table public.solicitudes is 'Avisos al mesero: abrir la mesa, ayuda o cobro.';
comment on column public.solicitudes.importe is 'Lo calcula la base y lo actualiza si la cuenta cambia mientras el cobro está pendiente.';
comment on column public.solicitudes.paga_con is 'En efectivo, con cuánto va a pagar, para llevarle cambio.';
create unique index solicitudes_abrir_idx on public.solicitudes (mesa_id) where tipo = 'abrir' and estado in ('pendiente', 'en_camino');
create unique index solicitudes_ayuda_idx on public.solicitudes (mesa_id, motivo) where tipo = 'ayuda' and estado in ('pendiente', 'en_camino');
create unique index solicitudes_cobro_idx on public.solicitudes (comensal_id) where tipo = 'cobro' and estado in ('pendiente', 'en_camino');
create index solicitudes_pendientes_idx on public.solicitudes (estado, creado_en);
create index solicitudes_mesa_idx on public.solicitudes (mesa_id, creado_en desc);
create index solicitudes_cuenta_idx on public.solicitudes (cuenta_id);

create table public.cuenta_cobros (
  id           uuid primary key default gen_random_uuid(),
  cuenta_id    uuid not null references public.cuentas (id) on delete restrict,
  comensal_id  uuid references public.comensales (id) on delete set null,
  solicitud_id bigint references public.solicitudes (id) on delete set null,
  importe      numeric(10,2) not null check (importe > 0),
  forma_pago   public.forma_pago not null,
  cobrado_por  uuid references auth.users (id) on delete set null,
  clave        uuid not null unique,
  creado_en    timestamptz not null default now()
);
comment on table public.cuenta_cobros is 'Lo que el personal ya cobró en la mesa. La web nunca escribe aquí.';
comment on column public.cuenta_cobros.clave is 'La genera la pantalla del mesero. Evita registrar dos veces el mismo cobro.';
create index cuenta_cobros_cuenta_idx on public.cuenta_cobros (cuenta_id);

create table public.mesero_mesas (
  usuario_id uuid not null references public.personal (usuario_id) on delete cascade,
  mesa_id    bigint not null references public.mesas (id) on delete cascade,
  primary key (usuario_id, mesa_id)
);
comment on table public.mesero_mesas is 'Qué mesas atiende cada quien. Sirve para dirigir los avisos; no impide que otro ayude.';
create index mesero_mesas_mesa_idx on public.mesero_mesas (mesa_id);

create table privado.intentos_reservacion (
  id        bigint generated always as identity primary key,
  cuenta_id uuid not null references public.cuentas (id) on delete cascade
);
comment on table privado.intentos_reservacion is 'Folios que no coincidieron, para que nadie los adivine probando.';
create index intentos_reservacion_cuenta_idx on privado.intentos_reservacion (cuenta_id);
alter table privado.intentos_reservacion enable row level security;

-- ---------------------------------------------------------------------------
-- Códigos de mesa
-- ---------------------------------------------------------------------------

create function privado.codigo_nuevo() returns text
language sql volatile set search_path = '' as $$
  select left(encode(sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())), 'hex'), 20);
$$;

create function privado.dar_codigo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.mesa_codigos (mesa_id, codigo) values (new.id, privado.codigo_nuevo());
  return new;
end;
$$;
create trigger mesas_codigo after insert on public.mesas
  for each row execute function privado.dar_codigo();
insert into public.mesa_codigos (mesa_id, codigo) select id, privado.codigo_nuevo() from public.mesas;

create trigger wifi_actualizado before update on public.wifi_clientes
  for each row execute function privado.marcar_actualizacion();

-- ---------------------------------------------------------------------------
-- Cálculos. Todos los importes salen de aquí; ni el celular ni el mesero los mandan sin revisar.
-- ---------------------------------------------------------------------------

create function privado.totales(p_cuenta uuid, out total numeric, out anticipo numeric, out cobrado numeric, out saldo numeric)
language sql stable security definer set search_path = '' as $$
  select t.total, a.anticipo, c.cobrado, greatest(0, t.total - a.anticipo - c.cobrado)
  from public.cuentas k
  cross join lateral (select coalesce(sum(p.subtotal), 0) as total from public.pedidos p where p.cuenta_id = k.id and p.estado <> 'cancelado') t
  cross join lateral (select least(k.anticipo, t.total) as anticipo) a
  cross join lateral (select coalesce(sum(x.importe), 0) as cobrado from public.cuenta_cobros x where x.cuenta_id = k.id) c
  where k.id = p_cuenta;
$$;

-- Lo que consumió cada quien, con su parte de lo compartido y del anticipo. El anticipo se reparte según lo que
-- pidió cada uno: así nadie queda en negativo. El redondeo acumulado hace que las partes sumen exacto.
create function privado.partes(p_cuenta uuid) returns table (comensal_id uuid, consumo numeric, neto numeric)
language sql stable security definer set search_path = '' as $$
  with t as (select * from privado.totales(p_cuenta)),
  partidas as (
    select p.comensal_id, d.importe, d.compartida or p.comensal_id is null as comun
    from public.pedidos p join public.pedido_partidas d on d.pedido_id = p.id
    where p.cuenta_id = p_cuenta and p.estado <> 'cancelado'
  ),
  comun as (select coalesce(sum(importe) filter (where comun), 0) as importe from partidas),
  bruto as (
    select c.id, row_number() over (order by c.orden) as n,
      coalesce((select sum(x.importe) from partidas x where x.comensal_id = c.id and not x.comun), 0)
        + comun.importe / count(*) over () as consumo
    from public.comensales c cross join comun where c.cuenta_id = p_cuenta
  ),
  acumulado as (
    select b.id, b.n, sum(b.consumo) over (order by b.n) as consumo,
      sum(b.consumo) over (order by b.n) * (t.total - t.anticipo) / nullif(t.total, 0) as neto
    from bruto b cross join t
  )
  select id, round(consumo, 2) - coalesce(lag(round(consumo, 2)) over (order by n), 0),
    coalesce(round(neto, 2) - coalesce(lag(round(neto, 2)) over (order by n), 0), 0)
  from acumulado;
$$;

create function privado.importe_de(p_cuenta uuid, p_comensal uuid, p_alcance text, p_partes integer) returns numeric
language sql stable security definer set search_path = '' as $$
  select case p_alcance
    when 'mio' then greatest(0, coalesce((select x.neto from privado.partes(p_cuenta) x where x.comensal_id = p_comensal), 0)
      - (select coalesce(sum(c.importe), 0) from public.cuenta_cobros c where c.cuenta_id = p_cuenta and c.comensal_id = p_comensal))
    when 'iguales' then ceil((t.total - t.anticipo) * 100 / p_partes) / 100
    else t.saldo
  end
  from privado.totales(p_cuenta) t;
$$;

-- Si la cuenta cambia con cobros pendientes, el mesero debe ver el importe vigente.
create function privado.recalcular_cobros(p_cuenta uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_libre   numeric;
  v_importe numeric;
  s         public.solicitudes;
begin
  perform 1 from public.cuentas where id = p_cuenta for update;
  select t.saldo into v_libre from privado.totales(p_cuenta) t;
  for s in
    select * from public.solicitudes
    where cuenta_id = p_cuenta and tipo = 'cobro' and estado in ('pendiente', 'en_camino')
    order by alcance = 'todo', id
  loop
    v_importe := least(v_libre, privado.importe_de(p_cuenta, s.comensal_id, s.alcance, s.partes));
    if v_importe <= 0 then
      update public.solicitudes set estado = 'cancelada', atendida_en = now() where id = s.id;
    elsif v_importe <> s.importe then
      update public.solicitudes set importe = v_importe, paga_con = case when paga_con >= v_importe then paga_con end where id = s.id;
    end if;
    v_libre := v_libre - greatest(0, v_importe);
  end loop;
end;
$$;

-- Solo al cambiar de estado, por ejemplo si cocina cancela un pedido. El alta lo recalcula mesa_pedir.
create function privado.cuenta_cambio() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.recalcular_cobros(new.cuenta_id);
  return null;
end;
$$;
create trigger pedidos_recalcular after update of estado on public.pedidos
  for each row when (new.cuenta_id is not null and new.estado is distinct from old.estado)
  execute function privado.cuenta_cambio();

-- ---------------------------------------------------------------------------
-- Alta de pedidos: igual que antes, más la cuenta, quién lo pidió y qué es para compartir.
-- ---------------------------------------------------------------------------

create or replace function privado.guardar_pedido(datos jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_negocio  public.negocio;
  v_pedido   public.pedidos;
  v_clave    uuid := (datos ->> 'clave_cliente')::uuid;
  v_tipo     public.tipo_entrega := (datos ->> 'tipo_entrega')::public.tipo_entrega;
  v_cuenta   uuid := (datos ->> 'cuenta_id')::uuid;
  v_mesa_id  bigint;
  v_subtotal numeric(10,2) := 0;
  v_envio    numeric(10,2) := 0;
  v_partida  jsonb;
  v_lineas   jsonb := '[]';
  v_platillo record;
  v_cantidad integer;
begin
  if v_clave is null then
    raise exception 'datos_invalidos' using detail = 'clave_cliente';
  end if;
  if v_tipo is null then
    raise exception 'datos_invalidos' using detail = 'tipo_entrega';
  end if;

  select * into v_pedido from public.pedidos where clave_cliente = v_clave;
  if found then
    return jsonb_build_object('id', v_pedido.id, 'folio', v_pedido.folio,
      'token', v_pedido.token_seguimiento, 'total', v_pedido.total, 'repetido', true);
  end if;

  select * into strict v_negocio from public.negocio;
  if v_negocio.version = 'basico' then raise exception 'version_sin_pedidos'; end if;
  if not v_negocio.acepta_pedidos then raise exception 'pedidos_pausados'; end if;
  -- Con cuenta abierta no se revisa el horario: el personal ya sentó a esos clientes.
  if v_cuenta is null and v_negocio.exigir_horario and not public.esta_abierto() then raise exception 'cerrado'; end if;
  if (datos ->> 'acepta_aviso')::boolean is not true then raise exception 'aviso_no_aceptado'; end if;

  if jsonb_typeof(datos -> 'partidas') is distinct from 'array'
     or jsonb_array_length(datos -> 'partidas') not between 1 and 40 then
    raise exception 'datos_invalidos' using detail = 'partidas';
  end if;

  if v_tipo = 'mesa' then
    select id into v_mesa_id from public.mesas
    where numero = (datos ->> 'mesa')::integer and activa;
    if not found then raise exception 'mesa_invalida'; end if;
  elsif v_tipo = 'domicilio' then
    if not v_negocio.ofrece_domicilio then raise exception 'sin_domicilio'; end if;
    v_envio := v_negocio.costo_envio;
  end if;

  for v_partida in select * from jsonb_array_elements(datos -> 'partidas') loop
    select id, nombre, precio, disponible into v_platillo
    from public.menu_publico where id = (v_partida ->> 'platillo_id')::uuid;
    if not found then
      raise exception 'platillo_no_existe' using detail = coalesce(v_partida ->> 'platillo_id', '');
    end if;
    if not v_platillo.disponible then
      raise exception 'platillo_agotado' using detail = v_platillo.id::text;
    end if;
    v_cantidad := (v_partida ->> 'cantidad')::integer;
    if v_cantidad is null or v_cantidad not between 1 and 50 then
      raise exception 'datos_invalidos' using detail = 'cantidad';
    end if;

    v_lineas := v_lineas || jsonb_build_object('id', v_platillo.id, 'nombre', v_platillo.nombre,
      'precio', v_platillo.precio, 'cantidad', v_cantidad, 'notas', nullif(trim(v_partida ->> 'notas'), ''),
      'compartida', v_cuenta is not null and coalesce((v_partida ->> 'compartida')::boolean, false));
    v_subtotal := v_subtotal + v_platillo.precio * v_cantidad;
  end loop;

  -- Si el precio cambió mientras el cliente armaba su pedido, debe verlo antes de confirmar.
  if (datos ->> 'total_visto')::numeric is distinct from v_subtotal + v_envio then
    raise exception 'precio_cambio' using detail = (v_subtotal + v_envio)::text;
  end if;

  -- Se inserta ya calculado: el tablero recibe por tiempo real el total correcto.
  insert into public.pedidos (
    tipo_entrega, mesa_id, cliente_nombre, cliente_telefono, direccion, notas,
    subtotal, costo_envio, aviso_version, clave_cliente, cuenta_id, comensal_id
  ) values (
    v_tipo, v_mesa_id, trim(datos ->> 'nombre'), nullif(trim(datos ->> 'telefono'), ''),
    case when v_tipo = 'domicilio' then nullif(trim(datos ->> 'direccion'), '') end,
    nullif(trim(datos ->> 'notas'), ''),
    v_subtotal, v_envio, v_negocio.aviso_version, v_clave, v_cuenta, (datos ->> 'comensal_id')::uuid
  )
  on conflict (clave_cliente) do nothing
  returning * into v_pedido;

  -- Dos envíos simultáneos con la misma clave: gana el primero.
  if v_pedido.id is null then
    select * into strict v_pedido from public.pedidos where clave_cliente = v_clave;
    return jsonb_build_object('id', v_pedido.id, 'folio', v_pedido.folio,
      'token', v_pedido.token_seguimiento, 'total', v_pedido.total, 'repetido', true);
  end if;

  insert into public.pedido_partidas
    (pedido_id, platillo_id, nombre_platillo, precio_unitario, cantidad, notas, compartida)
  select v_pedido.id, (l ->> 'id')::uuid, l ->> 'nombre', (l ->> 'precio')::numeric,
         (l ->> 'cantidad')::integer, l ->> 'notas', (l ->> 'compartida')::boolean
  from jsonb_array_elements(v_lineas) with ordinality as t (l, n) order by n;

  return jsonb_build_object('id', v_pedido.id, 'folio', v_pedido.folio,
    'token', v_pedido.token_seguimiento, 'total', v_pedido.total, 'repetido', false);
end;
$$;

-- ---------------------------------------------------------------------------
-- Funciones del cliente. Solo las llama el servidor de la web, con el código de la mesa y la llave del celular.
-- ---------------------------------------------------------------------------

create function privado.mesa_por_codigo(p_codigo text) returns public.mesas
language plpgsql stable security definer set search_path = '' as $$
declare v_mesa public.mesas;
begin
  select m.* into v_mesa from public.mesa_codigos c join public.mesas m on m.id = c.mesa_id
  where c.codigo = p_codigo and m.activa;
  if not found then raise exception 'mesa_invalida'; end if;
  if (select version from public.negocio) = 'basico' then raise exception 'version_sin_mesas'; end if;
  return v_mesa;
end;
$$;

create function privado.huella(p_llave uuid) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to('comensal:' || p_llave::text, 'UTF8')), 'hex');
$$;

-- Comensal de la cuenta abierta de esa mesa. Bloquea la cuenta: pedir, cobrar y cerrar pasan de uno en uno.
create function privado.comensal_actual(p_codigo text, p_llave uuid) returns public.comensales
language plpgsql security definer set search_path = '' as $$
declare
  v_mesa     public.mesas := privado.mesa_por_codigo(p_codigo);
  v_cuenta   uuid;
  v_comensal public.comensales;
begin
  select id into v_cuenta from public.cuentas where mesa_id = v_mesa.id and estado = 'abierta' for update;
  if not found then raise exception 'cuenta_cerrada'; end if;
  select * into v_comensal from public.comensales where cuenta_id = v_cuenta and llave_huella = privado.huella(p_llave);
  if not found then raise exception 'no_unido'; end if;
  return v_comensal;
end;
$$;

create function public.mesa_estado(p_codigo text, p_llave uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_mesa     public.mesas := privado.mesa_por_codigo(p_codigo);
  v_cuenta   public.cuentas;
  v_comensal public.comensales;
  v_t        record;
  v_base     jsonb;
begin
  v_base := jsonb_build_object('mesa', v_mesa.numero, 'avisos', (
    select coalesce(jsonb_agg(jsonb_build_object('tipo', s.tipo, 'motivo', s.motivo, 'estado', s.estado) order by s.id), '[]')
    from public.solicitudes s
    where s.mesa_id = v_mesa.id and s.tipo <> 'cobro' and s.estado in ('pendiente', 'en_camino')));

  select * into v_comensal from public.comensales where llave_huella = privado.huella(p_llave);
  if found then
    select * into v_cuenta from public.cuentas where id = v_comensal.cuenta_id;
    -- La llave de otra mesa no abre nada aquí.
    if v_cuenta.mesa_id <> v_mesa.id then
      v_comensal := null;
    elsif v_cuenta.estado = 'cerrada' then
      if v_cuenta.cerrada_en > now() - interval '12 hours' then
        select * into v_t from privado.totales(v_cuenta.id);
        return v_base || jsonb_build_object('fase', 'cerrada', 'nombre', v_comensal.nombre, 'total', v_t.total);
      end if;
      v_comensal := null;
    end if;
  end if;

  select * into v_cuenta from public.cuentas where mesa_id = v_mesa.id and estado = 'abierta';
  if not found then return v_base || jsonb_build_object('fase', 'por_abrir'); end if;

  v_base := v_base || jsonb_build_object('fase', 'abierta', 'cuenta', v_cuenta.folio, 'comensales', (
    select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre) order by c.orden), '[]')
    from public.comensales c where c.cuenta_id = v_cuenta.id));
  -- Quien todavía no se une ve quiénes están, pero no lo que pidieron.
  if v_comensal.id is null then return v_base; end if;

  select * into v_t from privado.totales(v_cuenta.id);
  return v_base || jsonb_build_object(
    'yo', v_comensal.id,
    'total', v_t.total, 'anticipo', v_t.anticipo, 'cobrado', v_t.cobrado, 'saldo', v_t.saldo,
    'mio', least(v_t.saldo, privado.importe_de(v_cuenta.id, v_comensal.id, 'mio', null)),
    'reservacion', (select jsonb_build_object('folio', r.folio, 'nombre', r.cliente_nombre, 'anticipo', r.anticipo)
      from public.reservaciones r where r.id = v_cuenta.reservacion_id),
    'pedidos', (
      select coalesce(jsonb_agg(jsonb_build_object('folio', p.folio, 'estado', p.estado, 'comensal', p.comensal_id, 'partidas', (
        select jsonb_agg(jsonb_build_object('nombre', d.nombre_platillo, 'cantidad', d.cantidad, 'importe', d.importe,
          'notas', d.notas, 'compartida', d.compartida or p.comensal_id is null) order by d.id)
        from public.pedido_partidas d where d.pedido_id = p.id)) order by p.creado_en, p.folio), '[]')
      from public.pedidos p where p.cuenta_id = v_cuenta.id),
    'cobros', (
      select coalesce(jsonb_agg(jsonb_build_object('comensal', s.comensal_id, 'estado', s.estado, 'forma', s.forma_pago,
        'alcance', s.alcance, 'partes', s.partes, 'importe', s.importe, 'paga_con', s.paga_con) order by s.id), '[]')
      from public.solicitudes s
      where s.cuenta_id = v_cuenta.id and s.tipo = 'cobro' and s.estado in ('pendiente', 'en_camino')));
end;
$$;

create function public.mesa_wifi(p_codigo text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.mesa_por_codigo(p_codigo);
  return (select jsonb_build_object('red', w.red, 'clave', w.clave) from public.wifi_clientes w);
end;
$$;

-- Una sola solicitud abierta por mesa y motivo. `abrir` no lleva motivo.
create function public.mesa_avisar(p_codigo text, p_tipo text, p_motivo text default null, p_llave uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_mesa   public.mesas := privado.mesa_por_codigo(p_codigo);
  v_cuenta uuid;
begin
  if p_tipo is null or p_tipo not in ('abrir', 'ayuda') or (p_tipo = 'ayuda') <> (p_motivo is not null) then
    raise exception 'datos_invalidos';
  end if;
  perform 1 from public.mesas where id = v_mesa.id for update;
  select id into v_cuenta from public.cuentas where mesa_id = v_mesa.id and estado = 'abierta';
  if p_tipo = 'abrir' and v_cuenta is not null then return jsonb_build_object('repetida', true); end if;
  if exists (select 1 from public.solicitudes where mesa_id = v_mesa.id and tipo::text = p_tipo
      and motivo is not distinct from p_motivo and estado in ('pendiente', 'en_camino')) then
    return jsonb_build_object('repetida', true);
  end if;
  if (select count(*) from public.solicitudes
      where mesa_id = v_mesa.id and tipo <> 'cobro' and creado_en > now() - interval '10 minutes') >= 10 then
    raise exception 'demasiadas_solicitudes';
  end if;
  insert into public.solicitudes (mesa_id, cuenta_id, comensal_id, tipo, motivo)
  values (v_mesa.id, v_cuenta,
    (select id from public.comensales where cuenta_id = v_cuenta and llave_huella = privado.huella(p_llave)),
    p_tipo::public.tipo_solicitud, p_motivo);
  return jsonb_build_object('repetida', false);
end;
$$;

create function public.mesa_unirse(p_codigo text, p_llave uuid, p_nombre text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_mesa     public.mesas := privado.mesa_por_codigo(p_codigo);
  v_cuenta   uuid;
  v_comensal public.comensales;
begin
  if p_llave is null then raise exception 'datos_invalidos'; end if;
  select id into v_cuenta from public.cuentas where mesa_id = v_mesa.id and estado = 'abierta' for update;
  if not found then raise exception 'cuenta_cerrada'; end if;

  select * into v_comensal from public.comensales where llave_huella = privado.huella(p_llave);
  if found then
    if v_comensal.cuenta_id <> v_cuenta then raise exception 'datos_invalidos'; end if;
    return jsonb_build_object('id', v_comensal.id, 'repetido', true);
  end if;
  if (select count(*) from public.comensales where cuenta_id = v_cuenta) >= 30 then raise exception 'mesa_llena'; end if;

  insert into public.comensales (cuenta_id, nombre, llave_huella, aviso_version)
  values (v_cuenta, trim(p_nombre), privado.huella(p_llave), (select aviso_version from public.negocio))
  returning * into v_comensal;
  perform privado.recalcular_cobros(v_cuenta);
  return jsonb_build_object('id', v_comensal.id, 'repetido', false);
end;
$$;

create function public.mesa_pedir(p_codigo text, p_llave uuid, datos jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_comensal  public.comensales := privado.comensal_actual(p_codigo, p_llave);
  v_previo    public.pedidos;
  v_resultado jsonb;
begin
  select * into v_previo from public.pedidos where clave_cliente = (datos ->> 'clave_cliente')::uuid;
  if found then
    if v_previo.comensal_id is distinct from v_comensal.id then raise exception 'datos_invalidos'; end if;
    return jsonb_build_object('folio', v_previo.folio, 'repetido', true);
  end if;
  -- Después del primer cobro la cuenta queda fija; si no, cambiaría lo que ya pagó cada quien.
  if exists (select 1 from public.cuenta_cobros where cuenta_id = v_comensal.cuenta_id) then raise exception 'cuenta_en_cobro'; end if;
  if (select count(*) from public.pedidos
      where cuenta_id = v_comensal.cuenta_id and creado_en > now() - interval '10 minutes') >= 30 then
    raise exception 'demasiados_pedidos' using detail = 'mesa';
  end if;

  v_resultado := privado.guardar_pedido(jsonb_build_object(
    'clave_cliente', datos ->> 'clave_cliente', 'tipo_entrega', 'mesa', 'nombre', v_comensal.nombre, 'acepta_aviso', true,
    'mesa', (select m.numero from public.cuentas c join public.mesas m on m.id = c.mesa_id where c.id = v_comensal.cuenta_id),
    'partidas', datos -> 'partidas', 'total_visto', datos -> 'total_visto',
    'cuenta_id', v_comensal.cuenta_id, 'comensal_id', v_comensal.id));
  perform privado.recalcular_cobros(v_comensal.cuenta_id);
  return jsonb_build_object('folio', v_resultado -> 'folio', 'repetido', false);
end;
$$;

-- Los intentos fallidos se responden sin error: un error desharía el registro del intento.
create function public.mesa_usar_reservacion(p_codigo text, p_llave uuid, p_folio bigint, p_telefono text) returns jsonb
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
  elsif v_reserva.estado = 'cancelada' then
    v_falla := 'reservacion_cancelada';
  elsif v_reserva.estado = 'cumplida' or exists (select 1 from public.cuentas where reservacion_id = v_reserva.id) then
    v_falla := 'reservacion_usada';
  elsif exists (select 1 from public.cuenta_cobros where cuenta_id = v_cuenta.id) then
    v_falla := 'cuenta_en_cobro';
  end if;
  if v_falla is not null then return jsonb_build_object('error', v_falla); end if;

  update public.cuentas set reservacion_id = v_reserva.id, anticipo = v_reserva.anticipo where id = v_cuenta.id;
  update public.reservaciones set estado = 'cumplida' where id = v_reserva.id;
  perform privado.recalcular_cobros(v_cuenta.id);
  return jsonb_build_object('anticipo', v_reserva.anticipo, 'repetida', false);
end;
$$;

create function public.mesa_pedir_cuenta(p_codigo text, p_llave uuid, p_forma text, p_alcance text, p_partes integer default null, p_paga_con numeric default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_comensal public.comensales := privado.comensal_actual(p_codigo, p_llave);
  v_previa   public.solicitudes;
  v_quien    text;
  v_libre    numeric;
  v_importe  numeric;
begin
  if p_forma is null or p_forma not in ('efectivo', 'tarjeta') or p_alcance is null or p_alcance not in ('todo', 'mio', 'iguales')
     or (p_alcance = 'iguales') <> (p_partes is not null) or (p_partes is not null and p_partes not between 2 and 30) then
    raise exception 'datos_invalidos';
  end if;

  select * into v_previa from public.solicitudes
  where comensal_id = v_comensal.id and tipo = 'cobro' and estado in ('pendiente', 'en_camino');
  if found then return jsonb_build_object('importe', v_previa.importe, 'repetida', true); end if;

  select c.nombre into v_quien from public.solicitudes s join public.comensales c on c.id = s.comensal_id
  where s.cuenta_id = v_comensal.cuenta_id and s.tipo = 'cobro' and s.alcance = 'todo' and s.estado in ('pendiente', 'en_camino');
  if found then raise exception 'cobro_ya_pedido' using detail = v_quien; end if;

  select t.saldo - (select coalesce(sum(s.importe), 0) from public.solicitudes s
      where s.cuenta_id = v_comensal.cuenta_id and s.tipo = 'cobro' and s.estado in ('pendiente', 'en_camino'))
    into v_libre from privado.totales(v_comensal.cuenta_id) t;
  v_importe := least(v_libre, privado.importe_de(v_comensal.cuenta_id, v_comensal.id, p_alcance, p_partes));
  if v_importe <= 0 then raise exception 'nada_por_pagar'; end if;
  if p_forma = 'efectivo' and p_paga_con < v_importe then raise exception 'paga_con_insuficiente' using detail = v_importe::text; end if;

  insert into public.solicitudes (mesa_id, cuenta_id, comensal_id, tipo, forma_pago, alcance, partes, importe, paga_con)
  select c.mesa_id, c.id, v_comensal.id, 'cobro', p_forma::public.forma_pago, p_alcance, p_partes, v_importe,
    case when p_forma = 'efectivo' then p_paga_con end
  from public.cuentas c where c.id = v_comensal.cuenta_id;
  return jsonb_build_object('importe', v_importe, 'repetida', false);
end;
$$;

-- Para cambiar la forma de pago o seguir pidiendo. Si el mesero ya viene en camino, se le dice a él.
create function public.mesa_cancelar_cobro(p_codigo text, p_llave uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_comensal public.comensales := privado.comensal_actual(p_codigo, p_llave);
begin
  if exists (select 1 from public.solicitudes where comensal_id = v_comensal.id and tipo = 'cobro' and estado = 'en_camino') then
    raise exception 'mesero_en_camino';
  end if;
  update public.solicitudes set estado = 'cancelada', atendida_en = now()
  where comensal_id = v_comensal.id and tipo = 'cobro' and estado = 'pendiente';
  perform privado.recalcular_cobros(v_comensal.cuenta_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Funciones del mesero. Las internas hacen el trabajo; las públicas revisan antes quién llama.
-- ---------------------------------------------------------------------------

create function privado.atiende_mesas() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.personal
    where usuario_id = (select auth.uid()) and activo and rol::text in ('encargado', 'mesero')
  );
$$;

create function privado.exigir_mesero() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.atiende_mesas() then raise exception 'sin_permiso' using errcode = '42501'; end if;
  return (select auth.uid());
end;
$$;

create function privado.abrir_mesa(p_mesa bigint, p_usuario uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_cuenta public.cuentas;
begin
  perform 1 from public.mesas where id = p_mesa and activa for update;
  if not found then raise exception 'mesa_invalida'; end if;
  if (select version from public.negocio) = 'basico' then raise exception 'version_sin_mesas'; end if;
  select * into v_cuenta from public.cuentas where mesa_id = p_mesa and estado = 'abierta';
  if found then return jsonb_build_object('cuenta_id', v_cuenta.id, 'folio', v_cuenta.folio, 'repetida', true); end if;

  insert into public.cuentas (mesa_id, abierta_por) values (p_mesa, p_usuario) returning * into v_cuenta;
  update public.solicitudes set estado = 'atendida', atendida_en = now(), atendida_por = p_usuario, cuenta_id = v_cuenta.id
  where mesa_id = p_mesa and tipo = 'abrir' and estado in ('pendiente', 'en_camino');
  return jsonb_build_object('cuenta_id', v_cuenta.id, 'folio', v_cuenta.folio, 'repetida', false);
end;
$$;

create function privado.atender_solicitud(p_solicitud bigint, p_estado text, p_usuario uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.solicitudes;
begin
  if p_estado is null or p_estado not in ('en_camino', 'atendida', 'cancelada') then raise exception 'datos_invalidos'; end if;
  select * into s from public.solicitudes where id = p_solicitud for update;
  if not found then raise exception 'solicitud_invalida'; end if;
  -- Repetir el toque, o que otro mesero se adelante, no cambia nada.
  if s.estado in ('atendida', 'cancelada') or s.estado::text = p_estado then
    return jsonb_build_object('estado', s.estado, 'repetida', true);
  end if;
  -- Abrir y cobrar se atienden haciéndolo: abrir_mesa y registrar_cobro.
  if p_estado = 'atendida' and s.tipo <> 'ayuda' then raise exception 'solicitud_sin_resolver' using detail = s.tipo::text; end if;
  update public.solicitudes set estado = p_estado::public.estado_solicitud, atendida_por = p_usuario,
    en_camino_en = case when p_estado = 'en_camino' then now() else en_camino_en end,
    atendida_en = case when p_estado <> 'en_camino' then now() end
  where id = s.id;
  return jsonb_build_object('estado', p_estado, 'repetida', false);
end;
$$;

create function privado.registrar_cobro(datos jsonb, p_usuario uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_clave    uuid := (datos ->> 'clave')::uuid;
  v_cuenta   public.cuentas;
  v_importe  numeric(10,2) := (datos ->> 'importe')::numeric;
  v_saldo    numeric;
  v_previo   public.cuenta_cobros;
  s          public.solicitudes;
begin
  if v_clave is null or v_importe is null or v_importe <= 0 or (datos ->> 'forma_pago') is null then raise exception 'datos_invalidos'; end if;
  select * into v_cuenta from public.cuentas where id = (datos ->> 'cuenta_id')::uuid for update;
  if not found then raise exception 'cuenta_invalida'; end if;
  select * into v_previo from public.cuenta_cobros where clave = v_clave;
  if found then
    if v_previo.cuenta_id <> v_cuenta.id then raise exception 'datos_invalidos'; end if;
    return jsonb_build_object('id', v_previo.id, 'saldo', (select saldo from privado.totales(v_cuenta.id)), 'repetido', true);
  end if;
  if v_cuenta.estado = 'cerrada' then raise exception 'cuenta_cerrada'; end if;

  if datos ->> 'solicitud_id' is not null then
    select * into s from public.solicitudes where id = (datos ->> 'solicitud_id')::bigint and cuenta_id = v_cuenta.id and tipo = 'cobro' for update;
    if not found then raise exception 'solicitud_invalida'; end if;
    -- Otro mesero ya la cobró, o el cliente la quitó: hay que mirar la cuenta antes de volver a cobrar.
    if s.estado in ('atendida', 'cancelada') then raise exception 'solicitud_cerrada'; end if;
  end if;
  select saldo into v_saldo from privado.totales(v_cuenta.id);
  if v_importe > v_saldo then raise exception 'excede_saldo' using detail = v_saldo::text; end if;

  insert into public.cuenta_cobros (cuenta_id, comensal_id, solicitud_id, importe, forma_pago, cobrado_por, clave)
  values (v_cuenta.id, s.comensal_id, s.id, v_importe, (datos ->> 'forma_pago')::public.forma_pago, p_usuario, v_clave)
  returning * into v_previo;
  update public.solicitudes set estado = 'atendida', atendida_en = now(), atendida_por = p_usuario where id = s.id;
  perform privado.recalcular_cobros(v_cuenta.id);
  return jsonb_build_object('id', v_previo.id, 'saldo', v_saldo - v_importe, 'repetido', false);
end;
$$;

create function privado.cerrar_cuenta(p_cuenta uuid, p_con_saldo boolean default false, p_usuario uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cuenta public.cuentas;
  v_saldo  numeric;
begin
  select * into v_cuenta from public.cuentas where id = p_cuenta for update;
  if not found then raise exception 'cuenta_invalida'; end if;
  if v_cuenta.estado = 'cerrada' then return jsonb_build_object('repetida', true); end if;
  select saldo into v_saldo from privado.totales(p_cuenta);
  if v_saldo > 0 and p_con_saldo is not true then raise exception 'saldo_pendiente' using detail = v_saldo::text; end if;
  update public.cuentas set estado = 'cerrada', cerrada_en = now(), cerrada_por = p_usuario, saldo_al_cerrar = v_saldo where id = p_cuenta;
  update public.solicitudes set estado = 'cancelada', atendida_en = now(), atendida_por = p_usuario
  where cuenta_id = p_cuenta and estado in ('pendiente', 'en_camino');
  return jsonb_build_object('repetida', false);
end;
$$;

create function public.abrir_mesa(p_mesa bigint) returns jsonb
language sql security definer set search_path = '' as $$ select privado.abrir_mesa(p_mesa, privado.exigir_mesero()); $$;

create function public.atender_solicitud(p_solicitud bigint, p_estado text) returns jsonb
language sql security definer set search_path = '' as $$ select privado.atender_solicitud(p_solicitud, p_estado, privado.exigir_mesero()); $$;

create function public.registrar_cobro(datos jsonb) returns jsonb
language sql security definer set search_path = '' as $$ select privado.registrar_cobro(datos, privado.exigir_mesero()); $$;

create function public.cerrar_cuenta(p_cuenta uuid, p_con_saldo boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_usuario uuid := privado.exigir_mesero();
begin
  if p_con_saldo and not privado.es_encargado() then raise exception 'solo_encargado' using errcode = '42501'; end if;
  return privado.cerrar_cuenta(p_cuenta, p_con_saldo, v_usuario);
end;
$$;

create function public.consultar_cuenta(p_cuenta uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_mesero();
  return (
    select to_jsonb(t) || jsonb_build_object('comensales', (
      select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre, 'consumo', x.consumo, 'neto', x.neto) order by c.orden), '[]')
      from public.comensales c join privado.partes(p_cuenta) x on x.comensal_id = c.id))
    from public.cuentas k cross join lateral privado.totales(k.id) t where k.id = p_cuenta);
end;
$$;
comment on function public.consultar_cuenta(uuid) is 'Total, anticipo, cobrado, saldo y lo que toca a cada quien.';

create function public.cambiar_codigo_mesa(p_mesa bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare v_codigo text;
begin
  if not privado.es_encargado() then raise exception 'solo_encargado' using errcode = '42501'; end if;
  update public.mesa_codigos set codigo = privado.codigo_nuevo(), creado_en = now() where mesa_id = p_mesa returning codigo into v_codigo;
  if v_codigo is null then raise exception 'mesa_invalida'; end if;
  return v_codigo;
end;
$$;
comment on function public.cambiar_codigo_mesa(bigint) is 'Si un código se filtra. Hay que volver a imprimir su QR y grabar su NFC.';

-- ---------------------------------------------------------------------------
-- Permisos y RLS
-- ---------------------------------------------------------------------------

revoke all on public.mesa_codigos, public.wifi_clientes, public.cuentas, public.comensales, public.solicitudes,
  public.cuenta_cobros, public.mesero_mesas from anon, authenticated;
grant all on public.mesa_codigos, public.wifi_clientes, public.cuentas, public.comensales, public.solicitudes,
  public.cuenta_cobros, public.mesero_mesas to service_role;
grant select on public.mesa_codigos, public.wifi_clientes, public.cuentas, public.comensales, public.solicitudes,
  public.cuenta_cobros, public.mesero_mesas to authenticated;
grant insert, update, delete on public.wifi_clientes, public.mesero_mesas to authenticated;

alter table public.mesa_codigos  enable row level security;
alter table public.wifi_clientes enable row level security;
alter table public.cuentas       enable row level security;
alter table public.comensales    enable row level security;
alter table public.solicitudes   enable row level security;
alter table public.cuenta_cobros enable row level security;
alter table public.mesero_mesas  enable row level security;

create policy "encargado ve codigos"     on public.mesa_codigos  for select to authenticated using ((select privado.es_encargado()));
create policy "personal ve wifi"         on public.wifi_clientes for select to authenticated using ((select privado.es_personal()));
create policy "encargado edita wifi"     on public.wifi_clientes for all to authenticated
  using ((select privado.es_encargado())) with check ((select privado.es_encargado()));
create policy "personal ve cuentas"      on public.cuentas       for select to authenticated using ((select privado.es_personal()));
create policy "personal ve comensales"   on public.comensales    for select to authenticated using ((select privado.es_personal()));
create policy "personal ve solicitudes"  on public.solicitudes   for select to authenticated using ((select privado.es_personal()));
create policy "personal ve cobros"       on public.cuenta_cobros for select to authenticated using ((select privado.es_personal()));
create policy "personal ve asignaciones" on public.mesero_mesas  for select to authenticated using ((select privado.es_personal()));
create policy "encargado asigna mesas"   on public.mesero_mesas  for all to authenticated
  using ((select privado.es_encargado())) with check ((select privado.es_encargado()));

revoke all on function
  privado.codigo_nuevo(), privado.dar_codigo(), privado.totales(uuid), privado.partes(uuid),
  privado.importe_de(uuid, uuid, text, integer), privado.recalcular_cobros(uuid), privado.cuenta_cambio(),
  privado.mesa_por_codigo(text), privado.huella(uuid), privado.comensal_actual(text, uuid), privado.atiende_mesas(),
  privado.exigir_mesero(), privado.abrir_mesa(bigint, uuid), privado.atender_solicitud(bigint, text, uuid),
  privado.registrar_cobro(jsonb, uuid), privado.cerrar_cuenta(uuid, boolean, uuid)
  from public, anon, authenticated, service_role;

revoke all on function
  public.mesa_estado(text, uuid), public.mesa_wifi(text), public.mesa_avisar(text, text, text, uuid),
  public.mesa_unirse(text, uuid, text), public.mesa_pedir(text, uuid, jsonb),
  public.mesa_usar_reservacion(text, uuid, bigint, text), public.mesa_cancelar_cobro(text, uuid),
  public.mesa_pedir_cuenta(text, uuid, text, text, integer, numeric),
  public.abrir_mesa(bigint), public.atender_solicitud(bigint, text), public.registrar_cobro(jsonb),
  public.cerrar_cuenta(uuid, boolean), public.consultar_cuenta(uuid), public.cambiar_codigo_mesa(bigint)
  from public, anon, authenticated, service_role;

grant execute on function
  public.mesa_estado(text, uuid), public.mesa_wifi(text), public.mesa_avisar(text, text, text, uuid),
  public.mesa_unirse(text, uuid, text), public.mesa_pedir(text, uuid, jsonb),
  public.mesa_usar_reservacion(text, uuid, bigint, text), public.mesa_cancelar_cobro(text, uuid),
  public.mesa_pedir_cuenta(text, uuid, text, text, integer, numeric)
  to service_role;

grant execute on function
  public.abrir_mesa(bigint), public.atender_solicitud(bigint, text), public.registrar_cobro(jsonb),
  public.cerrar_cuenta(uuid, boolean), public.consultar_cuenta(uuid), public.cambiar_codigo_mesa(bigint)
  to authenticated;

alter publication supabase_realtime add table public.cuentas, public.solicitudes;
