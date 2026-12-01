/* =====================================================================
   Genera supabase/2-datos-iniciales.sql a partir de js/catalogo.js
   (productos con sus ajustes del 3D, banner y datos de la tienda).
   Uso: npm run datos-iniciales
   ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/catalogo.js'), 'utf8'), ctx);
const { CATALOGO, HERO, TIENDA } = ctx.window;

const q = v => v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`;
const j = v => v == null ? 'null' : `${q(JSON.stringify(v))}::jsonb`;
const n = v => v == null || v === '' ? 'null' : String(Number(v));
const arr = a => `array[${a.map(q).join(',')}]::text[]`;

const cols = ['id', 'marca', 'nombre', 'ml', 'precio', 'precio_anterior', 'genero', 'familia', 'notas', 'foto', 'foto_atras', 'forma', 'profundidad', 'modelo', 'nuevo', 'orden',
  'esquina', 'recorte_izq', 'recorte_der', 'recorte_arriba', 'recorte_abajo', 'simetria', 'color_costado', 'textura_costado', 'foto_estado', 'foto_nota', 'moneda', 'foto_izq', 'foto_der'];
const fila = (p, i) => [
  q(p.id), q(p.marca), q(p.nombre), n(p.ml), p.precio || 0, p.precioAnterior || 0,
  q(p.genero ?? null), q(p.familia ?? null), j(p.notas ?? null), q(p.foto || ''), q(p.fotoAtras || ''),
  q(p.forma || 'cuadrado'), n(p.profundidad), q(p.modelo || ''), p.nuevo ? 'true' : 'false', (i + 1) * 10,
  n(p.esquina), p.recorteIzq || 0, p.recorteDer || 0, p.recorteArriba || 0, p.recorteAbajo || 0,
  q(p.simetria || null), q(p.colorCostado || null), q(p.texturaCostado || null), q(p.fotoEstado || null), q(p.fotoNota || ''), q(p.moneda === 'USD' ? 'USD' : 'ARS'), q(p.fotoIzq || ''), q(p.fotoDer || '')
];

let out = `-- =====================================================================
-- Datos iniciales: los ${CATALOGO.length} perfumes (con sus ajustes del 3D), el banner y los datos
-- de la tienda que están en js/catalogo.js. Generado con: npm run datos-iniciales
-- Correr UNA sola vez, después de 1-esquema.sql. Si un perfume ya existe, no se pisa.
-- =====================================================================

insert into public.productos (${cols.join(', ')}) values
`;
out += CATALOGO.map((p, i) => `  (${fila(p, i).join(', ')})`).join(',\n');
out += `\non conflict (id) do nothing;\n\n`;
out += `insert into public.banner (orden, titulo, texto, boton, filtro, perfumes)\nselect * from (values\n`;
out += HERO.map((h, i) => `  (${(i + 1) * 10}, ${q(h.titulo)}, ${q(h.texto || '')}, ${q(h.boton || 'Ver perfumes')}, ${j(h.filtro || {})}, ${arr(h.perfumes || [])})`).join(',\n');
out += `\n) as v(orden, titulo, texto, boton, filtro, perfumes)\nwhere not exists (select 1 from public.banner);\n\n`;
out += `insert into public.tienda (id, datos) values (1, ${j(TIENDA)})\non conflict (id) do nothing;\n`;

fs.writeFileSync(path.join(ROOT, 'supabase/2-datos-iniciales.sql'), out);
console.log(`OK: ${CATALOGO.length} productos, ${HERO.length} diapositivas → supabase/2-datos-iniciales.sql`);
