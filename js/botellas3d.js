/* =====================================================================
   GRINGO PERFUMERÍA: frascos 3D (Three.js)

   Cada perfume se dibuja en 3D de una de estas tres formas, en este orden:
   1. modelo  → si el producto tiene un .glb, se carga ese modelo real.
   2. foto    → si tiene foto, se arma un volumen 3D a partir de la foto:
                se quita el fondo, se lee la silueta fila por fila y se
                construye un sólido con esa silueta, con la foto "envuelta"
                adelante (y la foto de atrás, si existe, en la parte trasera).
                Así la foto real gira 360° con luz y reflejos.
   3. genérico → frasco procedural (vidrio, tapa dorada, etiqueta) mientras
                no haya foto.

   Rendimiento: un solo WebGL dibuja todas las tarjetas visibles de la grilla
   y copia cada cuadro a su <canvas> 2D. Las fotos se procesan recién cuando
   la tarjeta aparece en pantalla.
   ===================================================================== */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { removeBackground, hasTransparency, mainRuns, solidify, silhouette, ajustarFilas, FORMAS, geometriaFoto, pixelesCostado, armarDatosFoto } from './silueta.js';

const G = window.Gringo;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Los frascos giran siempre (pedido del cliente). Con "reducir movimiento"
// giran más lento y no aceleran al pasar el mouse.
const BASE_SPEED = reduce ? 0.3 : 0.55;           // giro automático (rad/s)
const HOVER_SPEED = reduce ? BASE_SPEED : 2.1;    // giro al pasar el mouse
const WELL = 0xF1EEEA, STAGE = 0x1C1511;
const PI = Math.PI;

export { FORMAS };

/* =================================================================
   A) FOTO REAL → VOLUMEN 3D
   A nivel de módulo para que lo reutilice el calibrador (calibrar.html).
   Pasos: procesar la foto (una vez por foto) → silueta → ajustes del producto →
   geometría (frente, atrás, costados y tapas) + texturas. Las cuentas viven en
   js/silueta.js y corren en un Web Worker (js/foto3d.worker.js); acá solo se
   envuelven los números en objetos de Three.js.
   ================================================================= */
export const MAX_TEX = (typeof navigator!=='undefined' && navigator.deviceMemory && navigator.deviceMemory<=4) ? 900 : 1200;   // px del lado mayor de la foto procesada
const DEBUG3D = typeof location!=='undefined' && new URLSearchParams(location.search).has('debug3d');

/* Ajustes por producto (ver AGENTS.md). Con los valores por defecto el frasco se arma como siempre. */
export const AJUSTES_DEFECTO = {forma:'cuadrado', profundidad:null, esquina:null, recorteIzq:0, recorteDer:0, recorteArriba:0, recorteAbajo:0, simetria:'no', colorCostado:null, texturaCostado:'foto'};
export function ajustesDe(p){
  const o={...AJUSTES_DEFECTO};
  for(const k of Object.keys(o)) if(p && p[k]!=null && p[k]!=='') o[k]=p[k];
  return o;
}

function loadImg(src){
  return new Promise((res,rej)=>{ const img=new Image(); img.crossOrigin='anonymous'; /* fotos de Supabase Storage: sin esto, getImageData falla */ img.decoding='async'; img.onload=()=>res(img); img.onerror=()=>rej(new Error('no se encontró la imagen '+src)); img.src=src; });
}

// Carga, quita fondo si hace falta y recorta al frasco (versión del hilo principal; la del worker es igual)
export async function prepareImage(src){
  const img=await loadImg(src);
  const t0=performance.now();   // tiempo de procesamiento (sin contar la descarga)
  const s=Math.min(1, MAX_TEX/Math.max(img.naturalWidth,img.naturalHeight));
  const w=Math.max(1,Math.round(img.naturalWidth*s)), h=Math.max(1,Math.round(img.naturalHeight*s));
  const c=document.createElement('canvas'); c.width=w; c.height=h;
  const x=c.getContext('2d',{willReadFrequently:true}); x.drawImage(img,0,0,w,h);
  const d=x.getImageData(0,0,w,h).data;   // falla si la página se abrió como file:// (usar servidor local)
  if(!hasTransparency(d)) removeBackground(d,w,h);
  let x0=w,y0=h,x1=-1,y1=-1;
  for(let y=0;y<h;y++) for(let xx=0;xx<w;xx++) if(d[(y*w+xx)*4+3]>128){ if(xx<x0)x0=xx; if(xx>x1)x1=xx; if(y<y0)y0=y; if(y>y1)y1=y; }
  if(x1<0) throw new Error('la foto quedó vacía al quitar el fondo: '+src);
  const bw=x1-x0+1, bh=y1-y0+1, data=new Uint8ClampedArray(bw*bh*4);
  for(let y=0;y<bh;y++) data.set(d.subarray(((y0+y)*w+x0)*4, ((y0+y)*w+x1+1)*4), y*bw*4);
  const im={data, w:bw, h:bh, original:new Uint8ClampedArray(data)};
  im.runs=mainRuns(im);
  solidify(im);
  im.ms=performance.now()-t0;
  if(DEBUG3D) (window.__tiempos3d ||= []).push({src, ms:Math.round(im.ms*10)/10, w:bw, h:bh, worker:false});
  return im;
}

/* Web Worker: en celulares procesar una foto tarda 100–400 ms y en el hilo principal trababa
   la página. Si el navegador no lo soporta (sin workers de módulo u OffscreenCanvas) o el
   worker falla, se hace todo acá mismo con las mismas funciones. */
let worker=null, workerRoto=false, workerSeq=0;
const pendientes=new Map();
function getWorker(){
  if(workerRoto) return null;
  if(worker) return worker;
  if(typeof Worker==='undefined' || typeof OffscreenCanvas==='undefined' || typeof createImageBitmap==='undefined'){ workerRoto=true; return null; }
  try{
    worker=new Worker(new URL('./foto3d.worker.js', import.meta.url), {type:'module'});
    worker.onmessage=e=>{ const p=pendientes.get(e.data.id); if(!p) return; pendientes.delete(e.data.id); e.data.ok?p.res(e.data):p.rej(new Error(e.data.error)); };
    worker.onerror=e=>{ console.warn('[Gringo 3D] el worker de fotos falló; sigo en el hilo principal.', e.message||''); workerRoto=true; worker=null; pendientes.forEach(p=>p.rej(new Error('worker'))); pendientes.clear(); };
  }catch(e){ workerRoto=true; return null; }
  return worker;
}
// aj = ajustes del producto: con aj el worker devuelve también filas, geometría y costados
function enWorker(src,aj){
  const w=getWorker(); if(!w) return null;
  const id=++workerSeq;
  return new Promise((res,rej)=>{ pendientes.set(id,{res,rej}); w.postMessage({id, src:new URL(src, location.href).href, max:MAX_TEX, aj}); })
    .then(r=>{
      if(DEBUG3D) (window.__tiempos3d ||= []).push({src, ms:Math.round(r.ms*10)/10, w:r.w, h:r.h, worker:true});
      const im={data:new Uint8ClampedArray(r.data), w:r.w, h:r.h, original:new Uint8ClampedArray(r.original), runs:r.runs, ms:r.ms, worker:true};
      return {im, datos:r.datos};
    });
}
const noEsElWorker=e=>/no se encontró|quedó vacía/.test(e.message);

