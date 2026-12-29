-- El dueño y el gerente administran el menú, el equipo y los datos de la página desde /panel.
-- Se corre una vez, después de 20270101000000. Lo que ya existía se conserva.
-- "Gerente" es el nombre que se ve en pantalla del rol 'encargado'. Las ventas siguen siendo solo del dueño.

alter table public.personal
  add column usuario text unique
    constraint usuario_valido check (char_length(usuario) between 3 and 30 and usuario ~ '^[a-z0-9]+([.-][a-z0-9]+)*$'),
  add column clave_temporal boolean not null default false;
comment on column public.personal.usuario is 'Con qué entra quien no tiene correo. Vacío: entra con su correo.';
comment on column public.personal.clave_temporal is 'Verdadero: la contraseña la conoce quien le dio acceso. Al entrar tiene que elegir otra.';

create table public.dias_cerrados (
  fecha     date primary key,
  creado_en timestamptz not null default now()
);
comment on table public.dias_cerrados is 'Días sueltos en que no se abre. Un turno que empieza la noche anterior sí termina.';

-- ---------------------------------------------------------------------------
-- Un día cerrado no recibe pedidos ni reservaciones
-- ---------------------------------------------------------------------------

create or replace function public.esta_abierto(momento timestamptz default now()) returns boolean
language sql stable security invoker set search_path = '' as $$
  with l as (
    select extract(dow from momento at time zone n.zona_horaria)::int as dia,
           (momento at time zone n.zona_horaria)::date as fecha,
           (momento at time zone n.zona_horaria)::time as hora
    from public.negocio n
  )
  select exists (
    select 1 from public.horarios h, l
    where (h.dia = l.dia and l.hora >= h.abre and (l.hora < h.cierra or h.cierra < h.abre)
           and not exists (select 1 from public.dias_cerrados c where c.fecha = l.fecha))
       or (h.dia = (l.dia + 6) % 7 and h.cierra < h.abre and l.hora < h.cierra
           and not exists (select 1 from public.dias_cerrados c where c.fecha = l.fecha - 1))
  );
$$;

create or replace function privado.abre_a(p_fecha date, p_hora time) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.horarios h
    where (h.dia = extract(dow from p_fecha) and p_hora >= h.abre and (p_hora < h.cierra or h.cierra < h.abre)
           and not exists (select 1 from public.dias_cerrados c where c.fecha = p_fecha))
       or (h.dia = (extract(dow from p_fecha)::int + 6) % 7 and h.cierra < h.abre and p_hora < h.cierra
           and not exists (select 1 from public.dias_cerrados c where c.fecha = p_fecha - 1)));
$$;

-- ---------------------------------------------------------------------------
-- Quién puede
-- ---------------------------------------------------------------------------

create function privado.exigir_gerente() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.es_encargado() then raise exception 'sin_permiso' using errcode = '42501'; end if;
end;
$$;

