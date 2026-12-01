-- =====================================================================
-- Ajustes del 3D por producto (calibrador y panel).
-- Correr después de 1, 2 y 3. Se puede volver a correr: no borra ni cambia datos.
-- Todas las columnas son opcionales: vacías = el frasco se arma como siempre.
-- =====================================================================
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

-- rangos válidos (se recrean para poder correr el archivo más de una vez)
alter table public.productos drop constraint if exists productos_esquina_rango;
alter table public.productos add constraint productos_esquina_rango check (esquina is null or esquina between 0.6 and 1.5);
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