// Cada foto se procesa una sola vez (la usa el calibrador, que cambia los ajustes en vivo)
const imageCache=new Map();
export function fotoProcesada(src){
  if(!imageCache.has(src)){
    const p=enWorker(src);
    imageCache.set(src, p ? p.then(r=>r.im).catch(e=>{ if(noEsElWorker(e)) throw e; return prepareImage(src); }) : prepareImage(src));
  }
  return imageCache.get(src);
}

// Filas de la silueta con los ajustes del producto
export function filasDe(im,aj){
  const R=Math.min(220, Math.max(80, Math.round(im.h/5)));
  return ajustarFilas(silhouette(im,R), im, aj);
}

/* ---------- De números a objetos de Three ---------- */
function bufferGeometry(g){
  const b=new THREE.BufferGeometry();
  b.setAttribute('position',new THREE.BufferAttribute(g.pos,3));
  b.setAttribute('normal',new THREE.BufferAttribute(g.nor,3));
  b.setAttribute('uv',new THREE.BufferAttribute(g.uv,2));
  b.setIndex(new THREE.BufferAttribute(g.idx,1));
  if(g.grupos) g.grupos.forEach((gr,i)=>b.addGroup(gr.start,gr.count,i));   // costados: 0 = derecho, 1 = izquierdo
  return b;
}
const geometriasThree=g=>({front:bufferGeometry(g.front), back:bufferGeometry(g.back), sides:bufferGeometry(g.sides), caps:bufferGeometry(g.caps)});
// Textura desde píxeles RGBA (la fila 0 es la de arriba de la foto)
export function texturaDatos(data,w,h,{mip=true}={}){
  const t=new THREE.DataTexture(data,w,h,THREE.RGBAFormat,THREE.UnsignedByteType);
  t.colorSpace=THREE.SRGBColorSpace; t.flipY=true;
  t.generateMipmaps=mip; t.minFilter=mip?THREE.LinearMipmapLinearFilter:THREE.LinearFilter; t.magFilter=THREE.LinearFilter;
  t.anisotropy=mip?8:1; t.needsUpdate=true;
  return t;
}
export function buildPhotoGeometry(rows,w,h,forma,depthOverride,esquina){
  return geometriasThree(geometriaFoto(rows,w,h,forma,depthOverride,esquina));
}
export function sideTexture(im,rows,aj={},info=null){
  const c=pixelesCostado(im,rows,aj,info);
  return texturaDatos(c.data,c.w,c.h,{mip:!c.liso});
}
export const photoTexture=im=>texturaDatos(im.data,im.w,im.h);
// La foto ya trae su propia luz: se muestra casi tal cual (emisiva) y se suma
// un poco de sombreado y brillo de barniz para que se sienta un objeto real al girar.
export function photoMaterial(tex){
  return new THREE.MeshPhysicalMaterial({
    map:tex, color:0x5a5a5a, emissiveMap:tex, emissive:0xffffff, emissiveIntensity:.74,
    roughness:.32, metalness:0, clearcoat:.55, clearcoatRoughness:.12, envMapIntensity:.5
    // sin alphaTest: la textura viene opaca (solidify) y la forma la da la geometría
  });
}

/* Arma todas las piezas de un frasco desde su foto, con los ajustes indicados.
   Devuelve también la imagen procesada y las filas (las usa el calibrador para dibujar). */
export async function armarFoto(p,aj=ajustesDe(p)){
  let im=null, datos=null;
  // con fotos reales de los costados, el armado se hace acá (necesita las tres fotos juntas)
  const conLados=!!(p.fotoIzq||p.fotoDer);
  const w=conLados?null:enWorker(p.foto, aj);
  if(w){ try{ ({im,datos}=await w); }catch(e){ if(noEsElWorker(e)) throw e; } }
  if(!im) im=conLados?await fotoProcesada(p.foto):await prepareImage(p.foto);
  const ladoDe=src=>src?fotoProcesada(src).catch(e=>{ console.warn(`[Gringo 3D] ${p.name||p.nombre}: no pude usar la foto del costado (${src}).`, e.message); return null; }):null;
  const lados=conLados?{izq:await ladoDe(p.fotoIzq), der:await ladoDe(p.fotoDer)}:null;
  const back=p.fotoAtras ? await fotoProcesada(p.fotoAtras).catch(e=>{ console.warn(`[Gringo 3D] ${p.name||p.nombre}: no pude usar la foto de atrás (${p.fotoAtras}).`, e.message); return null; }) : null;
  const t0=performance.now();   // lo que corre en el hilo principal
  if(!datos) datos=armarDatosFoto(im,aj,lados&&(lados.izq||lados.der)?lados:null);
  const geo=geometriasThree(datos.geo);
  const fm=photoMaterial(photoTexture(im));
  const bm=back?photoMaterial(photoTexture(back)):fm;
  const c=datos.costado, matDe=x=>photoMaterial(texturaDatos(x.data,x.w,x.h,{mip:!x.liso}));
  // costados: textura armada desde el frente, o las fotos reales [derecho, izquierdo] (un material por grupo)
  const sm=datos.costadoDer?[matDe(datos.costadoDer),matDe(datos.costadoIzq)]:matDe(c);
  if(DEBUG3D) (window.__hilo3d ||= []).push({src:p.foto, ms:Math.round((performance.now()-t0)*10)/10, worker:!!im.worker});
  return {kind:'photo', geo, fm, bm, sm, im, rows:datos.rows, info:datos.info, aj};
}

const photoCache = new Map();
function photoAsset(p){
  const aj=ajustesDe(p), key=p.id+'|'+JSON.stringify(aj)+'|'+(p.fotoIzq||'')+'|'+(p.fotoDer||'');
  if(!photoCache.has(key)) photoCache.set(key, armarFoto(p,aj).catch(e=>{ console.warn(`[Gringo 3D] ${p.name}: no pude armar el 3D desde la foto (${p.foto}). ${e.message}`); return null; }));
  return photoCache.get(key);
}

/* =================================================================
   Armado común: centrar, escalar a 2 unidades de alto y sombra
   ================================================================= */
const shadowTex=(()=>{ const c=document.createElement('canvas'); c.width=c.height=128; const x=c.getContext('2d'); const g=x.createRadialGradient(64,64,0,64,64,64); g.addColorStop(0,'rgba(0,0,0,.5)'); g.addColorStop(.5,'rgba(0,0,0,.2)'); g.addColorStop(1,'rgba(0,0,0,0)'); x.fillStyle=g; x.fillRect(0,0,128,128); return new THREE.CanvasTexture(c); })();
const shadowMat=new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false,toneMapped:false});
const shadowGeo=new THREE.PlaneGeometry(1,1).rotateX(-PI/2);

function contentBox(inner){
  inner.position.set(0,0,0); inner.updateMatrixWorld(true);
  const inv=new THREE.Matrix4().copy(inner.matrixWorld).invert(), m=new THREE.Matrix4(), box=new THREE.Box3(), tmp=new THREE.Box3();
  inner.traverse(o=>{ if(o.isMesh){ if(!o.geometry.boundingBox) o.geometry.computeBoundingBox(); m.multiplyMatrices(inv,o.matrixWorld); tmp.copy(o.geometry.boundingBox).applyMatrix4(m); box.union(tmp); } });
  return box;
}
export function finalize(outer){
  const {inner}=outer.userData, box=contentBox(inner), size=box.getSize(new THREE.Vector3()), c=box.getCenter(new THREE.Vector3());
  inner.position.set(-c.x,-box.min.y,-c.z);
  const k=2/(size.y||1); outer.userData.baseScale=k; outer.scale.setScalar(k*(outer.userData.slotScale||1));
  const sh=new THREE.Mesh(shadowGeo,shadowMat), wmax=Math.max(size.x,size.z)*1.55; sh.scale.set(wmax,1,wmax); sh.position.y=.004/k; outer.add(sh);
  outer.userData.ready=true;
  outer.userData.listeners.splice(0).forEach(f=>f());
}

