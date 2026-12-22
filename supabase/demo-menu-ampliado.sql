-- Menú ampliado del demo: 23 platillos ficticios más y dos categorías nuevas.
-- Se corre después de seed.sql. Se puede repetir: no duplica ni pisa lo que ya se haya editado.

insert into public.categorias (slug, nombre, orden) values
  ('del-asador', 'Del asador', 1),
  ('para-empezar', 'Para empezar', 2),
  ('para-acompanar', 'Para acompañar', 3),
  ('postres', 'Postres', 4),
  ('bebidas', 'Bebidas', 5)
on conflict (slug) do update set orden = excluded.orden;

insert into public.platillos (categoria_id, slug, nombre, descripcion, precio, orden, imagen_url, imagen_alt)
select c.id, v.slug, v.nombre, v.descripcion, v.precio, v.orden, '/demo/' || v.slug || '.webp', v.alt
from (values
  ('del-asador', 'new-york-a-la-parrilla', 'New York a la parrilla', 'Corte grueso marcado a fuego alto, con sal de grano.', 345, 5, 'Corte New York con marcas de parrilla'),
  ('del-asador', 'sirloin-con-esparragos', 'Sirloin con espárragos', 'A las brasas, con espárragos asados en la misma parrilla.', 325, 6, 'Sirloin y espárragos sobre la parrilla'),
  ('del-asador', 'brochetas-de-pollo', 'Brochetas de pollo', 'Dos piezas con calabacita, cebolla y pimiento.', 215, 7, 'Brochetas de pollo con verduras en la parrilla'),
  ('del-asador', 'piernas-de-pollo-al-carbon', 'Piernas de pollo al carbón', 'Tres piezas marinadas con hierbas y doradas a fuego lento.', 189, 8, 'Piernas de pollo doradas en la parrilla'),
  ('del-asador', 'salchichas-a-las-brasas', 'Salchichas a las brasas', 'Dos salchichas gruesas de cerdo, con mostaza.', 165, 9, 'Dos salchichas sobre la parrilla con fuego'),
  ('del-asador', 'hamburguesa-con-papas', 'Hamburguesa con papas', 'Carne al carbón en pan brioche, con papas a la francesa.', 195, 10, 'Hamburguesa con papas a la francesa en charola de madera'),
  ('para-empezar', 'nachos-gratinados', 'Nachos gratinados', 'Totopos con queso fundido, jitomate y crema. Para compartir.', 149, 1, 'Plato de nachos con queso y jitomate'),
  ('para-empezar', 'bocados-de-costilla', 'Bocados de costilla', 'Crujientes, bañados en salsa picante, con aderezo.', 169, 2, 'Bocados de costilla en salsa con aderezo blanco'),
  ('para-empezar', 'tacos-dorados', 'Tacos dorados', 'Rellenos de carne, con crema, cilantro y ensalada.', 139, 3, 'Tacos dorados con crema y cilantro'),
  ('para-empezar', 'camarones-a-la-plancha', 'Camarones a la plancha', 'Con chile y limón, acompañados de pan tostado.', 229, 4, 'Camarones a la plancha con pan tostado'),
  ('para-empezar', 'dip-gratinado', 'Dip de queso gratinado', 'Dorado al horno, con totopos.', 135, 5, 'Dip de queso gratinado con totopos'),
  ('para-empezar', 'tostada-de-aguacate', 'Tostada de aguacate', 'En pan rústico, con queso fresco y semillas.', 115, 6, 'Tostada de aguacate con queso fresco en plato negro'),
  ('para-acompanar', 'elotes-asados', 'Elotes asados', 'Dos piezas con mantequilla, sal y hierbas.', 75, 4, 'Elotes asados con marcas de parrilla'),
  ('para-acompanar', 'pan-de-la-casa', 'Pan de la casa', 'Recién horneado, con mantequilla.', 59, 5, 'Hogaza de pan con mantequilla'),
  ('postres', 'pastel-de-chocolate', 'Pastel de chocolate', 'En capas, con merengue tostado.', 125, 1, 'Rebanada de pastel de chocolate con merengue tostado'),
  ('postres', 'cheesecake-con-frambuesas', 'Cheesecake con frambuesas', 'Horneado y caramelizado por encima.', 129, 2, 'Cheesecake individual con frambuesas y moras azules'),
  ('postres', 'mousse-de-frambuesa', 'Mousse de frambuesa', 'Con fruta fresca y galleta molida.', 119, 3, 'Mousse de frambuesa rodeado de fruta'),
  ('postres', 'pastelitos-de-chocolate', 'Pastelito bañado en chocolate', 'Individual, con frutos rojos.', 99, 4, 'Pastelitos bañados en chocolate con frutos rojos'),
  ('bebidas', 'agua-de-jamaica', 'Agua de jamaica', 'Medio litro, con hielo.', 49, 3, 'Vaso de agua de jamaica con hielo'),
  ('bebidas', 'toronjada-mineral', 'Toronjada mineral', 'Toronja natural, agua mineral y naranja.', 65, 4, 'Toronjada con hielo y una rodaja de naranja'),
  ('bebidas', 'licuado-de-coco', 'Licuado de coco', 'Con leche y coco rallado.', 75, 5, 'Vaso de licuado de coco'),
  ('bebidas', 'cafe-con-leche', 'Café con leche', 'Recién molido.', 55, 6, 'Taza de café con leche sobre mesa de madera'),
  ('bebidas', 'chocolate-caliente', 'Chocolate caliente', 'Espumoso, con canela.', 65, 7, 'Vaso de chocolate caliente con canela')
) as v (categoria, slug, nombre, descripcion, precio, orden, alt)
join public.categorias c on c.slug = v.categoria
on conflict (slug) do nothing;
