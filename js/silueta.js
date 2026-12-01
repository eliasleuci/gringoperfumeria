/* =====================================================================
   GRINGO PERFUMERÍA: silueta del frasco a partir de la foto
   Funciones puras (sin DOM ni Three.js) sobre una imagen RGBA {data, w, h}.
   Las usan la tienda (js/botellas3d.js), el calibrador (js/calibrar.js) y la
   auditoría de fotos (tools/auditar-fotos.mjs, en Node), así los tres miden
   exactamente la misma silueta.
   ===================================================================== */

// Promedio de color del borde: se asume que es el fondo
export function removeBackground(d,w,h){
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
export function hasTransparency(d){ let n=0; for(let i=3;i<d.length;i+=4){ if(d[i]<200 && ++n>200) return true; } return false; }

/* Contorno del frasco en cada fila de píxeles: [izquierda, derecha] o null.
   1) máscara de lo que no es fondo; 2) se cierran huecos chicos (vidrio transparente, reflejos)
   para que el frasco quede en una sola pieza; 3) se toma el cuerpo (la pieza más grande) más las
   piezas centradas arriba o abajo (tapas separadas por un cuello de vidrio); 4) se descartan las
   que cuelgan a los costados (cintas, etiquetas, asas), que harían un volumen falso. */
export function mainRuns(im){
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
/* Textura sin transparencias: dentro del tramo principal todo queda opaco y por fuera se extiende
   el color del borde. La forma la da la geometría, así el frasco nunca se ve hueco ni roto al girar.
   Los huecos de adentro (la abertura de un asa, vidrio que deja ver el fondo) primero toman el color
   más cercano de su fila y después se suavizan con los vecinos en todas las direcciones: quedan del
   color de lo que los rodea, sin rayas horizontales. */
export function solidify(im){
  const {data:d,w,h,runs}=im;
  // Píxeles que no sirven como color: los transparentes y los 3 px que los rodean. Ese borde trae
  // mezclado el fondo de la foto (blanco), aunque el recorte lo haya dejado opaco; si se usara para
  // rellenar huecos o extender los bordes, deja manchas y halos claros.
  const malo=new Uint8Array(w*h);
  for(let i=0;i<w*h;i++) if(d[i*4+3]<32) malo[i]=1;
  for(let pasada=2;pasada<=4;pasada++) for(let i=0;i<w*h;i++){
    if(malo[i]) continue;
    const x=i%w;
    if((x>0&&malo[i-1]===pasada-1)||(x<w-1&&malo[i+1]===pasada-1)||(i>=w&&malo[i-w]===pasada-1)||(i<w*h-w&&malo[i+w]===pasada-1)) malo[i]=pasada;
  }
  const ok=i=>!malo[i];
  let first=runs.findIndex(r=>r); if(first<0) return;
  let last=h-1; while(last>first && !runs[last]) last--;
  for(let y=first+1;y<last;y++) if(!runs[y]) runs[y]=runs[y-1];   // filas vacías en el medio: siguen la anterior
  const near=new Int32Array(w), huecos=[];
  for(let y=first;y<=last;y++){
    const [l,r]=runs[y], row=y*w;
    // color confiable más cercano dentro del tramo (izquierda y derecha)
    let lastOk=-1;
    for(let x=l;x<=r;x++){ if(ok(row+x)) lastOk=x; else huecos.push(row+x); near[x]=lastOk; }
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
  // suavizado de los huecos: cada píxel toma el promedio de sus 4 vecinos (ida y vuelta, varias pasadas)
  if(huecos.length){
    const pasadas=Math.min(60, 12+Math.round(Math.sqrt(huecos.length)));
    const paso=p=>{ const x=p%w, o=p*4; let r=0,g=0,b=0,n=0;
      if(x>0){ r+=d[o-4]; g+=d[o-3]; b+=d[o-2]; n++; }
      if(x<w-1){ r+=d[o+4]; g+=d[o+5]; b+=d[o+6]; n++; }
      if(p>=w){ const q=o-w*4; r+=d[q]; g+=d[q+1]; b+=d[q+2]; n++; }
      if(p<w*h-w){ const q=o+w*4; r+=d[q]; g+=d[q+1]; b+=d[q+2]; n++; }
      d[o]=r/n; d[o+1]=g/n; d[o+2]=b/n; };
    for(let k=0;k<pasadas;k++){
      if(k%2===0) for(let i=0;i<huecos.length;i++) paso(huecos[i]);
      else for(let i=huecos.length-1;i>=0;i--) paso(huecos[i]);
    }
  }
  // arriba y abajo del frasco se copia la fila del borde (evita bordes claros al filtrar la textura)
  for(let y=0;y<h;y++){ if(y>=first && y<=last) continue; const s=(y<first?first:last)*w*4; d.copyWithin(y*w*4, s, s+w*4); }
}

// Silueta: centro y medio ancho de cada fila, según el tramo principal
export function silhouette(im,R){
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

/* =====================================================================
   Ajustes por producto sobre las filas de la silueta ({cx, hw} por fila).
   Solo cambian el VOLUMEN: la foto del frente se proyecta según la posición,
   así que no se deforma; simplemente deja de verse lo recortado.
   opts (todos opcionales; con los valores por defecto no cambia nada):
   - recorteIzq / recorteDer  0–0.4   fracción del ancho total de la silueta que se
                                      descarta desde ese borde (asas, cintas, medallones).
                                      Con texturaCostado 'lado' no se descarta: marca la cara
                                      lateral de una foto de 3/4 que se usa como costado.
   - recorteArriba / recorteAbajo 0–0.15 fracción del alto del frasco cuyas filas toman
                                      el ancho de la primera fila sana (puntas por bisel)
   - simetria 'no' | 'auto' | 'izquierda' | 'derecha'  usa una mitad espejada sobre el eje
   Devuelve {rows, info}; info sirve para dibujar lo que se recortó (calibrador).
   ===================================================================== */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mediana = arr => { if (!arr.length) return 0; const s = [...arr].sort((x, y) => x - y); return s[s.length >> 1]; };

export function ajustarFilas(rowsIn, im, opts = {}) {
  const rows = rowsIn.map(r => ({ cx: r.cx, hw: r.hw }));
  const R = rows.length - 1;
  const valid = []; for (let i = 0; i <= R; i++) if (rows[i].hw >= 1) valid.push(i);
  const info = { eje: im.w / 2, top: 0, bot: R, corteIzqX: null, corteDerX: null, simetria: 'no', filasArriba: 0, filasAbajo: 0, filasOrig: rowsIn };
  if (valid.length < 3) return { rows, info };
  const top = valid[0], bot = valid[valid.length - 1], span = Math.max(1, bot - top);
  info.top = top; info.bot = bot;
  // eje: mediana del centro en el cuerpo (30 %–90 % del alto)
  info.eje = mediana(valid.filter(i => i >= top + span * .3 && i <= top + span * .9).map(i => rows[i].cx));

  // 1) recortes laterales
  const izq = clamp(+opts.recorteIzq || 0, 0, .4), der = clamp(+opts.recorteDer || 0, 0, .4);
  if (izq || der) {
    let L = Infinity, Rr = -Infinity;
    for (const i of valid) { L = Math.min(L, rows[i].cx - rows[i].hw); Rr = Math.max(Rr, rows[i].cx + rows[i].hw); }
    const ancho = Rr - L, xL = L + izq * ancho, xR = Rr - der * ancho;
    if (izq) info.corteIzqX = xL;
    if (der) info.corteDerX = xR;
    // texturaCostado 'lado': la franja marcada NO se saca del volumen (el frente queda igual a la foto);
    // solo se usa como textura real de los dos costados (ver pixelesCostado)
    if (opts.texturaCostado !== 'lado') for (const i of valid) {
      const l = Math.max(rows[i].cx - rows[i].hw, xL), r = Math.min(rows[i].cx + rows[i].hw, xR);
      if (r - l < 1) { rows[i].hw = 0; continue; }
      rows[i].cx = (l + r) / 2; rows[i].hw = (r - l) / 2;
    }
  }

  // 2) simetría: una mitad espejada sobre el eje
  let modo = opts.simetria || 'no';
  if (modo === 'auto') {
    // la mitad más "limpia": menos cambios bruscos de fila a fila (segunda diferencia)
    const aspereza = lado => {
      let s = 0; const ext = valid.map(i => rows[i].hw >= 1 ? (lado < 0 ? info.eje - (rows[i].cx - rows[i].hw) : (rows[i].cx + rows[i].hw) - info.eje) : 0);
      for (let k = 1; k < ext.length - 1; k++) s += Math.abs(ext[k - 1] - 2 * ext[k] + ext[k + 1]);
      return s;
    };
    modo = aspereza(-1) <= aspereza(1) ? 'izquierda' : 'derecha';
  }
  if (modo === 'izquierda' || modo === 'derecha') {
    info.simetria = modo;
    for (const i of valid) {
      if (rows[i].hw < 1) continue;
      const medio = modo === 'izquierda' ? info.eje - (rows[i].cx - rows[i].hw) : (rows[i].cx + rows[i].hw) - info.eje;
      rows[i].cx = info.eje; rows[i].hw = Math.max(0, medio);
    }
  }

  // 3) puntas arriba y abajo: esas filas toman el ancho de la primera fila sana
  const kA = Math.round(clamp(+opts.recorteArriba || 0, 0, .15) * span), kB = Math.round(clamp(+opts.recorteAbajo || 0, 0, .15) * span);
  if (kA > 0) { const ref = rows[top + kA]; for (let i = top; i < top + kA; i++) { rows[i].cx = ref.cx; rows[i].hw = ref.hw; } info.filasArriba = kA; }
  if (kB > 0) { const ref = rows[bot - kB]; for (let i = bot; i > bot - kB; i--) { rows[i].cx = ref.cx; rows[i].hw = ref.hw; } info.filasAbajo = kB; }
  return { rows, info };
}

/* =====================================================================
   Geometría y textura de costados, en números (sin Three.js), para poder
   armarlas en el Web Worker. botellas3d.js las envuelve en objetos de Three.
   ===================================================================== */
/* Volumen que se arma a partir de la foto.
   n = redondez de la sección (2 = círculo/elipse, 5 = rectángulo con bordes redondeados)
   d = profundidad relativa al ancho */
export const FORMAS = {
  cuadrado: { n: 5, d: .62 },
  redondo: { n: 2, d: 1 },
  cilindro: { n: 2, d: 1 },
  plano: { n: 5, d: .36 }
};
// Ángulo donde termina la cara de frente y empieza el costado (rad). Por defecto, donde el frasco ya dobló:
// la foto proyectada llega al 99 % del ancho, así que mirado de frente se ve exactamente la foto.
export const esquinaDe = (forma, esquina) => esquina || ((FORMAS[forma] || FORMAS.cuadrado).n <= 2 ? 1.40 : 1.35);
// Franja de la foto (fracción del medio ancho) que se usa, en espejo, para cada mitad del costado
export const FRANJA = .25;

function normales(pos, idx) {
  const nor = new Float32Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    nor[a] += nx; nor[a + 1] += ny; nor[a + 2] += nz;
    nor[b] += nx; nor[b + 1] += ny; nor[b + 2] += nz;
    nor[c] += nx; nor[c + 1] += ny; nor[c + 2] += nz;
  }
  for (let o = 0; o < nor.length; o += 3) { const l = Math.hypot(nor[o], nor[o + 1], nor[o + 2]) || 1; nor[o] /= l; nor[o + 1] /= l; nor[o + 2] /= l; }
  return nor;
}

/* Sólido en 4 caras + tapas, como arrays: {front, back, sides, caps}, cada uno {pos, uv, nor, idx}.
   - frente: la foto entera, estirada justo hasta las esquinas (no se arrastra hacia los costados)
   - atrás: foto de atrás, o la de frente espejada alrededor del centro de cada fila
   - costados: u = s (0 junto al frente, 1 junto a la parte de atrás), ver pixelesCostado */
export function geometriaFoto(rows, w, h, forma, depthOverride, esquina) {
  const R = rows.length - 1, k = 2 / h, F = FORMAS[forma] || FORMAS.cuadrado;
  const e = 2 / F.n, depth = depthOverride || F.d, PI = Math.PI;
  const se = th => { const s = Math.sin(th), c = Math.cos(th); return [Math.sign(s) * Math.pow(Math.abs(s), e), Math.sign(c) * Math.pow(Math.abs(c), e)]; };
  const A = esquinaDe(forma, esquina);   // ángulo donde termina la cara de frente (rad)
  // tiras: una o más franjas angulares con la misma malla
  const tiras = defs => {
    const nv = defs.reduce((n, d) => n + (R + 1) * (d.S + 1), 0), ni = defs.reduce((n, d) => n + R * d.S * 6, 0);
    const pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni);
    let v = 0, q = 0;
    for (const { t0, t1, S, u } of defs) {
      const col = []; for (let j = 0; j <= S; j++) col.push(se(t0 + (t1 - t0) * j / S));   // superelipse por columna, una sola vez
      const base = v;
      for (let i = 0; i <= R; i++) {
        const row = rows[i], y = (1 - i / R) * h * k, vv = 1 - i / R;
        for (let j = 0; j <= S; j++) {
          const sx = col[j][0], sz = col[j][1];
          pos[v * 3] = (row.cx + row.hw * sx - w / 2) * k; pos[v * 3 + 1] = y; pos[v * 3 + 2] = row.hw * depth * sz * k;
          uv[v * 2] = u(row, sx, j / S); uv[v * 2 + 1] = vv; v++;
        }
      }
      for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) {
        const a = base + i * (S + 1) + j, b = a + 1, c = a + S + 1, d = c + 1;
        idx[q++] = c; idx[q++] = d; idx[q++] = b; idx[q++] = c; idx[q++] = b; idx[q++] = a;
      }
    }
    // un grupo por tira (los costados usan uno para el derecho y otro para el izquierdo)
    const grupos = []; let ini = 0; for (const d of defs) { const c = R * d.S * 6; grupos.push({ start: ini, count: c }); ini += c; }
    return { pos, uv, idx, nor: normales(pos, idx), grupos };
  };
  // la foto se PROYECTA (u según la posición): mirado de frente, el frasco es exactamente la foto
  const front = tiras([{ t0: -A, t1: A, S: 36, u: (row, sx) => (row.cx + row.hw * sx) / w }]);
  const back = tiras([{ t0: PI - A, t1: PI + A, S: 36, u: (row, sx) => (row.cx - row.hw * sx) / w }]);
  const sides = tiras([
    { t0: A, t1: PI - A, S: 16, u: (row, sx, s) => s },          // costado derecho: s=0 junto al frente
    { t0: PI + A, t1: 2 * PI - A, S: 16, u: (row, sx, s) => s }  // costado izquierdo: s=0 junto a la parte de atrás
  ]);
  // tapas arriba y abajo (se ven al inclinar)
  let top = 0; while (top < R && rows[top].hw < 1) top++;
  let bot = R; while (bot > 0 && rows[bot].hw < 1) bot--;
  const N = 64, ring = []; for (let m = 0; m <= N; m++) ring.push(se(2 * PI * m / N));
  const pos = new Float32Array((N + 2) * 2 * 3), uv = new Float32Array((N + 2) * 2 * 2), idx = new Uint32Array(N * 2 * 3);
  let v = 0, q = 0;
  for (const [i, up] of [[top, true], [bot, false]]) {
    const row = rows[i], y = (1 - i / R) * h * k, vv = 1 - i / R, c0 = v;
    pos[v * 3] = (row.cx - w / 2) * k; pos[v * 3 + 1] = y; pos[v * 3 + 2] = 0; uv[v * 2] = row.cx / w; uv[v * 2 + 1] = vv; v++;
    for (const [sx, sz] of ring) {
      pos[v * 3] = (row.cx + row.hw * sx - w / 2) * k; pos[v * 3 + 1] = y; pos[v * 3 + 2] = row.hw * depth * sz * k;
      uv[v * 2] = (row.cx + row.hw * sx * .6) / w; uv[v * 2 + 1] = vv; v++;
    }
    for (let m = 1; m <= N; m++) { idx[q++] = c0; if (up) { idx[q++] = c0 + m; idx[q++] = c0 + m + 1; } else { idx[q++] = c0 + m + 1; idx[q++] = c0 + m; } }
  }
  const caps = { pos, uv, idx, nor: normales(pos, idx) };
  return { front, back, sides, caps };
}

/* Píxeles de la textura de los costados ({w, h, data} RGBA). Una foto de frente no muestra
   los costados, así que se arman con la misma foto:
   - 'foto' (por defecto): la foto real en espejo desde el borde hacia adentro. En la unión con el
     frente es la misma columna de píxeles (sin corte) y conserva todo el detalle vertical
     (costuras, bandas, anillos de la tapa), sin difuminar. A mitad del costado pasa a la franja
     del otro borde (que es la que continúa en la parte de atrás) con un fundido corto.
   - 'color': un tono por costado, tomado de una franja interior (más liso).
   - colorCostado '#rrggbb': fuerza ese color.
   El costado va de s=0 (unión con el frente, borde derecho de la foto) a s=1 (unión con la
   parte de atrás, que muestra el borde izquierdo de la foto). Vale igual para los dos costados. */
export function pixelesCostado(im, rows, aj = {}, info = null) {
  const { data, w, h } = im, R = rows.length - 1;
  if (aj.colorCostado && /^#[0-9a-f]{6}$/i.test(aj.colorCostado)) {
    const c = parseInt(aj.colorCostado.slice(1), 16), out = new Uint8ClampedArray(16);
    for (let p = 0; p < 4; p++) { out[p * 4] = c >> 16; out[p * 4 + 1] = (c >> 8) & 255; out[p * 4 + 2] = c & 255; out[p * 4 + 3] = 255; }
    return { w: 2, h: 2, data: out, liso: true };
  }
  const filaCx = new Float32Array(h), filaHw = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    const f = y / Math.max(1, h - 1) * R, i0 = Math.floor(f), i1 = Math.min(R, i0 + 1), t = f - i0;
    filaCx[y] = rows[i0].cx * (1 - t) + rows[i1].cx * t; filaHw[y] = rows[i0].hw * (1 - t) + rows[i1].hw * t;
  }
  // suma en out[o..o+2] el color interpolado en x (fila y) multiplicado por peso
  const muestra = (x, y, out, o, peso) => {
    x = Math.min(w - 1.001, Math.max(0, x)); const x0 = x | 0, f = x - x0, a = (y * w + x0) * 4, b = a + 4;
    out[o] += (data[a] * (1 - f) + data[b] * f) * peso;
    out[o + 1] += (data[a + 1] * (1 - f) + data[b + 1] * f) * peso;
    out[o + 2] += (data[a + 2] * (1 - f) + data[b + 2] * f) * peso;
  };
  if (aj.texturaCostado === 'color') {
    // tono dominante de una franja interior de cada borde, suavizado en vertical
    const lum = p => p[0] * .3 + p[1] * .59 + p[2] * .11, cols = [[], []], tmp = new Float32Array(3);
    for (let y = 0; y < h; y++) for (let j = 0; j < 2; j++) {
      const sg = j ? -1 : 1, m = [];
      for (let q = 0; q <= 8; q++) { tmp.fill(0); muestra(filaCx[y] + sg * filaHw[y] * (.62 + .24 * q / 8), y, tmp, 0, 1); m.push([tmp[0], tmp[1], tmp[2]]); }
      m.sort((p, r) => lum(p) - lum(r)); cols[j].push(m[3]);
    }
    const out = new Uint8ClampedArray(2 * h * 4);
    for (let y = 0; y < h; y++) for (let j = 0; j < 2; j++) {
      const acc = [0, 0, 0]; let n = 0;
      for (let q = -12; q <= 12; q++) { const c = cols[j][y + q]; if (c) { acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; n++; } }
      const o = (y * 2 + j) * 4; for (let z = 0; z < 3; z++) out[o + z] = acc[z] / n * .9; out[o + 3] = 255;
    }
    return { w: 2, h, data: out, liso: true };
  }
  // 'foto': el costado continúa la foto donde termina el frente (misma columna: sin corte) y sigue hacia
  // el borde y de vuelta hacia adentro, en espejo, a lo largo de una franja real (FRANJA). Así muestra el
  // material del frasco (costuras, bandas, vidrio tallado) sin estirar la última columna ni difuminar.
  // La mitad que mira hacia atrás hace lo mismo desde el borde izquierdo (lo que continúa en la parte de
  // atrás, que es la foto espejada). Las dos mitades se encuentran a mitad del costado con un fundido corto.
  const F = FORMAS[aj.forma] || FORMAS.cuadrado, A = esquinaDe(aj.forma, aj.esquina);
  // el borde extremo de la foto (sombra y vidrio comprimido) no se usa: el costado sigue el dibujo
  // real del frasco hacia adentro, así una torre o un frasco tallado continúa su patrón sin manchas
  const sxA = Math.pow(Math.abs(Math.sin(A)), 2 / F.n);
  const SW = 64, out = new Float32Array(SW * h * 4);
  const peso = new Float32Array(SW), pa = new Float32Array(SW), pb = new Float32Array(SW);
  for (let q = 0; q < SW; q++) {
    const s = q / (SW - 1), tt = Math.min(1, Math.max(0, (s - .44) / .12));
    peso[q] = tt * tt * (3 - 2 * tt);                       // 0 = mitad de adelante, 1 = mitad de atrás
    pa[q] = sxA - Math.min(s, .5) / .5 * FRANJA;      // desde donde termina el frente, hacia adentro (en espejo)
    pb[q] = sxA - Math.min(1 - s, .5) / .5 * FRANJA;  // ídem desde el borde izquierdo (atrás)
  }
  // Foto de 3/4: si se recortó una cara lateral que se ve en la foto (recorteIzq/Der), esa franja es el
  // costado REAL del frasco: se usa para los dos costados (s=0 junto al frente = la línea del corte,
  // s=1 = el borde exterior). En las filas donde no hay cara lateral (tapa más angosta) queda lo de siempre.
  let lado = null;
  if (info && info.filasOrig && (info.corteIzqX != null || info.corteDerX != null)) {
    const izq = info.corteIzqX != null, corte = izq ? info.corteIzqX : info.corteDerX, O = info.filasOrig;
    const ext = new Float32Array(h);
    for (let y = 0; y < h; y++) { const f = y / Math.max(1, h - 1) * R, r = O[Math.round(f)]; ext[y] = r && r.hw >= 1 ? (izq ? r.cx - r.hw : r.cx + r.hw) : NaN; }
    lado = { corte, ext, izq };
  }
  for (let y = 0; y < h; y++) {
    const cx = filaCx[y], hw = filaHw[y];
    const real = lado && Number.isFinite(lado.ext[y]) && (lado.izq ? lado.corte - lado.ext[y] : lado.ext[y] - lado.corte) > 2;
    for (let q = 0; q < SW; q++) {
      const o = (y * SW + q) * 4;
      if (real) { const s = q / (SW - 1); muestra(lado.corte + (lado.ext[y] - lado.corte) * (.04 + s * .92), y, out, o, 1); }
      else {
        if (peso[q] < 1) muestra(cx + hw * pa[q], y, out, o, 1 - peso[q]);
        if (peso[q] > 0) muestra(cx - hw * pb[q], y, out, o, peso[q]);
      }
      out[o + 3] = 255;
    }
  }
  return { w: SW, h, data: Uint8ClampedArray.from(out) };
}

