/* =====================================================================
   Genera supabase/8-acordes.sql: agrega los acordes principales (barras de
   colores) a los perfumes que tienen notas pero no acordes, sin tocar las
   notas de salida/corazón/fondo que el dueño haya editado. Fuente: catalogo.js.
   Uso: npm run acordes
   ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/catalogo.js'), 'utf8'), ctx);
const q = v => `'${String(v).replace(/'/g, "''")}'`;
let out = `-- =====================================================================
-- Acordes principales (barras de colores) para los perfumes que no los tienen.
-- Solo agrega "acordes" donde falta; no toca las notas ni los acordes ya cargados.
-- Generado con: npm run acordes. Correr en Supabase → SQL Editor. Se puede repetir.
-- =====================================================================
`;
let n = 0;
for (const p of ctx.window.CATALOGO) {
  const a = p.notas && p.notas.acordes;
  if (!a || !a.length) continue;
  n++;
  out += `update public.productos set notas = coalesce(notas, '{}'::jsonb) || jsonb_build_object('acordes', ${q(JSON.stringify(a))}::jsonb) ` +
    `where id = ${q(p.id)} and (notas is null or not (notas ? 'acordes') or jsonb_array_length(notas->'acordes') = 0);\n`;
}
out += `\n-- comprobación: perfumes que siguen sin acordes (los nuevos se cargan desde el panel)\nselect id, nombre from public.productos where notas is null or not (notas ? 'acordes') order by id;\n`;
fs.writeFileSync(path.join(ROOT, 'supabase/8-acordes.sql'), out);
console.log(`OK: ${n} perfumes con acordes → supabase/8-acordes.sql`);
