import fs from 'node:fs';
import { PERFUME_DATA } from './compilar-notas.mjs';

console.log('Total perfumes a procesar:', Object.keys(PERFUME_DATA).length);

// 1. Generar supabase/7-notas-perfumes.sql
let sql = `-- =====================================================================
-- 7-notas-perfumes.sql: Acordes principales y Notas olfativas para los 87 perfumes
-- Ejecutar en el SQL Editor de Supabase
-- =====================================================================

`;

for (const [id, data] of Object.entries(PERFUME_DATA)) {
  const familiaSql = data.familia ? `'${data.familia.replace(/'/g, "''")}'` : 'NULL';
  const notasJson = JSON.stringify(data.notas).replace(/'/g, "''");
  sql += `UPDATE public.productos SET familia = ${familiaSql}, notas = '${notasJson}'::jsonb WHERE id = '${id}';\n`;
}

fs.writeFileSync('supabase/7-notas-perfumes.sql', sql, 'utf8');
console.log('✓ supabase/7-notas-perfumes.sql generado.');

// 2. Actualizar js/datos.js con FALLBACK_NOTAS completo
let datosContent = fs.readFileSync('js/datos.js', 'utf8');
const fbRegex = /const FALLBACK_NOTAS = \{[\s\S]*?\n\};\n\nconst toProduct/;
const newFbCode = `const FALLBACK_NOTAS = ${JSON.stringify(PERFUME_DATA, null, 2)};\n\nconst toProduct`;
if (fbRegex.test(datosContent)) {
  datosContent = datosContent.replace(fbRegex, newFbCode);
  fs.writeFileSync('js/datos.js', datosContent, 'utf8');
  console.log('✓ js/datos.js actualizado con FALLBACK_NOTAS completo.');
} else {
  console.error('Error: no se encontró regex de FALLBACK_NOTAS en js/datos.js');
}

// 3. Actualizar js/catalogo.js
let cat = fs.readFileSync('js/catalogo.js', 'utf8');

// Primero limpiamos las 3 entradas multilínea que tenían notas anteriores
const multilineIds = ['armaf-odyssey-mandarin-sky', 'lattafa-khamrah', 'lattafa-khamrah-qahwa'];
for (const mid of multilineIds) {
  const mRegex = new RegExp(`\\{id:'${mid}',[\\s\\S]*?\\}\\},?`);
  cat = cat.replace(mRegex, (match) => {
    const firstLine = match.split('\n')[0].replace(/,\s*$/, '');
    return firstLine + '},';
  });
}

// Ahora para los 87 perfumes:
let matched = 0;
for (const [id, data] of Object.entries(PERFUME_DATA)) {
  const famStr = data.familia ? `'${data.familia}'` : 'null';
  const notasStr = JSON.stringify(data.notas);

  const target = `{id:'${id}',`;
  if (cat.includes(target)) {
    cat = cat.replace(target, `{id:'${id}', familia:${famStr}, notas:${notasStr},`);
    matched++;
  } else {
    console.warn('No se encontró target para:', id);
  }
}

fs.writeFileSync('js/catalogo.js', cat, 'utf8');
console.log(`✓ js/catalogo.js actualizado (${matched} / 87 productos).`);

// 4. Verificación
const fakeWindow = {};
new Function('window', cat)(fakeWindow);
const valid = fakeWindow.CATALOGO.filter(p => p.notas && p.notas.salida && p.notas.salida.length > 0 && p.notas.acordes && p.notas.acordes.length > 0 && p.familia);
console.log(`✓ Verificación CATALOGO: ${valid.length} de ${fakeWindow.CATALOGO.length} tienen notas, acordes y familia completos.`);
