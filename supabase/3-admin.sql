-- =====================================================================
-- Dar permiso de administrador al dueño.
-- 1) En Supabase → Authentication → Users → "Add user" → "Create new user",
--    cargá su email y una contraseña (tildá "Auto Confirm User").
-- 2) Cambiá el email de abajo por ese mismo y corré este archivo.
-- Para sumar otro administrador, repetí con su email.
-- =====================================================================
insert into public.admins (user_id)
select id from auth.users where email = 'gringoperfumeria@gmail.com'
on conflict do nothing;

-- Comprobación: tiene que aparecer el email del dueño.
select u.email from public.admins a join auth.users u on u.id = a.user_id;
