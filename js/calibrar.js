/* =====================================================================
   GRINGO PERFUMERÍA: calibrador del 3D (calibrar.html, uso interno)
   Muestra cada perfume en 6 vistas fijas + un visor que se gira, la foto con
   la silueta detectada y permite ajustar los parámetros del 3D en vivo.
   No duplica lógica: usa las funciones de js/botellas3d.js y js/silueta.js.
   Guardar: con Supabase actualiza la base (solo administradores); sin Supabase
   arma la línea para js/catalogo.js (copiar o descargar el archivo entero).
   ===================================================================== */
import * as THREE from 'three';
import { AJUSTES_DEFECTO, ajustesDe, fotoProcesada, filasDe, buildPhotoGeometry, sideTexture, photoTexture, photoMaterial,
  finalize, makeRenderer, studio, nuevoFrasco, piezasFoto } from './botellas3d.js';
import { silhouette, esquinaDe, FORMAS, FRANJA } from './silueta.js';

const WELL = 0xF1EEEA;                 // fondo de los frascos (igual que la tienda)
const VISTAS = [                       // [ángulo de giro, inclinación, nombre]
  [0, 0, '0°'], [45, 0, '45°'], [90, 0, '90°'], [135, 0, '135°'], [180, 0, '180°'], [30, .5, 'Desde arriba']
];
const FORMA_TXT = { cuadrado: 'Cuadrado o rectangular', redondo: 'Redondo o cilíndrico', plano: 'Plano o finito' };
const SEM_TXT = { rojo: 'Rojo', amarillo: 'Amarillo', verde: 'Verde', sin: 'Sin auditar' };
const SB_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r2 = v => Math.round(v * 100) / 100;

let sb = null, ONLINE = false;
let productos = [], auditoria = {}, filtro = 'todos';
let actual = null, aj = null, im = null, fmCache = new Map(), piezas = null, generacion = 0;
const cambiosLocales = (() => { try { return JSON.parse(localStorage.getItem('calibrador-cambios') || '{}'); } catch { return {}; } })();

/* ---------- Avisos ---------- */
let toastT;
function toast(msg, err = false) { const t = $('#toast'); t.textContent = msg; t.classList.toggle('err', err); t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), err ? 6000 : 2600); }
function gate(msg, conBoton) { $('#gateMsg').textContent = msg; $('#gateBtn').hidden = !conBoton; $('#gate').hidden = false; $('#app').hidden = true; }

/* ---------- Acceso y datos ---------- */
const cargarScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('no cargó ' + src)); document.head.appendChild(s); });
// De la base (snake_case) al formato del catálogo (camelCase)
const desdeBase = r => ({ id: r.id, marca: r.marca, nombre: r.nombre, ml: r.ml, foto: r.foto, fotoAtras: r.foto_atras, forma: r.forma, profundidad: r.profundidad,
  esquina: r.esquina, recorteIzq: r.recorte_izq, recorteDer: r.recorte_der, recorteArriba: r.recorte_arriba, recorteAbajo: r.recorte_abajo,
  simetria: r.simetria, colorCostado: r.color_costado, texturaCostado: r.textura_costado, fotoEstado: r.foto_estado, fotoNota: r.foto_nota });