-- A quién puede dar de alta o cambiar quien llama. Nadie toca a un dueño, ni un gerente a otro: eso lo hace Onvexa o el dueño.
create function privado.puede_con(p_rol text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(case
    when privado.tiene_rol('dueno') then p_rol in ('encargado', 'mesero', 'cocina', 'recepcion', 'caja', 'mostrador')
    when privado.tiene_rol('encargado') then p_rol in ('mesero', 'cocina', 'recepcion', 'caja', 'mostrador') end, false);
$$;

-- ---------------------------------------------------------------------------
-- Menú
-- ---------------------------------------------------------------------------

create function privado.slug(p_texto text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(trim(both '-' from regexp_replace(
    translate(lower(p_texto), 'áàâäãéèêëíìîïóòôöõúùûüñç', 'aaaaaeeeeiiiiooooouuuunc'), '[^a-z0-9]+', '-', 'g')), ''), 'nuevo');
$$;

-- Un nombre que se puede leer: de una línea y con alguna letra o número.
create function privado.nombre_limpio(p_texto text, p_maximo integer) returns text
language plpgsql immutable set search_path = '' as $$
declare v text := trim(p_texto);
begin
  if v is null or char_length(v) not between 1 and p_maximo or v ~ '[[:cntrl:]]' or v !~ '[[:alnum:]]' then raise exception 'datos_invalidos'; end if;
  return v;
end;
$$;

-- El id lo pone la pantalla: si se cae la conexión y se reintenta, no se duplica.
-- `despues`: detrás de cuál va. Vacío es la primera; una que ya no existe, la última.
create function public.panel_guardar_categoria(datos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id     uuid := (datos ->> 'id')::uuid;
  v_nombre text;
  v_slug   text;
  v_n      integer := 1;
begin
  perform privado.exigir_gerente();
  v_nombre := privado.nombre_limpio(datos ->> 'nombre', 60);
  if v_id is null or (datos ->> 'activa')::boolean is null then raise exception 'datos_invalidos'; end if;
  perform pg_advisory_xact_lock(hashtext('panel_menu'));
  -- La página agrupa por nombre: dos iguales se verían como una sola.
  if exists (select 1 from public.categorias where id <> v_id and privado.slug(nombre) = privado.slug(v_nombre)) then raise exception 'categoria_repetida'; end if;

  if exists (select 1 from public.categorias where id = v_id) then
    update public.categorias set nombre = v_nombre, activa = (datos ->> 'activa')::boolean where id = v_id;
  else
    v_slug := privado.slug(v_nombre);
    while exists (select 1 from public.categorias where slug = v_slug) loop
      v_n := v_n + 1;
      v_slug := privado.slug(v_nombre) || '-' || v_n;
    end loop;
    insert into public.categorias (id, slug, nombre, activa) values (v_id, v_slug, v_nombre, (datos ->> 'activa')::boolean);
  end if;

  update public.categorias c set orden = x.n
  from (
    select o.id, row_number() over (order by o.lugar) as n from (
      select id, row_number() over (order by orden, nombre, id)::numeric as lugar from public.categorias where id <> v_id
      union all
      select v_id, case when nullif(datos ->> 'despues', '') is null then 0 else coalesce((
        select r.lugar + 0.5 from (select id, row_number() over (order by orden, nombre, id) as lugar from public.categorias where id <> v_id) r
        where r.id = (datos ->> 'despues')::uuid), 1000000) end) o) x
  where c.id = x.id and c.orden is distinct from x.n;
end;
$$;

create function public.panel_guardar_platillo(datos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v           public.platillos;
  v_id        uuid := (datos ->> 'id')::uuid;
  v_categoria uuid := (datos ->> 'categoria_id')::uuid;
  v_precio    numeric := round((datos ->> 'precio')::numeric, 2);
  v_texto     text := trim(coalesce(datos ->> 'descripcion', ''));
  v_foto      text := nullif(datos ->> 'foto', '');
  v_activo    boolean := (datos ->> 'activo')::boolean;
  v_hay       boolean := (datos ->> 'disponible')::boolean;
  v_nombre    text;
  v_slug      text;
  v_n         integer := 1;
begin
  perform privado.exigir_gerente();
  v_nombre := privado.nombre_limpio(datos ->> 'nombre', 80);
  if v_id is null or v_activo is null or v_hay is null or v_precio is null or v_precio <= 0 or v_precio >= 100000
     or char_length(v_texto) > 300 or (v_foto is not null and not privado.es_foto(v_foto)) then raise exception 'datos_invalidos'; end if;
  perform pg_advisory_xact_lock(hashtext('panel_menu'));
  if not exists (select 1 from public.categorias where id = v_categoria) then raise exception 'categoria_invalida'; end if;

  select * into v from public.platillos where id = v_id for update;
  if found then
    -- Los pedidos ya hechos guardan su propio nombre y precio.
    update public.platillos set categoria_id = v_categoria, nombre = v_nombre, descripcion = v_texto, precio = v_precio, activo = v_activo, disponible = v_hay,
      imagen_url = v_foto, imagen_alt = case when v_foto is distinct from v.imagen_url then null else v.imagen_alt end
    where id = v_id;
  else
    v_slug := privado.slug(v_nombre);
    while exists (select 1 from public.platillos where slug = v_slug) loop
      v_n := v_n + 1;
      v_slug := privado.slug(v_nombre) || '-' || v_n;
    end loop;
    insert into public.platillos (id, categoria_id, slug, nombre, descripcion, precio, activo, disponible, imagen_url)
    values (v_id, v_categoria, v_slug, v_nombre, v_texto, v_precio, v_activo, v_hay, v_foto);
  end if;

  update public.platillos p set orden = x.n
  from (
    select o.id, row_number() over (order by o.lugar) as n from (
      select id, row_number() over (order by orden, nombre, id)::numeric as lugar from public.platillos where categoria_id = v_categoria and id <> v_id
      union all
      select v_id, case when nullif(datos ->> 'despues', '') is null then 0 else coalesce((
        select r.lugar + 0.5 from (select id, row_number() over (order by orden, nombre, id) as lugar from public.platillos where categoria_id = v_categoria and id <> v_id) r
        where r.id = (datos ->> 'despues')::uuid), 1000000) end) o) x
  where p.id = x.id and p.orden is distinct from x.n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Página
-- ---------------------------------------------------------------------------

create function public.panel_guardar_promocion(datos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id       uuid := (datos ->> 'id')::uuid;
  v_platillo uuid := nullif(datos ->> 'platillo_id', '')::uuid;
  v_precio   numeric := round((datos ->> 'precio')::numeric, 2);
  v_regular  numeric;
  v_desde    date := nullif(datos ->> 'desde', '')::date;
  v_hasta    date := nullif(datos ->> 'hasta', '')::date;
  v_texto    text := trim(coalesce(datos ->> 'descripcion', ''));
  v_foto     text := nullif(datos ->> 'foto', '');
  v_titulo   text;
  v_dias     smallint[];
begin
  perform privado.exigir_gerente();
  v_titulo := privado.nombre_limpio(datos ->> 'titulo', 80);
  select array_agg(distinct x::smallint order by x::smallint) into v_dias from jsonb_array_elements_text(datos -> 'dias') x;
  if v_id is null or (datos ->> 'activa')::boolean is null or char_length(v_texto) > 200 or v_dias is null or not v_dias <@ '{0,1,2,3,4,5,6}'::smallint[]
     or v_hasta < v_desde or (v_foto is not null and not privado.es_foto(v_foto)) then raise exception 'datos_invalidos'; end if;
  if v_platillo is not null then
    select precio into v_regular from public.platillos where id = v_platillo;
    if not found then raise exception 'platillo_no_existe'; end if;
  end if;
  if v_precio is not null and (v_platillo is null or v_precio <= 0) then raise exception 'datos_invalidos'; end if;
  if v_precio >= v_regular then raise exception 'promocion_no_baja'; end if;

  insert into public.promociones (id, titulo, descripcion, platillo_id, precio_promocional, dias, desde, hasta, imagen_url, activa, orden)
  values (v_id, v_titulo, v_texto, v_platillo, v_precio, v_dias, v_desde, v_hasta, v_foto, (datos ->> 'activa')::boolean,
    (select coalesce(max(orden), 0) + 1 from public.promociones))
  on conflict (id) do update set titulo = excluded.titulo, descripcion = excluded.descripcion, platillo_id = excluded.platillo_id,
    precio_promocional = excluded.precio_promocional, dias = excluded.dias, desde = excluded.desde, hasta = excluded.hasta, activa = excluded.activa,
    imagen_alt = case when excluded.imagen_url is distinct from promociones.imagen_url then '' else promociones.imagen_alt end,
    imagen_url = excluded.imagen_url;
end;
$$;

-- La semana completa, de una vez: [{ dia, abre, cierra }]. Un día que no viene queda cerrado.
create function public.panel_guardar_horario(datos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c_semana constant integer := 7 * 1440;
begin
  perform privado.exigir_gerente();
  if jsonb_typeof(datos) is distinct from 'array' or jsonb_array_length(datos) > 21 then raise exception 'datos_invalidos'; end if;
  if jsonb_array_length(datos) = 0 then raise exception 'sin_horario'; end if;
  if exists (select 1 from jsonb_to_recordset(datos) x(dia integer, abre time, cierra time)
      where x.dia is null or x.dia not between 0 and 6 or x.abre is null or x.cierra is null or x.abre = x.cierra) then raise exception 'datos_invalidos'; end if;
  -- En minutos desde el domingo. El turno que cierra de madrugada se mete en el día siguiente, y el del sábado, en el domingo.
  if exists (
    with t as (
      select row_number() over () as n, x.dia * 1440 + extract(epoch from x.abre) / 60 as inicio,
        x.dia * 1440 + extract(epoch from x.cierra) / 60 + case when x.cierra < x.abre then 1440 else 0 end as fin
      from jsonb_to_recordset(datos) x(dia integer, abre time, cierra time))
    select 1 from t a join t b on a.n <> b.n cross join (values (0), (c_semana)) v(vuelta)
    where a.inicio < b.fin + v.vuelta and b.inicio + v.vuelta < a.fin) then raise exception 'horario_encimado'; end if;

  delete from public.horarios where true;
  insert into public.horarios (dia, abre, cierra)
  select x.dia, x.abre, x.cierra from jsonb_to_recordset(datos) x(dia integer, abre time, cierra time) order by x.dia, x.abre;
end;
$$;

-- Lo que ya estaba reservado ese día no se cancela solo: la pantalla dice cuántas son para llamarles.
create function public.panel_cerrar_dia(p_fecha date, p_cerrado boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_hoy date := (select (now() at time zone zona_horaria)::date from public.negocio);
begin
  perform privado.exigir_gerente();
  if p_fecha is null or p_cerrado is null or p_fecha not between v_hoy and v_hoy + 365 then raise exception 'fecha_invalida'; end if;
  if p_cerrado then
    insert into public.dias_cerrados (fecha) values (p_fecha) on conflict do nothing;
  else
    delete from public.dias_cerrados where fecha = p_fecha;
  end if;
end;
$$;

create function public.panel_guardar_contacto(datos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_calle   text;
  v_ciudad  text;
  v_estado  text;
  v_colonia text := nullif(trim(datos ->> 'colonia'), '');
  v_postal  text := nullif(trim(datos ->> 'codigo_postal'), '');
begin
  perform privado.exigir_gerente();
  v_calle := privado.nombre_limpio(datos ->> 'calle', 120);
  v_ciudad := privado.nombre_limpio(datos ->> 'ciudad', 60);
  v_estado := privado.nombre_limpio(datos ->> 'estado', 60);
  if char_length(v_colonia) > 80 or v_colonia ~ '[[:cntrl:]]' or v_postal !~ '^[0-9]{5}$'
     or (datos ->> 'telefono' ~ '^[2-9][0-9]{9}$') is not true or (datos ->> 'whatsapp' ~ '^[2-9][0-9]{9}$') is not true then raise exception 'datos_invalidos'; end if;
  update public.negocio n set
    telefono = datos ->> 'telefono', whatsapp = '52' || (datos ->> 'whatsapp'),
    -- El punto del mapa era de la dirección anterior. Sin él, el mapa busca la dirección escrita.
    latitud = case when x.cambio then null else n.latitud end, longitud = case when x.cambio then null else n.longitud end,
    calle = v_calle, colonia = v_colonia, ciudad = v_ciudad, estado = v_estado, codigo_postal = v_postal
  from (select (calle, colonia, ciudad, estado) is distinct from (v_calle, v_colonia, v_ciudad, v_estado) as cambio from public.negocio) x
  where true;
end;
$$;

create function public.panel_guardar_local(datos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_texto  text;
  v_titulo text;
  v_foto   text := nullif(datos ->> 'foto', '');
begin
  perform privado.exigir_gerente();
  v_texto := privado.nombre_limpio(datos ->> 'descripcion', 200);
  v_titulo := privado.nombre_limpio(datos ->> 'titulo', 80);
  if v_foto is not null and not privado.es_foto(v_foto) then raise exception 'datos_invalidos'; end if;
  update public.negocio set descripcion = v_texto, lugar_titulo = v_titulo,
    lugar_alt = case when v_foto is distinct from lugar_url then 'El restaurante' else lugar_alt end, lugar_url = v_foto
  where true;
end;
$$;

-- Sin nombre de red se deja de ofrecer.
create function public.panel_guardar_wifi(p_red text, p_clave text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_red   text := nullif(trim(p_red), '');
  v_clave text := nullif(p_clave, '');
begin
  perform privado.exigir_gerente();
  if char_length(v_red) > 32 or v_red ~ '[[:cntrl:]]' or char_length(v_clave) not between 8 and 63 or v_clave ~ '[[:cntrl:]]' then raise exception 'datos_invalidos'; end if;
  if v_red is null then
    delete from public.wifi_clientes where true;
  else
    insert into public.wifi_clientes (red, clave) values (v_red, v_clave)
    on conflict (id) do update set red = excluded.red, clave = excluded.clave, actualizado_en = now();
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Equipo
-- La cuenta y su contraseña las crea el servidor de la web en Supabase Auth; aquí se decide quién puede y con qué puesto.
-- ---------------------------------------------------------------------------

create function public.panel_revisar_alta(p_usuario text, p_rol text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_gerente();
  if not privado.puede_con(p_rol) then raise exception 'puesto_no_permitido' using errcode = '42501'; end if;
  if p_usuario is null or char_length(p_usuario) not between 3 and 30 or p_usuario !~ '^[a-z0-9]+([.-][a-z0-9]+)*$' then raise exception 'datos_invalidos'; end if;
  if exists (select 1 from public.personal where usuario = p_usuario) then raise exception 'usuario_repetido'; end if;
end;
$$;

create function public.panel_alta(p_id uuid, p_nombre text, p_usuario text, p_rol text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.panel_revisar_alta(p_usuario, p_rol);
  insert into public.personal (usuario_id, nombre, rol, usuario, clave_temporal)
  values (p_id, privado.nombre_limpio(p_nombre, 60), p_rol::public.rol_personal, p_usuario, true);
exception when unique_violation then raise exception 'usuario_repetido';
end;
$$;

create function public.panel_guardar_persona(p_id uuid, p_nombre text, p_rol text, p_activo boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.personal;
begin
  perform privado.exigir_gerente();
  select * into v from public.personal where usuario_id = p_id for update;
  if not found then raise exception 'persona_invalida'; end if;
  if p_activo is null then raise exception 'datos_invalidos'; end if;
  if p_id = (select auth.uid()) or not privado.puede_con(v.rol::text) or not privado.puede_con(p_rol) then raise exception 'puesto_no_permitido' using errcode = '42501'; end if;
  update public.personal set nombre = privado.nombre_limpio(p_nombre, 60), rol = p_rol::public.rol_personal, activo = p_activo where usuario_id = p_id;
  -- Sus mesas quedan sin asignar: los avisos les llegan a todos en vez de a nadie.
  if not p_activo or p_rol <> 'mesero' then delete from public.mesero_mesas where usuario_id = p_id; end if;
end;
$$;

-- Se llama antes de poner la contraseña nueva: revisa el permiso y obliga a cambiarla al entrar.
create function public.panel_pedir_clave(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_rol text := (select rol::text from public.personal where usuario_id = p_id and activo);
begin
  perform privado.exigir_gerente();
  if v_rol is null then raise exception 'persona_invalida'; end if;
  if p_id = (select auth.uid()) or not privado.puede_con(v_rol) then raise exception 'puesto_no_permitido' using errcode = '42501'; end if;
  update public.personal set clave_temporal = true where usuario_id = p_id;
end;
$$;

create function public.clave_por_cambiar() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select clave_temporal from public.personal where usuario_id = (select auth.uid()) and activo), false);
$$;
create function public.clave_cambiada() returns void
language sql security definer set search_path = '' as $$
  update public.personal set clave_temporal = false where usuario_id = (select auth.uid()) and clave_temporal;
$$;

-- ---------------------------------------------------------------------------
-- Lo que ve el panel
-- ---------------------------------------------------------------------------

alter function public.panel_estado() set schema privado;
alter function privado.panel_estado() rename to panel_ventas;
create function public.panel_estado() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  n     public.negocio;
  v     jsonb;
  v_hoy date;
begin
  perform privado.exigir_gerente();
  select * into strict n from public.negocio;
  v_hoy := (now() at time zone n.zona_horaria)::date;
  if privado.tiene_rol('dueno') then
    v := privado.panel_ventas();
  else
    v := jsonb_build_object(
      'yo', (select jsonb_build_object('nombre', nombre) from public.personal where usuario_id = (select auth.uid())),
      'hoy', v_hoy, 'hora', to_char(now() at time zone n.zona_horaria, 'HH24:MI'));
  end if;
  return v || jsonb_build_object(
    'menu', jsonb_build_object(
      'categorias', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre, 'activa', c.activa) order by c.orden, c.nombre, c.id), '[]') from public.categorias c),
      'platillos', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'categoria_id', p.categoria_id, 'nombre', p.nombre, 'descripcion', p.descripcion, 'precio', p.precio,
        'foto', p.imagen_url, 'activo', p.activo, 'disponible', p.disponible, 'en_portada', p.destacado) order by p.orden, p.nombre, p.id), '[]') from public.platillos p)),
    'equipo', (select jsonb_agg(jsonb_build_object('id', x.usuario_id, 'nombre', x.nombre, 'rol', x.rol, 'activo', x.activo, 'usuario', x.usuario, 'temporal', x.clave_temporal,
      'yo', x.usuario_id = (select auth.uid()), 'editable', x.usuario_id <> (select auth.uid()) and privado.puede_con(x.rol::text)) order by x.nombre, x.usuario_id) from public.personal x),
    'pagina', jsonb_build_object(
      'telefono', n.telefono, 'whatsapp', n.whatsapp, 'calle', n.calle, 'colonia', n.colonia, 'ciudad', n.ciudad, 'estado', n.estado, 'codigo_postal', n.codigo_postal,
      'descripcion', n.descripcion, 'titulo', n.lugar_titulo, 'foto', n.lugar_url, 'portada', n.portada_url, 'zona_horaria', n.zona_horaria,
      'wifi', (select jsonb_build_object('red', w.red, 'clave', w.clave) from public.wifi_clientes w),
      'horarios', (select coalesce(jsonb_agg(jsonb_build_object('dia', h.dia, 'abre', to_char(h.abre, 'HH24:MI'), 'cierra', to_char(h.cierra, 'HH24:MI')) order by h.dia, h.abre), '[]') from public.horarios h),
      'cerrados', (select coalesce(jsonb_agg(jsonb_build_object('fecha', d.fecha, 'reservas', (
          select count(*) from public.reservaciones r where r.fecha = d.fecha and r.estado::text in ('pendiente', 'confirmada'))) order by d.fecha), '[]')
        from public.dias_cerrados d where d.fecha >= v_hoy),
      'promociones', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'titulo', q.titulo, 'descripcion', q.descripcion, 'platillo_id', q.platillo_id, 'precio', q.precio_promocional,
        'dias', q.dias, 'desde', q.desde, 'hasta', q.hasta, 'foto', q.imagen_url, 'activa', q.activa) order by q.orden, q.titulo, q.id), '[]') from public.promociones q)));
