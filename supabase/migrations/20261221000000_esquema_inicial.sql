-- Plantilla de restaurantes: esquema compartido por la web del cliente y el tablero.
-- Un proyecto de Supabase por negocio, por eso ninguna tabla lleva id de negocio.

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------

create type public.version_plantilla as enum ('basico', 'avanzado', 'premier');
create type public.rol_personal      as enum ('encargado', 'cocina');
create type public.tipo_entrega      as enum ('mesa', 'recoger', 'domicilio');
create type public.estado_pedido     as enum ('recibido', 'en_cocina', 'listo', 'entregado', 'cancelado');

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table public.negocio (
  id                smallint primary key default 1 check (id = 1),
  nombre            text not null,
  descripcion       text not null default '',
  tipo_cocina       text not null default 'Mexicana',
  telefono          text not null,
  whatsapp          text not null check (whatsapp ~ '^[0-9]{12,15}$'),
  calle             text not null,
  colonia           text,
  ciudad            text not null,
  estado            text not null,
  codigo_postal     text,
  latitud           numeric(9,6),
  longitud          numeric(9,6),
  zona_horaria      text not null default 'America/Hermosillo',
  version           public.version_plantilla not null default 'basico',
  es_demo           boolean not null default false,
  acepta_pedidos    boolean not null default true,
  exigir_horario    boolean not null default true,
  ofrece_domicilio  boolean not null default true,
  costo_envio       numeric(10,2) not null default 0 check (costo_envio >= 0),
  aviso_privacidad  text not null default '',
  aviso_version     text not null default '1',
  portada_url       text,
  portada_alt       text not null default '',
  lugar_url         text,
  lugar_alt         text not null default '',
  lugar_titulo      text not null default 'Ubicación y horario',
  color_oscuro      text not null default '#1a120d' check (color_oscuro ~ '^#[0-9A-Fa-f]{6}$'),
  color_acento      text not null default '#d5e05b' check (color_acento ~ '^#[0-9A-Fa-f]{6}$'),
  actualizado_en    timestamptz not null default now()
);
comment on column public.negocio.whatsapp is 'Solo dígitos, con lada de país: 526621234567.';
comment on column public.negocio.version is 'La cambia Onvexa. El personal del negocio no puede modificarla.';
comment on column public.negocio.es_demo is 'Muestra la etiqueta de contenido ficticio y evita que buscadores indexen el sitio.';
comment on column public.negocio.portada_url is 'Foto horizontal de una mesa servida, vista desde arriba, de 3000 px de ancho o más. La portada la recorre.';
comment on column public.negocio.color_oscuro is 'Fondo de barra, portada y pie. Lo define Onvexa.';
comment on column public.negocio.color_acento is 'Botones principales. Lo define Onvexa.';
comment on column public.negocio.exigir_horario is 'Si es verdadero, no entran pedidos fuera de horario.';

create table public.horarios (
  id     bigint generated always as identity primary key,
  dia    smallint not null check (dia between 0 and 6),
  abre   time not null,
  cierra time not null check (cierra <> abre),
  unique (dia, abre)
);
comment on column public.horarios.dia is '0 = domingo ... 6 = sábado. Un día sin filas está cerrado.';
comment on column public.horarios.cierra is 'Si es menor que abre, cierra pasada la medianoche.';

create table public.personal (
  usuario_id uuid primary key references auth.users (id) on delete cascade,
  nombre     text not null,
  rol        public.rol_personal not null default 'cocina',
  activo     boolean not null default true,
  creado_en  timestamptz not null default now()
);

create table public.mesas (
  id     bigint generated always as identity primary key,
  numero integer not null unique check (numero > 0),
  nombre text,
  activa boolean not null default true
);
comment on column public.mesas.numero is 'Es el valor que viaja en el QR: ?mesa=5.';

create table public.categorias (
  id     uuid primary key default gen_random_uuid(),
  slug   text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  nombre text not null,
  orden  integer not null default 0,
  activa boolean not null default true
);