async function acceso() {
  const CFG = window.GRINGO_CONFIG || {};
  ONLINE = !!(CFG.supabaseUrl && CFG.supabaseAnon);
  if (ONLINE) {
    const { createClient } = await import(SB_CDN);
    sb = createClient(CFG.supabaseUrl, CFG.supabaseAnon, { auth: { persistSession: true, autoRefreshToken: true } });
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { gate('Ingresá al panel con tu usuario y después volvé a abrir el calibrador.', true); return false; }
    const { data: adm } = await sb.from('admins').select('user_id').eq('user_id', session.user.id).maybeSingle();
    if (!adm) { gate('Tu usuario no tiene permiso para usar el calibrador.', true); return false; }
    const { data, error } = await sb.from('productos').select('*').order('orden').order('marca').order('nombre');
    if (error) { gate('No se pudieron cargar los productos: ' + error.message, false); return false; }
    productos = data.map(desdeBase);
  } else {
    if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) { gate('El calibrador es de uso interno: sin Supabase solo funciona en la compu (localhost).', false); return false; }
    await cargarScript('js/catalogo.js');
    productos = (window.CATALOGO || []).map(p => ({ ...p }));
    for (const [id, c] of Object.entries(cambiosLocales)) { const p = productos.find(x => x.id === id); if (p) Object.assign(p, c.aj); }
  }
  productos = productos.filter(p => p.foto);
  try { const j = await (await fetch('tools/auditoria.json', { cache: 'no-store' })).json(); for (const f of j.fotos) auditoria[f.id] = f; } catch { /* sin auditoría: no hay semáforo */ }
  return true;
}
const semDe = p => auditoria[p.id]?.semaforo || 'sin';
const pendiente = p => !p.fotoEstado;

/* ---------- Selector y filtros ---------- */
function listaFiltrada() {
  return productos.filter(p => filtro === 'todos' || (filtro === 'pendientes' ? pendiente(p) : semDe(p) === filtro));
}
function dibujarSelector() {
  const n = k => productos.filter(p => k === 'todos' || (k === 'pendientes' ? pendiente(p) : semDe(p) === k)).length;
  $('#filtros').innerHTML = [['todos', 'Todos'], ['rojo', 'Rojos'], ['amarillo', 'Amarillos'], ['verde', 'Verdes'], ['pendientes', 'Sin revisar']]
    .map(([k, l]) => `<button type="button" data-f="${k}" class="${filtro === k ? 'on' : ''}">${k !== 'todos' && k !== 'pendientes' ? `<i class="dot d-${k}"></i>` : ''}${l} <b>${n(k)}</b></button>`).join('');
  const lista = listaFiltrada();
  const icono = { rojo: '🔴', amarillo: '🟡', verde: '🟢', sin: '⚪' };
  const est = p => p.fotoEstado === 'reemplazar' ? ' · reemplazar' : p.fotoEstado ? ' · ✓' : '';
  $('#prod').innerHTML = lista.map(p => `<option value="${esc(p.id)}">${icono[semDe(p)]} ${esc(p.marca)} ${esc(p.nombre)}${p.ml ? ` ${p.ml} ml` : ''}${est(p)}</option>`).join('')
    || '<option value="">No hay perfumes con este filtro</option>';
  if (actual && lista.some(p => p.id === actual.id)) $('#prod').value = actual.id;
}
$('#filtros').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; filtro = b.dataset.f; dibujarSelector(); const l = listaFiltrada(); if (l.length && !l.some(p => p.id === actual?.id)) elegir(l[0].id); });
$('#prod').addEventListener('change', e => elegir(e.target.value));
const mover = d => { const l = listaFiltrada(), i = l.findIndex(p => p.id === actual?.id); if (l.length) elegir(l[(i + d + l.length) % l.length].id); };
$('#prev').onclick = () => mover(-1); $('#next').onclick = () => mover(1);
$('#pendiente').onclick = () => {
  const l = productos, i = l.findIndex(p => p.id === actual?.id);
  for (let k = 1; k <= l.length; k++) { const p = l[(i + k) % l.length]; if (pendiente(p)) { if (!listaFiltrada().some(x => x.id === p.id)) { filtro = 'pendientes'; dibujarSelector(); } return elegir(p.id); } }
  toast('No quedan perfumes sin revisar');
};

