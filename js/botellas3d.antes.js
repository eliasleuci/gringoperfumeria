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

const G = window.Gringo;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Los frascos giran siempre (pedido del cliente). Con "reducir movimiento"
// giran más lento y no aceleran al pasar el mouse.
const BASE_SPEED = reduce ? 0.3 : 0.55;           // giro automático (rad/s)
const HOVER_SPEED = reduce ? BASE_SPEED : 2.1;    // giro al pasar el mouse
const WELL = 0xF1EEEA, STAGE = 0x1C1511;
const PI = Math.PI;

/* Volumen que se arma a partir de la foto.
   n = redondez de la sección (2 = círculo/elipse, 5 = rectángulo con bordes redondeados)
   d = profundidad relativa al ancho */
const FORMAS = {
  cuadrado:{n:5, d:.62},
  redondo: {n:2, d:1},
  cilindro:{n:2, d:1},
  plano:   {n:5, d:.36}
};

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
     A) FOTO REAL → VOLUMEN 3D
     ================================================================= */
  const photoCache = new Map();
  const MAX_TEX = (navigator.deviceMemory && navigator.deviceMemory<=4) ? 900 : 1200;   // px del lado mayor de la foto procesada

  function loadImg(src){
    return new Promise((res,rej)=>{ const img=new Image(); img.crossOrigin='anonymous'; /* fotos de Supabase Storage: sin esto, getImageData falla */ img.decoding='async'; img.onload=()=>res(img); img.onerror=()=>rej(new Error('no se encontró la imagen '+src)); img.src=src; });
  }
  // Promedio de color del borde: se asume que es el fondo
  function removeBackground(d,w,h){
    let r=0,g=0,b=0,c=0; const add=i=>{r+=d[i];g+=d[i+1];b+=d[i+2];c++;};
    for(let x=0;x<w;x++){ add(x*4); add(((h-1)*w+x)*4); }
    for(let y=0;y<h;y++){ add(y*w*4); add((y*w+w-1)*4); }
    r/=c; g/=c; b/=c;
    // Crece desde los bordes: acepta píxeles parecidos al fondo, y también degradés suaves
    // (sombras sobre el fondo) siempre que no haya un salto brusco de color (el borde del frasco).
    const tol2=40*40, far2=95*95, step2=13*13;
    const dist=i=>{ const dr=d[i]-r,dg=d[i+1]-g,db=d[i+2]-b; return dr*dr+dg*dg+db*db; };
    const step=(i,j)=>{ const dr=d[i]-d[j],dg=d[i+1]-d[j+1],db=d[i+2]-d[j+2]; return dr*dr+dg*dg+db*db; };
    const seen=new Uint8Array(w*h), q=new Int32Array(w*h); let qh=0,qt=0;
    const seed=p=>{ if(!seen[p] && dist(p*4)<tol2){ seen[p]=1; q[qt++]=p; } };
    const grow=(from,p)=>{ if(seen[p]) return; const dp=dist(p*4); if(dp<tol2 || (dp<far2 && step(from*4,p*4)<step2)){ seen[p]=1; q[qt++]=p; } };
    for(let x=0;x<w;x++){ seed(x); seed((h-1)*w+x); }
    for(let y=0;y<h;y++){ seed(y*w); seed(y*w+w-1); }
    while(qh<qt){
      const p=q[qh++]; const x=p%w, y=(p/w)|0;
      if(x>0) grow(p,p-1); if(x<w-1) grow(p,p+1); if(y>0) grow(p,p-w); if(y<h-1) grow(p,p+w);
    }
    for(let p=0;p<w*h;p++) if(seen[p]) d[p*4+3]=0;
    // borde suave
    for(let p=0;p<w*h;p++){
      if(seen[p]) continue; const x=p%w, y=(p/w)|0;
      if((x>0&&seen[p-1])||(x<w-1&&seen[p+1])||(y>0&&seen[p-w])||(y<h-1&&seen[p+w])) d[p*4+3]=Math.min(d[p*4+3], dist(p*4)<tol2*2.5?150:220);
    }
  }
  function hasTransparency(d){ let n=0; for(let i=3;i<d.length;i+=4){ if(d[i]<200 && ++n>200) return true; } return false; }

  // Carga, quita fondo si hace falta y recorta al frasco
  async function prepareImage(src){
    const img=await loadImg(src);
    const s=Math.min(1, MAX_TEX/Math.max(img.naturalWidth,img.naturalHeight));
    const w=Math.max(1,Math.round(img.naturalWidth*s)), h=Math.max(1,Math.round(img.naturalHeight*s));
    const c=document.createElement('canvas'); c.width=w; c.height=h;
    const x=c.getContext('2d',{willReadFrequently:true}); x.drawImage(img,0,0,w,h);
    const id=x.getImageData(0,0,w,h);   // falla si la página se abrió como file:// (usar servidor local)
    if(!hasTransparency(id.data)) removeBackground(id.data,w,h);
    let x0=w,y0=h,x1=-1,y1=-1;
    for(let y=0;y<h;y++) for(let xx=0;xx<w;xx++) if(id.data[(y*w+xx)*4+3]>128){ if(xx<x0)x0=xx; if(xx>x1)x1=xx; if(y<y0)y0=y; if(y>y1)y1=y; }
    if(x1<0) throw new Error('la foto quedó vacía al quitar el fondo: '+src);
    x.putImageData(id,0,0);
    const bw=x1-x0+1, bh=y1-y0+1;
    const out=document.createElement('canvas'); out.width=bw; out.height=bh;
    const ox=out.getContext('2d',{willReadFrequently:true}); ox.drawImage(c,x0,y0,bw,bh,0,0,bw,bh);
    const od=ox.getImageData(0,0,bw,bh);
    const im={canvas:out, data:od.data, w:bw, h:bh};
    im.runs=mainRuns(im);
    solidify(im);
    ox.putImageData(od,0,0);
    return im;
  }

  /* Contorno del frasco en cada fila de píxeles: [izquierda, derecha] o null.
     1) máscara de lo que no es fondo; 2) se cierran huecos chicos (vidrio transparente, reflejos)
     para que el frasco quede en una sola pieza; 3) se toma el cuerpo (la pieza más grande) más las
     piezas centradas arriba o abajo (tapas separadas por un cuello de vidrio); 4) se descartan las
     que cuelgan a los costados (cintas, etiquetas, asas), que harían un volumen falso. */
  function mainRuns(im){
    const {data,w,h}=im, n=w*h;
    let m=new Uint8Array(n);
    for(let i=0;i<n;i++) m[i]=data[i*4+3]>64?1:0;
    // cierre morfológico (dilatar y erosionar) con ventanas cuadradas, separable
    const r=Math.max(2,Math.round(Math.max(w,h)*.012));
    const box=(src,keepIfAll)=>{
      const tmp=new Uint8Array(n), out=new Uint8Array(n), win=2*r+1;
      for(let y=0;y<h;y++){ let c=0; const o=y*w;
        for(let x=-r;x<w;x++){ const a=x+r; if(a<w) c+=src[o+a]; const b=x-r-1; if(b>=0) c-=src[o+b];
          if(x>=0){ const cnt=Math.min(a,w-1)-Math.max(x-r,0)+1; tmp[o+x]=keepIfAll?(c===cnt?1:0):(c>0?1:0); } } }
      for(let x=0;x<w;x++){ let c=0;
        for(let y=-r;y<h;y++){ const a=y+r; if(a<h) c+=tmp[a*w+x]; const b=y-r-1; if(b>=0) c-=tmp[b*w+x];
          if(y>=0){ const cnt=Math.min(a,h-1)-Math.max(y-r,0)+1; out[y*w+x]=keepIfAll?(c===cnt?1:0):(c>0?1:0); } } }
      return out;
    };
    m=box(box(m,false),true);
    // piezas conectadas
    const lab=new Int32Array(n), stack=new Int32Array(n), comps=[];
    for(let s=0;s<n;s++){
      if(!m[s] || lab[s]) continue;
      const id=comps.length+1, c={id,size:0,sx:0,x0:w,x1:0}; let sp=0; stack[sp++]=s; lab[s]=id;
      while(sp){ const p=stack[--sp], x=p%w; c.size++; c.sx+=x; if(x<c.x0)c.x0=x; if(x>c.x1)c.x1=x;
        if(x>0 && m[p-1] && !lab[p-1]){ lab[p-1]=id; stack[sp++]=p-1; }
        if(x<w-1 && m[p+1] && !lab[p+1]){ lab[p+1]=id; stack[sp++]=p+1; }
        if(p>=w && m[p-w] && !lab[p-w]){ lab[p-w]=id; stack[sp++]=p-w; }
        if(p<n-w && m[p+w] && !lab[p+w]){ lab[p+w]=id; stack[sp++]=p+w; } }
      comps.push(c);
    }
    if(!comps.length) return new Array(h).fill(null);
    const body=comps.reduce((a,b)=>b.size>a.size?b:a);
    const axis=body.sx/body.size, half=(body.x1-body.x0)/2;
    const keep=new Uint8Array(comps.length+1);
    for(const c of comps) if(c===body || (c.size>body.size*.003 && Math.abs(c.sx/c.size-axis)<half*.45)) keep[c.id]=1;
    const runs=new Array(h);
    for(let y=0;y<h;y++){ let l=-1,rr=-1; const o=y*w;
      for(let x=0;x<w;x++) if(keep[lab[o+x]]){ if(l<0) l=x; rr=x; }
      runs[y]=l<0?null:[l,rr]; }
    return runs;
  }
  /* Textura sin transparencias: dentro del tramo principal todo queda opaco (los huecos se
     rellenan con el color más cercano de la fila) y por fuera se extiende el color del borde.
     La forma la da la geometría, así el frasco nunca se ve hueco ni roto al girar. */
  function solidify(im){
    const {data:d,w,h,runs}=im, ok=i=>d[i*4+3]>=32;
    let first=runs.findIndex(r=>r); if(first<0) return;
    let last=h-1; while(last>first && !runs[last]) last--;
    for(let y=first+1;y<last;y++) if(!runs[y]) runs[y]=runs[y-1];   // filas vacías en el medio: siguen la anterior
    const near=new Int32Array(w);
    for(let y=first;y<=last;y++){
      const [l,r]=runs[y], row=y*w;
      // color confiable más cercano dentro del tramo (izquierda y derecha)
      let lastOk=-1;
      for(let x=l;x<=r;x++){ if(ok(row+x)) lastOk=x; near[x]=lastOk; }
      lastOk=-1;
      for(let x=r;x>=l;x--){ if(ok(row+x)) lastOk=x; else { const a=near[x]; near[x]=a<0?lastOk:(lastOk<0||x-a<=lastOk-x?a:lastOk); } }
      if(near[l]<0 && near[r]<0) continue;   // fila sin ningún píxel confiable: se deja como está
      for(let x=0;x<w;x++){
        const src = x<l ? near[l] : x>r ? near[r] : (ok(row+x) ? x : near[x]);
        const i=(row+x)*4, j=(row+(src<0?x:src))*4;
        if(src!==x){ d[i]=d[j]; d[i+1]=d[j+1]; d[i+2]=d[j+2]; }
        d[i+3]=255;
      }
    }
    // arriba y abajo del frasco se copia la fila del borde (evita bordes claros al filtrar la textura)
    for(let y=0;y<h;y++){ if(y>=first && y<=last) continue; const s=(y<first?first:last)*w*4; d.copyWithin(y*w*4, s, s+w*4); }
  }

  // Silueta: centro y medio ancho de cada fila, según el tramo principal
  function silhouette(im,R){
    const {w,h,runs}=im, rows=[];
    for(let i=0;i<=R;i++){
      const y=Math.min(h-1,Math.round(i/R*(h-1))), run=runs[y];
      rows.push(run?{cx:(run[0]+run[1]+1)/2,hw:(run[1]-run[0]+1)/2}:{cx:w/2,hw:0});
    }
    // suavizado (mediana de 3) para que no haya escalones por ruido
    const hw=rows.map(r=>r.hw), cx=rows.map(r=>r.cx);
    for(let i=1;i<R;i++){
      rows[i].hw=[hw[i-1],hw[i],hw[i+1]].sort((x,y)=>x-y)[1];
      rows[i].cx=[cx[i-1],cx[i],cx[i+1]].sort((x,y)=>x-y)[1];
    }
    return rows;
  }

  // Construye el sólido: mitad delantera (foto de frente), mitad trasera y tapas
  function buildPhotoGeometry(rows,w,h,forma,depthOverride){
    const R=rows.length-1, S=32, k=2/h, F=FORMAS[forma]||FORMAS.cuadrado;
    const e=2/F.n, depth=depthOverride||F.d, inset=.975;
    const se=th=>{ const s=Math.sin(th), c=Math.cos(th); return [Math.sign(s)*Math.pow(Math.abs(s),e), Math.sign(c)*Math.pow(Math.abs(c),e)]; };
    const half=(t0,isBack)=>{
      const pos=[],uv=[],idx=[];
      for(let i=0;i<=R;i++){
        const row=rows[i], y=(1-i/R)*h*k, v=1-i/R;
        for(let j=0;j<=S;j++){
          const [sx,sz]=se(t0+PI*j/S);
          pos.push((row.cx+row.hw*sx-w/2)*k, y, row.hw*depth*sz*k);
          // atrás: la foto se espeja alrededor del centro de ESTA fila (no del centro de la imagen),
          // si no, en frascos corridos del centro (asas, cintas) el dorso lee fondo transparente y queda hueco
          uv.push((row.cx+(isBack?-1:1)*row.hw*sx*inset)/w, v);
        }
      }
      for(let i=0;i<R;i++) for(let j=0;j<S;j++){ const a=i*(S+1)+j, b=a+1, c=a+S+1, d=c+1; idx.push(c,d,b, c,b,a); }
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
      g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    // tapas arriba y abajo (se ven al inclinar)
    const cap=(i,up)=>{
      const row=rows[i], y=(1-i/R)*h*k, v=1-i/R, N=64, pos=[(row.cx-w/2)*k,y,0], uv=[row.cx/w,v], idx=[];
      for(let m=0;m<=N;m++){ const [sx,sz]=se(2*PI*m/N); pos.push((row.cx+row.hw*sx-w/2)*k, y, row.hw*depth*sz*k); uv.push((row.cx+row.hw*sx*.9)/w, v); }
      for(let m=1;m<=N;m++) up?idx.push(0,m,m+1):idx.push(0,m+1,m);
      return {pos,uv,idx};
    };
    let top=0; while(top<R && rows[top].hw<1) top++;
    let bot=R; while(bot>0 && rows[bot].hw<1) bot--;
    const a=cap(top,true), b=cap(bot,false), off=a.pos.length/3;
    const caps=new THREE.BufferGeometry();
    caps.setAttribute('position',new THREE.Float32BufferAttribute([...a.pos,...b.pos],3));
    caps.setAttribute('uv',new THREE.Float32BufferAttribute([...a.uv,...b.uv],2));
    caps.setIndex([...a.idx,...b.idx.map(n=>n+off)]); caps.computeVertexNormals();
    return {front:half(-PI/2,false), back:half(PI/2,true), caps};
  }

  function photoTexture(canvas){
    const t=new THREE.CanvasTexture(canvas); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=8; return t;
  }
  // La foto ya trae su propia luz: se muestra casi tal cual (emisiva) y se suma
  // un poco de sombreado y brillo de barniz para que se sienta un objeto real al girar.
  function photoMaterial(tex){
    return new THREE.MeshPhysicalMaterial({
      map:tex, color:0x5a5a5a, emissiveMap:tex, emissive:0xffffff, emissiveIntensity:.74,
      roughness:.32, metalness:0, clearcoat:.55, clearcoatRoughness:.12, envMapIntensity:.5
      // sin alphaTest: la textura viene opaca (solidify) y la forma la da la geometría
    });
  }

  function photoAsset(p){
    if(!photoCache.has(p.id)) photoCache.set(p.id,(async()=>{
      const front=await prepareImage(p.foto);
      const back=p.fotoAtras ? await prepareImage(p.fotoAtras).catch(e=>{ console.warn(`[Gringo 3D] ${p.name}: no pude usar la foto de atrás (${p.fotoAtras}).`, e.message); return null; }) : null;
      const rows=silhouette(front, Math.min(220, Math.max(80, Math.round(front.h/5))));
      const geo=buildPhotoGeometry(rows, front.w, front.h, p.forma, p.profundidad);
      const fm=photoMaterial(photoTexture(front.canvas));
      const bm=back?photoMaterial(photoTexture(back.canvas)):fm;
      return {kind:'photo', geo, fm, bm};
    })().catch(e=>{ console.warn(`[Gringo 3D] ${p.name}: no pude armar el 3D desde la foto (${p.foto}). ${e.message}`); return null; }));
    return photoCache.get(p.id);
  }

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
  function finalize(outer){
    const {inner}=outer.userData, box=contentBox(inner), size=box.getSize(new THREE.Vector3()), c=box.getCenter(new THREE.Vector3());
    inner.position.set(-c.x,-box.min.y,-c.z);
    const k=2/(size.y||1); outer.userData.baseScale=k; outer.scale.setScalar(k*(outer.userData.slotScale||1));
    const sh=new THREE.Mesh(shadowGeo,shadowMat), wmax=Math.max(size.x,size.z)*1.55; sh.scale.set(wmax,1,wmax); sh.position.y=.004/k; outer.add(sh);
    outer.userData.ready=true;
    outer.userData.listeners.splice(0).forEach(f=>f());
  }
  // Crea una instancia lista para agregar a una escena (cada escena necesita la suya)
  function makeBottle(p){
    const outer=new THREE.Group(), spin=new THREE.Group(), inner=new THREE.Group();
    outer.add(spin); spin.add(inner);
    outer.userData={spin,inner,id:p.id,ready:false,baseScale:1,listeners:[]};
    const generic=()=>{ fillGeneric(inner,p); finalize(outer); };
    if(p.modelo){
      modelAsset(p).then(a=>{ if(a){ inner.add(a.scene.clone(true)); finalize(outer); } else if(p.foto) fromPhoto(); });
    } else if(p.foto) fromPhoto();
    else generic();
    function fromPhoto(){
      photoAsset(p).then(a=>{
        if(!a) return;   // sin 3D: queda la foto estática de la tarjeta
        inner.add(new THREE.Mesh(a.geo.front,a.fm), new THREE.Mesh(a.geo.back,a.bm), new THREE.Mesh(a.geo.caps,a.fm));
        finalize(outer);
      });
    }
    return outer;
  }
  const onReady=(b,fn)=>{ if(b.userData.ready) fn(); else b.userData.listeners.push(fn); };

  /* =================================================================
     Escenas
     ================================================================= */
  function makeRenderer(canvas){
    const r=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
    r.toneMapping=THREE.NeutralToneMapping; r.toneMappingExposure=1.05; r.outputColorSpace=THREE.SRGBColorSpace;
    return r;
  }
  function studio(scene,renderer,o={}){
    const pm=new THREE.PMREMGenerator(renderer); scene.environment=pm.fromScene(new RoomEnvironment(),.04).texture; pm.dispose();
    scene.environmentIntensity=o.env??1;
    const key=new THREE.DirectionalLight(o.keyColor??0xfff1dc,o.key??2.2); key.position.set(3,5,4); scene.add(key);
    const rim=new THREE.DirectionalLight(o.rimColor??0xffffff,o.rim??1.4); rim.position.set(-3,3.5,-5); scene.add(rim);
    const fill=new THREE.DirectionalLight(0xdfe8ff,o.fill??.5); fill.position.set(-5,1.5,3); scene.add(fill);
  }
  const hash=s=>{ let h=0; for(const c of s) h=(h*31+c.charCodeAt(0))|0; return ((h>>>0)%1000)/1000; };

  /* ---------- Grilla ---------- */
  const grid={renderer:makeRenderer(document.createElement('canvas')),scene:new THREE.Scene(),camera:new THREE.PerspectiveCamera(26,1,.1,50),stage:new THREE.Group(),size:0,views:[],bottles:new Map(),skip:1,frame:0,cost:0,last:performance.now()};
  grid.renderer.setClearColor(WELL,1);
  studio(grid.scene,grid.renderer,{env:1});
  grid.scene.add(grid.stage);
  grid.camera.position.set(0,1.22,6.15); grid.camera.lookAt(0,.93,0);
  const gridBottle=id=>{ if(!grid.bottles.has(id)) grid.bottles.set(id,makeBottle(G.byId[id])); return grid.bottles.get(id); };
  const viewOf=new WeakMap();
  const io=new IntersectionObserver(es=>es.forEach(e=>{ const v=viewOf.get(e.target); if(v) v.visible=e.isIntersecting; }),{rootMargin:'200px 0px'});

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
    grid.views=grid.views.filter(v=>{ if(v.well.isConnected) return true; io.unobserve(v.well); return false; });
    document.querySelectorAll('.well[data-id]').forEach(well=>{
      if(viewOf.has(well)) return;
      const canvas=well.querySelector('canvas.bottle-canvas'); if(!canvas) return;
      const id=well.dataset.id;
      const v={well,canvas,ctx:canvas.getContext('2d'),id,bottle:null,angle:(hash(id)-.5)*1.1,vel:BASE_SPEED,hover:false,drag:null,visible:false,dirty:true};
      viewOf.set(well,v); grid.views.push(v); io.observe(well); bindDrag(v);
    });
  }
  function renderGrid(now){
    const dt=Math.min(.1,(now-grid.last)/1000); grid.last=now;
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
        const target=v.hover?HOVER_SPEED:BASE_SPEED;
        v.vel+=(target-v.vel)*Math.min(1,dt*(Math.abs(v.vel)>target?1.6:3));
        if(Math.abs(v.vel)>1e-4){ v.angle+=v.vel*dt; v.dirty=true; }
      }
      if(!v.dirty && v.canvas.width===px) continue;
      if(v.canvas.width!==px){ v.canvas.width=px; v.canvas.height=px; }
      grid.stage.add(v.bottle); v.bottle.userData.spin.rotation.y=v.angle;
      grid.renderer.render(grid.scene,grid.camera);
      v.ctx.drawImage(grid.renderer.domElement,0,0);
      grid.stage.remove(v.bottle); v.dirty=false;
      if(!v.well.classList.contains('ready')) v.well.classList.add('ready');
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
  const hero={renderer:makeRenderer(heroCanvas),scene:new THREE.Scene(),camera:new THREE.PerspectiveCamera(30,1,.1,80),slots:[],bottles:new Map(),visible:true,w:0,h:0,hoverId:null};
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
  function placeHero(s,f){ const b=s.cur; if(!b) return; b.position.set(s.x,0,s.z); b.userData.slotScale=s.sc; b.scale.setScalar(b.userData.baseScale*s.sc*Math.max(.0001,f)); }
  function setHeroSlide(ids,instant){
    hero.slots.forEach((s,i)=>{
      const id=ids[i];
      if(!id){ if(s.cur){ s.next=null; s.phase='out'; s.t=0; s.delay=i*.09; } return; }
      if(s.cur && s.cur.userData.id===id && (s.phase==='idle'||s.phase==='wait')) return;
      s.next=heroBottle(id); s.delay=i*.09;
      if(instant||!s.cur||reduce){ if(s.cur) hero.scene.remove(s.cur); s.cur=s.next; s.next=null; hero.scene.add(s.cur); s.phase='wait'; s.t=0; placeHero(s,0); }
      else { s.phase='out'; s.t=0; }
    });
  }
  const easeIn=t=>t*t*t, easeOutBack=t=>{ const c1=1.5,c3=c1+1; return 1+c3*Math.pow(t-1,3)+c1*Math.pow(t-1,2); };
  function resizeHero(){
    const r=heroStage.getBoundingClientRect(); const w=Math.round(r.width), h=Math.round(r.height);
    if(!w||!h||(w===hero.w&&h===hero.h)) return;
    hero.w=w; hero.h=h; hero.renderer.setPixelRatio(Math.min(devicePixelRatio||1,2)); hero.renderer.setSize(w,h,false);
    const a=w/h, cam=hero.camera; cam.aspect=a;
    const dist=Math.max(6.9,2.6/(Math.tan(THREE.MathUtils.degToRad(cam.fov/2))*a));
    cam.position.set(0,1.6,dist); cam.lookAt(0,.98,0); cam.updateProjectionMatrix();
  }
  let heroLast=performance.now();
  function renderHero(now){
    const dt=Math.min(.1,(now-heroLast)/1000); heroLast=now;
    resizeHero(); if(!hero.w) return;
    hero.slots.forEach((s,i)=>{
      if(s.phase==='out'){
        if(s.delay>0) s.delay-=dt;
        else {
          s.t+=dt/.32; placeHero(s,1-easeIn(Math.min(1,s.t)));
          if(s.t>=1){ if(s.cur) hero.scene.remove(s.cur); s.cur=s.next; s.next=null; if(s.cur){ hero.scene.add(s.cur); s.phase='wait'; placeHero(s,0); } else s.phase='idle'; s.t=0; }
        }
      } else if(s.phase==='wait'){
        if(s.cur && s.cur.userData.ready){ s.phase='in'; s.t=0; placeHero(s,0); }
        else placeHero(s,0);
      } else if(s.phase==='in'){
        s.t+=dt/.75; placeHero(s,reduce?1:easeOutBack(Math.min(1,s.t))); if(s.t>=1){ s.phase='idle'; placeHero(s,1); }
      }
      if(s.cur){
        const sp=(s.cur.userData.id===hero.hoverId?HOVER_SPEED:BASE_SPEED)*(i===1?1:.8);
        s.angle+=sp*dt*(i===2?-1:1); s.cur.userData.spin.rotation.y=s.angle;
      }
    });
    hero.renderer.render(hero.scene,hero.camera);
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