create table public.platillos (
  id               uuid primary key default gen_random_uuid(),
  categoria_id     uuid not null references public.categorias (id) on delete restrict,
  slug             text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  nombre           text not null,
  descripcion      text not null default '',
  precio           numeric(10,2) not null check (precio > 0),
  imagen_url       text,
  imagen_alt       text,
  orden            integer not null default 0,
  activo           boolean not null default true,
  disponible       boolean not null default true,
  destacado        boolean not null default false,
  destacado_orden  integer not null default 0,
  foco_x           numeric(4,3) check (foco_x between 0 and 1),
  foco_y           numeric(4,3) check (foco_y between 0 and 1),
  foco_ancho       numeric(4,3) check (foco_ancho between 0.05 and 1),
  actualizado_en   timestamptz not null default now(),
  constraint destacado_completo check (
    not destacado
    or (foco_x is not null and foco_y is not null and foco_ancho is not null)
  )
);
comment on column public.platillos.precio is 'Precio final al consumidor, con IVA.';
comment on column public.platillos.activo is 'Falso: el platillo no aparece en el menú.';
comment on column public.platillos.disponible is 'Falso: aparece como agotado y no se puede pedir.';
comment on column public.platillos.foco_x is 'Centro del platillo en la foto de portada, de izquierda (0) a derecha (1).';
comment on column public.platillos.foco_y is 'Centro del platillo en la foto de portada, de arriba (0) a abajo (1).';
comment on column public.platillos.foco_ancho is 'Ancho del platillo respecto al ancho de la foto de portada.';
create index platillos_categoria_idx on public.platillos (categoria_id, orden);

create table public.promociones (
  id                 uuid primary key default gen_random_uuid(),
  titulo             text not null,
  descripcion        text not null default '',
  platillo_id        uuid references public.platillos (id) on delete cascade,
  precio_promocional numeric(10,2) check (precio_promocional > 0),
  dias               smallint[] not null default '{0,1,2,3,4,5,6}'
                     check (dias <@ '{0,1,2,3,4,5,6}'::smallint[] and cardinality(dias) > 0),
  desde              date,
  hasta              date,
  imagen_url         text,
  imagen_alt         text not null default '',
  activa             boolean not null default true,
  orden              integer not null default 0,
  check (hasta is null or desde is null or hasta >= desde),
  check (precio_promocional is null or platillo_id is not null)
);
comment on table public.promociones is 'Con platillo y precio cambia lo que se cobra. Sin precio es solo informativa.';
create index promociones_platillo_idx on public.promociones (platillo_id);

create table public.pedidos (
  id                 uuid primary key default gen_random_uuid(),
  folio              bigint generated always as identity unique,
  estado             public.estado_pedido not null default 'recibido',
  tipo_entrega       public.tipo_entrega not null,
  mesa_id            bigint references public.mesas (id) on delete restrict,
  cliente_nombre     text not null check (char_length(cliente_nombre) between 2 and 80),
  cliente_telefono   text check (cliente_telefono ~ '^[0-9]{10}$'),
  direccion          text check (char_length(direccion) between 8 and 300),
  notas              text check (char_length(notas) <= 500),
  subtotal           numeric(10,2) not null check (subtotal >= 0),
  costo_envio        numeric(10,2) not null default 0 check (costo_envio >= 0),
  total              numeric(10,2) generated always as (subtotal + costo_envio) stored,
  aviso_aceptado_en  timestamptz not null default now(),
  aviso_version      text not null,
  clave_cliente      uuid not null unique,
  token_seguimiento  uuid not null unique default gen_random_uuid(),
  creado_en          timestamptz not null default now(),
  actualizado_en     timestamptz not null default now(),
  constraint mesa_segun_entrega check ((tipo_entrega = 'mesa') = (mesa_id is not null)),
  constraint direccion_segun_entrega check ((tipo_entrega = 'domicilio') = (direccion is not null)),
  constraint telefono_segun_entrega check (tipo_entrega = 'mesa' or cliente_telefono is not null)
);
comment on column public.pedidos.clave_cliente is 'La genera el navegador una vez por carrito. Evita pedidos duplicados al reintentar.';
comment on column public.pedidos.token_seguimiento is 'Permite al cliente ver su propio pedido sin cuenta.';
create index pedidos_tablero_idx on public.pedidos (estado, creado_en desc);
create index pedidos_mesa_idx on public.pedidos (mesa_id);