export function makeRenderer(canvas){
  const r=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  r.toneMapping=THREE.NeutralToneMapping; r.toneMappingExposure=1.05; r.outputColorSpace=THREE.SRGBColorSpace;
  return r;
}
export function studio(scene,renderer,o={}){
  const pm=new THREE.PMREMGenerator(renderer); scene.environment=pm.fromScene(new RoomEnvironment(),.04).texture; pm.dispose();
  scene.environmentIntensity=o.env??1;
  const key=new THREE.DirectionalLight(o.keyColor??0xfff1dc,o.key??2.2); key.position.set(3,5,4); scene.add(key);
  const rim=new THREE.DirectionalLight(o.rimColor??0xffffff,o.rim??1.4); rim.position.set(-3,3.5,-5); scene.add(rim);
  const fill=new THREE.DirectionalLight(0xdfe8ff,o.fill??.5); fill.position.set(-5,1.5,3); scene.add(fill);
}

// Grupo vacío para un frasco: outer (posición/escala) > spin (giro) > inner (piezas)
export function nuevoFrasco(id){
  const outer=new THREE.Group(), spin=new THREE.Group(), inner=new THREE.Group();
  outer.add(spin); spin.add(inner);
  outer.userData={spin,inner,id,ready:false,baseScale:1,listeners:[]};
  return outer;
}
// Agrega al frasco las piezas armadas por armarFoto()
export function piezasFoto(inner,a){
  inner.add(new THREE.Mesh(a.geo.front,a.fm), new THREE.Mesh(a.geo.back,a.bm), new THREE.Mesh(a.geo.sides,a.sm), new THREE.Mesh(a.geo.caps,a.fm));
}

function webglOK(){
  try{
    const c=document.createElement('canvas'); const gl=c.getContext('webgl2');
    if(!gl) return false; const ext=gl.getExtension('WEBGL_lose_context'); ext&&ext.loseContext(); return true;
  }catch(e){ return false; }
}
if (G && webglOK()) init().catch(err=>console.warn('[Gringo 3D] desactivado:', err));

