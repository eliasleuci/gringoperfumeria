-- =====================================================================
-- Fotos reales de los costados (opcionales) y costado tomado de la cara lateral
-- de una foto de 3/4 (textura_costado = 'lado').
-- Solo agrega columnas y habilita el valor nuevo: NO toca ningún ajuste ni foto
-- ya cargados (los del calibrador quedan como están).
-- Correr en Supabase → SQL Editor. Se puede repetir.
-- =====================================================================
alter table public.productos add column if not exists foto_izq text not null default '';
alter table public.productos add column if not exists foto_der text not null default '';

alter table public.productos drop constraint if exists productos_textura_costado_valida;
alter table public.productos add constraint productos_textura_costado_valida
  check (textura_costado is null or textura_costado in ('color','foto','lado'));