create table public.pedido_partidas (
  id              bigint generated always as identity primary key,
  pedido_id       uuid not null references public.pedidos (id) on delete cascade,
  platillo_id     uuid references public.platillos (id) on delete set null,
  nombre_platillo text not null,
  precio_unitario numeric(10,2) not null check (precio_unitario > 0),
  cantidad        integer not null check (cantidad between 1 and 50),
  notas           text check (char_length(notas) <= 200),
  importe         numeric(10,2) generated always as (precio_unitario * cantidad) stored
);
comment on table public.pedido_partidas is 'Nombre y precio se copian al pedir: editar el menú no altera pedidos anteriores.';
create index pedido_partidas_pedido_idx on public.pedido_partidas (pedido_id);
create index pedido_partidas_platillo_idx on public.pedido_partidas (platillo_id);

create table public.pedido_eventos (
  id           bigint generated always as identity primary key,
  pedido_id    uuid not null references public.pedidos (id) on delete cascade,
  estado       public.estado_pedido not null,
  cambiado_por uuid references auth.users (id) on delete set null,
  creado_en    timestamptz not null default now()
);
comment on table public.pedido_eventos is 'Historial de estados. Lo llena un trigger; nadie escribe aquí directamente.';
create index pedido_eventos_pedido_idx on public.pedido_eventos (pedido_id, creado_en);

-- ---------------------------------------------------------------------------
-- Funciones internas (esquema no expuesto por la API)
-- ---------------------------------------------------------------------------

create schema privado;
revoke all on schema privado from public;
grant usage on schema privado to authenticated;

create function privado.es_personal() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.personal
    where usuario_id = (select auth.uid()) and activo
  );
$$;

create function privado.es_encargado() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.personal
    where usuario_id = (select auth.uid()) and activo and rol = 'encargado'
  );
$$;

create function privado.marcar_actualizacion() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

create function privado.registrar_estado() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.estado is distinct from old.estado then
    insert into public.pedido_eventos (pedido_id, estado, cambiado_por)
    values (new.id, new.estado, (select auth.uid()));
  end if;
  return new;
end;
$$;

revoke all on all functions in schema privado from public;
grant execute on function privado.es_personal(), privado.es_encargado() to authenticated;

create trigger negocio_actualizado before update on public.negocio
  for each row execute function privado.marcar_actualizacion();
create trigger platillos_actualizado before update on public.platillos
  for each row execute function privado.marcar_actualizacion();
create trigger pedidos_actualizado before update on public.pedidos
  for each row execute function privado.marcar_actualizacion();
create trigger pedidos_historial after insert or update of estado on public.pedidos
  for each row execute function privado.registrar_estado();

-- ---------------------------------------------------------------------------
-- Lectura pública del menú, con el precio que aplica hoy
-- ---------------------------------------------------------------------------

create view public.menu_publico with (security_invoker = true) as
select
  p.id, p.categoria_id, c.slug as categoria_slug, c.nombre as categoria_nombre, c.orden as categoria_orden,
  p.slug, p.nombre, p.descripcion, p.imagen_url, p.imagen_alt, p.orden, p.disponible,
  p.precio as precio_regular,
  least(p.precio, promo.precio) as precio,
  p.destacado, p.destacado_orden, p.foco_x, p.foco_y, p.foco_ancho
from public.platillos p
join public.categorias c on c.id = p.categoria_id and c.activa
cross join public.negocio n
left join lateral (
  select min(pr.precio_promocional) as precio
  from public.promociones pr
  where pr.platillo_id = p.id
    and pr.activa
    and extract(dow from now() at time zone n.zona_horaria)::smallint = any (pr.dias)
    and (pr.desde is null or pr.desde <= (now() at time zone n.zona_horaria)::date)
    and (pr.hasta is null or pr.hasta >= (now() at time zone n.zona_horaria)::date)
) promo on true
where p.activo;

