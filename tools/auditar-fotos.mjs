/* =====================================================================
   Auditoría de fotos: npm run auditar
   Recorre fotos/ y el catálogo, y genera:
   - tools/auditoria.json    (datos por foto, lo lee el calibrador)
   - REVISION-FOTOS.md       (reporte para leer)
   - tools/auditoria-hoja.png (cada foto con su silueta y semáforo)
   Usa las MISMAS funciones de silueta que la tienda (js/silueta.js).
   No modifica fotos ni datos.
   ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { removeBackground, hasTransparency, mainRuns, solidify, silhouette } from '../js/silueta.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FOTOS = path.join(ROOT, 'fotos');
const MAX_TEX = 1200;                  // igual que la tienda en equipos comunes
const ALTO_MIN = 800;                  // px del frasco recortado en la foto original
const UMBRAL = {
  asimetria: 0.10,                     // media |izq-der| / medio ancho
  saliente: 0.15,                      // |izq-der| / medio ancho máximo
  punta: 0.60,                         // ancho del extremo / ancho de la fila sana
  huecos: 0.03,                        // fracción de píxeles transparentes dentro del contorno
  casiIgual: 4,                        // diferencia media por canal (0–255) entre miniaturas 16x16 en color
  saliente_largo: 0.04,                // alto mínimo de una pieza saliente (fracción del frasco)
  formaCurva: 0.30                     // arco de la base desde el que una forma "cuadrado" se marca dudosa
};
// Pistas por nombre para la forma
const NOMBRE_REDONDO = /\b(yara|odyssey|asad|qimmah|teriaq|confidential|opulent|eclaire|momento)\b/i;
const NOMBRE_PLANO = /\b(fakhar|petaca)\b/i;

const median = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const r2 = v => Math.round(v * 100) / 100;
const pct = v => `${Math.round(v * 100)} %`;

function leerCatalogo() {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/catalogo.js'), 'utf8'), ctx);
  return ctx.window.CATALOGO;
}
const observaciones = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/observaciones.json'), 'utf8')); } catch { return {}; } })();

/* ---------- Análisis de una foto ---------- */
// Huella para detectar fotos casi iguales: miniatura 16x16 en color sobre blanco.
// (Una huella en gris confunde frascos iguales de distinto color, como la línea Yara.)
async function huella(buf) {
  return [...await sharp(buf).rotate().flatten({ background: '#ffffff' }).resize(16, 16, { fit: 'contain', background: '#ffffff' }).removeAlpha().raw().toBuffer()];
}
const distancia = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };

async function analizar(file) {
  const buf = fs.readFileSync(file);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const meta = await sharp(buf).rotate().metadata();
  const { data, info } = await sharp(buf).rotate()
    .resize({ width: MAX_TEX, height: MAX_TEX, fit: 'inside', withoutEnlargement: true })
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, escala = W / (meta.autoOrient?.width || meta.width);
  const transparente = hasTransparency(data);
  if (!transparente) removeBackground(data, W, H);

  // recorte al frasco (igual que prepareImage)
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > 128) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return { error: 'la foto quedó vacía al quitar el fondo', sha256, huella: await huella(buf) };
  const w = x1 - x0 + 1, h = y1 - y0 + 1, crop = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) data.copy(crop, y * w * 4, ((y0 + y) * W + x0) * 4, ((y0 + y) * W + x1 + 1) * 4);
  const foto = Buffer.from(crop);                      // copia sin tocar, para la hoja
  const im = { data: crop, w, h };
  im.runs = mainRuns(im);

  // huecos internos: transparencias dentro del contorno (antes de rellenar)
  let dentro = 0, huecosPx = 0;
  for (let y = 0; y < h; y++) { const r = im.runs[y]; if (!r) continue; for (let x = r[0]; x <= r[1]; x++) { dentro++; if (crop[(y * w + x) * 4 + 3] < 128) huecosPx++; } }
  solidify(im);
  const R = Math.min(220, Math.max(80, Math.round(h / 5)));   // mismas filas que la tienda
  const rows = silhouette(im, R);
  return { sha256, huella: await huella(buf), ancho: meta.width, alto: meta.height, escala, w, h, foto, rows, transparente, huecos: dentro ? huecosPx / dentro : 0 };
}