/* Todo junto para un producto, a partir de la foto ya procesada (prepareImage o el worker):
   filas con ajustes + geometría + píxeles de los costados. */
export function armarDatosFoto(im, aj = {}, lados = null) {
  const R = Math.min(220, Math.max(80, Math.round(im.h / 5)));
  const { rows, info } = ajustarFilas(silhouette(im, R), im, aj);
  // con fotos reales de los costados: grosor medido de las fotos (si no se fijó a mano) y textura real
  let prof = aj.profundidad;
  const lado = lados && (lados.izq || lados.der);
  if (lado && prof == null) prof = profundidadDesdeLado(im, lado);
  const datos = { rows, info, geo: geometriaFoto(rows, im.w, im.h, aj.forma, prof, aj.esquina), costado: pixelesCostado(im, rows, aj, info), profundidad: prof };
  if (lado) { datos.costadoDer = pixelesLado(lados.der || lados.izq); datos.costadoIzq = pixelesLado(lados.izq || lados.der); }
  return datos;
}

/* Fotos reales de los costados (fotoIzq / fotoDer), ya sin fondo y recortadas al frasco (mainRuns +
   solidify). Se sacan con el frasco girado 90°: en la del costado derecho el frente queda a la izquierda
   de la foto y en la del izquierdo, a la derecha. Así, en las dos, x=0 es el borde que la geometría
   recorre primero (s=0): el frente en el costado derecho y la parte de atrás en el izquierdo. */