/* ---------- Escenas 3D (mismas luces, cámara y fondo que el visor de la tienda) ---------- */
function escena(renderer) {
  renderer.setClearColor(WELL, 1);
  const scene = new THREE.Scene(); studio(scene, renderer, { env: 1.05 });
  const pivot = new THREE.Group(); pivot.position.y = 1; scene.add(pivot);
  const camera = new THREE.PerspectiveCamera(26, 1, .1, 50); camera.position.set(0, 1.25, 6.6); camera.lookAt(0, 1, 0);
  return { renderer, scene, pivot, camera, frasco: null };
}
const fijas = escena(makeRenderer(document.createElement('canvas')));
if (/debug/.test(location.search + location.hash)) window.__cal = { get fijas() { return fijas; }, get grande() { return grande; }, THREE };
const grande = escena(makeRenderer($('#visor')));
const visor = { angulo: 0, incl: 0, drag: null };

$('#vistas').innerHTML = VISTAS.map(([, , n], i) => `<div class="vista"><canvas data-v="${i}"></canvas><span>${n}</span></div>`).join('');

function ponerFrasco(E, a) {
  if (E.frasco) E.pivot.remove(E.frasco);
  const b = nuevoFrasco(actual.id); piezasFoto(b.userData.inner, a); finalize(b); b.position.y = -1;
  E.pivot.add(b); E.frasco = b;
}
function renderFijas() {
  if (!fijas.frasco) return;
  const S = Math.round(300 * Math.min(devicePixelRatio || 1, 2));
  fijas.renderer.setSize(S, S, false); fijas.camera.aspect = 1; fijas.camera.updateProjectionMatrix();
  VISTAS.forEach(([ang, incl], i) => {
    fijas.frasco.userData.spin.rotation.y = ang * Math.PI / 180; fijas.pivot.rotation.x = incl;
    fijas.renderer.render(fijas.scene, fijas.camera);
    const c = $(`canvas[data-v="${i}"]`); if (c.width !== S || c.height !== S) { c.width = S; c.height = S; }   // (un canvas nuevo mide 300×150)
    c.getContext('2d').drawImage(fijas.renderer.domElement, 0, 0);
  });
}
function renderVisor() {
  if (!grande.frasco) return;
  const c = $('#visor'), w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
  grande.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); grande.renderer.setSize(w, h, false);
  grande.camera.aspect = w / h; grande.camera.updateProjectionMatrix();
  // en pantallas angostas la cámara se aleja para que entre el frasco entero
  const minDist = w / h < .8 ? 1.15 / (Math.tan(THREE.MathUtils.degToRad(13)) * (w / h)) : 0;
  grande.camera.position.set(0, 1.25, Math.max(6.6, minDist)); grande.camera.lookAt(0, 1, 0);
  grande.frasco.userData.spin.rotation.y = visor.angulo; grande.pivot.rotation.x = visor.incl;
  grande.renderer.render(grande.scene, grande.camera);
}
new ResizeObserver(() => renderVisor()).observe($('#visor'));
{
  const c = $('#visor');
  c.addEventListener('pointerdown', e => { visor.drag = { x: e.clientX, y: e.clientY }; c.setPointerCapture(e.pointerId); });
  c.addEventListener('pointermove', e => {
    if (!visor.drag) return;
    visor.angulo += (e.clientX - visor.drag.x) * .012;
    visor.incl = Math.max(-.6, Math.min(.9, visor.incl + (e.clientY - visor.drag.y) * .006));
    visor.drag = { x: e.clientX, y: e.clientY }; renderVisor();
  });
  const fin = () => { visor.drag = null; };
  c.addEventListener('pointerup', fin); c.addEventListener('pointercancel', fin);
  c.addEventListener('dblclick', () => { visor.angulo = 0; visor.incl = 0; renderVisor(); });
}