end;
$$;
comment on function public.panel_estado() is 'Menú, equipo y datos de la página para el dueño y el gerente. Las ventas y las mesas, solo para el dueño. No incluye datos de clientes.';

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

revoke all on public.dias_cerrados from anon, authenticated;
grant select on public.dias_cerrados to anon, authenticated;
grant all on public.dias_cerrados to service_role;
alter table public.dias_cerrados enable row level security;
create policy "dias cerrados visibles" on public.dias_cerrados for select to anon, authenticated using (true);

revoke all on function
  privado.exigir_gerente(), privado.puede_con(text), privado.slug(text), privado.nombre_limpio(text, integer), privado.panel_ventas()
  from public, anon, authenticated, service_role;
revoke all on function
  public.panel_estado(), public.panel_guardar_categoria(jsonb), public.panel_guardar_platillo(jsonb), public.panel_guardar_promocion(jsonb),
  public.panel_guardar_horario(jsonb), public.panel_cerrar_dia(date, boolean), public.panel_guardar_contacto(jsonb), public.panel_guardar_local(jsonb),
  public.panel_guardar_wifi(text, text), public.panel_revisar_alta(text, text), public.panel_alta(uuid, text, text, text),
  public.panel_guardar_persona(uuid, text, text, boolean), public.panel_pedir_clave(uuid), public.clave_por_cambiar(), public.clave_cambiada()
  from public, anon, authenticated, service_role;
grant execute on function
  public.panel_estado(), public.panel_guardar_categoria(jsonb), public.panel_guardar_platillo(jsonb), public.panel_guardar_promocion(jsonb),
  public.panel_guardar_horario(jsonb), public.panel_cerrar_dia(date, boolean), public.panel_guardar_contacto(jsonb), public.panel_guardar_local(jsonb),
  public.panel_guardar_wifi(text, text), public.panel_revisar_alta(text, text), public.panel_alta(uuid, text, text, text),
  public.panel_guardar_persona(uuid, text, text, boolean), public.panel_pedir_clave(uuid), public.clave_por_cambiar(), public.clave_cambiada()
  to authenticated;