async function init(){
  try{
    await Promise.race([
      Promise.all([document.fonts.load('600 64px "Bodoni Moda"'), document.fonts.load('500 30px "Instrument Sans"')]),
      new Promise(r=>setTimeout(r,1800))
    ]);
  }catch(e){}

  /* =================================================================
     B) MODELO 3D REAL (.glb), opcional
     ================================================================= */
  const modelCache=new Map(); let gltfLoader=null;
  function modelAsset(p){
    if(!modelCache.has(p.id)) modelCache.set(p.id,(async()=>{
      if(!gltfLoader){ const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js'); gltfLoader=new GLTFLoader(); }
      const gltf=await gltfLoader.loadAsync(p.modelo);
      return {kind:'model', scene:gltf.scene};
    })().catch(e=>{ console.warn(`[Gringo 3D] ${p.name}: no pude cargar el modelo (${p.modelo}).`, e.message); return null; }));
    return modelCache.get(p.id);
  }

  /* =================================================================
     C) FRASCO GENÉRICO (mientras no haya foto)
     ================================================================= */
  const BODIES = {
    facet8:{pts:[[0,0],[.6,0],[.6,.03],[.57,.98],[.22,1.2],[0,1.2]],seg:8,flat:true,phi:PI/8,H:1.2,neck:.2,fill:.74,plaque:{y:.46,z:.6*Math.cos(PI/8),w:.38,h:.22}},
    round:{pts:[[0,0],[.42,0],[.56,.05],[.65,.22],[.66,.42],[.6,.66],[.46,.88],[.28,1.02],[.2,1.08],[0,1.08]],seg:72,H:1.08,neck:.2,fill:.72,plaque:{y:.4,rTop:.648,rBot:.662,h:.2,arc:.74}},
    tall:{pts:[[0,0],[.36,0],[.4,.04],[.4,1.22],[.34,1.36],[.19,1.44],[0,1.44]],seg:72,H:1.44,neck:.19,fill:.8,plaque:{y:.62,rTop:.405,rBot:.405,h:.26,arc:1.15}},
    gem:{pts:[[0,0],[.32,0],[.62,.3],[.62,.62],[.36,.98],[.2,1.04],[0,1.04]],seg:10,flat:true,phi:PI/10,H:1.04,neck:.2,fill:.66,plaque:{y:.46,z:.62*Math.cos(PI/10),w:.34,h:.2}},
    tower:{pts:[[0,0],[.64,0],[.64,.72],[.5,.84],[.5,1.0],[.3,1.12],[.19,1.16],[0,1.16]],seg:6,flat:true,phi:PI/6,H:1.16,neck:.19,fill:.6,plaque:{y:.36,z:.64*Math.cos(PI/6),w:.5,h:.26}},
    flask:{box:[1.16,1.18,.5],H:1.18,neck:.17,plaque:{y:.56,z:.25,w:.56,h:.26}}
  };
  const CAPS = {
    dome:{pts:[[0,0],[.3,0],[.32,.04],[.32,.14],[.29,.22],[.22,.31],[.12,.37],[0,.39]],seg:56,finial:{r:.05,y:.43}},
    spire:{pts:[[0,0],[.22,0],[.23,.05],[.17,.09],[.27,.2],[.31,.3],[.27,.42],[.17,.54],[.08,.64],[.035,.74],[.015,.84],[0,.88]],seg:56},
    crown:{pts:[[0,0],[.25,0],[.3,.1],[.37,.22],[.3,.36],[.15,.44],[0,.46]],seg:8,flat:true,phi:PI/8,finial:{r:.075,y:.53,ico:true}},
    cube:{box:[.5,.46,.5]},
    orb:{ico:.3},
    disc:{disc:true}
  };
  const geoCache=new Map();
  const cached=(k,fn)=>{ if(!geoCache.has(k)) geoCache.set(k,fn()); return geoCache.get(k); };
  const lathe=(pts,seg,phi=0)=>new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0],p[1])),seg,phi);
  function liquidPts(pts,F){
    const base=.05,k=.84,out=[[0,base]];
    for(let i=1;i<pts.length;i++){
      const [x0,y0]=pts[i-1],[x1,y1]=pts[i];
      if(y1<=F){ if(x1>0) out.push([x1*k,Math.max(base,y1)]); }
      else { if(y0<F){ const t=(F-y0)/(y1-y0); out.push([(x0+(x1-x0)*t)*k,F]); } break; }
    }
    out.push([0,F]); return out;
  }
  const bodyGeo=type=>{ const d=BODIES[type]; return cached('body-'+type,()=>{ if(d.box){ const g=new RoundedBoxGeometry(d.box[0],d.box[1],d.box[2],5,.12); g.translate(0,d.box[1]/2,0); return g; } return lathe(d.pts,d.seg,d.phi||0); }); };
  const liquidGeo=type=>{ const d=BODIES[type]; return cached('liq-'+type,()=>{ if(d.box){ const h=d.box[1]*.7; const g=new RoundedBoxGeometry(d.box[0]*.86,h,d.box[2]*.7,4,.08); g.translate(0,.06+h/2,0); return g; } return lathe(liquidPts(d.pts,d.H*d.fill),d.seg,d.phi||0); }); };
  const CAP_COLORS={gold:0xC9A45C,silver:0xD6D9DE,rose:0xD6A38E};
  const matCache=new Map();
  function capMat(c,flat=false){
    const key=c+(flat?'-f':''); if(matCache.has(key)) return matCache.get(key);
    const m = c==='black'
      ? new THREE.MeshPhysicalMaterial({color:0x121212,metalness:.25,roughness:.22,clearcoat:1,clearcoatRoughness:.06,flatShading:flat})
      : new THREE.MeshPhysicalMaterial({color:CAP_COLORS[c]||CAP_COLORS.gold,metalness:1,roughness:.22,clearcoat:.35,flatShading:flat});
    matCache.set(key,m); return m;
  }
  function glassMat(s,flat){
    if(s.dark) return new THREE.MeshPhysicalMaterial({color:s.glass,metalness:.05,roughness:.1,clearcoat:1,clearcoatRoughness:.03,flatShading:flat});
    const tint=new THREE.Color(s.glass);
    return new THREE.MeshPhysicalMaterial({color:tint.clone().lerp(new THREE.Color(0xffffff),.45),transmission:1,thickness:.8,roughness:.03,ior:1.5,metalness:0,clearcoat:1,clearcoatRoughness:.02,attenuationColor:tint,attenuationDistance:1.8,specularIntensity:1,envMapIntensity:1.25,flatShading:flat});
  }
  function liquidMat(s,flat){ const c=new THREE.Color(s.liquid); return new THREE.MeshPhysicalMaterial({color:c,roughness:.18,metalness:0,clearcoat:.5,emissive:c.clone().multiplyScalar(.22),flatShading:flat}); }
  function plaqueTexture(p,aspect,dark){
    const W=512,H=Math.max(128,Math.round(W/aspect));
    const c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d');
    if(dark){ const g=x.createLinearGradient(0,0,W,H); g.addColorStop(0,'#8c6a2e'); g.addColorStop(.48,'#ead196'); g.addColorStop(1,'#9b7634'); x.fillStyle=g; } else x.fillStyle='#17110d';
    x.fillRect(0,0,W,H);
    x.strokeStyle=dark?'rgba(40,26,10,.6)':'#c9a45c'; x.lineWidth=4; x.strokeRect(16,16,W-32,H-32);
    x.fillStyle=dark?'#22170c':'#dcb873'; x.textAlign='center'; x.textBaseline='middle';
    const fit=(txt,weight,size,family,max,ls)=>{ let fs=size; const set=()=>{ x.font=`${weight} ${fs}px ${family}`; if('letterSpacing' in x) x.letterSpacing=ls; }; set(); while(x.measureText(txt).width>max && fs>14){ fs-=2; set(); } };
    const brand=p.brand.toUpperCase(); fit(brand,600,Math.min(H*.3,86),'"Bodoni Moda", Didot, Georgia, serif',W-90,'5px'); x.fillText(brand,W/2,H*.43);
    const nm=p.name.toUpperCase(); fit(nm,500,Math.min(H*.13,34),'"Instrument Sans", system-ui, sans-serif',W-110,'3px'); x.fillText(nm,W/2,H*.73);
    const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=8; return t;
  }
  function makeCap(type,color){
    const d=CAPS[type]||CAPS.dome, g=new THREE.Group(), m=capMat(color);
    if(d.pts){
      g.add(new THREE.Mesh(cached('cap-'+type,()=>lathe(d.pts,d.seg,d.phi||0)), d.flat?capMat(color,true):m));
      if(d.finial){ const fg=cached('fin-'+type,()=>d.finial.ico?new THREE.IcosahedronGeometry(d.finial.r,0):new THREE.SphereGeometry(d.finial.r,24,16)); const f=new THREE.Mesh(fg,d.finial.ico?capMat(color,true):m); f.position.y=d.finial.y; g.add(f); }
    } else if(d.box){
      const mesh=new THREE.Mesh(cached('cap-cube',()=>new RoundedBoxGeometry(d.box[0],d.box[1],d.box[2],3,.035)),m); mesh.position.y=d.box[1]/2; g.add(mesh);
    } else if(d.ico){
      const base=new THREE.Mesh(cached('orb-base',()=>new THREE.CylinderGeometry(.13,.15,.06,32)),m); base.position.y=.03; g.add(base);
      const orb=new THREE.Mesh(cached('orb',()=>new THREE.IcosahedronGeometry(d.ico,1)),capMat(color,true)); orb.position.y=.06+d.ico*.96; g.add(orb);
    } else if(d.disc){
      const stem=new THREE.Mesh(cached('disc-stem',()=>new THREE.CylinderGeometry(.1,.13,.1,32)),m); stem.position.y=.05; g.add(stem);
      const disc=new THREE.Mesh(cached('disc',()=>new THREE.CylinderGeometry(.34,.34,.13,72).rotateX(PI/2)),m); disc.position.y=.44; g.add(disc);
      const ring=new THREE.Mesh(cached('disc-ring',()=>new THREE.TorusGeometry(.24,.018,12,72)),capMat(color==='silver'?'gold':'silver')); ring.position.set(0,.44,.068); g.add(ring);
    }
    return g;
  }
  const genericCache=new Map();
  function fillGeneric(inner,p){
    const s=p.b, def=BODIES[s.body]||BODIES.facet8, flat=!!def.flat;
    if(!genericCache.has(p.id)){
      const pl=def.plaque, curved=pl.rTop!=null, w=curved?((pl.rTop+pl.rBot)/2)*pl.arc:pl.w;
      genericCache.set(p.id,{glass:glassMat(s,flat), liquid:s.dark?null:liquidMat(s,flat), plaque:new THREE.MeshStandardMaterial({map:plaqueTexture(p,w/pl.h,!!s.dark),metalness:s.dark?.55:.25,roughness:.3})});
    }
    const m=genericCache.get(p.id);
    if(m.liquid) inner.add(new THREE.Mesh(liquidGeo(s.body),m.liquid));
    inner.add(new THREE.Mesh(bodyGeo(s.body),m.glass));
    const pl=def.plaque, curved=pl.rTop!=null;
    const pg=cached('plq-'+s.body,()=>curved?new THREE.CylinderGeometry(pl.rTop+.006,pl.rBot+.006,pl.h,28,1,true,-pl.arc/2,pl.arc):new THREE.PlaneGeometry(pl.w,pl.h));
    const plaque=new THREE.Mesh(pg,m.plaque); plaque.position.set(0,pl.y,curved?0:pl.z+.006); inner.add(plaque);
    const collar=new THREE.Mesh(cached('collar-'+def.neck,()=>new THREE.CylinderGeometry(def.neck*1.08,def.neck*1.14,.1,40)),capMat(s.capColor==='black'?'gold':s.capColor));
    collar.position.y=def.H+.05; inner.add(collar);
    const cap=makeCap(s.cap,s.capColor); cap.position.y=def.H+.1; inner.add(cap);
  }

  // Crea una instancia lista para agregar a una escena (cada escena necesita la suya)
  function makeBottle(p){
    const outer=nuevoFrasco(p.id), {inner}=outer.userData;
    const generic=()=>{ fillGeneric(inner,p); finalize(outer); };
    if(p.modelo){
      modelAsset(p).then(a=>{ if(a){ inner.add(a.scene.clone(true)); finalize(outer); } else if(p.foto) fromPhoto(); });
    } else if(p.foto) fromPhoto();
    else generic();
    function fromPhoto(){
      photoAsset(p).then(a=>{
        if(!a) return;   // sin 3D: queda la foto estática de la tarjeta
        piezasFoto(inner,a);
        finalize(outer);
      });
    }
    return outer;
  }
  const onReady=(b,fn)=>{ if(b.userData.ready) fn(); else b.userData.listeners.push(fn); };

  /* =================================================================
     Escenas
     ================================================================= */
  const hash=s=>{ let h=0; for(const c of s) h=(h*31+c.charCodeAt(0))|0; return ((h>>>0)%1000)/1000; };

  /* ---------- Grilla ---------- */
  const grid={renderer:makeRenderer(document.createElement('canvas')),scene:new THREE.Scene(),camera:new THREE.PerspectiveCamera(26,1,.1,50),stage:new THREE.Group(),size:0,views:[],bottles:new Map(),skip:1,frame:0,cost:0,last:performance.now()};
  grid.renderer.setClearColor(WELL,1);
  studio(grid.scene,grid.renderer,{env:1});
  grid.scene.add(grid.stage);
  grid.camera.position.set(0,1.22,6.15); grid.camera.lookAt(0,.93,0);
  const gridBottle=id=>{ if(!grid.bottles.has(id)) grid.bottles.set(id,makeBottle(G.byId[id])); return grid.bottles.get(id); };
  const viewOf=new WeakMap();
  // Dos distancias: los frascos se ARMAN con mucha anticipación (procesar una foto en un celular tarda
  // 100–400 ms y van en fila), y se DIBUJAN solo cerca de la pantalla. Así al bajar ya están listos
  // y el cambio de foto a 3D pasa antes de que la tarjeta se vea.
  const io=new IntersectionObserver(es=>es.forEach(e=>{ const v=viewOf.get(e.target); if(v) v.visible=e.isIntersecting; }),{rootMargin:'600px 0px'});
  const ioArmar=new IntersectionObserver(es=>es.forEach(e=>{ const v=viewOf.get(e.target); if(v && e.isIntersecting && !v.bottle){ v.bottle=gridBottle(v.id); onReady(v.bottle,()=>{ v.dirty=true; }); } }),{rootMargin:'2400px 0px'});

  /* La foto estática de la tarjeta se ubica exactamente donde va a quedar el frente del frasco 3D
     (misma cámara de la grilla, frasco de 2 unidades de alto, ángulo 0). Así, cuando el 3D está listo,
     el cambio es un fundido de la foto a la misma foto en 3D, sin saltos. */
  function alinearFoto(v){
    const p=G.byId[v.id], fb=v.well.querySelector('.fallback.is-photo'), img=fb&&fb.querySelector('img');
    if(!p || !img) return;
    const hacer=()=>{
      try{
        const nw=img.naturalWidth, nh=img.naturalHeight; if(!nw||!nh) return;
        // caja del frasco dentro de la foto (sin el margen transparente)
        const s=Math.min(1,180/Math.max(nw,nh)), cw=Math.max(1,Math.round(nw*s)), ch=Math.max(1,Math.round(nh*s));
        const c=document.createElement('canvas'); c.width=cw; c.height=ch; const x=c.getContext('2d',{willReadFrequently:true}); x.drawImage(img,0,0,cw,ch);
        const d=x.getImageData(0,0,cw,ch).data; let x0=cw,y0=ch,x1=-1,y1=-1;
        for(let y=0;y<ch;y++) for(let xx=0;xx<cw;xx++) if(d[(y*cw+xx)*4+3]>128){ if(xx<x0)x0=xx; if(xx>x1)x1=xx; if(y<y0)y0=y; if(y>y1)y1=y; }
        if(x1<0) return;
        const bw=(x1-x0+1)/s, bh=(y1-y0+1)/s, W=2*bw/bh;
        const aj=ajustesDe(p), depth=aj.profundidad||(FORMAS[aj.forma]||FORMAS.cuadrado).d, zf=W/2*depth;   // el frente está adelante del centro
        grid.camera.updateMatrixWorld();
        const a=new THREE.Vector3(-W/2,2,zf).project(grid.camera), b=new THREE.Vector3(W/2,0,zf).project(grid.camera);
        const L=(a.x+1)/2, T=(1-a.y)/2, R=(b.x+1)/2, B=(1-b.y)/2, kx=(R-L)/bw, ky=(B-T)/bh;
        const pct=n=>(n*100).toFixed(3)+'%';
        Object.assign(img.style,{left:pct(L-x0/s*kx), top:pct(T-y0/s*ky), width:pct(nw*kx), height:pct(nh*ky)});
        fb.classList.add('alineada');
        // la misma sombra suave que el 3D (finalize: 1,55 × el lado mayor de la base), para que no aparezca de golpe
        const lado=Math.max(W,2*zf)*1.55, c0=new THREE.Vector3(0,0,0).project(grid.camera), c1=new THREE.Vector3(lado/2,0,0).project(grid.camera), c2=new THREE.Vector3(0,0,lado/2).project(grid.camera);
        const sw=Math.abs(c1.x-c0.x), sh=Math.abs(c2.y-c0.y)*2;
        let sombra=fb.querySelector('.sombra'); if(!sombra){ sombra=document.createElement('i'); sombra.className='sombra'; fb.prepend(sombra); }
        Object.assign(sombra.style,{left:pct((c0.x+1)/2-sw/2), width:pct(sw), top:pct((1-c0.y)/2-sh/4), height:pct(sh/2)});
      }catch(e){ /* si no se puede leer la foto, queda como estaba */ }
    };
    if(img.complete && img.naturalWidth) hacer(); else img.addEventListener('load',hacer,{once:true});
  }

  function bindDrag(v){
    const el=v.canvas;
    el.addEventListener('pointerenter',()=>v.hover=true);
    el.addEventListener('pointerleave',()=>v.hover=false);
    el.addEventListener('pointerdown',e=>{ if(e.button!==0) return; v.drag={lx:e.clientX,t:performance.now(),moved:0,cap:false}; });
    el.addEventListener('pointermove',e=>{
      const d=v.drag; if(!d) return;
      const dx=e.clientX-d.lx; d.lx=e.clientX; d.moved+=Math.abs(dx);
      if(d.moved>5 && !d.cap){ try{el.setPointerCapture(e.pointerId);}catch(_){} d.cap=true; }
      const now=performance.now(), dt=Math.max(8,now-d.t)/1000; d.t=now;
      v.angle+=dx*.014; v.vel=THREE.MathUtils.clamp(dx*.014/dt,-14,14); v.dirty=true;
    });
    const end=()=>{ const d=v.drag; if(!d) return; v.drag=null; if(d.moved>5) G.suppressClick(); if(performance.now()-d.t>80) v.vel=0; };
    el.addEventListener('pointerup',end); el.addEventListener('pointercancel',end);
  }
  function refresh(){
    grid.views=grid.views.filter(v=>{ if(v.well.isConnected) return true; io.unobserve(v.well); ioArmar.unobserve(v.well); return false; });
    document.querySelectorAll('.well[data-id]').forEach(well=>{
      if(viewOf.has(well)) return;
      const canvas=well.querySelector('canvas.bottle-canvas'); if(!canvas) return;
      const id=well.dataset.id;
      // arranca de frente y quieto (coincide con la foto) y empieza a girar suave al aparecer
      const v={well,canvas,ctx:canvas.getContext('2d'),id,bottle:null,angle:0,vel:0,hover:false,drag:null,visible:false,dirty:true};
      viewOf.set(well,v); grid.views.push(v); io.observe(well); ioArmar.observe(well); bindDrag(v); alinearFoto(v);
    });
  }
  function renderGrid(now){
    const dt=Math.min(.1,(now-grid.last)/1000); grid.last=now;
    // Primer dibujo por adelantado (uno por cuadro): un frasco ya armado pero todavía lejos de la pantalla
    // se dibuja una vez y queda en 3D. Ese primer dibujo es el que más tarda (sube la textura a la placa
    // de video, ~0,5 s en un celular); hecho antes, al bajar la tarjeta ya llega en 3D, sin cambio a la vista.
    const pre=grid.views.find(v=>!v.visible && v.bottle && v.bottle.userData.ready && !v.well.classList.contains('ready'));
    if(pre){
      const w=pre.well.getBoundingClientRect().width;
      if(w>0){
        const px=Math.max(96,Math.round(w*Math.min(devicePixelRatio||1,1.6)));
        if(px!==grid.size){ grid.renderer.setSize(px,px,false); grid.size=px; grid.views.forEach(v=>v.dirty=true); }
        if(pre.canvas.width!==px){ pre.canvas.width=px; pre.canvas.height=px; }
        grid.stage.add(pre.bottle); pre.bottle.userData.spin.rotation.y=pre.angle;
        grid.renderer.render(grid.scene,grid.camera); pre.ctx.drawImage(grid.renderer.domElement,0,0);
        grid.stage.remove(pre.bottle); pre.dirty=false;
        pre.well.classList.add('sin-fundido','ready');
      }
    }
    const vis=grid.views.filter(v=>v.visible); if(!vis.length) return;
    // se crea el frasco recién cuando la tarjeta aparece (las fotos se procesan de a poco)
    vis.forEach(v=>{ if(!v.bottle){ v.bottle=gridBottle(v.id); onReady(v.bottle,()=>{ v.dirty=true; }); } });
    const ready=vis.filter(v=>v.bottle.userData.ready); if(!ready.length) return;
    const rect=ready[0].well.getBoundingClientRect();
    const px=Math.max(96,Math.round(rect.width*Math.min(devicePixelRatio||1,1.6)));
    if(px!==grid.size){ grid.renderer.setSize(px,px,false); grid.size=px; ready.forEach(v=>v.dirty=true); }
    const t0=performance.now();
    for(const v of ready){
      if(!v.drag){
        // quieto de frente mientras dura el fundido desde la foto (.5 s); después gira
        const target=(v.since && now-v.since<550) ? 0 : v.hover?HOVER_SPEED:BASE_SPEED;
        v.vel+=(target-v.vel)*Math.min(1,dt*(Math.abs(v.vel)>target?1.6:3));
        if(Math.abs(v.vel)>1e-4){ v.angle+=v.vel*dt; v.dirty=true; }
      }
      if(!v.dirty && v.canvas.width===px) continue;
      if(v.canvas.width!==px){ v.canvas.width=px; v.canvas.height=px; }
      if(DEBUG3D && window.__anguloGrilla!=null){ v.angle=window.__anguloGrilla; v.dirty=true; }   // diagnóstico: fija el ángulo de la grilla
      grid.stage.add(v.bottle); v.bottle.userData.spin.rotation.y=v.angle;
      grid.renderer.render(grid.scene,grid.camera);
      v.ctx.drawImage(grid.renderer.domElement,0,0);
      grid.stage.remove(v.bottle); v.dirty=false;
      if(!v.well.classList.contains('ready')){
        // fuera de la pantalla: cambio instantáneo y ya girando (nadie lo ve); en pantalla: fundido de frente
        const r=v.well.getBoundingClientRect(), fuera=r.bottom<0 || r.top>innerHeight;
        if(fuera) v.well.classList.add('sin-fundido'); else v.since=now;
        v.well.classList.add('ready');
      }
    }
    grid.cost=grid.cost*.9+(performance.now()-t0)*.1;
    grid.skip = grid.cost>22?3 : grid.cost>11?2 : (grid.cost<6?1:grid.skip);
  }
  // Miniatura para la bolsa (solo para frascos genéricos; con foto se usa la foto)
  const thumbs=new Map();
  function thumb(id){
    if(thumbs.has(id)) return thumbs.get(id);
    const b=gridBottle(id); if(!b.userData.ready) return null;
    const S=240; grid.renderer.setSize(S,S,false); grid.size=S;
    grid.stage.add(b); const prev=b.userData.spin.rotation.y; b.userData.spin.rotation.y=-.3;
    grid.renderer.render(grid.scene,grid.camera);
    const url=grid.renderer.domElement.toDataURL('image/jpeg',.9);
    b.userData.spin.rotation.y=prev; grid.stage.remove(b);
    thumbs.set(id,url); return url;
  }

  /* ---------- Banner ---------- */
  const heroCanvas=document.getElementById('heroCanvas'), heroStage=document.getElementById('heroStage');
  const hero={intro:true,renderer:makeRenderer(heroCanvas),scene:new THREE.Scene(),camera:new THREE.PerspectiveCamera(30,1,.1,80),slots:[],bottles:new Map(),visible:true,w:0,h:0,hoverId:null};
  hero.renderer.setClearColor(STAGE,1);
  studio(hero.scene,hero.renderer,{env:.5,key:2.6,keyColor:0xffe0b5,rim:3.2,rimColor:0xffb36b,fill:.35});
  {
    const c=document.createElement('canvas'); c.width=1024; c.height=512; const x=c.getContext('2d');
    x.fillStyle='#1C1511'; x.fillRect(0,0,1024,512);
    x.save(); x.translate(512,262); x.scale(1.35,1);
    const g=x.createRadialGradient(0,0,0,0,0,180); g.addColorStop(0,'#5e3d21'); g.addColorStop(.45,'#36241a'); g.addColorStop(1,'#1C1511');
    x.fillStyle=g; x.beginPath(); x.arc(0,0,180,0,PI*2); x.fill(); x.restore();
    const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace;
    const glow=new THREE.Mesh(new THREE.PlaneGeometry(22,11),new THREE.MeshBasicMaterial({map:t,toneMapped:false}));
    glow.position.set(0,1.3,-6); hero.scene.add(glow);
  }
  const pedMat=new THREE.MeshPhysicalMaterial({color:0x2b2019,roughness:.3,metalness:.1,clearcoat:.9,clearcoatRoughness:.15});
  [[-1.62,-.25,.92],[0,.35,1.08],[1.62,-.25,.92]].forEach(([x,z,sc])=>{
    const ped=new THREE.Group();
    const cyl=new THREE.Mesh(new THREE.CylinderGeometry(.8,.84,.16,72),pedMat); cyl.position.y=-.08; ped.add(cyl);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(.8,.012,8,120).rotateX(PI/2),capMat('gold')); ped.add(ring);
    ped.position.set(x,0,z); ped.scale.setScalar(sc); hero.scene.add(ped);
    hero.slots.push({x,z,sc,cur:null,next:null,phase:'idle',t:0,delay:0,angle:Math.random()*PI});
  });
  const heroBottle=id=>{ if(!hero.bottles.has(id)) hero.bottles.set(id,makeBottle(G.byId[id])); return hero.bottles.get(id); };
  function placeHero(s,f,dy=0){ const b=s.cur; if(!b) return; b.position.set(s.x,dy,s.z); b.userData.slotScale=s.sc; b.scale.setScalar(b.userData.baseScale*s.sc*Math.max(.0001,f)); }
  function setHeroSlide(ids,instant){
    hero.slots.forEach((s,i)=>{
      const id=ids[i];
      if(!id){ if(s.cur){ s.next=null; s.phase='out'; s.t=0; s.delay=i*.09; } return; }
      if(s.cur && s.cur.userData.id===id && (s.phase==='idle'||s.phase==='wait')) return;
      s.next=heroBottle(id); s.delay=i*.09;
      if(instant||!s.cur||reduce){ if(s.cur) hero.scene.remove(s.cur); s.cur=s.next; s.next=null; hero.scene.add(s.cur); s.phase='wait'; s.desde=performance.now(); s.t=0; placeHero(s,0); }
      else { s.phase='out'; s.t=0; }
    });
  }
  const easeOutCubic=t=>1-Math.pow(1-t,3), easeIn=t=>t*t*t, easeOutBack=t=>{ const c1=1.5,c3=c1+1; return 1+c3*Math.pow(t-1,3)+c1*Math.pow(t-1,2); };
  function resizeHero(){
    const r=heroStage.getBoundingClientRect(); const w=Math.round(r.width), h=Math.round(r.height);
    if(!w||!h||(w===hero.w&&h===hero.h)) return;
    hero.w=w; hero.h=h; hero.renderer.setPixelRatio(Math.min(devicePixelRatio||1,2)); hero.renderer.setSize(w,h,false);
    const a=w/h, cam=hero.camera; cam.aspect=a;
    const dist=Math.max(6.9,2.6/(Math.tan(THREE.MathUtils.degToRad(cam.fov/2))*a));
    cam.position.set(0,1.6,dist); cam.lookAt(0,.98,0); cam.updateProjectionMatrix();
    hero.alinear=true;
  }
  /* Las fotos fijas del banner (mientras cargan los 3D) se ubican exactamente donde va a quedar cada frasco:
     parado sobre su pedestal y con su misma altura. Así, al aparecer el 3D, no hay salto de tamaño ni de lugar. */
  const heroFallback=document.getElementById('heroFallback');
  const cajaFoto=new WeakMap();   // img -> caja del frasco dentro de la foto (sin el margen transparente)
  function cajaDe(img){
    if(cajaFoto.has(img)) return cajaFoto.get(img);
    const nw=img.naturalWidth, nh=img.naturalHeight; let caja={x0:0,y0:0,x1:nw,y1:nh,nw,nh};
    try{
      const s=Math.min(1,180/Math.max(nw,nh)), cw=Math.max(1,Math.round(nw*s)), ch=Math.max(1,Math.round(nh*s));
      const c=document.createElement('canvas'); c.width=cw; c.height=ch; const x=c.getContext('2d',{willReadFrequently:true}); x.drawImage(img,0,0,cw,ch);
      const d=x.getImageData(0,0,cw,ch).data; let x0=cw,y0=ch,x1=-1,y1=-1;
      for(let y=0;y<ch;y++) for(let xx=0;xx<cw;xx++) if(d[(y*cw+xx)*4+3]>128){ if(xx<x0)x0=xx; if(xx>x1)x1=xx; if(y<y0)y0=y; if(y>y1)y1=y; }
      if(x1>=0) caja={x0:x0/s,y0:y0/s,x1:(x1+1)/s,y1:(y1+1)/s,nw,nh};
    }catch(e){ /* sin permiso para leer la foto: se usa la imagen entera */ }
    cajaFoto.set(img,caja); return caja;
  }
  function alinearHero(){
    hero.alinear=false; if(!hero.w) return;
    const imgs=[...heroFallback.querySelectorAll('img')]; if(!imgs.length) return;
    hero.camera.updateMatrixWorld();
    const px=v=>({x:(v.x+1)/2*hero.w, y:(1-v.y)/2*hero.h});
    let todas=true;
    imgs.forEach((img,i)=>{
      const s=hero.slots[i]; if(!s) return;
      if(!(img.complete && img.naturalWidth)){ todas=false; img.addEventListener('load',()=>{ hero.alinear=true; },{once:true}); return; }
      const c=cajaDe(img), bw=c.x1-c.x0, bh=c.y1-c.y0;
      const pie=px(new THREE.Vector3(s.x,0,s.z).project(hero.camera)), cima=px(new THREE.Vector3(s.x,2*s.sc,s.z).project(hero.camera));
      const k=(pie.y-cima.y)/bh;
      Object.assign(img.style,{left:(pie.x-(c.x0+bw/2)*k)+'px', top:(cima.y-c.y0*k)+'px', width:(c.nw*k)+'px', height:(c.nh*k)+'px'});
    });
    heroFallback.classList.add('alineada');
  }
  new MutationObserver(()=>{ hero.alinear=true; }).observe(heroFallback,{childList:true,subtree:true});
  let heroLast=performance.now();
  function renderHero(now){
    const dt=Math.min(.1,(now-heroLast)/1000); heroLast=now;
    resizeHero(); if(!hero.w) return;
    if(hero.alinear) alinearHero();
    // los frascos de la diapositiva aparecen JUNTOS cuando están todos listos (o a los 2,5 s, por si una foto falla):
    // así no van apareciendo de a uno al recargar
    const esp=hero.slots.filter(s=>s.phase==='wait'&&s.cur);
    const juntos=esp.length>0 && (esp.every(s=>s.cur.userData.ready) || esp.some(s=>now-(s.desde||0)>2500));
    hero.slots.forEach((s,i)=>{
      if(s.phase==='out'){
        if(s.delay>0) s.delay-=dt;
        else {
          s.t+=dt/.32; placeHero(s,1-easeIn(Math.min(1,s.t)));
          if(s.t>=1){ if(s.cur) hero.scene.remove(s.cur); s.cur=s.next; s.next=null; if(s.cur){ hero.scene.add(s.cur); s.phase='wait'; s.desde=performance.now(); placeHero(s,0); } else s.phase='idle'; s.t=0; }
        }
      } else if(s.phase==='wait'){
        // en la entrada (al cargar la página) arrancan de a uno: primero el del centro
        if(juntos && s.cur && s.cur.userData.ready){ s.phase='in'; s.t=hero.intro?-[.14,0,.28][i]||0:0; placeHero(s,hero.intro?1:0,hero.intro?.5:0); }
        else placeHero(s,0);
      } else if(s.phase==='in'){
        if(hero.intro){
          // entrada elegante: la escena aparece con un fundido (CSS) y cada frasco baja suave hasta asentarse en su pedestal
          s.t+=dt/1.4; const f=reduce?1:easeOutCubic(Math.min(1,Math.max(0,s.t)));
          placeHero(s,.97+.03*f,(1-f)*.5*s.sc);
        } else { s.t+=dt/.75; placeHero(s,reduce?1:easeOutBack(Math.min(1,s.t))); }
        if(s.t>=1){ s.phase='idle'; placeHero(s,1); }
      }
      // en el banner los frascos quedan quietos y de frente (pedido del cliente): es la vista más fiel a la foto
      if(s.cur) s.cur.userData.spin.rotation.y=0;
    });
    hero.renderer.render(hero.scene,hero.camera);
    // primera vez que hay frascos a la vista: recién ahí se desvanecen las fotos fijas del banner
    if(!hero.listo && hero.slots.some(s=>s.cur && (s.phase==='in'||s.phase==='idle'))){ hero.listo=true; G.heroReady && G.heroReady(); }
    if(hero.intro && hero.listo && hero.slots.every(s=>s.phase==='idle'||s.phase==='wait'&&!s.cur)) hero.intro=false;
  }
  const ray=new THREE.Raycaster(), ndc=new THREE.Vector2();
  function pick(e){
    const r=heroCanvas.getBoundingClientRect();
    ndc.set(((e.clientX-r.left)/r.width)*2-1,-((e.clientY-r.top)/r.height)*2+1);
    ray.setFromCamera(ndc,hero.camera);
    const objs=hero.slots.map(s=>s.cur).filter(b=>b&&b.userData.ready);
    const hit=ray.intersectObjects(objs.map(o=>o.userData.spin),true)[0];
    if(!hit) return null;
    let o=hit.object; while(o && !objs.includes(o)) o=o.parent; return o?o.userData.id:null;
  }
  heroCanvas.addEventListener('pointermove',e=>{ const id=pick(e); hero.hoverId=id; heroCanvas.classList.toggle('pointer',!!id); });
  heroCanvas.addEventListener('pointerleave',()=>{ hero.hoverId=null; heroCanvas.classList.remove('pointer'); });
  heroCanvas.addEventListener('click',e=>{ const id=pick(e); if(id) G.openProduct(id); });
  new IntersectionObserver(es=>{ hero.visible=es[0].isIntersecting; }).observe(heroStage);

  /* ---------- Visor 360° del producto ---------- */
  const pmCanvas=document.getElementById('pmCanvas');
  const viewer={renderer:makeRenderer(pmCanvas),scene:new THREE.Scene(),camera:new THREE.PerspectiveCamera(26,1,.1,50),pivot:new THREE.Group(),bottles:new Map(),open:false,cur:null,angle:0,vel:BASE_SPEED,tilt:0,dist:6.6,drag:null,w:0,h:0,last:performance.now()};
  viewer.renderer.setClearColor(WELL,1);
  studio(viewer.scene,viewer.renderer,{env:1.05});
  viewer.pivot.position.y=1; viewer.scene.add(viewer.pivot);
  const viewerBottle=id=>{ if(!viewer.bottles.has(id)) viewer.bottles.set(id,makeBottle(G.byId[id])); return viewer.bottles.get(id); };
  function openViewer(id){
    if(viewer.cur) viewer.pivot.remove(viewer.cur);
    const b=viewerBottle(id); viewer.cur=b; b.position.y=-1; viewer.pivot.add(b);
    viewer.angle=-.5; viewer.vel=reduce?0:1.2; viewer.tilt=0; viewer.pivot.rotation.x=0; viewer.dist=6.6; viewer.w=0; viewer.open=true; viewer.last=performance.now();
    onReady(b,()=>{ if(viewer.cur===b){ viewer.angle=-.5; G.viewerReady(id); } });
  }
  function closeViewer(){ viewer.open=false; }
  pmCanvas.addEventListener('pointerdown',e=>{ viewer.drag={lx:e.clientX,ly:e.clientY,t:performance.now()}; try{pmCanvas.setPointerCapture(e.pointerId);}catch(_){} G.viewerInteracted(); });
  pmCanvas.addEventListener('pointermove',e=>{
    const d=viewer.drag; if(!d) return;
    const dx=e.clientX-d.lx, dy=e.clientY-d.ly; d.lx=e.clientX; d.ly=e.clientY;
    const now=performance.now(), dt=Math.max(8,now-d.t)/1000; d.t=now;
    viewer.angle+=dx*.012; viewer.vel=THREE.MathUtils.clamp(dx*.012/dt,-14,14);
    viewer.tilt=THREE.MathUtils.clamp(viewer.tilt+dy*.006,-.45,.45);
  });
  const vEnd=()=>{ if(!viewer.drag) return; if(performance.now()-viewer.drag.t>80) viewer.vel=0; viewer.drag=null; };
  pmCanvas.addEventListener('pointerup',vEnd); pmCanvas.addEventListener('pointercancel',vEnd);
  pmCanvas.addEventListener('wheel',e=>{ e.preventDefault(); viewer.dist=THREE.MathUtils.clamp(viewer.dist+e.deltaY*.004,4.4,9); G.viewerInteracted(); },{passive:false});
  // zoom con dos dedos en el celular
  { let pd=null; const pts=new Map();
    pmCanvas.addEventListener('pointerdown',e=>{ pts.set(e.pointerId,e); if(pts.size===2){ const [a,b]=[...pts.values()]; pd=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY); viewer.drag=null; } });
    pmCanvas.addEventListener('pointermove',e=>{ if(!pts.has(e.pointerId)) return; pts.set(e.pointerId,e); if(pts.size===2 && pd){ const [a,b]=[...pts.values()]; const nd=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY); viewer.dist=THREE.MathUtils.clamp(viewer.dist*(pd/nd),4.4,9); pd=nd; viewer.drag=null; } });
    const up=e=>{ pts.delete(e.pointerId); if(pts.size<2) pd=null; };
    pmCanvas.addEventListener('pointerup',up); pmCanvas.addEventListener('pointercancel',up);
  }
  // Diagnóstico: con ?debug3d en la URL, window.__setAngle(rad) fija el ángulo del visor (null = vuelve a girar)
  viewer.frozen=null;
  if(new URLSearchParams(location.search).has('debug3d')) window.__setAngle=a=>{ viewer.frozen=a; };
  function renderViewer(now){
    const dt=Math.min(.1,(now-viewer.last)/1000); viewer.last=now;
    const r=pmCanvas.getBoundingClientRect(); const w=Math.round(r.width), h=Math.round(r.height);
    if(!w||!h) return;
    if(w!==viewer.w||h!==viewer.h){ viewer.w=w; viewer.h=h; viewer.renderer.setPixelRatio(Math.min(devicePixelRatio||1,2)); viewer.renderer.setSize(w,h,false); viewer.camera.aspect=w/h; viewer.camera.updateProjectionMatrix(); }
    const minDist=w/h<.8?1.15/(Math.tan(THREE.MathUtils.degToRad(13))*(w/h)):0;
    viewer.camera.position.set(0,1.25,Math.max(viewer.dist,minDist)); viewer.camera.lookAt(0,1,0);
    if(viewer.frozen!=null){ viewer.angle=viewer.frozen; viewer.tilt=0; }
    else if(!viewer.drag){
      viewer.vel+=(BASE_SPEED-viewer.vel)*Math.min(1,dt*(Math.abs(viewer.vel)>BASE_SPEED?1.2:2.5));
      viewer.angle+=viewer.vel*dt; viewer.tilt*=Math.pow(.2,dt);
    }
    if(viewer.cur){ viewer.cur.userData.spin.rotation.y=viewer.angle; viewer.pivot.rotation.x=viewer.tilt; }
    viewer.renderer.render(viewer.scene,viewer.camera);
  }

  /* ---------- Bucle ---------- */
  function loop(now){
    requestAnimationFrame(loop);
    if(document.hidden) return;
    if(hero.visible) renderHero(now);
    if(viewer.open){ renderViewer(now); return; }
    grid.frame++;
    if(grid.frame % grid.skip===0) renderGrid(now);
  }
  requestAnimationFrame(loop);

  window.Gringo3D={refresh,openViewer,closeViewer,thumb,setHeroSlide};
  G.on3DReady();
  const pm=document.getElementById('pModal'), t=document.getElementById('pmTitle');
  if(pm && !pm.hidden && t){ const p=G.products.find(x=>x.name===t.textContent); if(p) openViewer(p.id); }
}