/* ---------- Armado en vivo (mismas funciones que la tienda) ---------- */
let pedido = 0;
function redibujar() { cancelAnimationFrame(pedido); pedido = requestAnimationFrame(armar); }
function armar() {
  if (!im || !actual) return;
  const { rows, info } = filasDe(im, aj);
  const geo = buildPhotoGeometry(rows, im.w, im.h, aj.forma, aj.profundidad, aj.esquina);
  if (!fmCache.has(actual.foto)) fmCache.set(actual.foto, photoMaterial(photoTexture(im)));
  const fm = fmCache.get(actual.foto), sm = photoMaterial(sideTexture(im, rows, aj, info));
  // liberar lo anterior (la foto del frente se reutiliza)
  if (piezas) { Object.values(piezas.geo).forEach(g => g.dispose()); piezas.sm.map?.dispose(); piezas.sm.dispose(); }
  piezas = { geo, fm, bm: fm, sm };
  ponerFrasco(fijas, piezas); ponerFrasco(grande, piezas);
  renderFijas(); renderVisor(); dibujarFoto(rows, info);
}

/* ---------- Foto con la silueta ---------- */
function dibujarFoto(rows, info) {
  const c = $('#foto'), { w, h } = im; c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.putImageData(new ImageData(new Uint8ClampedArray(im.original || im.data), w, h), 0, 0);
  const R = rows.length - 1, orig = silhouette(im, R), yDe = i => i / R * (h - 1), lw = Math.max(1.5, w / 300);
  const linea = (arr, sg, color, dash) => { x.beginPath(); let first = true; arr.forEach((r, i) => { if (r.hw < 1) return; const px = r.cx + sg * r.hw, py = yDe(i); first ? x.moveTo(px, py) : x.lineTo(px, py); first = false; }); x.setLineDash(dash || []); x.strokeStyle = color; x.lineWidth = lw; x.stroke(); x.setLineDash([]); };
  // parte que sale del volumen (rojo): entre la silueta detectada y la ajustada
  x.fillStyle = 'rgba(208,2,27,.38)';
  rows.forEach((r, i) => {
    const o = orig[i]; if (o.hw < 1) return; const y0 = yDe(i) - h / R / 2, alto = h / R + 1;
    const oL = o.cx - o.hw, oR = o.cx + o.hw, aL = r.hw >= 1 ? r.cx - r.hw : o.cx, aR = r.hw >= 1 ? r.cx + r.hw : o.cx;
    if (aL > oL + .5) x.fillRect(oL, y0, aL - oL, alto);
    if (aR < oR - .5) x.fillRect(aR, y0, oR - aR, alto);
  });
  // franja que usan los costados (azul)
  if (!aj.colorCostado && aj.texturaCostado !== 'color') {
    x.fillStyle = 'rgba(47,91,133,.28)';
    rows.forEach((r, i) => { if (r.hw < 1) return; const y0 = yDe(i) - h / R / 2, alto = h / R + 1, a = r.hw * (1 - FRANJA);
      x.fillRect(r.cx + a, y0, r.hw - a, alto); x.fillRect(r.cx - r.hw, y0, r.hw - a, alto); });
  }
  linea(orig, -1, '#7D746C', [6, 5]); linea(orig, 1, '#7D746C', [6, 5]);
  linea(rows, -1, '#1F8F4E'); linea(rows, 1, '#1F8F4E');
  // eje y líneas de corte
  x.setLineDash([4, 6]); x.strokeStyle = '#2F5B85'; x.lineWidth = lw * .7; x.beginPath(); x.moveTo(info.eje, 0); x.lineTo(info.eje, h); x.stroke(); x.setLineDash([]);
  for (const cx of [info.corteIzqX, info.corteDerX]) if (cx != null) { x.strokeStyle = '#D0021B'; x.lineWidth = lw; x.beginPath(); x.moveTo(cx, 0); x.lineTo(cx, h); x.stroke(); }
}