export function pixelesLado(lado) {
  const { data, w, h, runs } = lado, SW = 128, out = new Uint8ClampedArray(SW * h * 4);
  let ultimo = null;
  for (let y = 0; y < h; y++) {
    const run = runs[y] || ultimo; if (runs[y]) ultimo = runs[y];
    const l = run ? run[0] : 0, r = run ? run[1] : w - 1;
    for (let q = 0; q < SW; q++) {
      const x = l + (q / (SW - 1)) * (r - l), x0 = Math.min(w - 2, Math.max(0, x | 0)), f = Math.min(1, Math.max(0, x - x0));
      const a = (y * w + x0) * 4, b = a + 4, o = (y * SW + q) * 4;
      for (let c = 0; c < 3; c++) out[o + c] = data[a + c] * (1 - f) + data[b + c] * f;
      out[o + 3] = 255;
    }
  }
  return { w: SW, h, data: out };
}
// Grosor del frasco = ancho del costado / ancho del frente, medido en el cuerpo (30 %–90 % del alto)
export function profundidadDesdeLado(frente, lado) {
  const anchoEn = (im, t) => { const y = Math.min(im.h - 1, Math.round(t * (im.h - 1))), r = im.runs[y]; return r ? r[1] - r[0] + 1 : 0; };
  const k = [];
  for (let t = .3; t <= .9; t += .02) { const a = anchoEn(frente, t), b = anchoEn(lado, t) * (frente.h / lado.h); if (a > 0 && b > 0) k.push(b / a); }
  if (!k.length) return null;
  k.sort((x, y) => x - y);
  return Math.min(1, Math.max(.2, Math.round(k[k.length >> 1] * 100) / 100));
}

/* Foto con fondo liso → frasco con fondo transparente, recortado a su tamaño (con un margen chico).
   La usan el panel (al subir una foto) y la tienda (para fotos ya subidas con fondo blanco).
   Si la foto ya trae transparencia, solo recorta. Devuelve {data, w, h} o null si quedó vacía. */
export function quitarFondo(data, w, h, margen = .02) {
  if (!hasTransparency(data)) removeBackground(data, w, h);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const m = Math.round(Math.max(x1 - x0, y1 - y0) * margen);
  x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m);
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, out = new Uint8ClampedArray(bw * bh * 4);
  for (let y = 0; y < bh; y++) out.set(data.subarray(((y0 + y) * w + x0) * 4, ((y0 + y) * w + x1 + 1) * 4), y * bw * 4);
  return { data: out, w: bw, h: bh };
}