/* ---------- Métricas de la silueta ---------- */
function medirSilueta(a) {
  const { rows, h } = a, R = rows.length - 1;
  const validas = rows.map((r, i) => ({ ...r, i })).filter(r => r.hw >= 1);
  const top = validas[0].i, bot = validas[validas.length - 1].i, span = Math.max(1, bot - top);
  const cuerpo = validas.filter(r => r.i >= top + span * .3 && r.i <= top + span * .9);
  const eje = median(cuerpo.map(r => r.cx));
  const medioCuerpo = median(cuerpo.map(r => r.hw));
  const maxHW = Math.max(...validas.map(r => r.hw));
  const izq = r => eje - (r.cx - r.hw), der = r => (r.cx + r.hw) - eje;
  const asimetria = mean(validas.map(r => Math.abs(izq(r) - der(r)))) / mean(validas.map(r => r.hw));

  // piezas que sobresalen de un lado (asas, cintas, medallones)
  const salientes = []; let actual = null;
  for (const r of validas) {
    const d = izq(r) - der(r), lado = d > 0 ? 'izquierda' : 'derecha';
    if (Math.abs(d) > UMBRAL.saliente * maxHW) {
      if (actual && actual.lado === lado && r.i - actual.hastaI <= 2) { actual.hastaI = r.i; actual.exceso = Math.max(actual.exceso, Math.abs(d) / maxHW); }
      else { actual = { lado, desdeI: r.i, hastaI: r.i, exceso: Math.abs(d) / maxHW }; salientes.push(actual); }
    }
  }
  const sal = salientes.filter(s => (s.hastaI - s.desdeI) / span >= UMBRAL.saliente_largo).map(s => ({ lado: s.lado, desde: r2((s.desdeI - top) / span), hasta: r2((s.hastaI - top) / span), exceso: r2(s.exceso) }));

  // puntas: el 3 % del extremo mucho más angosto que la fila sana de al lado
  const banda = Math.max(2, Math.round(span * .03));
  const anchoEntre = (a, b) => mean(validas.filter(r => r.i >= a && r.i <= b).map(r => r.hw));
  const puntaArriba = anchoEntre(top, top + banda - 1) < UMBRAL.punta * anchoEntre(top + banda, top + 2 * banda);
  const puntaAbajo = anchoEntre(bot - banda + 1, bot) < UMBRAL.punta * anchoEntre(bot - 2 * banda, bot - banda);
  // cuánto hay que enderezar: filas del extremo con menos del 80 % del ancho sano
  const largoPunta = (desde, paso, ref) => { let n = 0; for (let i = desde; i >= top && i <= bot; i += paso) { const r = rows[i]; if (r.hw >= .8 * ref) break; n++; } return n / span; };
  const fArriba = puntaArriba ? Math.min(.15, Math.max(.02, largoPunta(top, 1, anchoEntre(top + banda, top + 2 * banda)))) : 0;
  const fAbajo = puntaAbajo ? Math.min(.15, Math.max(.02, largoPunta(bot, -1, anchoEntre(bot - 2 * banda, bot - banda)))) : 0;

  // perfil de la base: un cilindro visto apenas desde arriba termina en arco (el ancho crece
  // de a poco en las últimas filas); una caja termina en línea recta (crece de golpe)
  const baseRef = anchoEntre(bot - Math.round(span * .12), bot - Math.round(span * .08));
  let filasArco = 0; for (let i = bot; i >= top; i--) { if (rows[i].hw >= .95 * baseRef) break; filasArco++; }
  const arcoBase = (filasArco / R * h) / Math.max(1, medioCuerpo);   // alto del arco / medio ancho del cuerpo

  // recortes sugeridos para piezas salientes: se corta justo afuera del cuerpo
  const bordeIzq = Math.min(...validas.map(r => r.cx - r.hw)), bordeDer = Math.max(...validas.map(r => r.cx + r.hw)), ancho = bordeDer - bordeIzq;
  const corte = lado => {
    const fuera = lado === 'derecha' ? bordeDer - (eje + medioCuerpo * 1.02) : (eje - medioCuerpo * 1.02) - bordeIzq;
    return Math.min(.4, Math.max(0, r2(fuera / ancho)));
  };
  return { eje, asimetria, salientes: sal, puntaArriba, puntaAbajo, fArriba: r2(fArriba), fAbajo: r2(fAbajo), arcoBase, corte };
}