/* ---------- Formulario ---------- */
const form = $('#ajustes');
$('#forma').innerHTML = Object.keys(FORMAS).filter(k => k !== 'cilindro').map(k => `<label><input type="radio" name="forma" value="${k}"><span>${FORMA_TXT[k]}</span></label>`).join('');
$$('[data-rango]').forEach(el => {
  const k = el.dataset.rango, pct = 'pct' in el.dataset;
  el.insertAdjacentHTML('beforeend', `${el.dataset.auto ? `<label class="check"><input type="checkbox" name="${k}Auto">${el.dataset.auto}</label>` : ''}
    <div class="fila"><input type="range" name="${k}" min="${el.dataset.min}" max="${el.dataset.max}" step="${el.dataset.paso}"><output data-for="${k}"></output></div>`);
  el.dataset.pctFmt = pct ? '1' : '';
});
const fmt = (k, v) => $(`[data-rango="${k}"]`)?.dataset.pctFmt ? `${Math.round(v * 100)} %` : (+v).toFixed(2);
// valor por defecto de profundidad y esquina según la forma (para mostrar el slider en "automático")
const defecto = (k, forma) => k === 'esquina' ? esquinaDe(forma, null) : k === 'profundidad' ? (FORMAS[forma] || FORMAS.cuadrado).d : 0;

function llenarFormulario() {
  form.forma.value = aj.forma;
  for (const el of $$('[data-rango]')) {
    const k = el.dataset.rango, auto = form[k + 'Auto'], v = aj[k];
    if (auto) { auto.checked = v == null; form[k].disabled = v == null; }
    form[k].value = v ?? defecto(k, aj.forma);
    $(`output[data-for="${k}"]`).textContent = fmt(k, form[k].value);
  }
  form.simetria.value = aj.simetria || 'no';
  form.texturaCostado.value = aj.texturaCostado || 'foto';
  form.colorFijo.checked = !!aj.colorCostado; form.colorCostado.disabled = !aj.colorCostado; form.colorCostado.value = aj.colorCostado || '#888888';
  form.fotoEstado.value = aj.fotoEstado || ''; form.fotoNota.value = aj.fotoNota || '';
  marcarCambios();
}
function leerFormulario() {
  const n = {};
  n.forma = form.forma.value;
  for (const el of $$('[data-rango]')) {
    const k = el.dataset.rango, auto = form[k + 'Auto'];
    n[k] = auto && auto.checked ? null : r2(+form[k].value);
  }
  n.simetria = form.simetria.value; n.texturaCostado = form.texturaCostado.value;
  n.colorCostado = form.colorFijo.checked ? form.colorCostado.value : null;
  n.fotoEstado = form.fotoEstado.value || null; n.fotoNota = form.fotoNota.value.trim();
  return n;
}
const guardado = p => ({ ...ajustesDe(p), fotoEstado: p.fotoEstado || null, fotoNota: p.fotoNota || '' });
function marcarCambios() {
  const g = guardado(actual);
  for (const el of $$('.campo', form)) {
    const k = el.dataset.rango || el.querySelector('[name]')?.name; if (!k) continue;
    const a = aj[k] ?? null, b = g[k] ?? null;
    el.classList.toggle('cambiado', String(a) !== String(b) && !(k === 'texturaCostado' && (a || 'foto') === (b || 'foto')));
  }
}
form.addEventListener('input', e => {
  const t = e.target;
  if (t.name?.endsWith('Auto')) { const k = t.name.slice(0, -4); form[k].disabled = t.checked; if (t.checked) form[k].value = defecto(k, form.forma.value); }
  if (t.name === 'colorFijo') form.colorCostado.disabled = !t.checked;
  if (t.name === 'forma') for (const k of ['esquina', 'profundidad']) if (form[k + 'Auto'].checked) form[k].value = defecto(k, t.value);
  for (const el of $$('[data-rango]')) { const k = el.dataset.rango; $(`output[data-for="${k}"]`).textContent = fmt(k, form[k].value); }
  aj = leerFormulario(); marcarCambios(); redibujar();
});

