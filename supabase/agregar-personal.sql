-- Dar acceso a las pantallas del equipo. No es una migración.
-- Para la primera cuenta, la del dueño. A los demás los da de alta él en /panel, Equipo.
--   mesero:    /mesero
--   cocina:    /cocina
--   recepcion: /mostrador, solo reservaciones y lista de espera
--   caja:      /mostrador, solo cobros y corte
--   mostrador: /mostrador completo, cuando una persona hace las dos cosas
--   encargado: es el gerente. /mesero, /cocina, /mostrador y /panel, sin ver las ventas
--   dueno:     todas, y es el único que ve las ventas
-- 1. En Supabase: Authentication, Users, Add user, Create new user. Escribe su correo y una contraseña, y marca Auto Confirm User.
-- 2. Cambia abajo el correo, el nombre y el rol (uno de los de arriba) y corre esta instrucción.
insert into public.personal (usuario_id, nombre, rol)
select id, 'Nombre de la persona', 'mesero' from auth.users where email = 'correo@ejemplo.com'
on conflict (usuario_id) do update set nombre = excluded.nombre, rol = excluded.rol, activo = true
returning nombre, rol, activo;

-- Si no devuelve ninguna fila, ese correo todavía no existe en Authentication.

-- Quitarle el acceso cuando ya no trabaje ahí. Deja de funcionar al momento:
-- update public.personal set activo = false where usuario_id = (select id from auth.users where email = 'correo@ejemplo.com');
