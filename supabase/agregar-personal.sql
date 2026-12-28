-- Dar acceso a las pantallas del equipo: /mesero (mesero y encargado) y /cocina (cocina y encargado). No es una migración.
-- 1. En Supabase: Authentication, Users, Add user, Create new user. Escribe su correo y una contraseña, y marca Auto Confirm User.
-- 2. Cambia abajo el correo, el nombre y el rol ('mesero', 'encargado' o 'cocina') y corre esta instrucción.
insert into public.personal (usuario_id, nombre, rol)
select id, 'Nombre de la persona', 'mesero' from auth.users where email = 'correo@ejemplo.com'
on conflict (usuario_id) do update set nombre = excluded.nombre, rol = excluded.rol, activo = true
returning nombre, rol, activo;

-- Si no devuelve ninguna fila, ese correo todavía no existe en Authentication.

-- Quitarle el acceso cuando ya no trabaje ahí. Deja de funcionar al momento:
-- update public.personal set activo = false where usuario_id = (select id from auth.users where email = 'correo@ejemplo.com');