/* ---------- Elegir producto ---------- */
async function elegir(id) {
  const p = productos.find(x => x.id === id); if (!p) return;
  actual = p; const mio = ++generacion;
  history.replaceState(null, '', `#id=${encodeURIComponent(id)}`);
  $('#prod').value = id;
  $('#titulo').textContent = `${p.marca} ${p.nombre}${p.ml ? ` ${p.ml} ml` : ''}`;
  const a = auditoria[id], s = semDe(p);
  $('#sem').innerHTML = `<i class="dot d-${s}"></i>${SEM_TXT[s]}`;
  $('#motivos').innerHTML = a?.motivos?.length ? a.motivos.map(m => `<li>${esc(m)}</li>`).join('') : '<li>Sin avisos de la auditoría.</li>';
  $('#sugerido').disabled = !a?.sugerido;
  aj = guardado(p); llenarFormulario();
  $('#cargando').hidden = false;
  try { im = await fotoProcesada(p.foto); }
  catch (e) { if (mio === generacion) { $('#cargando').hidden = true; toast(`No se pudo procesar la foto: ${e.message}`, true); } return; }
  if (mio !== generacion) return;   // el usuario ya eligió otro
  $('#cargando').hidden = true;
  visor.angulo = 0; visor.incl = 0;
  armar();
}

/* ---------- Botones ---------- */
$('#sugerido').onclick = () => {
  const s = auditoria[actual.id]?.sugerido; if (!s) return;
  aj = { ...AJUSTES_DEFECTO, ...s, fotoEstado: aj.fotoEstado, fotoNota: aj.fotoNota };
  llenarFormulario(); redibujar(); toast('Cargado lo que sugiere la auditoría');
};
$('#reset').onclick = () => {
  aj = { ...AJUSTES_DEFECTO, forma: aj.forma, fotoEstado: aj.fotoEstado, fotoNota: aj.fotoNota };
  llenarFormulario(); redibujar();
};