/* Forma de costado. Una foto de frente no muestra la profundidad: un cilindro y una caja con
   esquinas redondeadas pueden tener la misma silueta. Por eso la pista fuerte es el nombre
   (líneas conocidas); sin pista se mantiene lo que dice el catálogo, y el perfil de la base solo
   sirve para marcar casos dudosos (base muy curva, como una pieza de ajedrez o un frasco ovalado). */
function sugerirForma(p, m) {
  const nombre = `${p.marca} ${p.nombre}`, actual = p.forma || 'cuadrado';
  const porNombre = NOMBRE_PLANO.test(nombre) ? 'plano' : NOMBRE_REDONDO.test(nombre) ? 'redondo' : null;
  const forma = porNombre || actual;
  let dudosa = false, motivo = porNombre ? 'por el nombre de la línea' : 'se mantiene la del catálogo';
  if (porNombre === 'plano') motivo = 'por el nombre (el grosor no se ve en una foto de frente)';
  if (forma === 'cuadrado' && m.arcoBase > UMBRAL.formaCurva) { dudosa = true; motivo = `la base es muy curva (${r2(m.arcoBase)}): puede ser redondo u ovalado`; }
  if (forma === 'redondo' && m.arcoBase < .03) { dudosa = true; motivo = 'la base es recta en la foto: confirmar que el frasco sea redondo'; }
  return { forma, dudosa, motivo, arcoBase: r2(m.arcoBase) };
}

/* ---------- Hoja visual ---------- */
const COLOR = { verde: '#2E6B43', amarillo: '#C9A227', rojo: '#8E2C3A' };
async function tile(f) {
  const T = { w: 200, h: 270, fw: 180, fh: 200 };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let foto = null, svg = '';
  if (f.analisis) {
    const a = f.analisis, k = Math.min(T.fw / a.w, T.fh / a.h), ox = 10 + (T.fw - a.w * k) / 2, oy = 10 + (T.fh - a.h * k) / 2, R = a.rows.length - 1;
    foto = { input: await sharp(a.foto, { raw: { width: a.w, height: a.h, channels: 4 } }).resize(Math.max(1, Math.round(a.w * k)), Math.max(1, Math.round(a.h * k))).png().toBuffer(), left: Math.round(ox), top: Math.round(oy) };
    const pts = sgn => a.rows.map((r, i) => r.hw >= 1 ? `${(ox + (r.cx + sgn * r.hw) * k).toFixed(1)},${(oy + i / R * (a.h - 1) * k).toFixed(1)}` : null).filter(Boolean).join(' ');
    const eje = ox + f.medidas.eje * k;
    svg += `<line x1="${eje}" y1="10" x2="${eje}" y2="${10 + T.fh}" stroke="#2F5B85" stroke-dasharray="3 3" stroke-width="1"/>`;
    svg += `<polyline points="${pts(-1)}" fill="none" stroke="#1F8F4E" stroke-width="1.5"/><polyline points="${pts(1)}" fill="none" stroke="#1F8F4E" stroke-width="1.5"/>`;
    for (const s of f.medidas.salientes) {
      const yA = oy + (s.desde * (a.h - 1)) * k, yB = oy + (s.hasta * (a.h - 1)) * k, x = s.lado === 'derecha' ? T.fw + 14 : 6;
      svg += `<line x1="${x}" y1="${yA}" x2="${x}" y2="${yB}" stroke="#D0021B" stroke-width="4"/>`;
    }
  }
  const lineas = [f.id.length > 30 ? f.id.slice(0, 29) + '…' : f.id, f.motivos.length ? `${f.motivos.length} aviso${f.motivos.length > 1 ? 's' : ''}: ${f.motivos[0].slice(0, 30)}` : 'sin avisos'];
  const base = `<svg xmlns="http://www.w3.org/2000/svg" width="${T.w}" height="${T.h}"><rect width="100%" height="100%" fill="#ffffff"/><rect x="10" y="10" width="${T.fw}" height="${T.fh}" fill="#F1EEEA"/><rect x="2" y="2" width="${T.w - 4}" height="${T.h - 4}" fill="none" stroke="${COLOR[f.semaforo]}" stroke-width="5"/>
    <text x="10" y="232" font-family="Arial" font-size="11" font-weight="bold" fill="#1E1713">${esc(lineas[0])}</text>
    <text x="10" y="250" font-family="Arial" font-size="9.5" fill="#4A413A">${esc(lineas[1])}</text></svg>`;
  const over = `<svg xmlns="http://www.w3.org/2000/svg" width="${T.w}" height="${T.h}">${svg}</svg>`;
  const comps = [foto, { input: Buffer.from(over), left: 0, top: 0 }].filter(Boolean);
  return sharp(Buffer.from(base)).composite(comps).png().toBuffer();
}

