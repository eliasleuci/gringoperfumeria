-- =====================================================================
-- Permisos de acceso a las tablas desde la web (Data API).
-- Los proyectos nuevos de Supabase ya no abren las tablas automáticamente:
-- sin esto, la tienda y el panel reciben "permission denied for table".
-- Estos permisos solo habilitan el acceso; QUÉ puede ver o cambiar cada uno lo
-- siguen decidiendo las reglas (RLS) de 1-esquema.sql: el público solo lee lo
-- visible y crea pedidos; solo los administradores editan.
-- Correr después de 1-esquema.sql. Se puede volver a correr.
-- =====================================================================
grant usage on schema public to anon, authenticated;

-- catálogo, banner y datos de la tienda: todos leen, los administradores editan (RLS)
grant select on public.productos, public.banner, public.tienda to anon, authenticated;
grant insert, update, delete on public.productos, public.banner, public.tienda to authenticated;

-- pedidos: cualquiera crea; solo los administradores ven, editan y borran (RLS)
grant insert on public.pedidos to anon, authenticated;
grant select, update, delete on public.pedidos to authenticated;

-- administradores: cada usuario puede ver si figura (RLS)
grant select on public.admins to authenticated;

-- numeración automática de pedidos y diapositivas
grant usage, select on all sequences in schema public to anon, authenticated;

-- funciones
grant execute on function public.es_admin() to anon, authenticated;
grant execute on function public.ajustar_precios(text[], numeric, int) to authenticated;
