-- Pantalla del mesero: abrir, atender, agregar, cobrar, cambiar de mesa y cerrar desde su celular.
-- También permite seguir pidiendo después de un cobro. Se corre una vez, después de 20261226000000.
-- Las funciones que ya existían se reemplazan completas; nada cambia de nombre ni se quita.

alter table public.cuentas
  add column saldado_folio bigint,
  add column mesas_previas bigint[] not null default '{}';
comment on column public.cuentas.saldado_folio is 'Último pedido incluido la vez que la cuenta quedó en cero. Lo que se pida después se reparte aparte.';
comment on column public.cuentas.mesas_previas is 'Si la cuenta cambió de mesa: el código anterior les sigue sirviendo a quienes ya estaban en ella.';

alter table public.cuenta_cobros
  add column saldado     boolean not null default false,
  add column anulado_en  timestamptz,
  add column anulado_por uuid references auth.users (id) on delete set null;
comment on column public.cuenta_cobros.saldado is 'Es de una ronda que ya quedó en cero.';
comment on column public.cuenta_cobros.anulado_en is 'Se registró por error. Se conserva, pero no suma.';

-- ---------------------------------------------------------------------------
-- Cálculos
-- ---------------------------------------------------------------------------

create or replace function privado.totales(p_cuenta uuid, out total numeric, out anticipo numeric, out cobrado numeric, out saldo numeric)
language sql stable security definer set search_path = '' as $$
  select t.total, a.anticipo, c.cobrado, greatest(0, t.total - a.anticipo - c.cobrado)
  from public.cuentas k
  cross join lateral (select coalesce(sum(p.subtotal), 0) as total from public.pedidos p where p.cuenta_id = k.id and p.estado <> 'cancelado') t
  cross join lateral (select least(k.anticipo, t.total) as anticipo) a
  cross join lateral (select coalesce(sum(x.importe), 0) as cobrado from public.cuenta_cobros x where x.cuenta_id = k.id and x.anulado_en is null) c
  where k.id = p_cuenta;
$$;

-- Lo que se reparte ahora: todo, o solo lo pedido desde la última vez que la cuenta quedó en cero.
create function privado.ronda(p_cuenta uuid, out desde bigint, out total numeric, out anticipo numeric)
language sql stable security definer set search_path = '' as $$
  select coalesce(k.saldado_folio, 0), t.total, case when k.saldado_folio is null then least(k.anticipo, t.total) else 0 end
  from public.cuentas k
  cross join lateral (
    select coalesce(sum(p.subtotal), 0) as total from public.pedidos p
    where p.cuenta_id = k.id and p.estado <> 'cancelado' and p.folio > coalesce(k.saldado_folio, 0)) t
  where k.id = p_cuenta;
$$;