/* ---------- Principal ---------- */
const catalogo = leerCatalogo();
const ids = new Set(catalogo.map(p => p.id));
const archivos = fs.readdirSync(FOTOS, { withFileTypes: true }).filter(e => e.isFile() && /\.(webp|png|jpe?g)$/i.test(e.name)).map(e => e.name);
const usados = new Set();
const fichas = [];
const sinFoto = [], archivoFaltante = [];

for (const p of catalogo) {
  if (!p.foto) { sinFoto.push(p.id); continue; }
  const ruta = path.join(ROOT, p.foto);
  const f = { id: p.id, nombre: `${p.marca} ${p.nombre}${p.ml ? ` ${p.ml} ml` : ''}`, archivo: p.foto, formaActual: p.forma || 'cuadrado', motivos: [], avisos: [] };
  if (!fs.existsSync(ruta)) { f.semaforo = 'rojo'; f.motivos.push(`no existe el archivo ${p.foto}`); archivoFaltante.push(p.id); fichas.push(f); continue; }
  usados.add(path.basename(p.foto));
  process.stdout.write(`  ${p.id}…`);
  const a = await analizar(ruta);
  if (a.error) { f.semaforo = 'rojo'; f.motivos.push(a.error); f.sha256 = a.sha256; f.huella = a.huella; fichas.push(f); console.log(' ERROR'); continue; }
  const m = medirSilueta(a);
  const forma = sugerirForma(p, m);
  Object.assign(f, {
    analisis: a, medidas: m, sha256: a.sha256, huella: a.huella,
    resolucion: { foto: `${a.ancho}x${a.alto}`, altoFrasco: Math.round(a.h / a.escala) },
    transparencia: a.transparente, huecos: r2(a.huecos),
    asimetria: r2(m.asimetria), salientes: m.salientes, puntaArriba: m.puntaArriba, puntaAbajo: m.puntaAbajo,
    formaSugerida: forma.forma, formaDudosa: forma.dudosa, formaMotivo: forma.motivo, arcoBase: forma.arcoBase
  });
  // parámetros sugeridos para el calibrador (unidades: ver AGENTS.md)
  const sug = { forma: forma.forma };
  for (const s of m.salientes) { const c = m.corte(s.lado); if (c > 0) sug[s.lado === 'derecha' ? 'recorteDer' : 'recorteIzq'] = Math.max(sug[s.lado === 'derecha' ? 'recorteDer' : 'recorteIzq'] || 0, c); }
  if (m.fArriba) sug.recorteArriba = m.fArriba;
  if (m.fAbajo) sug.recorteAbajo = m.fAbajo;
  if (m.asimetria > UMBRAL.asimetria && !m.salientes.length) sug.simetria = 'auto';
  f.sugerido = sug;
  console.log(' ok');
  fichas.push(f);
}
const huerfanas = archivos.filter(n => !usados.has(n));
const huerfanasSinId = huerfanas.filter(n => !ids.has(n.replace(/\.[^.]+$/, '')));

// duplicados exactos y casi iguales
const conHash = fichas.filter(f => f.sha256);
for (const f of conHash) {
  const exactos = conHash.filter(g => g !== f && g.sha256 === f.sha256).map(g => g.id);
  if (exactos.length) f.duplicadoDe = exactos;
  const casi = conHash.filter(g => g !== f && g.sha256 !== f.sha256 && distancia(g.huella, f.huella) <= UMBRAL.casiIgual).map(g => `${g.id} (diferencia ${distancia(g.huella, f.huella).toFixed(1)})`);
  if (casi.length) f.casiIgualA = casi;
}

