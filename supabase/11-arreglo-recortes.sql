-- =====================================================================
-- Arreglo: al guardar con "Enderezar la tapa/base" en 15 % (o un recorte lateral
-- en 40 %) salía el error 'violates check constraint "productos_recortes_rango"'.
-- Las columnas son "real" y 0,15 se guarda como 0,15000000596, que es mayor que el
-- tope 0,15 escrito como número exacto. Ahora el tope se compara en el mismo tipo.
-- Solo cambia la regla: NO toca ningún ajuste ni foto. Se puede repetir.
-- Correr en Supabase → SQL Editor.
-- =====================================================================
alter table public.productos drop constraint if exists productos_recortes_rango;
alter table public.productos add constraint productos_recortes_rango check (
  recorte_izq between 0 and 0.4::real and recorte_der between 0 and 0.4::real and
  recorte_arriba between 0 and 0.15::real and recorte_abajo between 0 and 0.15::real);
