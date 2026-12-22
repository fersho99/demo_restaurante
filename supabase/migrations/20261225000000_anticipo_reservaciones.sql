-- Anticipo por persona al reservar, para que nadie aparte el lugar sin intención de ir.
-- Igual que el pago de pedidos, por ahora es una simulación para el demo.

alter table public.negocio
  add column anticipo_por_persona numeric(8, 2) not null default 0,
  add column anticipo_texto text not null default 'No es un costo extra: se abona a la cuenta de tu mesa y se descuenta de lo que pidan. Si no asistes, no se devuelve.',
  add constraint anticipo_razonable check (anticipo_por_persona between 0 and 5000 and char_length(anticipo_texto) <= 200),
  add constraint anticipo_solo_en_demo check (anticipo_por_persona = 0 or es_demo);
comment on column public.negocio.anticipo_por_persona is 'En cero no se pide anticipo.';
comment on constraint anticipo_solo_en_demo on public.negocio is 'Un negocio real no puede operar con pagos simulados. Se quita al integrar una pasarela.';
grant update (anticipo_por_persona, anticipo_texto) on public.negocio to authenticated;

alter table public.reservaciones
  add column anticipo numeric(10, 2) not null default 0,
  add column pago public.estado_pago,
  add constraint anticipo_con_pago check (anticipo >= 0 and (anticipo > 0) = (pago is not null));
comment on column public.reservaciones.anticipo is 'Se descuenta de la cuenta al llegar.';
comment on column public.reservaciones.pago is 'Vacío: no se pidió anticipo. simulado: pago de demostración, no hubo cobro.';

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
  v_ahora    timestamp;
  v_dia      integer;
  v_anticipo numeric;
begin
  if v_clave is null or v_fecha is null or v_hora is null then
    raise exception 'datos_invalidos';
  end if;

  -- En fila: varios envíos al mismo tiempo no se saltan la cuenta ni se duplican.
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

  -- Al final: solo se pide pagar una reservación que sí se puede guardar. El detalle lleva el total vigente.
  v_anticipo := (datos ->> 'personas')::integer * v_negocio.anticipo_por_persona;
  if v_anticipo > 0 and (datos ->> 'pago' is distinct from 'simulado' or (datos ->> 'anticipo_visto')::numeric is distinct from v_anticipo) then
    raise exception 'anticipo_requerido' using detail = v_anticipo::text;
  end if;

  insert into public.reservaciones (cliente_nombre, cliente_telefono, personas, fecha, hora, zona, aviso_version, clave_cliente, anticipo, pago)
  values (trim(datos ->> 'nombre'), v_telefono, (datos ->> 'personas')::smallint, v_fecha, v_hora, datos ->> 'zona', v_negocio.aviso_version, v_clave,
    coalesce(v_anticipo, 0), case when v_anticipo > 0 then 'simulado'::public.estado_pago end)
  returning * into v_reserva;

  if v_origen is not null then
    delete from privado.envios where creado_en < now() - interval '1 day';
    insert into privado.envios (origen) values (left(v_origen, 64));
  end if;
  return jsonb_build_object('folio', v_reserva.folio, 'anticipo', v_reserva.anticipo, 'repetida', false);
end;
$$;