// semáforo
for (const f of fichas) {
  if (f.semaforo === 'rojo') continue;
  const rojo = [], amarillo = [];
  const obs = observaciones[f.id];
  if (obs) (obs.grave ? rojo : amarillo).push(obs.nota);
  if (f.duplicadoDe) rojo.push(`archivo idéntico a ${f.duplicadoDe.join(', ')}: al menos una de las dos fotos es de otro producto`);
  if (f.casiIgualA) amarillo.push(`casi igual a ${f.casiIgualA.join(', ')}: revisar que no sea la misma foto`);
  if (f.resolucion.altoFrasco < ALTO_MIN) amarillo.push(`baja resolución: el frasco mide ${f.resolucion.altoFrasco} px de alto (mínimo ${ALTO_MIN})`);
  if (!f.transparencia) amarillo.push('la foto no trae transparencia: la tienda quita el fondo sola (menos preciso)');
  if (f.huecos > UMBRAL.huecos) amarillo.push(`transparencias dentro del frasco (${pct(f.huecos)} del contorno)`);
  for (const s of f.salientes) amarillo.push(`pieza que sobresale a la ${s.lado} (entre el ${Math.round(s.desde * 100)} y el ${Math.round(s.hasta * 100)} % del alto, ${pct(s.exceso)} del ancho)`);
  if (f.asimetria > UMBRAL.asimetria) amarillo.push(`silueta asimétrica (${pct(f.asimetria)})`);
  if (f.puntaArriba) amarillo.push('la tapa termina en punta (bisel de la foto)');
  if (f.puntaAbajo) amarillo.push('la base termina en punta (bisel de la foto)');
  if (f.formaSugerida !== f.formaActual) amarillo.push(`forma: el catálogo dice "${f.formaActual}", se sugiere "${f.formaSugerida}" (${f.formaMotivo})`);
  else if (f.formaDudosa) amarillo.push(`forma dudosa: ${f.formaMotivo}`);
  f.motivos = [...rojo, ...amarillo];
  f.semaforo = rojo.length ? 'rojo' : amarillo.length ? 'amarillo' : 'verde';
}

/* ---------- Salidas ---------- */
const resumen = { verde: 0, amarillo: 0, rojo: 0 };
fichas.forEach(f => resumen[f.semaforo]++);
const json = {
  generado: new Date().toISOString(),
  umbrales: UMBRAL, altoMinimo: ALTO_MIN,
  unidades: {
    recorteIzq: 'fracción del ancho total de la silueta que se descarta del volumen, medida desde el borde izquierdo',
    recorteDer: 'ídem desde el borde derecho',
    recorteArriba: 'fracción del alto del frasco, desde arriba, que toma el ancho de la primera fila sana',
    recorteAbajo: 'ídem desde abajo',
    salientes: 'desde/hasta: fracción del alto del frasco (0 = arriba)'
  },
  resumen, sinFoto, archivoFaltante, fotosSinUsar: huerfanas, fotosSinId: huerfanasSinId,
  fotos: fichas.map(({ analisis, medidas, huella, ...f }) => f)
};
fs.writeFileSync(path.join(ROOT, 'tools/auditoria.json'), JSON.stringify(json, null, 2));

