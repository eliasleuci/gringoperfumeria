/* =====================================================================
   GRINGO PERFUMERÍA: carga de datos
   - Con Supabase configurado (js/config.js): trae productos, banner y datos
     de la tienda de la base, guarda una copia en el navegador por si la
     conexión falla, y expone GringoDB.guardarPedido().
   - Sin Supabase: usa js/catalogo.js.
   Después arranca la tienda (app.js) y el 3D (botellas3d.js), en ese orden.
   ===================================================================== */
(function(){
'use strict';
const CFG = window.GRINGO_CONFIG || {};
const URL_DB = String(CFG.supabaseUrl||'').replace(/\/+$/,''), KEY = CFG.supabaseAnon||'';
const ONLINE = !!(URL_DB && KEY);
const CACHE = 'gringo-datos-v1';
// La clave nueva de Supabase ("publishable", sb_publishable_…) va solo en apikey; la vieja ("anon", un JWT eyJ…) también como Bearer
const headers = /^eyJ/.test(KEY) ? {apikey:KEY, Authorization:'Bearer '+KEY} : {apikey:KEY};

function loadScript(src, type){
  return new Promise((res,rej)=>{ const s=document.createElement('script'); if(type) s.type=type; s.src=src; s.onload=res; s.onerror=()=>rej(new Error('No cargó '+src)); document.body.appendChild(s); });
}
/* Cómo se ven los perfumes (lo elige el dueño en el panel → Tienda):
   '3d' = frascos 3D que giran (por defecto); 'fotos' = fotos fijas, sin cargar el 3D. */
function startStore(){
  const fotos = (window.TIENDA||{}).vista === 'fotos';
  document.documentElement.classList.toggle('vista-fotos', fotos);
  const app = loadScript('js/app.js');
  return fotos ? app : app.then(()=>loadScript('js/botellas3d.js','module'));
}

/* De la base al formato que usa la tienda */
const FALLBACK_NOTAS = {
  'armaf-odyssey-mandarin-sky': {
    familia: 'Fresco y cítrico',
    notas: {
      acordes: ['cítrico', 'caramelo', 'dulce', 'ámbar', 'aromático', 'amaderado'],
      salida: ['Mandarina', 'Naranja', 'Azafrán', 'Salvia'],
      corazon: ['Caramelo', 'Haba tonka', 'Cempasúchil (Tagetes)'],
      fondo: ['Ambroxan', 'Cedro', 'Vetiver']
    }
  },
  'lattafa-khamrah': {
    familia: 'Gourmand',
    notas: {
      acordes: ['cálido especiado', 'dulce', 'avainillado', 'canela', 'ámbar', 'amaderado'],
      salida: ['Canela', 'Nuez moscada', 'Bergamota'],
      corazon: ['Dátiles', 'Praliné', 'Nardos', 'Mahonial'],
      fondo: ['Vainilla', 'Haba tonka', 'Benjuí', 'Mirra', 'Madera de ámbar', 'Akigalawood']
    }
  },
  'lattafa-khamrah-qahwa': {
    familia: 'Gourmand',
    notas: {
      acordes: ['cálido especiado', 'dulce', 'avainillado', 'canela', 'café', 'ámbar', 'atalcado'],
      salida: ['Canela', 'Cardamomo', 'Jengibre'],
      corazon: ['Praliné', 'Frutas confitadas', 'Flores blancas'],
      fondo: ['Café', 'Vainilla', 'Haba tonka', 'Benjuí', 'Almizcle']
    }
  }
};

const toProduct = r => {
  const fb = FALLBACK_NOTAS[r.id];
  return {
    id:r.id, marca:r.marca, nombre:r.nombre, ml:r.ml, precio:r.precio, precioAnterior:r.precio_anterior,
    genero:r.genero,
    familia:r.familia || (fb ? fb.familia : null),
    notas:r.notas || (fb ? fb.notas : null),
    foto:r.foto, fotoAtras:r.foto_atras, forma:r.forma,
    profundidad:r.profundidad, modelo:r.modelo, nuevo:r.nuevo, agotado:r.agotado,
    // ajustes del 3D (supabase/4-ajustes-3d.sql); si la base todavía no tiene las columnas llegan undefined
    esquina:r.esquina, recorteIzq:r.recorte_izq, recorteDer:r.recorte_der, recorteArriba:r.recorte_arriba, recorteAbajo:r.recorte_abajo,
    simetria:r.simetria, colorCostado:r.color_costado, texturaCostado:r.textura_costado, fotoEstado:r.foto_estado, fotoNota:r.foto_nota
  };
};
const toSlide = r => ({titulo:r.titulo, texto:r.texto, boton:r.boton, filtro:r.filtro||{}, perfumes:r.perfumes||[]});

async function get(path, signal){
  const r = await fetch(`${URL_DB}/rest/v1/${path}`, {headers, signal});
  if(!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
}
async function fetchAll(){
  const ctl = new AbortController(), t = setTimeout(()=>ctl.abort(), 9000);
  try{
    const [prods, slides, tienda] = await Promise.all([
      get('productos?select=*&order=orden.asc,marca.asc,nombre.asc', ctl.signal),
      get('banner?select=*&activo=eq.true&order=orden.asc', ctl.signal),
      get('tienda?select=datos&id=eq.1', ctl.signal)
    ]);
    return {CATALOGO:prods.map(toProduct), HERO:slides.map(toSlide), TIENDA:(tienda[0]&&tienda[0].datos)||{}};
  } finally { clearTimeout(t); }
}
function apply(d){ window.CATALOGO=d.CATALOGO; window.HERO=d.HERO; window.TIENDA=d.TIENDA; }

function showError(){
  const box=document.createElement('div');
  box.className='load-error';
  box.innerHTML='<p>No pudimos cargar el catálogo. Revisá tu conexión.</p><button type="button">Reintentar</button>';
  box.querySelector('button').onclick=()=>location.reload();
  document.getElementById('catalogo').prepend(box);
}

/* Pedidos: se guardan en la base para que el dueño los vea en el panel.
   No se espera la respuesta: WhatsApp se abre igual aunque falle. */
window.GringoDB = {
  online: ONLINE,
  guardarPedido(p){
    if(!ONLINE) return;
    try{
      fetch(`${URL_DB}/rest/v1/pedidos`, {
        method:'POST', keepalive:true,
        headers:{...headers, 'Content-Type':'application/json', Prefer:'return=minimal'},
        body:JSON.stringify(p)
      }).catch(e=>console.warn('[Gringo] No se pudo guardar el pedido', e));
    }catch(e){ console.warn('[Gringo] No se pudo guardar el pedido', e); }
  }
};

(async function init(){
  if(!ONLINE){
    await loadScript('js/catalogo.js');
    return startStore();
  }
  try{
    const d = await fetchAll();
    apply(d);
    try{ localStorage.setItem(CACHE, JSON.stringify(d)); }catch(e){}
  }catch(e){
    console.warn('[Gringo] No se pudo leer Supabase, uso la última copia guardada.', e);
    let cached=null; try{ cached=JSON.parse(localStorage.getItem(CACHE)); }catch(_){}
    if(cached && cached.CATALOGO) apply(cached);
    else { apply({CATALOGO:[],HERO:[],TIENDA:{}}); showError(); }
  }
  return startStore();
})().catch(e=>console.error('[Gringo]', e));
})();