create function public.esta_abierto(momento timestamptz default now()) returns boolean
language sql stable security invoker set search_path = '' as $$
  with l as (
    select extract(dow from momento at time zone n.zona_horaria)::int as dia,
           (momento at time zone n.zona_horaria)::time as hora
    from public.negocio n
  )
  select exists (
    select 1 from public.horarios h, l
    where (h.dia = l.dia and l.hora >= h.abre and (l.hora < h.cierra or h.cierra < h.abre))
       or (h.dia = (l.dia + 6) % 7 and h.cierra < h.abre and l.hora < h.cierra)
  );
$$;

-- ---------------------------------------------------------------------------
-- Alta de pedidos. Única puerta de entrada; solo la llama el servidor de la web.
-- El navegador nunca manda precios: se calculan aquí.
-- ---------------------------------------------------------------------------

create function public.crear_pedido(datos jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_negocio  public.negocio;
  v_pedido   public.pedidos;
  v_clave    uuid := (datos ->> 'clave_cliente')::uuid;
  v_tipo     public.tipo_entrega := (datos ->> 'tipo_entrega')::public.tipo_entrega;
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
  if v_negocio.exigir_horario and not public.esta_abierto() then raise exception 'cerrado'; end if;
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
      'precio', v_platillo.precio, 'cantidad', v_cantidad, 'notas', nullif(trim(v_partida ->> 'notas'), ''));
    v_subtotal := v_subtotal + v_platillo.precio * v_cantidad;
  end loop;

  -- Si el precio cambió mientras el cliente armaba su pedido, debe verlo antes de confirmar.
  if (datos ->> 'total_visto')::numeric is distinct from v_subtotal + v_envio then
    raise exception 'precio_cambio' using detail = (v_subtotal + v_envio)::text;
  end if;

  -- Se inserta ya calculado: el tablero recibe por tiempo real el total correcto.
  insert into public.pedidos (
    tipo_entrega, mesa_id, cliente_nombre, cliente_telefono, direccion, notas,
    subtotal, costo_envio, aviso_version, clave_cliente
  ) values (
    v_tipo, v_mesa_id, trim(datos ->> 'nombre'), nullif(trim(datos ->> 'telefono'), ''),
    case when v_tipo = 'domicilio' then nullif(trim(datos ->> 'direccion'), '') end,
    nullif(trim(datos ->> 'notas'), ''),
    v_subtotal, v_envio, v_negocio.aviso_version, v_clave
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
    (pedido_id, platillo_id, nombre_platillo, precio_unitario, cantidad, notas)
  select v_pedido.id, (l ->> 'id')::uuid, l ->> 'nombre', (l ->> 'precio')::numeric,
         (l ->> 'cantidad')::integer, l ->> 'notas'
  from jsonb_array_elements(v_lineas) with ordinality as t (l, n) order by n;

  return jsonb_build_object('id', v_pedido.id, 'folio', v_pedido.folio,
    'token', v_pedido.token_seguimiento, 'total', v_pedido.total, 'repetido', false);
end;
$$;

create function public.consultar_pedido(token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'folio', p.folio, 'estado', p.estado, 'tipo_entrega', p.tipo_entrega, 'mesa', m.numero,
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

-- ---------------------------------------------------------------------------
-- Permisos y RLS
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;
revoke all on function public.crear_pedido(jsonb), public.consultar_pedido(uuid),
  public.esta_abierto(timestamptz) from public, anon, authenticated;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant execute on function public.crear_pedido(jsonb), public.consultar_pedido(uuid) to service_role;
grant execute on function public.esta_abierto(timestamptz) to anon, authenticated, service_role;

grant select on public.negocio, public.horarios, public.mesas, public.categorias,
  public.platillos, public.promociones, public.menu_publico to anon, authenticated;
grant select on public.personal, public.pedidos, public.pedido_partidas, public.pedido_eventos to authenticated;

grant insert, update, delete on public.horarios, public.mesas, public.categorias,
  public.platillos, public.promociones to authenticated;
grant update (nombre, descripcion, tipo_cocina, telefono, whatsapp, calle, colonia, ciudad, estado,
  codigo_postal, latitud, longitud, acepta_pedidos, exigir_horario, ofrece_domicilio, costo_envio,
  aviso_privacidad, aviso_version, portada_url, portada_alt, lugar_url, lugar_alt, lugar_titulo) on public.negocio to authenticated;
grant update (estado) on public.pedidos to authenticated;

alter table public.negocio         enable row level security;
alter table public.horarios        enable row level security;
alter table public.personal        enable row level security;
alter table public.mesas           enable row level security;
alter table public.categorias      enable row level security;
alter table public.platillos       enable row level security;
alter table public.promociones     enable row level security;
alter table public.pedidos         enable row level security;
alter table public.pedido_partidas enable row level security;
alter table public.pedido_eventos  enable row level security;

-- Público: solo lo que está a la vista en la web.
create policy "negocio visible"        on public.negocio     for select to anon, authenticated using (true);
create policy "horarios visibles"      on public.horarios    for select to anon, authenticated using (true);
create policy "mesas activas visibles" on public.mesas       for select to anon, authenticated using (activa);
create policy "categorias visibles"    on public.categorias  for select to anon, authenticated using (activa);
create policy "platillos visibles"     on public.platillos   for select to anon, authenticated using (activo);
create policy "promociones visibles"   on public.promociones for select to anon, authenticated using (activa);

-- Personal: ve todo lo operativo, incluido lo oculto.
create policy "personal ve mesas"       on public.mesas           for select to authenticated using ((select privado.es_personal()));
create policy "personal ve categorias"  on public.categorias      for select to authenticated using ((select privado.es_personal()));
create policy "personal ve platillos"   on public.platillos       for select to authenticated using ((select privado.es_personal()));
create policy "personal ve promociones" on public.promociones     for select to authenticated using ((select privado.es_personal()));
create policy "personal ve pedidos"     on public.pedidos         for select to authenticated using ((select privado.es_personal()));
create policy "personal ve partidas"    on public.pedido_partidas for select to authenticated using ((select privado.es_personal()));
create policy "personal ve historial"   on public.pedido_eventos  for select to authenticated using ((select privado.es_personal()));
create policy "personal ve al equipo"   on public.personal        for select to authenticated using ((select privado.es_personal()));

create policy "personal cambia estado" on public.pedidos for update to authenticated
  using ((select privado.es_personal())) with check ((select privado.es_personal()));

-- Encargado: edita el negocio y el menú.
create policy "encargado edita negocio" on public.negocio for update to authenticated
  using ((select privado.es_encargado())) with check ((select privado.es_encargado()));
create policy "encargado edita horarios" on public.horarios for all to authenticated
  using ((select privado.es_encargado())) with check ((select privado.es_encargado()));
create policy "encargado edita mesas" on public.mesas for all to authenticated
  using ((select privado.es_encargado())) with check ((select privado.es_encargado()));
create policy "encargado edita categorias" on public.categorias for all to authenticated
  using ((select privado.es_encargado())) with check ((select privado.es_encargado()));
create policy "encargado edita platillos" on public.platillos for all to authenticated
  using ((select privado.es_encargado())) with check ((select privado.es_encargado()));
create policy "encargado edita promociones" on public.promociones for all to authenticated
  using ((select privado.es_encargado())) with check ((select privado.es_encargado()));

-- ---------------------------------------------------------------------------
-- Fotos del menú
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu', 'menu', true, 5242880, '{image/webp,image/avif,image/png,image/jpeg}');

create policy "encargado lista fotos" on storage.objects for select to authenticated
  using (bucket_id = 'menu' and (select privado.es_encargado()));
create policy "encargado sube fotos" on storage.objects for insert to authenticated
  with check (bucket_id = 'menu' and (select privado.es_encargado()));
create policy "encargado reemplaza fotos" on storage.objects for update to authenticated
  using (bucket_id = 'menu' and (select privado.es_encargado()))
  with check (bucket_id = 'menu' and (select privado.es_encargado()));
create policy "encargado borra fotos" on storage.objects for delete to authenticated
  using (bucket_id = 'menu' and (select privado.es_encargado()));

-- ---------------------------------------------------------------------------
-- Tiempo real para el tablero
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.pedidos;