// REVISION-FOTOS.md
const orden = { rojo: 0, amarillo: 1, verde: 2 };
const ordenadas = [...fichas].sort((a, b) => orden[a.semaforo] - orden[b.semaforo] || a.id.localeCompare(b.id));
const icon = { verde: '🟢', amarillo: '🟡', rojo: '🔴' };
const md = [];
md.push('# Revisión de fotos', '');
const ahora = new Date(), dd = n => String(n).padStart(2, '0');
md.push(`Generado con \`npm run auditar\` el ${dd(ahora.getDate())}/${dd(ahora.getMonth() + 1)}/${ahora.getFullYear()} a las ${dd(ahora.getHours())}:${dd(ahora.getMinutes())}. No modifica fotos ni datos.`, '');
md.push(`**${fichas.length} fotos:** ${icon.verde} ${resumen.verde} verdes · ${icon.amarillo} ${resumen.amarillo} amarillas · ${icon.rojo} ${resumen.rojo} rojas.`, '');
md.push('- 🔴 **Rojo:** no se puede usar así (foto de otro producto, duplicada o faltante). Hay que pedir otra.');
md.push('- 🟡 **Amarillo:** se puede usar, pero necesita ajustes en el calibrador o conviene una foto mejor.');
md.push('- 🟢 **Verde:** sin avisos.', '');
md.push('La hoja visual con cada foto, su silueta (verde), el eje (azul) y las piezas que sobresalen (rojo) está en `tools/auditoria-hoja.png`.', '');
if (sinFoto.length) { md.push('## Productos sin foto', ''); sinFoto.forEach(id => md.push(`- \`${id}\``)); md.push(''); }
if (archivoFaltante.length) { md.push('## Productos con foto cargada pero el archivo no existe', ''); archivoFaltante.forEach(id => md.push(`- \`${id}\``)); md.push(''); }
md.push('## Fotos que no corresponden a ningún producto', '', huerfanas.length ? huerfanas.map(n => `- \`fotos/${n}\`${huerfanasSinId.includes(n) ? ' (el nombre no coincide con ningún id)' : ''}`).join('\n') : 'Ninguna.', '');
const dups = fichas.filter(f => f.duplicadoDe);
md.push('## Duplicados', '');
if (dups.length) { const vistos = new Set(); for (const f of dups) { const grupo = [f.id, ...f.duplicadoDe].sort(); const k = grupo.join('|'); if (vistos.has(k)) continue; vistos.add(k); md.push(`- **Idénticas:** ${grupo.map(g => `\`${g}\``).join(' = ')}`); } }
const casi = fichas.filter(f => f.casiIgualA);
if (casi.length) { const vistos = new Set(); for (const f of casi) for (const g of f.casiIgualA) { const gid = g.split(' ')[0], k = [f.id, gid].sort().join('|'); if (vistos.has(k)) continue; vistos.add(k); md.push(`- **Casi iguales:** \`${f.id}\` ≈ \`${gid}\` ${g.slice(gid.length)}`); } }
if (!dups.length && !casi.length) md.push('Ninguno.');
md.push('');
md.push('## Detalle por foto', '');
md.push('| | id | alto frasco | forma: catálogo → sugerida | motivos |', '|---|---|---|---|---|');
for (const f of ordenadas) {
  const forma = f.formaSugerida ? `${f.formaActual} → ${f.formaSugerida}${f.formaDudosa ? ' ⚠️ dudosa' : ''}` : '';
  md.push(`| ${icon[f.semaforo]} | \`${f.id}\` | ${f.resolucion ? f.resolucion.altoFrasco + ' px' : '—'} | ${forma} | ${f.motivos.length ? f.motivos.join('<br>') : '—'} |`);
}
md.push('', '### Formas dudosas', '');
const dudosas = fichas.filter(f => f.formaDudosa);
md.push(dudosas.length ? dudosas.map(f => `- \`${f.id}\`: se sugiere **${f.formaSugerida}** — ${f.formaMotivo} (arco de la base ${f.arcoBase}).`).join('\n') : 'Ninguna.');
md.push('', '> La forma de costado no se ve en una foto de frente: la sugerencia combina el nombre del producto y el perfil de la base (un cilindro fotografiado apenas desde arriba termina en arco). Confirmala en el calibrador.', '');
fs.writeFileSync(path.join(ROOT, 'REVISION-FOTOS.md'), md.join('\n'));

// Hoja visual
const COLS = 8, tiles = [];
for (const f of ordenadas) tiles.push(await tile(f));
const filas = Math.ceil(tiles.length / COLS);
await sharp({ create: { width: COLS * 200, height: filas * 270, channels: 3, background: '#DDDDDD' } })
  .composite(tiles.map((t, i) => ({ input: t, left: (i % COLS) * 200, top: Math.floor(i / COLS) * 270 })))
  .png().toFile(path.join(ROOT, 'tools/auditoria-hoja.png'));

console.log(`\nListo: ${resumen.verde} verdes, ${resumen.amarillo} amarillas, ${resumen.rojo} rojas.`);
console.log('→ REVISION-FOTOS.md, tools/auditoria.json, tools/auditoria-hoja.png');
