/* =====================================================================
   Genera supabase/6-ajustes-fotos.sql desde js/catalogo.js: deja en la base
   la foto y TODOS los ajustes del 3D de cada perfume igual que en el catálogo
   (los que no tienen ajustes quedan en los valores por defecto).
   Uso: npm run ajustes-fotos
   ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/catalogo.js'), 'utf8'), ctx);
const q = v => v == null || v === '' ? 'null' : `'${String(v).replace(/'/g, "''")}'`;
const txt = v => `'${String(v || '').replace(/'/g, "''")}'`;   // columnas de texto que no aceptan null
const n = v => v == null || v === '' ? 'null' : String(Number(v));

let out = `-- =====================================================================
-- ⚠ NO CORRER si ya calibraste perfumes desde la página (editor 3D / calibrador): este archivo
--   reemplaza TODOS los ajustes 3D de la base por los de js/catalogo.js y se pierden los manuales.
-- Fotos y ajustes del 3D de TODOS los perfumes, tal como están en js/catalogo.js
-- (generado con: npm run ajustes-fotos). Correr en Supabase → SQL Editor.
-- Necesita las columnas de 10-fotos-costados.sql. Se puede repetir. OJO: pisa los ajustes 3D que se hayan cambiado a mano desde
-- el panel o el calibrador (no toca precios, stock, textos ni nada más).
-- =====================================================================
`;
for (const p of ctx.window.CATALOGO) {
  out += `update public.productos set foto = ${txt(p.foto)}, foto_atras = ${txt(p.fotoAtras)}, foto_izq = ${txt(p.fotoIzq)}, foto_der = ${txt(p.fotoDer)}, forma = ${q(p.forma || 'cuadrado')}, profundidad = ${n(p.profundidad)}, esquina = ${n(p.esquina)}, ` +
    `recorte_izq = ${p.recorteIzq || 0}, recorte_der = ${p.recorteDer || 0}, recorte_arriba = ${p.recorteArriba || 0}, recorte_abajo = ${p.recorteAbajo || 0}, ` +
    `simetria = ${q(p.simetria && p.simetria !== 'no' ? p.simetria : null)}, textura_costado = ${q(p.texturaCostado === 'color' || p.texturaCostado === 'lado' ? p.texturaCostado : null)}, color_costado = ${q(p.colorCostado || null)} ` +
    `where id = ${q(p.id)};\n`;
}
out += `\n-- comprobación: los que tienen algún ajuste\nselect id, forma, recorte_izq, recorte_der, recorte_arriba, recorte_abajo from public.productos\n  where forma <> 'cuadrado' or recorte_izq > 0 or recorte_der > 0 or recorte_arriba > 0 or recorte_abajo > 0 order by id;\n`;
fs.writeFileSync(path.join(ROOT, 'supabase/6-ajustes-fotos.sql'), out);
console.log(`OK: ${ctx.window.CATALOGO.length} perfumes → supabase/6-ajustes-fotos.sql`);