-- Lo que consumió cada quien en la ronda, con su parte de lo compartido y del anticipo. El anticipo se reparte según
-- lo que pidió cada uno: así nadie queda en negativo. El redondeo acumulado hace que las partes sumen exacto.
create or replace function privado.partes(p_cuenta uuid) returns table (comensal_id uuid, consumo numeric, neto numeric)
language sql stable security definer set search_path = '' as $$
  with t as (select * from privado.ronda(p_cuenta)),
  partidas as (
    select p.comensal_id, d.importe, d.compartida or p.comensal_id is null as comun
    from public.pedidos p join public.pedido_partidas d on d.pedido_id = p.id
    where p.cuenta_id = p_cuenta and p.estado <> 'cancelado' and p.folio > (select desde from t)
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

create or replace function privado.importe_de(p_cuenta uuid, p_comensal uuid, p_alcance text, p_partes integer) returns numeric
language sql stable security definer set search_path = '' as $$
  select case p_alcance
    when 'mio' then greatest(0, coalesce((select x.neto from privado.partes(p_cuenta) x where x.comensal_id = p_comensal), 0)
      - (select coalesce(sum(c.importe), 0) from public.cuenta_cobros c where c.cuenta_id = p_cuenta and c.comensal_id = p_comensal and c.anulado_en is null and not c.saldado))
    when 'iguales' then (select ceil((r.total - r.anticipo) * 100 / p_partes) / 100 from privado.ronda(p_cuenta) r)
    else t.saldo
  end
  from privado.totales(p_cuenta) t;
$$;

-- ---------------------------------------------------------------------------
-- Cliente: el celular sigue a su cuenta si la cambian de mesa, y puede pedir aunque alguien ya haya pagado
-- ---------------------------------------------------------------------------

create function privado.mesa_vigente(p_codigo text, p_llave uuid) returns public.mesas
language plpgsql stable security definer set search_path = '' as $$
declare
  v_mesa  public.mesas := privado.mesa_por_codigo(p_codigo);
  v_nueva public.mesas;
begin
  select m.* into v_nueva
  from public.comensales c join public.cuentas k on k.id = c.cuenta_id join public.mesas m on m.id = k.mesa_id
  where c.llave_huella = privado.huella(p_llave) and v_mesa.id = any (k.mesas_previas)
    and (k.estado = 'abierta' or k.cerrada_en > now() - interval '12 hours');
  if found then return v_nueva; end if;
  return v_mesa;
end;
$$;

create or replace function privado.comensal_actual(p_codigo text, p_llave uuid) returns public.comensales
language plpgsql security definer set search_path = '' as $$
declare
  v_mesa     public.mesas := privado.mesa_vigente(p_codigo, p_llave);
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

create or replace function public.mesa_estado(p_codigo text, p_llave uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_mesa     public.mesas := privado.mesa_vigente(p_codigo, p_llave);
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
    'repartir', (select r.total - r.anticipo from privado.ronda(v_cuenta.id) r),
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

create or replace function public.mesa_avisar(p_codigo text, p_tipo text, p_motivo text default null, p_llave uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_mesa   public.mesas := privado.mesa_vigente(p_codigo, p_llave);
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

create or replace function public.mesa_pedir(p_codigo text, p_llave uuid, datos jsonb) returns jsonb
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

-- ---------------------------------------------------------------------------
-- Mesero
-- ---------------------------------------------------------------------------

create or replace function privado.registrar_cobro(datos jsonb, p_usuario uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_clave    uuid := (datos ->> 'clave')::uuid;
  v_cuenta   public.cuentas;
  v_importe  numeric(10,2) := (datos ->> 'importe')::numeric;
  v_saldo    numeric;
  v_previo   public.cuenta_cobros;
  s          public.solicitudes;
  v_comensal uuid := (datos ->> 'comensal_id')::uuid;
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
  if v_comensal is not null and not exists (select 1 from public.comensales where id = v_comensal and cuenta_id = v_cuenta.id) then
    raise exception 'datos_invalidos' using detail = 'comensal_id';
  end if;
  select saldo into v_saldo from privado.totales(v_cuenta.id);
  if v_importe > v_saldo then raise exception 'excede_saldo' using detail = v_saldo::text; end if;

  insert into public.cuenta_cobros (cuenta_id, comensal_id, solicitud_id, importe, forma_pago, cobrado_por, clave)
  values (v_cuenta.id, coalesce(s.comensal_id, v_comensal), s.id, v_importe, (datos ->> 'forma_pago')::public.forma_pago, p_usuario, v_clave)
  returning * into v_previo;
  update public.solicitudes set estado = 'atendida', atendida_en = now(), atendida_por = p_usuario where id = s.id;
  -- Quedó en cero: si piden algo más, se reparte solo lo nuevo.
  if v_importe = v_saldo then
    update public.cuentas set saldado_folio = (select max(folio) from public.pedidos where cuenta_id = v_cuenta.id) where id = v_cuenta.id;
    update public.cuenta_cobros set saldado = true where cuenta_id = v_cuenta.id;
  end if;
  perform privado.recalcular_cobros(v_cuenta.id);
  return jsonb_build_object('id', v_previo.id, 'saldo', v_saldo - v_importe, 'repetido', false);
end;
$$;

-- Para quien no usa su celular. Sin comensal, se reparte entre todos.
create function privado.mesero_pedir(p_cuenta uuid, datos jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cuenta    public.cuentas;
  v_numero    integer;
  v_comensal  public.comensales;
  v_previo    public.pedidos;
  v_resultado jsonb;
begin
  select * into v_cuenta from public.cuentas where id = p_cuenta for update;
  if not found then raise exception 'cuenta_invalida'; end if;
  select * into v_previo from public.pedidos where clave_cliente = (datos ->> 'clave_cliente')::uuid;
  if found then
    if v_previo.cuenta_id is distinct from p_cuenta then raise exception 'datos_invalidos'; end if;
    return jsonb_build_object('folio', v_previo.folio, 'repetido', true);
  end if;
  if v_cuenta.estado = 'cerrada' then raise exception 'cuenta_cerrada'; end if;
  if datos ->> 'comensal_id' is not null then
    select * into v_comensal from public.comensales where id = (datos ->> 'comensal_id')::uuid and cuenta_id = p_cuenta;
    if not found then raise exception 'datos_invalidos' using detail = 'comensal_id'; end if;
  end if;
  select numero into v_numero from public.mesas where id = v_cuenta.mesa_id;
  v_resultado := privado.guardar_pedido(jsonb_build_object(
    'clave_cliente', datos ->> 'clave_cliente', 'tipo_entrega', 'mesa', 'mesa', v_numero, 'acepta_aviso', true,
    'nombre', coalesce(v_comensal.nombre, 'Mesa ' || v_numero), 'partidas', datos -> 'partidas',
    'total_visto', datos -> 'total_visto', 'cuenta_id', p_cuenta, 'comensal_id', v_comensal.id));
  perform privado.recalcular_cobros(p_cuenta);
  return jsonb_build_object('folio', v_resultado -> 'folio', 'repetido', false);
end;
$$;

create function privado.cambiar_mesa(p_cuenta uuid, p_mesa bigint, p_usuario uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_cuenta public.cuentas;
begin
  perform 1 from public.mesas where id = p_mesa and activa for update;
  if not found then raise exception 'mesa_invalida'; end if;
  select * into v_cuenta from public.cuentas where id = p_cuenta for update;
  if not found then raise exception 'cuenta_invalida'; end if;
  if v_cuenta.estado = 'cerrada' then raise exception 'cuenta_cerrada'; end if;
  if v_cuenta.mesa_id = p_mesa then return jsonb_build_object('repetida', true); end if;
  if exists (select 1 from public.cuentas where mesa_id = p_mesa and estado = 'abierta') then raise exception 'mesa_ocupada'; end if;

  -- Los avisos sueltos de la mesa nueva quedan atendidos: ahí llega esta cuenta.
  update public.solicitudes set estado = 'atendida', atendida_en = now(), atendida_por = p_usuario
  where mesa_id = p_mesa and estado in ('pendiente', 'en_camino');
  update public.cuentas set mesa_id = p_mesa, mesas_previas = array_remove(mesas_previas || v_cuenta.mesa_id, p_mesa) where id = p_cuenta;
  update public.solicitudes set mesa_id = p_mesa where cuenta_id = p_cuenta and estado in ('pendiente', 'en_camino');
  -- La cocina debe ver a dónde va lo que falta servir.
  update public.pedidos set mesa_id = p_mesa where cuenta_id = p_cuenta and estado in ('recibido', 'en_cocina', 'listo');
  return jsonb_build_object('repetida', false);
end;
$$;

create function privado.anular_cobro(p_cobro uuid, p_usuario uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_cuenta uuid;
begin
  select c.cuenta_id into v_cuenta from public.cuenta_cobros c where c.id = p_cobro;
  if not found then raise exception 'cobro_invalido'; end if;
  perform 1 from public.cuentas where id = v_cuenta and estado = 'abierta' for update;
  if not found then raise exception 'cuenta_cerrada'; end if;
  update public.cuenta_cobros set anulado_en = now(), anulado_por = p_usuario where id = p_cobro and anulado_en is null;
  if not found then return jsonb_build_object('repetido', true); end if;
  update public.cuentas set saldado_folio = null where id = v_cuenta;
  update public.cuenta_cobros set saldado = false where cuenta_id = v_cuenta;
  perform privado.recalcular_cobros(v_cuenta);
  return jsonb_build_object('repetido', false);
end;
$$;

-- Todo lo que ve el mesero en una sola consulta.
create function public.mesero_estado() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_yo        uuid := privado.exigir_mesero();
  v_encargado boolean := privado.es_encargado();
begin
  return jsonb_build_object(
    'yo', (select jsonb_build_object('id', p.usuario_id, 'nombre', p.nombre, 'encargado', v_encargado) from public.personal p where p.usuario_id = v_yo),
    'mesas', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id, 'numero', m.numero, 'nombre', m.nombre,
        'mia', exists (select 1 from public.mesero_mesas a where a.mesa_id = m.id and a.usuario_id = v_yo),
        'asignada', exists (select 1 from public.mesero_mesas a join public.personal p on p.usuario_id = a.usuario_id and p.activo where a.mesa_id = m.id),
        'cuenta', (
          select jsonb_build_object('id', k.id, 'folio', k.folio, 'minutos', floor(extract(epoch from now() - k.abierta_en) / 60)::int,
            'total', t.total, 'anticipo', t.anticipo, 'cobrado', t.cobrado, 'saldo', t.saldo,
            'reservacion', (select jsonb_build_object('folio', r.folio, 'nombre', r.cliente_nombre) from public.reservaciones r where r.id = k.reservacion_id),
            'comensales', (
              select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre,
                'debe', least(t.saldo, privado.importe_de(k.id, c.id, 'mio', null))) order by c.orden), '[]')
              from public.comensales c where c.cuenta_id = k.id),
            'pedidos', (
              select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'folio', p.folio, 'estado', p.estado, 'comensal', p.comensal_id,
                'minutos', floor(extract(epoch from now() - p.creado_en) / 60)::int, 'partidas', (
                  select jsonb_agg(jsonb_build_object('nombre', d.nombre_platillo, 'cantidad', d.cantidad, 'importe', d.importe,
                    'notas', d.notas, 'compartida', d.compartida or p.comensal_id is null) order by d.id)
                  from public.pedido_partidas d where d.pedido_id = p.id)) order by p.creado_en, p.folio), '[]')
              from public.pedidos p where p.cuenta_id = k.id),
            'cobros', (
              select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'importe', x.importe, 'forma', x.forma_pago, 'comensal', x.comensal_id) order by x.creado_en), '[]')
              from public.cuenta_cobros x where x.cuenta_id = k.id and x.anulado_en is null))
          from public.cuentas k cross join lateral privado.totales(k.id) t
          where k.mesa_id = m.id and k.estado = 'abierta')) order by m.numero), '[]')
      from public.mesas m where m.activa),
    'avisos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'mesa', m.numero, 'mesa_id', m.id, 'cuenta', s.cuenta_id, 'tipo', s.tipo, 'motivo', s.motivo, 'estado', s.estado,
        'forma', s.forma_pago, 'importe', s.importe, 'paga_con', s.paga_con,
        'quien', (select c.nombre from public.comensales c where c.id = s.comensal_id),
        'atiende', (select p.nombre from public.personal p where p.usuario_id = s.atendida_por), 'atiendo_yo', s.atendida_por is not distinct from v_yo,
        'segundos', floor(extract(epoch from now() - s.creado_en))::int) order by s.id), '[]')
      from public.solicitudes s join public.mesas m on m.id = s.mesa_id where s.estado in ('pendiente', 'en_camino')),
    'equipo', case when v_encargado then (
      select coalesce(jsonb_agg(jsonb_build_object('id', p.usuario_id, 'nombre', p.nombre, 'mesas', (
        select coalesce(jsonb_agg(a.mesa_id), '[]') from public.mesero_mesas a where a.usuario_id = p.usuario_id)) order by p.nombre), '[]')
      from public.personal p where p.activo and p.rol::text in ('mesero', 'encargado')) else '[]' end);
