-- =====================================================================
-- 7-notas-perfumes.sql: Acordes principales y notas olfativas reales
-- =====================================================================

update public.productos
set familia = 'Fresco y cítrico',
    notas = '{"acordes":["cítrico","caramelo","dulce","ámbar","aromático","amaderado"],"salida":["Mandarina","Naranja","Azafrán","Salvia"],"corazon":["Caramelo","Haba tonka","Cempasúchil (Tagetes)"],"fondo":["Ambroxan","Cedro","Vetiver"]}'::jsonb
where id = 'armaf-odyssey-mandarin-sky';

update public.productos
set familia = 'Gourmand',
    notas = '{"acordes":["cálido especiado","dulce","avainillado","canela","ámbar","amaderado"],"salida":["Canela","Nuez moscada","Bergamota"],"corazon":["Dátiles","Praliné","Nardos","Mahonial"],"fondo":["Vainilla","Haba tonka","Benjuí","Mirra","Madera de ámbar","Akigalawood"]}'::jsonb
where id = 'lattafa-khamrah';

update public.productos
set familia = 'Gourmand',
    notas = '{"acordes":["cálido especiado","dulce","avainillado","canela","café","ámbar","atalcado"],"salida":["Canela","Cardamomo","Jengibre"],"corazon":["Praliné","Frutas confitadas","Flores blancas"],"fondo":["Café","Vainilla","Haba tonka","Benjuí","Almizcle"]}'::jsonb
where id = 'lattafa-khamrah-qahwa';
