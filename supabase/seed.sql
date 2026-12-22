-- Datos ficticios del demo. No corresponden a ningún negocio real.
-- Antes del demo hay que poner en telefono y whatsapp un número de Onvexa.

insert into public.negocio (
  nombre, descripcion, telefono, whatsapp, calle, colonia, ciudad, estado, codigo_postal,
  latitud, longitud, version, color_oscuro, color_acento, pago_anticipado, anticipo_por_persona, es_demo, exigir_horario, costo_envio, aviso_privacidad, aviso_version,
  portada_url, portada_alt, lugar_url, lugar_alt, lugar_titulo
) values (
  'Siete Sahuaros', 'Asador sonorense en el centro de Hermosillo.',
  '6620000000', '526620000000', 'Calle Ejemplo 123', 'Centro', 'Hermosillo', 'Sonora', '83000',
  29.072967, -110.955919, 'avanzado', '#1c1917', '#b5431a', true, 100, true, false, 35,
  'Texto provisional. El aviso definitivo debe revisarlo el responsable de los datos antes de publicar.', 'demo-1',
  '/demo/mesa.webp', 'Mesa de madera con costilla en sartén de hierro, T-bone rebanado, tacos y carne deshebrada',
  '/demo/terraza.webp', 'Terraza del restaurante con mesas de madera y plantas colgantes',
  'Come en la terraza o pasa por tu pedido'
);

insert into public.horarios (dia, abre, cierra) values
  (0, '08:00', '17:00'),
  (1, '08:00', '22:00'), (2, '08:00', '22:00'), (3, '08:00', '22:00'), (4, '08:00', '22:00'),
  (5, '08:00', '23:00'), (6, '08:00', '23:00');

insert into public.mesas (numero, nombre) values
  (1, null), (2, null), (3, null), (4, null), (5, 'Ventana'), (6, null), (7, 'Terraza'), (8, 'Terraza');

insert into public.categorias (slug, nombre, orden) values
  ('del-asador', 'Del asador', 1),
  ('para-acompanar', 'Para acompañar', 2),
  ('bebidas', 'Bebidas', 3);

insert into public.platillos (categoria_id, slug, nombre, descripcion, precio, orden, disponible, imagen_url, imagen_alt)
select c.id, v.slug, v.nombre, v.descripcion, v.precio, v.orden, v.disponible, '/demo/' || v.slug || '.webp', v.alt
from (values
  ('del-asador', 'costilla-hueso-largo', 'Costilla con hueso largo', 'A la parrilla, servida en sartén de hierro con camotes asados y romero. Para compartir.', 689, 1, true, 'Costilla asada con hueso largo y camotes en sartén de hierro'),
  ('del-asador', 't-bone-rebanado', 'T-bone rebanado', 'Sellado al fuego y rebanado, con sal de grano y pimienta.', 389, 2, true, 'T-bone rebanado en plato negro'),
  ('del-asador', 'carne-deshebrada', 'Carne deshebrada', 'Res cocida despacio y dorada al final. Para armar tacos en la mesa.', 265, 3, true, 'Carne de res deshebrada sobre tabla de madera'),
  ('del-asador', 'taco-de-carne-deshebrada', 'Taco de carne deshebrada', 'En tortilla de harina a la parrilla, con col morada, cebolla curtida y cilantro.', 95, 4, true, 'Taco abierto con carne deshebrada, col morada y cilantro'),
  ('para-acompanar', 'ensalada-de-achicoria', 'Ensalada de achicoria', 'Con pera, nuez y queso azul.', 145, 1, true, 'Ensalada de achicoria morada con nuez y queso'),
  ('para-acompanar', 'camotes-asados', 'Camotes asados', 'En gajos, dorados en sartén de hierro.', 85, 2, true, 'Gajos de camote dorados'),
  ('para-acompanar', 'cebolla-curtida', 'Cebolla curtida', 'Con limón y cilantro.', 35, 3, false, 'Cebolla morada curtida en tazón'),
  ('bebidas', 'agua-de-pina', 'Agua de piña', 'Medio litro, con hielo.', 49, 1, true, 'Vaso de agua de piña'),
  ('bebidas', 'jugo-de-naranja', 'Jugo de naranja', 'Medio litro, natural.', 55, 2, true, 'Vaso de jugo de naranja')
) as v (categoria, slug, nombre, descripcion, precio, orden, disponible, alt)
join public.categorias c on c.slug = v.categoria;