end;
$$;
comment on function public.mesero_estado() is 'Mesas, cuentas abiertas y avisos sin resolver. La pantalla la consulta cada pocos segundos.';

create function public.mesero_pedir(p_cuenta uuid, datos jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_mesero();
  return privado.mesero_pedir(p_cuenta, datos);
end;
$$;

create function public.cambiar_mesa(p_cuenta uuid, p_mesa bigint) returns jsonb
language sql security definer set search_path = '' as $$ select privado.cambiar_mesa(p_cuenta, p_mesa, privado.exigir_mesero()); $$;

create function public.entregar_pedido(p_pedido uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_mesero();
  update public.pedidos set estado = 'entregado' where id = p_pedido and cuenta_id is not null and estado in ('recibido', 'en_cocina', 'listo');
  return jsonb_build_object('repetido', not found);
end;
$$;
comment on function public.entregar_pedido(uuid) is 'El mesero lo llevó a la mesa. Uno cancelado no cambia.';

create function public.anular_cobro(p_cobro uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not privado.es_encargado() then raise exception 'solo_encargado' using errcode = '42501'; end if;
  return privado.anular_cobro(p_cobro, (select auth.uid()));
end;
$$;

create function public.asignar_mesa(p_usuario uuid, p_mesa bigint, p_asignar boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not privado.es_encargado() then raise exception 'solo_encargado' using errcode = '42501'; end if;
  if p_asignar then
    if not exists (select 1 from public.personal where usuario_id = p_usuario and activo and rol::text in ('mesero', 'encargado')) then
      raise exception 'datos_invalidos';
    end if;
    insert into public.mesero_mesas (usuario_id, mesa_id) values (p_usuario, p_mesa) on conflict do nothing;
  else
    delete from public.mesero_mesas where usuario_id = p_usuario and mesa_id = p_mesa;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

revoke all on function
  privado.ronda(uuid), privado.mesa_vigente(text, uuid), privado.mesero_pedir(uuid, jsonb),
  privado.cambiar_mesa(uuid, bigint, uuid), privado.anular_cobro(uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function
  public.mesero_estado(), public.mesero_pedir(uuid, jsonb), public.cambiar_mesa(uuid, bigint),
  public.entregar_pedido(uuid), public.anular_cobro(uuid), public.asignar_mesa(uuid, bigint, boolean)
  from public, anon, authenticated, service_role;
grant execute on function
  public.mesero_estado(), public.mesero_pedir(uuid, jsonb), public.cambiar_mesa(uuid, bigint),
  public.entregar_pedido(uuid), public.anular_cobro(uuid), public.asignar_mesa(uuid, bigint, boolean)
  to authenticated;
