-- =====================================================================
-- ACTUALIZAR LA BASE: correr en Supabase → SQL Editor después de cada
-- actualización de la página (o cuando el panel avise "La base está desactualizada").
--
-- · Se puede correr todas las veces que se quiera.
-- · Solo agrega columnas, reglas y permisos que falten. NUNCA cambia ni borra
--   datos: precios, fotos, pedidos y los ajustes 3D del calibrador quedan como están.
-- · Incluye todo lo de 4-ajustes-3d, 5-permisos, 9-moneda (columna), 10 y 11.
--   Los archivos numerados quedan como historial; este es el único que hace falta.
--
-- Al cambiar algo acá: subir el número de version_base() y VERSION_BASE en admin/admin.js.
-- =====================================================================

-- 1) Ajustes del 3D por producto
alter table public.productos
  add column if not exists esquina         real,
  add column if not exists recorte_izq     real not null default 0,
  add column if not exists recorte_der     real not null default 0,
  add column if not exists recorte_arriba  real not null default 0,
  add column if not exists recorte_abajo   real not null default 0,
  add column if not exists simetria        text,
  add column if not exists color_costado   text,
  add column if not exists textura_costado text,
  add column if not exists foto_estado     text,
  add column if not exists foto_nota       text not null default '';

-- 2) Moneda del precio (ARS por defecto)
alter table public.productos add column if not exists moneda text not null default 'ARS';

-- 3) Fotos reales de los costados (opcionales)
alter table public.productos add column if not exists foto_izq text not null default '';
alter table public.productos add column if not exists foto_der text not null default '';

-- 4) Reglas de valores válidos (se recrean; los topes en "real" para que 15 % y 40 % se puedan guardar)
alter table public.productos drop constraint if exists productos_esquina_rango;
alter table public.productos add constraint productos_esquina_rango check (esquina is null or esquina between 0.6::real and 1.5::real);
alter table public.productos drop constraint if exists productos_recortes_rango;
alter table public.productos add constraint productos_recortes_rango check (
  recorte_izq between 0 and 0.4::real and recorte_der between 0 and 0.4::real and
  recorte_arriba between 0 and 0.15::real and recorte_abajo between 0 and 0.15::real);
alter table public.productos drop constraint if exists productos_simetria_valida;
alter table public.productos add constraint productos_simetria_valida check (simetria is null or simetria in ('no','auto','izquierda','derecha'));
alter table public.productos drop constraint if exists productos_color_costado_hex;
alter table public.productos add constraint productos_color_costado_hex check (color_costado is null or color_costado ~ '^#[0-9a-fA-F]{6}$');
alter table public.productos drop constraint if exists productos_textura_costado_valida;
alter table public.productos add constraint productos_textura_costado_valida check (textura_costado is null or textura_costado in ('color','foto','lado'));
alter table public.productos drop constraint if exists productos_foto_estado_valido;
alter table public.productos add constraint productos_foto_estado_valido check (foto_estado is null or foto_estado in ('ok','ajustada','reemplazar'));
alter table public.productos drop constraint if exists productos_foto_nota_largo;
alter table public.productos add constraint productos_foto_nota_largo check (char_length(foto_nota) <= 300);
alter table public.productos drop constraint if exists productos_moneda_valida;
alter table public.productos add constraint productos_moneda_valida check (moneda in ('ARS','USD'));

-- 5) Permisos de acceso desde la web (lo que cada uno puede hacer lo siguen decidiendo las reglas RLS)
grant usage on schema public to anon, authenticated;
grant select on public.productos, public.banner, public.tienda to anon, authenticated;
grant insert, update, delete on public.productos, public.banner, public.tienda to authenticated;
grant insert on public.pedidos to anon, authenticated;
grant select, update, delete on public.pedidos to authenticated;
grant select on public.admins to authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
grant execute on function public.es_admin() to anon, authenticated;
grant execute on function public.ajustar_precios(text[], numeric, int) to authenticated;

-- 6) Versión de la estructura: el panel la consulta y avisa si la base quedó atrás
create or replace function public.version_base() returns int language sql immutable as $$ select 1 $$;
grant execute on function public.version_base() to anon, authenticated;

-- que la Data API vea los cambios enseguida (sin esto puede tardar unos minutos)
notify pgrst, 'reload schema';

select 'Base actualizada (versión ' || public.version_base() || ')' as resultado;
