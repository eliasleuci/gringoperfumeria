/* =====================================================================
   GRINGO PERFUMERÍA: interfaz de la tienda
   Catálogo, filtros, búsqueda, favoritos, bolsa, modales y banner.
   Funciona sin 3D: si Three.js no carga, se ven las fotos (o frascos 2D).
   Lee los datos de window.CATALOGO / window.HERO / window.TIENDA (js/catalogo.js)
   y expone window.Gringo para el módulo 3D (js/botellas3d.js).
   ===================================================================== */
(function(){
'use strict';

const TIENDA = Object.assign({envioGratisDesde:0, envios:'', despacho:'', entrega:'', cambios:'', originales:'', whatsapp:'', codigoDescuento:null, pagos:[], email:'', instagram:'', descripcion:''}, window.TIENDA||{});
const WA = String(TIENDA.whatsapp||'').replace(/\D/g,'');   // número de WhatsApp, solo dígitos
const FOTOS_FIJAS = TIENDA.vista==='fotos';   // el dueño eligió fotos fijas en vez de 3D (panel → Tienda)
const FREE_SHIP = Number(TIENDA.envioGratisDesde)||0, IVA = 1.21;
const txt = k => String(TIENDA[k]||'').trim();   // textos de envíos y garantías ('' = no se muestra)

/* ---------- Utilidades ---------- */
const $ = (s,r=document)=>r.querySelector(s);
const $$ = (s,r=document)=>[...r.querySelectorAll(s)];
// moneda: 'ARS' (pesos, por defecto) o 'USD' (dólares, se elige por producto en el panel)
const money = (n,cur) => (cur==='USD'?'US$ ':'$ ') + Math.round(n).toLocaleString('es-AR');
// suma de importes en dos monedas: "$ 100.000 + US$ 230"
const montos = (ars,usd) => [ars||!usd?money(ars):'', usd?money(usd,'USD'):''].filter(Boolean).join(' + ');
const norm = s => String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get(k,d){ try{ const v = JSON.parse(localStorage.getItem(k)); return v ?? d; }catch(e){ return d; } },
  set(k,v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
};
const hashInt = s => { let h=2166136261; for(const c of String(s)){ h^=c.charCodeAt(0); h=Math.imul(h,16777619); } return h>>>0; };

/* ---------- Frasco genérico (cuando todavía no hay foto) ----------
   Elige forma, tapa y color según el nombre, para que cada perfume se vea distinto. */
const PALETTES = [
  {re:/black|negro|night|noir|kingdom|king|bourbon|nitro|stallion|dark/, glass:'#17161a', dark:true},
  {re:/rose|blush|candy|pink|diva|yara|confession.*her|her |women|eclaire|mayar|qimmah|candee|toy/, glass:'#eaa3b4', liquid:'#dc7d95'},
  {re:/aqua|ice|blue|dive|aquatica|atlantis|turathi|malibu|limoni/, glass:'#6fb3d6', liquid:'#3f8fbf'},
  {re:/gold|amber|honor|confidential|sublime|opulent|teriaq/, glass:'#d8a93c', liquid:'#c98a18'},
  {re:/verde|green|erba|pura/, glass:'#3a7a55', liquid:'#2f6b4a'},
  {re:/red|fire|feu|kobra|veneno|khamrah|qahwa|vulcan/, glass:'#a8321f', liquid:'#7a1f12'},
  {re:/white|silver|ghost|blanc|precieux/, glass:'#e7e5e1', liquid:'#efe6d2'},
  {re:/mandarin|tropical|orange|mega/, glass:'#f39a3a', liquid:'#ec7f14'}
];
const DEFAULT_GLASS = [
  {glass:'#7a4421',liquid:'#5b2c0e'},{glass:'#1d2c4f',dark:true},{glass:'#7a4bb0',liquid:'#56288c'},
  {glass:'#86172a',liquid:'#5e0c1a'},{glass:'#163d2e',dark:true},{glass:'#3a2214',dark:true},{glass:'#c7a0d9',liquid:'#a876c4'}
];
function autoBottle(p){
  const h=hashInt(p.id), text=norm(p.brand+' '+p.name);
  const pal=PALETTES.find(x=>x.re.test(text)) || DEFAULT_GLASS[h%DEFAULT_GLASS.length];
  const bodies=['facet8','round','tall','gem','tower','flask'], caps=['dome','spire','crown','cube','orb','disc'];
  return {body:bodies[h%6], cap:caps[(h>>>4)%6], capColor:['gold','silver','gold','rose','black'][(h>>>8)%5], glass:pal.glass, liquid:pal.liquid||pal.glass, dark:!!pal.dark};
}

/* ---------- Catálogo normalizado ---------- */
const PRODUCTS = (window.CATALOGO||[]).map(r=>({
  id:String(r.id), brand:r.marca||'', name:r.nombre||'', ml:r.ml||null,
  price:Number(r.precio)||0, old:Number(r.precioAnterior)||0, cur:r.moneda==='USD'?'USD':'ARS',
  gender:r.genero||null, family:r.familia||null,
  notes:r.notas ? [r.notas.salida||[], r.notas.corazon||[], r.notas.fondo||[]] : null,
  accords:(r.notas && r.notas.acordes) ? r.notas.acordes : (r.acordes || null),
  foto:r.foto||'', fotoAtras:r.fotoAtras||'', fotoIzq:r.fotoIzq||'', fotoDer:r.fotoDer||'', forma:r.forma||'cuadrado', profundidad:r.profundidad||null, modelo:r.modelo||'',
  // ajustes del 3D desde la foto (ver AGENTS.md); vacíos = valores por defecto
  esquina:num(r.esquina), recorteIzq:num(r.recorteIzq)||0, recorteDer:num(r.recorteDer)||0,
  recorteArriba:num(r.recorteArriba)||0, recorteAbajo:num(r.recorteAbajo)||0,
  simetria:r.simetria||'no', colorCostado:r.colorCostado||null, texturaCostado:r.texturaCostado||'foto',
  fotoEstado:r.fotoEstado||null, fotoNota:r.fotoNota||'',
  isNew:!!r.nuevo, soldOut:!!r.agotado, b:r.frasco||null
}));
function num(v){ const n=parseFloat(v); return Number.isFinite(n)?n:null; }
PRODUCTS.forEach(p=>{ if(!p.b) p.b=autoBottle(p); });
const byId = {};
PRODUCTS.forEach(p=>{ if(byId[p.id]) console.warn(`[Gringo] id repetido en catalogo.js: "${p.id}"`); byId[p.id]=p; });
if(location.protocol==='file:') console.warn('[Gringo] Abriste el archivo directo. Para ver el 3D y las fotos girando, servilo con un servidor local: npm run dev (ver README).');

const FAMILIES = {
  'Gourmand':        {short:'Dulces y envolventes: vainilla, praliné, caramelo.', long:'Dulce y envolvente, con una estela que se nota. Rinde mejor de noche y en los meses fríos.'},
  'Ámbar y especias':{short:'Cálidos y profundos: ámbar, azafrán, canela.', long:'Cálido y profundo, con ámbar y especias de Medio Oriente. Ideal para salidas y ocasiones especiales.'},
  'Amaderado y oud': {short:'Intensos y nobles: oud, cedro, sándalo.', long:'Intenso y elegante, con maderas nobles y el carácter del oud. Tiene mucha fijación: con dos disparos alcanza.'},
  'Fresco y cítrico':{short:'Luminosos y versátiles: cítricos y frutas.', long:'Luminoso y versátil, para usar todos los días. Funciona muy bien con calor y en la oficina.'},
  'Floral':          {short:'Románticos: rosa, jazmín, peonía.', long:'Romántico y luminoso, con un corazón de flores. Para el día o una cena tranquila.'},
  'Almizclado':      {short:'Limpios y suaves, efecto piel.', long:'Limpio y suave, con efecto de piel recién bañada. Un perfume cercano que no invade.'}
};

const ACCORD_COLORS = {
  'dulce':            {bg:'#D3202F', text:'#fff'},
  'avainillado':      {bg:'#EADBB6', text:'#2A1F18'},
  'caramelo':         {bg:'#C46D28', text:'#fff'},
  'miel':             {bg:'#DE9922', text:'#2A1F18'},
  'chocolate':        {bg:'#4A2A18', text:'#fff'},
  'café':             {bg:'#3D2817', text:'#fff'},
  'cafe':             {bg:'#3D2817', text:'#fff'},
  'lactónico':        {bg:'#F2EDE2', text:'#2A1F18'},
  'lactonico':        {bg:'#F2EDE2', text:'#2A1F18'},
  'cálido especiado': {bg:'#D24316', text:'#fff'},
  'calido especiado': {bg:'#D24316', text:'#fff'},
  'fresco especiado': {bg:'#48A7B8', text:'#fff'},
  'canela':           {bg:'#9E4E24', text:'#fff'},
  'ámbar':            {bg:'#9E5520', text:'#fff'},
  'ambar':            {bg:'#9E5520', text:'#fff'},
  'balsámico':        {bg:'#783526', text:'#fff'},
  'balsamico':        {bg:'#783526', text:'#fff'},
  'cítrico':          {bg:'#E8B617', text:'#2A1F18'},
  'citrico':          {bg:'#E8B617', text:'#2A1F18'},
  'afrutados':        {bg:'#D6436E', text:'#fff'},
  'frutal':           {bg:'#D6436E', text:'#fff'},
  'amaderado':        {bg:'#6B4423', text:'#fff'},
  'oud':              {bg:'#422517', text:'#fff'},
  'ahumado':          {bg:'#545454', text:'#fff'},
  'cuero':            {bg:'#5A3422', text:'#fff'},
  'tabaco':           {bg:'#6E432A', text:'#fff'},
  'terroso':          {bg:'#5E5043', text:'#fff'},
  'pachulí':          {bg:'#694630', text:'#fff'},
  'pachuli':          {bg:'#694630', text:'#fff'},
  'musgo':            {bg:'#536838', text:'#fff'},
  'aromático':        {bg:'#5A8A52', text:'#fff'},
  'aromatico':        {bg:'#5A8A52', text:'#fff'},
  'verde':            {bg:'#4B9143', text:'#fff'},
  'marino':           {bg:'#2980B9', text:'#fff'},
  'acuático':         {bg:'#3498DB', text:'#fff'},
  'acuatico':         {bg:'#3498DB', text:'#fff'},
  'ozónico':          {bg:'#7FB3D5', text:'#2A1F18'},
  'ozonico':          {bg:'#7FB3D5', text:'#2A1F18'},
  'floral':           {bg:'#E28CA7', text:'#fff'},
  'flores blancas':   {bg:'#EFE2E7', text:'#2A1F18'},
  'rosas':            {bg:'#DE6B88', text:'#fff'},
  'amarillo floral':  {bg:'#E4C848', text:'#2A1F18'},
  'atalcado':         {bg:'#8A827B', text:'#fff'},
  'almizclado':       {bg:'#A69E96', text:'#fff'},
  'animálico':        {bg:'#6B3828', text:'#fff'},
  'animalico':        {bg:'#6B3828', text:'#fff'},
  'metálico':         {bg:'#8D99AE', text:'#fff'},
  'metalico':         {bg:'#8D99AE', text:'#fff'},
  'lavanda':          {bg:'#967BB6', text:'#fff'}
};
const HAS_FAMILIES = PRODUCTS.filter(p=>p.family).length >= 6;
const HAS_NEW = PRODUCTS.some(p=>p.isNew), HAS_SALE = PRODUCTS.some(p=>p.old>p.price && p.price>0);
const SIZE_BUCKETS = [
  {k:'s', label:'Hasta 75 ml', test:ml=>ml&&ml<=75},
  {k:'m', label:'De 80 a 100 ml', test:ml=>ml>75&&ml<=100},
  {k:'l', label:'Más de 100 ml', test:ml=>ml>100}
];
const HERO_SLIDES = (window.HERO||[]).map(h=>({...h, perfumes:(h.perfumes||[]).filter(id=>byId[id]).slice(0,3)})).filter(h=>h.perfumes.length);
const ANNOUNCE = [FREE_SHIP?`Envío gratis en compras desde ${money(FREE_SHIP).replace(" ","")}`:"", txt("originales"), txt("envios")].filter(Boolean);

const ICON = {
  heart:'<svg class="ico" viewBox="0 0 24 24"><path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/></svg>',
  x:'<svg class="ico" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  chev:'<svg class="ico" viewBox="0 0 24 24"><path d="m6 15 6-6 6 6"/></svg>',
  spin:'<svg class="ico" viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4h-4"/></svg>',
  truck:'<svg class="ico" viewBox="0 0 24 24"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/></svg>',
  clock:'<svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  swap:'<svg class="ico" viewBox="0 0 24 24"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg>',
  tag:'<svg class="ico" viewBox="0 0 24 24"><path d="M3 12V4h8l9 9-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/></svg>',
  trash:'<svg class="ico" viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/></svg>',
  down:'<svg class="ico chev" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>'
};
const CAP_HEX = {gold:'#C9A45C',silver:'#C9CCD1',rose:'#C99A86',black:'#1d1d1d'};

/* Imagen estática: la foto real si existe, si no un frasco 2D. Se usa mientras carga el 3D o si no hay WebGL. */
function svgBottle(p){
  const b=p.b, cap=CAP_HEX[b.capColor]||'#C9A45C', op=b.dark?1:.6;
  const shapes={
    round:'<path d="M40 52C16 60 13 110 28 123q22 11 44 0c15-13 12-63-12-71z"/>',
    flask:'<rect x="20" y="56" width="60" height="70" rx="9"/>',
    tall:'<path d="M33 50q17-9 34 0v76q-17 4-34 0z"/>',
    gem:'<path d="M38 52h24l18 32v14l-14 28H34L20 98V84z"/>',
    tower:'<path d="M34 50h32v12l10 8v56H24V70l10-8z"/>',
    facet8:'<path d="M32 54h36l12 14v52l-10 8H30l-10-8V68z"/>'
  };
  return `<svg viewBox="0 0 100 140" aria-hidden="true"><ellipse cx="50" cy="131" rx="32" ry="4" fill="#000" opacity=".08"/><g fill="${b.glass}" fill-opacity="${op}">${shapes[b.body]||shapes.facet8}</g>${b.dark?'':`<rect x="35" y="86" width="30" height="13" rx="1.5" fill="#16110e" opacity=".85"/>`}<rect x="41" y="43" width="18" height="9" rx="1.5" fill="${cap}"/><rect x="37" y="14" width="26" height="30" rx="6" fill="${cap}"/></svg>`;
}
// Fotos subidas desde el panel (URL de Supabase): llevan data-limpiar para quitarles el fondo liso al mostrarlas
const fotoAttrs = src => /^https?:/.test(src) ? ' crossorigin="anonymous" data-limpiar' : '';
const staticImg = (p,lazy=true) => p.foto ? `<img src="${esc(p.foto)}" alt="" ${lazy?'loading="lazy"':''} decoding="async"${fotoAttrs(p.foto)}>` : svgBottle(p);

/* Las fotos que el dueño subió antes con fondo blanco se ven con un recuadro. Al cargar, se les quita
   el fondo con la misma función que usa el panel (js/silueta.js) y se reemplazan por la versión limpia.
   Cada foto se procesa una sola vez; si ya trae transparencia queda como está. */
const fotosLimpias=new Map();
let silueta=null;
function limpiarFoto(img){
  const src=img.getAttribute('src');
  if(!fotosLimpias.has(src)) fotosLimpias.set(src,(async()=>{
    silueta = silueta || import(new URL('js/silueta.js', location.href).href);
    const {quitarFondo,hasTransparency}=await silueta;
    const k=Math.min(1,900/Math.max(img.naturalWidth,img.naturalHeight)), w=Math.max(1,Math.round(img.naturalWidth*k)), h=Math.max(1,Math.round(img.naturalHeight*k));
    const c=document.createElement('canvas'); c.width=w; c.height=h; const x=c.getContext('2d',{willReadFrequently:true}); x.drawImage(img,0,0,w,h);
    const d=x.getImageData(0,0,w,h).data;
    if(hasTransparency(d)) return null;              // ya viene sin fondo
    const r=quitarFondo(d,w,h); if(!r) return null;
    const o=document.createElement('canvas'); o.width=r.w; o.height=r.h; o.getContext('2d').putImageData(new ImageData(r.data,r.w,r.h),0,0);
    const blob=await new Promise(res=>o.toBlob(res,'image/png'));
    return blob?URL.createObjectURL(blob):null;
  })().catch(()=>null));
  fotosLimpias.get(src).then(url=>{ if(url && img.getAttribute('src')===src){ img.dataset.limpio='1'; img.src=url; } });
}
document.addEventListener('load',e=>{ const t=e.target; if(t.tagName==='IMG' && t.hasAttribute('data-limpiar') && !t.dataset.limpio) limpiarFoto(t); },true);
const priceHTML = p => p.price>0 ? `<span class="price">${money(p.price,p.cur)}</span>${p.old>p.price?`<s>${money(p.old,p.cur)}</s>`:''}` : '<span class="price price-tbd">Precio a confirmar</span>';
const metaText = p => [p.ml?`${p.ml} ml`:null, p.gender?p.gender.toLowerCase():null].filter(Boolean).join(', ');

/* ---------- Estado ---------- */
const state = {q:'',brands:new Set(),genders:new Set(),families:new Set(),sizes:new Set(),min:null,max:null,onlyFav:false,onlyNew:false,onlySale:false,sort:'featured'};
const favs = new Set(store.get('gringo-favs',[]).filter(id=>byId[id]));
// lo que se quedó sin stock o se dejó de vender sale solo de la bolsa
let bag = store.get('gringo-bag',[]).filter(i=>byId[i.id] && !byId[i.id].soldOut && i.qty>0);
// un código guardado de antes solo vale si sigue siendo el código vigente
let promo = store.get('gringo-promo',null);
if(promo && !(TIENDA.codigoDescuento && String(TIENDA.codigoDescuento.codigo).toUpperCase()===promo.code)) promo=null;
let suppressClickUntil = 0;
let heroIndex = 0;

/* ---------- Filtros ---------- */
function matches(p){
  if(state.q){
    const hay = norm([p.brand,p.name,p.family,p.gender,p.ml?p.ml+'ml':'',...(p.notes||[]).flat(),...(p.accords||[])].join(' '));
    if(!norm(state.q).split(/\s+/).filter(Boolean).every(w=>hay.includes(w))) return false;
  }
  if(state.brands.size && !state.brands.has(p.brand)) return false;
  if(state.genders.size && !state.genders.has(p.gender)) return false;
  if(state.families.size && !state.families.has(p.family)) return false;
  if(state.sizes.size && !SIZE_BUCKETS.some(s=>state.sizes.has(s.k)&&s.test(p.ml))) return false;
  if((state.min!=null||state.max!=null) && p.cur==='USD') return false;
  if(state.min!=null && p.price<state.min) return false;
  if(state.max!=null && p.price>state.max) return false;
  if(state.onlyFav && !favs.has(p.id)) return false;
  if(state.onlyNew && !p.isNew) return false;
  if(state.onlySale && !(p.old>p.price)) return false;
  return true;
}
// los que no tienen stock van siempre al final
function sorted(list){ const r=sortedBy(list); return [...r.filter(p=>!p.soldOut), ...r.filter(p=>p.soldOut)]; }
function sortedBy(list){
  const l=[...list];
  const priced = (a,b,dir)=> (a.price>0)!==(b.price>0) ? (a.price>0?-1:1) : dir*(a.price-b.price);
  switch(state.sort){
    case 'price-asc': return l.sort((a,b)=>priced(a,b,1));
    case 'price-desc': return l.sort((a,b)=>priced(a,b,-1));
    case 'az': return l.sort((a,b)=>(a.brand+' '+a.name).localeCompare(b.brand+' '+b.name,'es'));
    case 'new': return l.sort((a,b)=>(b.isNew?1:0)-(a.isNew?1:0));
    default: return l;
  }
}
function countBy(fn){ const m={}; PRODUCTS.forEach(p=>{const k=fn(p); if(k!=null) m[k]=(m[k]||0)+1;}); return m; }

function renderFilters(){
  const brands=countBy(p=>p.brand), genders=countBy(p=>p.gender), fams=countBy(p=>p.family);
  const prices=PRODUCTS.map(p=>p.price).filter(v=>v>0);
  const group=(title,key,items)=>items.length?`<div class="fgroup"><button class="fgroup-head" type="button" aria-expanded="true">${title}${ICON.chev}</button><div class="fgroup-body">${items.map(it=>`<label class="check"><input type="checkbox" data-key="${key}" value="${esc(it.value)}"><span class="box"></span><span class="lbl">${esc(it.label)}</span><span class="cnt">${it.count}</span></label>`).join('')}</div></div>`:'';
  $('#filtersBody').innerHTML =
    `<div class="clear-top" id="clearTop" hidden><span id="clearTopTxt"></span><button type="button" id="clearAll2">Borrar filtros</button></div>` +
    group('Marcas','brands',Object.keys(brands).sort((a,b)=>a.localeCompare(b,'es')).map(b=>({value:b,label:b,count:brands[b]}))) +
    group('Género','genders',['Femenino','Masculino','Unisex'].filter(g=>genders[g]).map(g=>({value:g,label:g,count:genders[g]}))) +
    (HAS_FAMILIES ? group('Familia olfativa','families',Object.keys(FAMILIES).filter(f=>fams[f]).map(f=>({value:f,label:f,count:fams[f]}))) : '') +
    group('Tamaño','sizes',SIZE_BUCKETS.map(s=>({value:s.k,label:s.label,count:PRODUCTS.filter(p=>s.test(p.ml)).length})).filter(s=>s.count)) +
    `<div class="fgroup"><button class="fgroup-head" type="button" aria-expanded="true">Precio${ICON.chev}</button><div class="fgroup-body">
      <div class="price-inputs"><label>Desde<input type="text" inputmode="numeric" id="pMin" placeholder="${prices.length?money(Math.min(...prices)):'$ 0'}"></label><label>Hasta<input type="text" inputmode="numeric" id="pMax" placeholder="${prices.length?money(Math.max(...prices)):'$ 0'}"></label></div>
      <button class="btn-dark btn-block" type="button" id="priceApply">Aplicar</button>
    </div></div>
    <button class="clear-link" type="button" id="clearAll">Borrar todos los filtros</button>`;
}
function syncFilterUI(){
  $$('#filtersBody input[type=checkbox]').forEach(i=>{ i.checked = state[i.dataset.key].has(i.value); });
  const fmt=v=>v==null?'':money(v);
  $('#pMin').value=fmt(state.min); $('#pMax').value=fmt(state.max);
  const nf=state.brands.size+state.genders.size+state.families.size+state.sizes.size+(state.min!=null||state.max!=null?1:0)+(state.q?1:0)+(state.onlyFav?1:0)+(state.onlyNew?1:0)+(state.onlySale?1:0);
  $('#clearTop').hidden=!nf; $('#clearTopTxt').textContent=nf===1?'1 filtro activo':`${nf} filtros activos`;
  $('#sort').value=state.sort;
  if(document.activeElement!==$('#q')) $('#q').value=state.q;
  $('#favBtn').setAttribute('aria-pressed',String(state.onlyFav));
  const navKey = state.onlySale?'sale':state.onlyNew?'new':(state.genders.size===1&&!state.brands.size&&!state.families.size&&!state.q)?[...state.genders][0]:(!anyFilter()?'all':null);
  $$('.main-nav [data-nav]').forEach(b=>b.classList.toggle('is-active', b.dataset.nav===navKey));
}
function anyFilter(){ return !!(state.q||state.brands.size||state.genders.size||state.families.size||state.sizes.size||state.min!=null||state.max!=null||state.onlyFav||state.onlyNew||state.onlySale); }
function resetFilters(){ state.q='';['brands','genders','families','sizes'].forEach(k=>state[k].clear()); state.min=state.max=null; state.onlyFav=state.onlyNew=state.onlySale=false; }

function renderChips(){
  const chips=[];
  const add=(label,fn)=>chips.push({label,fn});
  if(state.q) add(`“${state.q}”`,()=>{state.q='';});
  state.brands.forEach(v=>add(v,()=>state.brands.delete(v)));
  state.genders.forEach(v=>add(v,()=>state.genders.delete(v)));
  state.families.forEach(v=>add(v,()=>state.families.delete(v)));
  state.sizes.forEach(v=>add(SIZE_BUCKETS.find(s=>s.k===v).label,()=>state.sizes.delete(v)));
  if(state.min!=null) add('Desde '+money(state.min),()=>{state.min=null;});
  if(state.max!=null) add('Hasta '+money(state.max),()=>{state.max=null;});
  if(state.onlyFav) add('Mis favoritos',()=>{state.onlyFav=false;});
  if(state.onlyNew) add('Novedades',()=>{state.onlyNew=false;});
  if(state.onlySale) add('Ofertas',()=>{state.onlySale=false;});
  const box=$('#chips');
  box.innerHTML=chips.map((c,i)=>`<button class="chip" type="button" data-chip="${i}" aria-label="Quitar filtro ${esc(c.label)}">${esc(c.label)}${ICON.x}</button>`).join('')
    + (chips.length>1?'<button class="chip chip-clear" type="button" data-chip-clear>Borrar todo</button>':'');
  box.onclick=e=>{
    if(e.target.closest('[data-chip-clear]')){ resetFilters(); update(); mostrarResultados(); return; }
    const b=e.target.closest('[data-chip]'); if(!b) return; chips[+b.dataset.chip].fn(); update(); mostrarResultados();
  };
}

/* ---------- Grilla ---------- */
function cardHTML(p){
  const off = p.old>p.price && p.price>0 ? Math.round((1-p.price/p.old)*100) : 0;
  const fav = favs.has(p.id);
  return `<article class="card" data-id="${p.id}">
    <div class="well" data-id="${p.id}" role="button" tabindex="0" aria-label="Ver ${esc(p.name)} de ${esc(p.brand)}${FOTOS_FIJAS?'':' en 360°'}">
      <canvas class="bottle-canvas" aria-hidden="true"></canvas>
      <div class="fallback${p.foto?' is-photo':''}">${staticImg(p)}</div>
      ${p.soldOut?'<span class="flag flag-out">Sin stock</span>':`${p.isNew?'<span class="flag flag-new">Nuevo</span>':''}${off?`<span class="flag flag-sale">${off}% off</span>`:''}`}
      ${p.ml?`<span class="tag-ml">${p.ml}ml</span>`:''}
      ${FOTOS_FIJAS?'':`<span class="hint360">${ICON.spin}360°</span>`}
    </div>
    <button class="fav" type="button" data-fav="${p.id}" aria-pressed="${fav}" aria-label="${fav?'Quitar':'Guardar'} ${esc(p.name)} ${fav?'de':'en'} favoritos">${ICON.heart}</button>
    <div class="card-body">
      <p class="brand">${esc(p.brand)}</p>
      <h3 class="name"><a href="#" data-open="${p.id}">${esc(p.name)}</a></h3>
      <p class="meta">${esc(metaText(p))}</p>
      <div class="price-row">${priceHTML(p)}</div>
      ${txt('entrega')?`<p class="ship">${esc(txt('entrega'))}</p>`:''}
      ${p.soldOut?'<button class="add" type="button" disabled>Sin stock</button>':`<button class="add" type="button" data-add="${p.id}">Agregar a la bolsa</button>`}
    </div>
  </article>`;
}
function renderGrid(){
  const list = sorted(PRODUCTS.filter(matches));
  $('#resultCount').textContent = list.length===1 ? '1 perfume' : `${list.length} perfumes`;
  $('#grid').innerHTML = list.map(cardHTML).join('');
  $('#empty').hidden = list.length>0;
  $('#filtersApply').textContent = list.length===1 ? 'Ver 1 perfume' : `Ver ${list.length} perfumes`;
  if(window.Gringo3D) window.Gringo3D.refresh();
}
function update(){ renderChips(); renderGrid(); syncFilterUI(); }
/* Después de filtrar: si el principio del catálogo quedó fuera de la vista (con pocos resultados la
   página se acorta y el navegador queda mirando el pie), se sube a los resultados. */
function mostrarResultados(){
  const h=$('#siteHeader').offsetHeight, r=$('#catalogo').getBoundingClientRect();
  if(r.top < h-1 || r.top > h+120) $('#catalogo').scrollIntoView({behavior:'auto',block:'start'});
}

function scrollToCatalog(){ $('#catalogo').scrollIntoView({behavior:reduceMotion?'auto':'smooth',block:'start'}); }
function preset(f={}){
  resetFilters();
  if(f.max!=null) state.max=f.max;
  (f.marcas||[]).forEach(b=>state.brands.add(b));
  (f.generos||[]).forEach(g=>state.genders.add(g));
  if(f.buscar) state.q=f.buscar;
  if(f.nuevos) state.onlyNew=true;
  if(f.ofertas) state.onlySale=true;
  update(); scrollToCatalog();
}

/* ---------- Favoritos ---------- */
function toggleFav(id, btn){
  const p=byId[id]; const on=!favs.has(id);
  on?favs.add(id):favs.delete(id); store.set('gringo-favs',[...favs]);
  $$(`[data-fav="${id}"]`).forEach(b=>{ b.setAttribute('aria-pressed',String(on)); b.setAttribute('aria-label',`${on?'Quitar':'Guardar'} ${p.name} ${on?'de':'en'} favoritos`); });
  const big=$('#pmFav'); if(big && big.dataset.id===id) big.setAttribute('aria-pressed',String(on));
  if(btn && !reduceMotion){ btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop'); }
  renderFavCount();
  toast(on?`Guardaste ${p.name} en favoritos`:`Quitaste ${p.name} de favoritos`, on?'Ver favoritos':null, on?()=>{resetFilters();state.onlyFav=true;update();scrollToCatalog();}:null);
  if(state.onlyFav && !on) renderGrid();
}
function renderFavCount(){ const c=$('#favCount'); c.textContent=favs.size; c.hidden=!favs.size; }

/* ---------- Bolsa ---------- */
// totales en pesos (sub, disc, total; los usa el envío gratis) y aparte en dólares (usd)
function bagTotals(){
  const by={ARS:0,USD:0}; bag.forEach(i=>{ const p=byId[i.id]; by[p.cur]+=p.price*i.qty; });
  const pct=promo?promo.pct:0, d=c=>Math.round(by[c]*pct);
  return {sub:by.ARS, disc:d('ARS'), total:by.ARS-d('ARS'), usd:{sub:by.USD, disc:d('USD'), total:by.USD-d('USD')}, count:bag.reduce((a,i)=>a+i.qty,0)};
}
function addToBag(id,qty=1,btn){
  if(!byId[id] || byId[id].soldOut) return;
  const it=bag.find(i=>i.id===id); it?it.qty+=qty:bag.push({id,qty});
  saveBag(); renderBag(true);
  if(btn){ const t=btn.textContent; btn.classList.add('done'); btn.textContent='Agregado'; setTimeout(()=>{btn.classList.remove('done');btn.textContent=t;},1400); }
  toast(`${byId[id].name} se agregó a tu bolsa`,'Ver bolsa',openBag);
}
function saveBag(){ store.set('gringo-bag',bag); store.set('gringo-promo',promo); }
function thumbHTML(p){
  if(p.foto) return `<img src="${esc(p.foto)}" alt=""${fotoAttrs(p.foto)}>`;
  const url = window.Gringo3D && window.Gringo3D.thumb(p.id);
  return url ? `<img src="${url}" alt="">` : svgBottle(p);
}
function renderBag(bump){
  const {sub,disc,total,usd,count}=bagTotals();
  const bc=$('#bagCount'); bc.textContent=count; bc.hidden=!count;
  if(bump && !reduceMotion){ bc.classList.remove('bump'); void bc.offsetWidth; bc.classList.add('bump'); }
  const box=$('#bagContent');
  if(!bag.length){
    box.innerHTML=`<div class="bag-empty"><h3>Tu bolsa está vacía</h3><p>Sumá un perfume y lo vas a ver acá.</p><button class="btn-dark" type="button" id="bagShop">Ver perfumes</button></div>`;
    $('#bagShop').onclick=()=>{closeBag();scrollToCatalog();};
    return;
  }
  const hasTbd = bag.some(i=>byId[i.id].price<=0);
  const missing = FREE_SHIP ? Math.max(0,FREE_SHIP-total) : 1;
  const code = TIENDA.codigoDescuento;
  box.innerHTML=`
    ${FREE_SHIP?`<div class="ship-bar">${missing?`Te faltan <strong>${money(missing)}</strong> para el envío gratis.`:'<strong>Tenés envío gratis.</strong>'}<div class="track"><div class="fill" style="width:${Math.min(100,total/FREE_SHIP*100)}%"></div></div></div>`:''}
    <ul class="bag-list">${bag.map(i=>{const p=byId[i.id];return `<li class="bag-item" data-id="${p.id}">
      <div class="thumb">${thumbHTML(p)}</div>
      <div><p class="brand">${esc(p.brand)}</p><p class="bi-name">${esc(p.name)}</p><p class="bi-meta">${p.ml?`Tamaño: ${p.ml} ml`:'&nbsp;'}</p>
        <div class="bi-row"><div class="stepper"><button type="button" data-dec aria-label="Restar uno">−</button><span aria-live="polite">${i.qty}</span><button type="button" data-inc aria-label="Sumar uno">+</button></div><span class="bi-price">${p.price>0?money(p.price*i.qty,p.cur):'A confirmar'}</span></div></div>
      <button class="bi-remove" type="button" data-remove aria-label="Quitar ${esc(p.name)} de la bolsa">${ICON.trash}</button></li>`;}).join('')}</ul>
    <div class="summary">
      ${code&&code.codigo?`<details ${promo?'open':''}><summary>${ICON.tag}Aplicar código de descuento${ICON.down}</summary>
        <form class="promo" id="promoForm"><label class="sr-only" for="promoInput">Código</label><input id="promoInput" placeholder="Código" value="${promo?esc(promo.code):''}" autocomplete="off"><button class="btn-dark" type="submit">Aplicar</button></form>
        <p class="promo-msg ${promo?'ok':''}" id="promoMsg">${promo?`Código ${esc(promo.code)} aplicado: ${Math.round(promo.pct*100)}% de descuento.`:'Si tenés un código de descuento, ingresalo acá.'}</p>
      </details>`:''}
      <dl class="lines">
        <div><dt>Subtotal</dt><dd>${montos(sub,usd.sub)}</dd></div>
        ${disc||usd.disc?`<div class="disc"><dt>Descuento (${esc(promo.code)})</dt><dd>−${montos(disc,usd.disc)}</dd></div>`:''}
        <div><dt>Envío</dt><dd>${missing?'Se coordina por WhatsApp':'Gratis'}</dd></div>
        <div class="total"><dt>Total del pedido</dt><dd>${montos(total,usd.total)}</dd></div>
      </dl>
      <button class="btn-checkout" type="button" id="checkout">Completar pedido</button>
      <p class="tax-note">${hasTbd?'Hay perfumes con precio a confirmar.':usd.total?'Los precios en US$ se abonan en dólares o al cambio del día: se coordina por WhatsApp.':`Precio sin impuestos nacionales: ${money(total/IVA)}`}</p>
    </div>`;
  const pf=$('#promoForm');
  if(pf) pf.onsubmit=e=>{
    e.preventDefault();
    const v=$('#promoInput').value.trim().toUpperCase(), msg=$('#promoMsg');
    if(!v){ promo=null; saveBag(); renderBag(); return; }
    if(v===String(code.codigo).toUpperCase()){ promo={code:v,pct:(code.porcentaje||0)/100}; saveBag(); renderBag(); }
    else { msg.className='promo-msg err'; msg.textContent=`No encontramos el código ${v}. Revisá que esté bien escrito.`; }
  };
  $('#checkout').onclick=()=>{ closeBag(); openOrder(); };
}

/* ---------- Pedido por WhatsApp (sin pago online) ----------
   El cliente completa sus datos, se arma el mensaje con la bolsa y se abre
   WhatsApp con el número de TIENDA.whatsapp. El pago y el envío se coordinan ahí. */
const orderForm = $('#orderForm');
function itemLine(i){ const p=byId[i.id]; return `${i.qty} x ${p.brand} ${p.name}${p.ml?` ${p.ml} ml`:''}`; }
function openOrder(){
  const {sub,disc,total,usd}=bagTotals();
  const hasTbd = bag.some(i=>byId[i.id].price<=0);
  $('#orderSum').innerHTML=`<ul>${bag.map(i=>{const p=byId[i.id];return `<li><span>${esc(itemLine(i))}</span><span>${p.price>0?money(p.price*i.qty,p.cur):'A confirmar'}</span></li>`;}).join('')}</ul>
    ${disc||usd.disc?`<p><span>Descuento (${esc(promo.code)})</span><span>−${montos(disc,usd.disc)}</span></p>`:''}
    <p class="os-total"><span>Total${hasTbd?' (sin los precios a confirmar)':''}</span><span>${montos(total,usd.total)}</span></p>`;
  // recordamos los datos de la última compra para no volver a escribirlos
  const saved=store.get('gringo-cliente',{});
  [...orderForm.elements].forEach(el=>{ if(!el.name || el.name==='comentarios') return; if(el.type==='radio'){ if(saved[el.name]!=null) el.checked = el.value===saved[el.name]; } else if(saved[el.name]!=null) el.value=saved[el.name]; });
  // si la opción guardada ya no existe (p. ej. el dueño sacó un medio de pago), queda marcada la primera
  ['entrega','pago'].forEach(n=>{ const rs=$$(`#orderForm input[name="${n}"]`); if(rs.length && !rs.some(r=>r.checked)) rs[0].checked=true; });
  syncEntrega(); $('#orderError').hidden=true;
  openModal('oModal');
}
function syncEntrega(){
  const envio = orderForm.elements.entrega.value!=='retiro';
  $('#ofDomicilio').hidden=!envio;
  $$('#ofDomicilio input').forEach(i=>{ i.disabled=!envio; });
}
orderForm.addEventListener('change',e=>{ if(e.target.name==='entrega') syncEntrega(); });
orderForm.addEventListener('input',e=>e.target.removeAttribute('aria-invalid'));
// Código corto para identificar el pedido en WhatsApp y en el panel (sin letras confusas: 0/O, 1/I)
function orderCode(){
  const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r=new Uint32Array(6); crypto.getRandomValues(r);
  return 'GP-'+[...r].map(n=>A[n%A.length]).join('');
}
function orderMessage(d,code){
  const {sub,disc,total,usd}=bagTotals();
  const hasTbd = bag.some(i=>byId[i.id].price<=0);
  const L=[`¡Hola! Quiero hacer este pedido (${code}):`,''];
  bag.forEach(i=>{ const p=byId[i.id]; L.push(`• ${itemLine(i)}: ${p.price>0?money(p.price*i.qty,p.cur):'precio a confirmar'}`); });
  L.push('');
  if(disc||usd.disc){ L.push(`Subtotal: ${montos(sub,usd.sub)}`); L.push(`Descuento (${promo.code}): −${montos(disc,usd.disc)}`); }
  L.push(`*Total: ${montos(total,usd.total)}*${hasTbd?' (faltan los precios a confirmar)':''}`);
  L.push('', '*Mis datos*', `Nombre: ${d.nombre} ${d.apellido}`, `Teléfono: ${d.telefono}`);
  if(d.entrega==='retiro') L.push('Entrega: retiro en el local');
  else {
    L.push('Entrega: envío a domicilio');
    L.push(`Dirección: ${d.direccion}${d.piso?`, ${d.piso}`:''}`);
    L.push(`${d.localidad}, ${d.provincia} (CP ${d.cp})`);
  }
  if(d.pago) L.push(`Pago: ${d.pago}`);
  if(d.comentarios) L.push('', `Comentarios: ${d.comentarios}`);
  return L.join('\n');
}
orderForm.onsubmit=e=>{
  e.preventDefault();
  const err=$('#orderError');
  const bad=[...orderForm.elements].filter(el=>el.willValidate && !el.checkValidity());
  bad.forEach(el=>el.setAttribute('aria-invalid','true'));
  if(bad.length){
    err.textContent = bad.some(el=>el.name==='telefono' && el.value.trim()) ? 'Revisá el teléfono: tiene que tener al menos 8 números.' : 'Completá los datos marcados para poder enviar el pedido.';
    err.hidden=false; bad[0].focus(); return;
  }
  if(!WA){ err.textContent='Por el momento no podemos recibir pedidos. Probá de nuevo más tarde.'; err.hidden=false; console.warn('[Gringo] Falta el número de WhatsApp de la tienda (panel → Tienda).'); return; }
  const d={}; new FormData(orderForm).forEach((v,k)=>{ d[k]=String(v).trim(); });
  const code=orderCode();
  const url=`https://wa.me/${WA}?text=${encodeURIComponent(orderMessage(d,code))}`;
  // se guarda en la base para que el dueño lo vea en el panel
  const {sub,disc,total}=bagTotals();
  if(window.GringoDB) window.GringoDB.guardarPedido({
    codigo:code, nombre:d.nombre, apellido:d.apellido, telefono:d.telefono, entrega:d.entrega,
    direccion:d.direccion||'', piso:d.piso||'', localidad:d.localidad||'', provincia:d.provincia||'', cp:d.cp||'',
    pago:d.pago||'', comentarios:(d.comentarios||'').slice(0,1000),
    items:bag.map(i=>{ const p=byId[i.id]; return {id:p.id, marca:p.brand, nombre:p.name, ml:p.ml, cantidad:i.qty, precio:p.price, moneda:p.cur}; }),
    subtotal:sub, descuento:disc, total
  });
  const {comentarios,...keep}=d; store.set('gringo-cliente',{...store.get('gringo-cliente',{}),...keep});
  window.open(url,'_blank','noopener');
  $('#dWa').href=url;
  orderForm.elements.comentarios.value='';
  bag=[]; promo=null; saveBag(); renderBag();
  closeModal('oModal'); openModal('dModal');
};
$('#bagContent').addEventListener('click',e=>{
  const li=e.target.closest('.bag-item'); if(!li) return;
  const it=bag.find(i=>i.id===li.dataset.id); if(!it) return;
  if(e.target.closest('[data-inc]')) it.qty++;
  else if(e.target.closest('[data-dec]')) it.qty=Math.max(0,it.qty-1);
  else if(e.target.closest('[data-remove]')) it.qty=0;
  else return;
  bag=bag.filter(i=>i.qty>0); saveBag(); renderBag();
});

let bagReturn=null;
/* ---------- Historial: "atrás" cierra la ventana abierta ----------
   Cada ventana (ficha del perfume, bolsa, filtros del celular, pedido…) suma un paso al historial
   del navegador. Así, el botón o gesto de "atrás" del celular la cierra en vez de salir de la página.
   La ficha además pone #p=<id> en la dirección, para poder compartir el link de un perfume. */
const capasAbiertas=()=>[
  ...$$('.modal').filter(m=>!m.hidden && !m.dataset.cerrando).map(m=>m.id),
  ...($('#bag').classList.contains('open')?['bag']:[]),
  ...($('#filters').classList.contains('open')?['filters']:[])
];
function historialAbrir(capa,url){
  const st={capa}, u=url||location.pathname+location.search;
  // si ya hay una ventana en el historial (p. ej. de la ficha a la bolsa) se reemplaza: un solo "atrás" vuelve a la página
  if(history.state && history.state.capa) history.replaceState(st,'',u); else history.pushState(st,'',u);
}
function historialCerrar(){
  // se espera un instante: si enseguida se abre otra ventana (de la bolsa al pedido), ocupa este mismo paso
  setTimeout(()=>{ if(!capasAbiertas().length && history.state && history.state.capa) history.back(); },0);
}
function cerrarCapa(c){ if(c==='bag') closeBag(true); else if(c==='filters') closeFilters(true); else closeModal(c,true); }
addEventListener('popstate',e=>{ const quiere=e.state && e.state.capa; capasAbiertas().forEach(c=>{ if(c!==quiere) cerrarCapa(c); }); });

function openBag(){
  // si hay una ficha u otra ventana abierta se cierra: la bolsa se ve sola
  $$('.modal').filter(m=>!m.hidden).forEach(m=>closeModal(m.id,true));
  bagReturn=document.activeElement;
  $('#bag').classList.add('open'); $('#scrim').classList.add('on'); document.body.classList.add('lock');
  historialAbrir('bag');
  setTimeout(()=>$('#bagClose').focus(),50);
}
function closeBag(sinHistorial){
  if(!$('#bag').classList.contains('open')) return;
  $('#bag').classList.remove('open'); $('#scrim').classList.remove('on'); document.body.classList.remove('lock');
  if(bagReturn && bagReturn.focus) bagReturn.focus();
  if(sinHistorial!==true) historialCerrar();
}
function openFilters(){ $('#filters').classList.add('open'); $('#scrim').classList.add('on'); document.body.classList.add('lock'); historialAbrir('filters'); }
function closeFilters(sinHistorial){
  if(!$('#filters').classList.contains('open')) return;
  $('#filters').classList.remove('open'); if(!$('#bag').classList.contains('open')){ $('#scrim').classList.remove('on'); document.body.classList.remove('lock'); }
  if(sinHistorial!==true) historialCerrar();
}

/* ---------- Modales ---------- */
const modalReturn={};
function openModal(id,url){
  const m=$('#'+id); modalReturn[id]=document.activeElement;
  m.dataset.cerrando=''; m.hidden=false; document.body.classList.add('lock');
  historialAbrir(id,url);
  requestAnimationFrame(()=>requestAnimationFrame(()=>m.classList.add('open')));
  setTimeout(()=>{ const f=m.querySelector('[data-autofocus]') || m.querySelector('.modal-close, [data-close].btn-dark, .btn-wa'); f&&f.focus(); },60);
}
function closeModal(id,sinHistorial){
  const m=$('#'+id); if(m.hidden || m.dataset.cerrando) return;
  m.dataset.cerrando='1'; m.classList.remove('open');
  if(id==='pModal' && window.Gringo3D) window.Gringo3D.closeViewer();
  setTimeout(()=>{ if(!m.dataset.cerrando) return; m.dataset.cerrando=''; m.hidden=true; if(!$$('.modal').some(x=>!x.hidden) && !$('#bag').classList.contains('open')) document.body.classList.remove('lock'); },reduceMotion?0:300);
  const r=modalReturn[id]; if(r && r.focus) r.focus();
  if(sinHistorial!==true) historialCerrar();
}
$$('.modal').forEach(m=>m.addEventListener('click',e=>{ if(e.target.closest('[data-close]')) closeModal(m.id); }));

function pmPerks(){
  const li=[
    FREE_SHIP?`${ICON.truck}Envío gratis en compras desde ${money(FREE_SHIP)}`:'',
    txt('entrega')?ICON.clock+esc(txt('entrega')):'',
    txt('cambios')?ICON.swap+esc(txt('cambios')):''
  ].filter(Boolean);
  return li.length?`<ul class="pm-perks">${li.map(x=>`<li>${x}</li>`).join('')}</ul>`:'';
}
/* Beneficios del pie (antes de los créditos) */
function renderPerks(){
  const envio=[FREE_SHIP?`Gratis desde ${money(FREE_SHIP)}.`:'', txt('despacho')?txt('despacho').replace(/\.?$/,'.'):''].filter(Boolean).join(' ');
  const showShip=!!(txt('envios')||envio), showOrig=!!txt('originales');
  $('#perkShip').hidden=!showShip; $('#perkOrig').hidden=!showOrig;
  $('#perkShipTitle').textContent=txt('envios')||'Envíos';
  $('#perkShipText').textContent=envio; $('#perkShipText').hidden=!envio;
  $('#perkOrigText').textContent=txt('originales').replace(/\.?$/,'.');
  $('.perks').hidden=!showShip&&!showOrig;
}
function noteList(arr){ return arr.map(n=>`<span class="note">${esc(n)}</span>`).join(''); }
let currentProduct=null;
function openProduct(id){
  const p=byId[id]; if(!p) return;
  currentProduct=id;
  const fav=favs.has(id);
  const metaBits=[p.ml?`${p.ml} ml`:null, p.gender?p.gender.toLowerCase():null, p.family?`familia ${p.family.toLowerCase()}`:null].filter(Boolean);
  const accordsHTML = p.accords && p.accords.length ? `
    <div class="pm-section pm-accords">
      <h3 class="pm-section-title">Acordes principales</h3>
      <div class="accords-bars">
        ${p.accords.map((acc, idx, arr) => {
          const key = acc.toLowerCase().trim();
          const col = ACCORD_COLORS[key] || { bg: '#8E735B', text: '#fff' };
          const pct = Math.max(38, Math.round(100 - (idx * (62 / Math.max(arr.length - 1, 1)))));
          return `<div class="accord-bar" style="width:${pct}%;background:${col.bg};color:${col.text}"><span>${esc(acc)}</span></div>`;
        }).join('')}
      </div>
    </div>` : '';

  const notesHTML = p.notes && p.notes.some(n=>n.length) ? `
    <div class="pm-section pm-notes">
      <h3 class="pm-section-title">Notas olfativas</h3>
      <dl class="pyramid">
        ${p.notes[0].length?`<div><dt>Salida</dt><dd>${noteList(p.notes[0])}</dd></div>`:''}
        ${p.notes[1].length?`<div><dt>Corazón</dt><dd>${noteList(p.notes[1])}</dd></div>`:''}
        ${p.notes[2].length?`<div><dt>Fondo</dt><dd>${noteList(p.notes[2])}</dd></div>`:''}
      </dl>
    </div>` : '';

  $('#pmInfo').innerHTML=`
    <p class="brand">${esc(p.brand)}</p>
    <h2 class="pm-title" id="pmTitle">${esc(p.name)}</h2>
    ${metaBits.length?`<p class="pm-meta">${esc(metaBits.join(', ').replace(/^./,c=>c.toUpperCase()))}.</p>`:''}
    <div class="pm-price">${priceHTML(p)}</div>
    ${p.price>0?(p.cur==='USD'?'<p class="tax">Precio en dólares estadounidenses.</p>':`<p class="tax">Precio sin impuestos nacionales: ${money(p.price/IVA)}</p>`):''}
    ${p.family&&FAMILIES[p.family]?`<p class="pm-desc">${FAMILIES[p.family].long}</p>`:''}
    ${accordsHTML}
    ${notesHTML}
    <div class="pm-buy">
      <div class="stepper"><button type="button" id="pmDec" aria-label="Restar uno">−</button><span id="pmQty" aria-live="polite">1</span><button type="button" id="pmInc" aria-label="Sumar uno">+</button></div>
      <button class="add" type="button" id="pmAdd"${p.soldOut?' disabled':''}>${p.soldOut?'Sin stock':'Agregar a la bolsa'}</button>
      <button class="fav-lg" type="button" id="pmFav" data-id="${p.id}" aria-pressed="${fav}" aria-label="Guardar en favoritos">${ICON.heart}</button>
    </div>
    ${pmPerks()}`;
  const fb=$('#pmFallback'); fb.innerHTML=staticImg(p,false); fb.classList.toggle('is-photo',!!p.foto);
  $('#pmViewer').classList.remove('ready');
  $('#pmHint').classList.remove('gone');
  let qty=1; const q=$('#pmQty');
  $('#pmInc').onclick=()=>{qty=Math.min(10,qty+1);q.textContent=qty;};
  $('#pmDec').onclick=()=>{qty=Math.max(1,qty-1);q.textContent=qty;};
  $('#pmAdd').onclick=e=>{ addToBag(id,qty,e.currentTarget); };
  $('#pmFav').onclick=e=>toggleFav(id,e.currentTarget);
  openModal('pModal', `#p=${encodeURIComponent(id)}`);
  if(window.Gringo3D) window.Gringo3D.openViewer(id);
}

/* ---------- Tu aroma (aparece cuando el catálogo tiene familias cargadas) ---------- */
const aroma={fams:new Set(),gender:null};
function aromaCount(){ return PRODUCTS.filter(p=>(!aroma.fams.size||aroma.fams.has(p.family))&&(!aroma.gender||p.gender===aroma.gender)).length; }
function renderAroma(){
  const fams=countBy(p=>p.family);
  $('#famGrid').innerHTML=Object.entries(FAMILIES).filter(([k])=>fams[k]).map(([k,v])=>`<button type="button" class="fam" data-fam="${esc(k)}" aria-pressed="${aroma.fams.has(k)}"><strong>${esc(k)}<span>${fams[k]||0}</span></strong><small>${v.short}</small></button>`).join('');
  $('#genderSeg').innerHTML=[[null,'Para todos'],['Femenino','Mujer'],['Masculino','Hombre'],['Unisex','Unisex']].map(([v,l])=>`<button type="button" data-g="${v||''}" aria-pressed="${aroma.gender===v}">${l}</button>`).join('');
  const n=aromaCount(); $('#aromaApply').textContent = n===1?'Ver 1 perfume':`Ver ${n} perfumes`;
}
$('#famGrid').addEventListener('click',e=>{ const b=e.target.closest('[data-fam]'); if(!b) return; const k=b.dataset.fam; aroma.fams.has(k)?aroma.fams.delete(k):aroma.fams.add(k); renderAroma(); });
$('#genderSeg').addEventListener('click',e=>{ const b=e.target.closest('[data-g]'); if(!b) return; aroma.gender=b.dataset.g||null; renderAroma(); });
$('#aromaReset').onclick=()=>{ aroma.fams.clear(); aroma.gender=null; renderAroma(); };
$('#aromaApply').onclick=()=>{
  resetFilters(); aroma.fams.forEach(f=>state.families.add(f)); if(aroma.gender) state.genders.add(aroma.gender);
  closeModal('aModal'); update(); setTimeout(scrollToCatalog, reduceMotion?0:320);
};
$('#aromaBtn').onclick=()=>{ aroma.fams=new Set(state.families); aroma.gender=state.genders.size===1?[...state.genders][0]:null; renderAroma(); openModal('aModal'); };

/* ---------- Banner ---------- */
function renderHero(){
  $('#heroCopy').innerHTML=HERO_SLIDES.map((s,i)=>`<div class="slide${i===heroIndex?' is-active':''}" id="slide-${i}" role="tabpanel" aria-roledescription="diapositiva" aria-label="${i+1} de ${HERO_SLIDES.length}" ${i===heroIndex?'':'aria-hidden="true"'}><h2 class="h-title">${esc(s.titulo)}</h2>${s.texto?`<p class="h-sub">${esc(s.texto)}</p>`:''}<button class="btn-ivory" type="button" data-slide-cta="${i}" ${i===heroIndex?'':'tabindex="-1"'}>${esc(s.boton||'Ver perfumes')}</button></div>`).join('');
  $('#heroDots').innerHTML=HERO_SLIDES.map((s,i)=>`<button type="button" role="tab" aria-selected="${i===heroIndex}" aria-controls="slide-${i}" aria-label="Destacado ${i+1}" data-dot="${i}"></button>`).join('');
  const multi=HERO_SLIDES.length>1;
  $('#heroPrev').hidden=$('#heroNext').hidden=$('#heroDots').hidden=!multi;
  renderHeroFallback();
}
// sin 3D (fotos fijas, o navegador sin WebGL): las fotos del banner abren el perfume al tocarlas
function renderHeroFallback(){ const s=HERO_SLIDES[heroIndex]; $('#heroFallback').innerHTML=s?s.perfumes.map(id=>`<button type="button" data-open-hero="${esc(id)}" aria-label="Ver ${esc(byId[id].name)}">${staticImg(byId[id],false)}</button>`).join(''):''; }
$('#heroFallback').addEventListener('click',e=>{ const b=e.target.closest('[data-open-hero]'); if(b) openProduct(b.dataset.openHero); });
function goHero(i){
  if(!HERO_SLIDES.length) return;
  heroIndex=(i+HERO_SLIDES.length)%HERO_SLIDES.length;
  $$('.slide').forEach((s,k)=>{ const on=k===heroIndex; s.classList.toggle('is-active',on); on?s.removeAttribute('aria-hidden'):s.setAttribute('aria-hidden','true'); const b=s.querySelector('button'); b&&(on?b.removeAttribute('tabindex'):b.setAttribute('tabindex','-1')); });
  $$('#heroDots button').forEach((d,k)=>d.setAttribute('aria-selected',String(k===heroIndex)));
  renderHeroFallback();
  if(window.Gringo3D) window.Gringo3D.setHeroSlide(HERO_SLIDES[heroIndex].perfumes);
}
let heroTimer=null, heroPaused=false;
function heroAuto(){ clearInterval(heroTimer); if(reduceMotion||HERO_SLIDES.length<2) return; heroTimer=setInterval(()=>{ const cargando3D=document.body.classList.contains('has-3d') && !document.body.classList.contains('hero-listo'); if(!heroPaused && !document.hidden && !cargando3D) goHero(heroIndex+1); },7000); }
$('#heroPrev').onclick=()=>{goHero(heroIndex-1);heroAuto();};
$('#heroNext').onclick=()=>{goHero(heroIndex+1);heroAuto();};
$('#heroDots').onclick=e=>{const d=e.target.closest('[data-dot]'); if(d){goHero(+d.dataset.dot);heroAuto();}};
$('#heroCopy').onclick=e=>{const b=e.target.closest('[data-slide-cta]'); if(b) preset(HERO_SLIDES[+b.dataset.slideCta].filtro);};
$('#hero').addEventListener('pointerenter',()=>heroPaused=true);
$('#hero').addEventListener('pointerleave',()=>heroPaused=false);
$('#hero').addEventListener('focusin',()=>heroPaused=true);
$('#hero').addEventListener('focusout',()=>heroPaused=false);
// deslizar con el dedo en el celular
(()=>{ let x0=null; const h=$('#heroCopy');
  h.addEventListener('touchstart',e=>{x0=e.touches[0].clientX;},{passive:true});
  h.addEventListener('touchend',e=>{ if(x0==null) return; const dx=e.changedTouches[0].clientX-x0; x0=null; if(Math.abs(dx)>50){ goHero(heroIndex+(dx<0?1:-1)); heroAuto(); } },{passive:true});
})();

/* ---------- Marcas ---------- */
function renderBrands(){
  const names=[...new Set(PRODUCTS.map(p=>p.brand))];
  const one=names.map(n=>`<div class="brand-item"><button type="button" data-brand="${esc(n)}">${esc(n)}</button></div>`).join('');
  const dup=names.map(n=>`<div class="brand-item" aria-hidden="true"><button type="button" tabindex="-1" data-brand="${esc(n)}">${esc(n)}</button></div>`).join('');
  $('#brandTrack').innerHTML = one + (reduceMotion?'':dup);
  $('#brandTrack').onclick=e=>{const b=e.target.closest('[data-brand]'); if(b) preset({marcas:[b.dataset.brand]});};
}

/* ---------- Toast ---------- */
let toastTimer;
function toast(msg,actionLabel,action){
  const t=$('#toast'), a=$('#toastAction');
  $('#toastMsg').textContent=msg;
  if(actionLabel){ a.hidden=false; a.textContent=actionLabel; a.onclick=()=>{t.classList.remove('show'); action();}; t.classList.add('has-action'); }
  else { a.hidden=true; t.classList.remove('has-action'); }
  t.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.remove('show'),3600);
}

/* ---------- Eventos ---------- */
$('#grid').addEventListener('click',e=>{
  const add=e.target.closest('[data-add]'); if(add){ addToBag(add.dataset.add,1,add); return; }
  const fav=e.target.closest('[data-fav]'); if(fav){ toggleFav(fav.dataset.fav,fav); return; }
  const open=e.target.closest('[data-open]'); if(open){ e.preventDefault(); openProduct(open.dataset.open); return; }
  const well=e.target.closest('.well'); if(well){ if(performance.now()<suppressClickUntil) return; openProduct(well.dataset.id); }
});
$('#grid').addEventListener('keydown',e=>{ const w=e.target.closest('.well'); if(w && (e.key==='Enter'||e.key===' ')){ e.preventDefault(); openProduct(w.dataset.id); } });

$('#filtersBody').addEventListener('change',e=>{
  const i=e.target; if(i.type!=='checkbox') return;
  i.checked?state[i.dataset.key].add(i.value):state[i.dataset.key].delete(i.value);
  state.onlyNew=state.onlySale=false; update();
  if(!$('#filters').classList.contains('open')) mostrarResultados();   // en el celular se sube al cerrar el panel
});
$('#filtersBody').addEventListener('click',e=>{
  const h=e.target.closest('.fgroup-head'); if(h){ h.setAttribute('aria-expanded',String(h.getAttribute('aria-expanded')!=='true')); return; }
  if(e.target.closest('#priceApply')){
    const parse=v=>{const n=parseInt(String(v).replace(/\D/g,''),10); return isNaN(n)?null:n;};
    let mn=parse($('#pMin').value), mx=parse($('#pMax').value);
    if(mn!=null&&mx!=null&&mn>mx){ [mn,mx]=[mx,mn]; }
    state.min=mn; state.max=mx; update(); if(!$('#filters').classList.contains('open')) mostrarResultados(); return;
  }
  if(e.target.closest('#clearAll,#clearAll2')){ resetFilters(); update(); mostrarResultados(); }
});
$('#filtersBody').addEventListener('keydown',e=>{ if(e.key==='Enter' && e.target.matches('#pMin,#pMax')){ e.preventDefault(); $('#priceApply').click(); } });
$('#sort').onchange=e=>{ state.sort=e.target.value; renderGrid(); };
$('#emptyClear').onclick=()=>{ resetFilters(); update(); mostrarResultados(); };
$('#filterToggle').onclick=openFilters;
// celular: al cerrar el panel de filtros se muestran los resultados desde arriba
$$('[data-close-filters]').forEach(b=>b.onclick=()=>{ closeFilters(); mostrarResultados(); });

let qTimer;
$('#q').addEventListener('input',e=>{ clearTimeout(qTimer); qTimer=setTimeout(()=>{ state.q=e.target.value.trim(); renderChips(); renderGrid(); syncFilterUI(); },160); });
$('#searchForm').onsubmit=e=>{ e.preventDefault(); state.q=$('#q').value.trim(); update(); scrollToCatalog(); };

document.addEventListener('click',e=>{
  const n=e.target.closest('[data-nav]'); if(!n) return;
  const v=n.dataset.nav;
  if(v==='brands'){ $('#brands').scrollIntoView({behavior:reduceMotion?'auto':'smooth',block:'center'}); return; }
  if(v==='all') preset({});
  else if(v==='new') preset({nuevos:true});
  else if(v==='sale') preset({ofertas:true});
  else preset({generos:[v]});
});
$('#favBtn').onclick=()=>{
  if(!favs.size && !state.onlyFav){ toast('Todavía no guardaste favoritos. Tocá el corazón de un perfume para guardarlo.'); return; }
  const on=!state.onlyFav; resetFilters(); state.onlyFav=on; update(); if(on) scrollToCatalog();
};
$('#bagBtn').onclick=openBag;
$('#bagClose').onclick=closeBag;
$('#scrim').onclick=()=>{ if($('#bag').classList.contains('open')) closeBag(); closeFilters(); };
$('#waBtn').onclick=()=>{
  if(!WA){ console.warn('[Gringo] Falta el número de WhatsApp de la tienda (panel → Tienda).'); return; }
  const p=currentProduct && !$('#pModal').hidden ? byId[currentProduct] : null;
  const txt = p ? `Hola! Quiero consultar por ${p.brand} ${p.name}${p.ml?` ${p.ml} ml`:''}.` : 'Hola! Quiero hacer una consulta.';
  window.open(`https://wa.me/${WA}?text=${encodeURIComponent(txt)}`,'_blank','noopener');
};
/* ---------- Pie de página y medios de pago (datos de la tienda) ---------- */
function renderStoreInfo(){
  $('#footAbout').textContent=txt('descripcion');
  const ig=txt('instagram').replace(/^@/,'').replace(/^https?:\/\/(www\.)?instagram\.com\//i,'').replace(/\/.*$/,'');
  $('#footContact').innerHTML=[
    WA?'<li><button type="button" data-wa>WhatsApp</button></li>':'',
    ig?`<li><a href="https://www.instagram.com/${encodeURIComponent(ig)}/" target="_blank" rel="noopener">Instagram: @${esc(ig)}</a></li>`:'',
    txt('email')?`<li><a href="mailto:${esc(txt('email'))}">${esc(txt('email'))}</a></li>`:''
  ].join('');
  $('#footContact').closest('div').hidden=!$('#footContact').children.length;
  $$('[data-wa]').forEach(b=>b.onclick=()=>$('#waBtn').click());
  $('#waBtn').hidden=!WA;
  const pagos=(Array.isArray(TIENDA.pagos)?TIENDA.pagos:[]).map(p=>String(p).trim()).filter(Boolean);
  $('#footPays').innerHTML=pagos.map(p=>`<span>${esc(p)}</span>`).join('');
  $('#ofPago').innerHTML='<legend>¿Cómo querés pagar?</legend>'+pagos.map((p,i)=>`<label class="of-radio"><input type="radio" name="pago" value="${esc(p)}"${i?'':' checked'}><span>${esc(p)}</span></label>`).join('');
  $('#ofPago').hidden=!pagos.length;
}

document.addEventListener('keydown',e=>{
  if(e.key!=='Escape') return;
  const open=$$('.modal').filter(m=>!m.hidden); if(open.length){ closeModal(open[open.length-1].id); return; }
  if($('#bag').classList.contains('open')) closeBag();
  if($('#filters').classList.contains('open')) closeFilters();
});
document.addEventListener('keydown',e=>{
  if(e.key!=='Tab') return;
  const box=$$('.modal').filter(m=>!m.hidden).pop() || ($('#bag').classList.contains('open')?$('#bag'):null);
  if(!box) return;
  const f=$$('button:not([disabled]):not([tabindex="-1"]),input:not([disabled]),select,textarea,a[href],[tabindex="0"]',box).filter(el=>el.offsetParent!==null);
  if(!f.length) return;
  const first=f[0], last=f[f.length-1];
  if(e.shiftKey && document.activeElement===first){ e.preventDefault(); last.focus(); }
  else if(!e.shiftKey && document.activeElement===last){ e.preventDefault(); first.focus(); }
});

addEventListener('scroll',()=>$('#siteHeader').classList.toggle('scrolled',scrollY>8),{passive:true});
function measureHeader(){ document.documentElement.style.setProperty('--header-h',$('#siteHeader').offsetHeight+'px'); }
addEventListener('resize',measureHeader);

let ai=0;
$('#announceText').textContent=ANNOUNCE[0]||'';
$('.announce').hidden=!ANNOUNCE.length;
if(!reduceMotion && ANNOUNCE.length>1) setInterval(()=>{ const p=$('#announceText'); p.classList.add('swap'); setTimeout(()=>{ ai=(ai+1)%ANNOUNCE.length; p.textContent=ANNOUNCE[ai]; p.classList.remove('swap'); },400); },4200);

/* ---------- API para el módulo 3D ---------- */
window.Gringo = {
  products:PRODUCTS, byId,
  suppressClick(){ suppressClickUntil=performance.now()+300; },
  openProduct,
  viewerReady(id){ if(id===currentProduct) $('#pmViewer').classList.add('ready'); },
  viewerInteracted(){ $('#pmHint').classList.add('gone'); },
  heroReady(){ document.body.classList.add('hero-listo'); },
  on3DReady(){
    document.body.classList.add('has-3d');
    window.Gringo3D.refresh();
    if(HERO_SLIDES.length) window.Gringo3D.setHeroSlide(HERO_SLIDES[heroIndex].perfumes, true);
    renderBag();
  }
};

/* ---------- Inicio ---------- */
// el banner espera al 3D (clase espera-3d, puesta en index.html); con fotos fijas o sin banner no hay nada que esperar
if(FOTOS_FIJAS || !HERO_SLIDES.length) document.documentElement.classList.remove('espera-3d');
if(!HAS_FAMILIES) $('#aromaBtn').hidden=true;
if(!HAS_NEW) $('.main-nav [data-nav="new"]').hidden=true;
if(!HAS_SALE) $$('[data-nav="sale"]').forEach(b=>(b.closest('li')||b).hidden=true);
if(!HERO_SLIDES.length) $('#hero').hidden=true;
renderFilters(); renderBrands(); renderHero(); heroAuto(); update(); renderFavCount(); renderBag(); renderPerks(); renderStoreInfo(); measureHeader();

// Link directo a un perfume (…/#p=lattafa-khamrah, p. ej. compartido por WhatsApp): se abre la tienda con
// la ficha encima, así "atrás" muestra la tienda en vez de salir de la página.
(()=>{
  const m=location.hash.match(/^#p=([^&]+)/); if(!m) return;
  const id=decodeURIComponent(m[1]);
  history.replaceState(null,'',location.pathname+location.search);
  if(byId[id]) openProduct(id);
})();
})();