-- Paradas del recorrido: dónde está cada platillo dentro de /demo/mesa.webp.
update public.platillos p set
  destacado = true, destacado_orden = v.orden, foco_x = v.x, foco_y = v.y, foco_ancho = v.ancho
from (values
  ('costilla-hueso-largo',     1, 0.235, 0.205, 0.34),
  ('t-bone-rebanado',          2, 0.405, 0.775, 0.245),
  ('taco-de-carne-deshebrada', 3, 0.707, 0.273, 0.2),
  ('carne-deshebrada',         4, 0.905, 0.47,  0.23)
) as v (slug, orden, x, y, ancho)
where p.slug = v.slug;

insert into public.promociones (titulo, descripcion, platillo_id, precio_promocional, dias, orden, imagen_url, imagen_alt)
select 'Costilla a $589', 'De lunes a jueves, todo el día.', id, 589, '{1,2,3,4}'::smallint[], 1,
       '/demo/fuego.webp', 'Corte de res en la parrilla con fuego vivo'
from public.platillos where slug = 'costilla-hueso-largo'
union all
select 'Taco a $75', 'Viernes, sábado y domingo.', id, 75, '{5,6,0}'::smallint[], 2, null, ''
from public.platillos where slug = 'taco-de-carne-deshebrada';

-- Pedidos de muestra, uno por situación, para que el tablero tenga qué mostrar.
do $$
declare
  caso   jsonb;
  pedido jsonb;
  lineas jsonb;
  total  numeric;
begin
  for caso in select * from jsonb_array_elements('[
    {"clave_cliente":"00000000-0000-4000-8000-000000000001","nombre":"Cliente Uno","tipo_entrega":"mesa","mesa":5,
     "estado":"recibido","platos":[["costilla-hueso-largo",2,null],["agua-de-pina",2,"Sin hielo"]]},
    {"clave_cliente":"00000000-0000-4000-8000-000000000002","nombre":"Cliente Dos","tipo_entrega":"recoger","telefono":"6620000001",
     "estado":"en_cocina","notas":"Paso en 30 minutos","platos":[["taco-de-carne-deshebrada",2,"Uno sin cebolla"]]},
    {"clave_cliente":"00000000-0000-4000-8000-000000000003","nombre":"Cliente Tres","tipo_entrega":"domicilio","telefono":"6620000002",
     "direccion":"Calle Ficticia 45, Col. Ejemplo","estado":"listo","platos":[["t-bone-rebanado",1,null],["jugo-de-naranja",1,"Sin popote"]]},
    {"clave_cliente":"00000000-0000-4000-8000-000000000004","nombre":"Cliente Cuatro","tipo_entrega":"mesa","mesa":2,
     "estado":"entregado","platos":[["carne-deshebrada",1,null],["camotes-asados",1,null]]}
  ]'::jsonb) loop
    select jsonb_agg(jsonb_build_object('platillo_id', m.id, 'cantidad', (x ->> 1)::int, 'notas', x ->> 2)),
           sum(m.precio * (x ->> 1)::int)
      into lineas, total
    from jsonb_array_elements(caso -> 'platos') x
    join public.menu_publico m on m.slug = x ->> 0;

    if caso ->> 'tipo_entrega' = 'domicilio' then
      total := total + (select costo_envio from public.negocio);
    end if;

    pedido := public.crear_pedido(
      caso || jsonb_build_object('partidas', lineas, 'total_visto', total, 'acepta_aviso', true, 'pago', 'simulado'));
    update public.pedidos set estado = (caso ->> 'estado')::public.estado_pedido
    where id = (pedido ->> 'id')::uuid and caso ->> 'estado' <> 'recibido';
  end loop;
end;
$$;

insert into public.reservaciones (cliente_nombre, cliente_telefono, personas, fecha, hora, zona, aviso_version, clave_cliente, estado, anticipo, pago) values
  ('Cliente Cinco', '6620000003', 4, current_date + 2, '20:00', 'Terraza', 'demo-1', '00000000-0000-4000-8000-000000000005', 'pendiente', 400, 'simulado'),
  ('Cliente Seis', '6620000004', 8, current_date + 3, '14:30', 'Salón interior', 'demo-1', '00000000-0000-4000-8000-000000000006', 'confirmada', 800, 'simulado');