// Línea de js/catalogo.js con los ajustes (solo los que no son los de por defecto)
const CLAVES = ['forma', 'profundidad', 'esquina', 'recorteIzq', 'recorteDer', 'recorteArriba', 'recorteAbajo', 'simetria', 'texturaCostado', 'colorCostado', 'fotoEstado', 'fotoNota'];
function textoAjustes(a) {
  const q = v => `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`, out = [];
  if (a.forma && a.forma !== 'cuadrado') out.push(`forma:${q(a.forma)}`);
  if (a.profundidad != null) out.push(`profundidad:${a.profundidad}`);
  if (a.esquina != null) out.push(`esquina:${a.esquina}`);
  for (const k of ['recorteIzq', 'recorteDer', 'recorteArriba', 'recorteAbajo']) if (a[k]) out.push(`${k}:${a[k]}`);
  if (a.simetria && a.simetria !== 'no') out.push(`simetria:${q(a.simetria)}`);
  if (a.texturaCostado === 'color' || a.texturaCostado === 'lado') out.push(`texturaCostado:${q(a.texturaCostado)}`);
  if (a.colorCostado) out.push(`colorCostado:${q(a.colorCostado)}`);
  if (a.fotoEstado) out.push(`fotoEstado:${q(a.fotoEstado)}`);
  if (a.fotoNota) out.push(`fotoNota:${q(a.fotoNota)}`);
  return out.join(', ');
}
function lineaCatalogo(linea, a) {
  for (const k of CLAVES) linea = linea.replace(new RegExp(`,\\s*${k}:\\s*('(?:[^'\\\\]|\\\\.)*'|[-\\d.]+|null|true|false)`, 'g'), '');
  const extra = textoAjustes(a);
  return extra ? linea.replace(/\}(,?\s*(\/\/.*)?)$/, `, ${extra}}$1`) : linea;
}
async function catalogoConCambios() {
  let txt = await (await fetch('js/catalogo.js', { cache: 'no-store' })).text();
  for (const [id, c] of Object.entries(cambiosLocales)) {
    txt = txt.split('\n').map(l => l.includes(`{id:'${id}'`) ? lineaCatalogo(l, c.aj) : l).join('\n');
  }
  return txt;
}
$('#guardar').onclick = async () => {
  const a = leerFormulario();
  if (ONLINE) {
    const row = { forma: a.forma, profundidad: a.profundidad, esquina: a.esquina, recorte_izq: a.recorteIzq || 0, recorte_der: a.recorteDer || 0,
      recorte_arriba: a.recorteArriba || 0, recorte_abajo: a.recorteAbajo || 0, simetria: a.simetria === 'no' ? null : a.simetria,
      textura_costado: a.texturaCostado === 'foto' ? null : a.texturaCostado, color_costado: a.colorCostado, foto_estado: a.fotoEstado, foto_nota: a.fotoNota || '' };
    const { error } = await sb.from('productos').update(row).eq('id', actual.id);
    if (error) return toast(/column/i.test(error.message) ? 'A la base le faltan las columnas: corré supabase/4-ajustes-3d.sql' : `No se pudo guardar: ${error.message}`, true);
    Object.assign(actual, a); marcarCambios(); dibujarSelector(); toast('Guardado. La tienda lo muestra al recargar.');
    return;
  }
  // modo local: se anota el cambio y se ofrece la línea / el archivo entero
  Object.assign(actual, a);
  cambiosLocales[actual.id] = { aj: Object.fromEntries(CLAVES.map(k => [k, a[k]])) };
  try { localStorage.setItem('calibrador-cambios', JSON.stringify(cambiosLocales)); } catch {}
  const original = (await (await fetch('js/catalogo.js', { cache: 'no-store' })).text()).split('\n').find(l => l.includes(`{id:'${actual.id}'`)) || '';
  const linea = lineaCatalogo(original.trim(), a), n = Object.keys(cambiosLocales).length;
  const dlg = $('#dlg');
  dlg.innerHTML = `<div class="dlg-in"><h3>Guardado en esta compu</h3>
    <p>No hay Supabase conectado, así que el cambio queda anotado en este navegador. Para que la tienda lo use, reemplazá la línea del perfume en <code>js/catalogo.js</code>, o descargá el archivo con ${n === 1 ? 'el cambio' : `los ${n} cambios`} y reemplazalo.</p>
    <pre id="lineaCat">${esc(linea)}</pre>
    <div class="dlg-foot"><button class="btn" type="button" id="copiar">Copiar línea</button><button class="btn" type="button" id="bajar">Descargar catalogo.js (${n})</button><button class="btn" type="button" id="olvidar">Olvidar cambios anotados</button><button class="btn btn-primary" type="button" id="cerrar">Listo</button></div></div>`;
  dlg.showModal();
  $('#copiar').onclick = async () => { try { await navigator.clipboard.writeText(linea); toast('Línea copiada'); } catch { toast('No se pudo copiar: seleccionala a mano', true); } };
  $('#bajar').onclick = async () => { const b = new Blob([await catalogoConCambios()], { type: 'text/javascript' }); const u = URL.createObjectURL(b); const l = document.createElement('a'); l.href = u; l.download = 'catalogo.js'; l.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); };
  $('#olvidar').onclick = () => { for (const k of Object.keys(cambiosLocales)) delete cambiosLocales[k]; try { localStorage.removeItem('calibrador-cambios'); } catch {} dlg.close(); toast('Cambios anotados borrados'); };
  $('#cerrar').onclick = () => dlg.close();
  marcarCambios(); dibujarSelector();
};

/* ---------- Inicio ---------- */
(async () => {
  try { if (!await acceso()) return; }
  catch (e) { gate('No se pudo iniciar el calibrador: ' + e.message, false); return; }
  $('#gate').hidden = true; $('#app').hidden = false;
  $('#modo').textContent = ONLINE ? 'Guardando en Supabase' : 'Modo local (catalogo.js)';
  dibujarSelector();
  // #id=… (el hash sobrevive a las redirecciones del servidor; ?id= también se acepta)
  const pedido = new URLSearchParams(location.hash.slice(1)).get('id') || new URLSearchParams(location.search).get('id');
  const ini = productos.find(p => p.id === pedido) || listaFiltrada()[0];
  if (ini) elegir(ini.id); else toast('No hay perfumes con foto', true);
})();
