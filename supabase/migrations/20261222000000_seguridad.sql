-- Límites contra pedidos masivos y validaciones de lo que se captura en el tablero.

-- ---------------------------------------------------------------------------
-- Límite de pedidos
-- ---------------------------------------------------------------------------

create table privado.envios (
  id        bigint generated always as identity primary key,
  origen    text not null,
  creado_en timestamptz not null default now()
);
comment on table privado.envios is 'Huella cifrada de la conexión que envió cada pedido. No guarda la IP y se borra al día siguiente.';
create index envios_origen_idx on privado.envios (origen, creado_en);
alter table privado.envios enable row level security;

create index pedidos_recientes_idx on public.pedidos (creado_en desc);

-- La función original pasa a ser interna; la pública revisa los límites y luego la llama.
alter function public.crear_pedido(jsonb) rename to guardar_pedido;
alter function public.guardar_pedido(jsonb) set schema privado;
revoke all on function privado.guardar_pedido(jsonb) from public, anon, authenticated, service_role;

create function public.crear_pedido(datos jsonb) returns jsonb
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
begin
  -- Reintentar un pedido ya guardado no cuenta.
  if not exists (select 1 from public.pedidos where clave_cliente = (datos ->> 'clave_cliente')::uuid) then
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

  v_resultado := privado.guardar_pedido(datos);

  if v_origen is not null and not (v_resultado ->> 'repetido')::boolean then
    delete from privado.envios where creado_en < now() - interval '1 day';
    insert into privado.envios (origen) values (left(v_origen, 64));
  end if;
  return v_resultado;
end;
$$;
revoke all on function public.crear_pedido(jsonb) from public, anon, authenticated;
grant execute on function public.crear_pedido(jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Datos del cliente
-- ---------------------------------------------------------------------------

alter table public.pedidos
  add constraint nombre_sin_control check (cliente_nombre !~ '[[:cntrl:]]'),
  add constraint telefono_mexicano  check (cliente_telefono ~ '^[2-9][0-9]{9}$');

-- ---------------------------------------------------------------------------
-- Datos que captura el encargado: un error aquí se vería en la página pública
-- ---------------------------------------------------------------------------

create function privado.es_foto(url text) returns boolean
language sql immutable set search_path = '' as $$
  select char_length(url) <= 500 and url ~ '^(/demo/|https://)[^[:space:]"<>]+$';
$$;
revoke all on function privado.es_foto(text) from public;
grant execute on function privado.es_foto(text) to authenticated;
grant usage on schema privado to service_role;
grant execute on function privado.es_foto(text) to service_role;

alter table public.negocio
  add constraint textos_negocio check (
    char_length(nombre) between 1 and 60 and char_length(descripcion) <= 200
    and char_length(lugar_titulo) between 1 and 80 and char_length(aviso_privacidad) <= 20000),
  add constraint telefono_negocio check (telefono ~ '^[2-9][0-9]{9}$'),
  add constraint coordenadas check (latitud between -90 and 90 and longitud between -180 and 180),
  add constraint fotos_negocio check (privado.es_foto(portada_url) and privado.es_foto(lugar_url)),
  add constraint aviso_para_pedidos check (
    version = 'basico' or not acepta_pedidos or char_length(trim(aviso_privacidad)) >= 100);
comment on constraint aviso_para_pedidos on public.negocio is 'Sin aviso de privacidad no se pueden recibir pedidos.';

alter table public.mesas
  add constraint numero_de_mesa check (numero < 10000);
alter table public.categorias
  add constraint nombre_categoria check (char_length(trim(nombre)) between 1 and 60);
alter table public.platillos
  add constraint textos_platillo check (char_length(trim(nombre)) between 1 and 80 and char_length(descripcion) <= 300),
  add constraint precio_razonable check (precio < 100000),
  add constraint foto_platillo check (privado.es_foto(imagen_url));
alter table public.promociones
  add constraint textos_promocion check (char_length(trim(titulo)) between 1 and 80 and char_length(descripcion) <= 200),
  add constraint foto_promocion check (privado.es_foto(imagen_url));
