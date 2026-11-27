/* =====================================================================
   GRINGO PERFUMERÍA: procesamiento de fotos para el 3D, fuera del hilo principal.
   Hace lo mismo que prepareImage() de botellas3d.js (descargar, achicar, quitar
   fondo si hace falta, recortar al frasco, contorno y textura opaca), así la
   página no se traba mientras se arman los frascos (en celulares tarda 100–400 ms
   por foto). Usa las mismas funciones de js/silueta.js.
   Recibe {id, src (URL absoluta), max, aj?}; devuelve {id, ok, w, h, data, original, runs, ms, datos?}.
   Con aj (ajustes del producto) también arma filas, geometría y costados (datos).
   ===================================================================== */
import { removeBackground, hasTransparency, mainRuns, solidify, armarDatosFoto } from './silueta.js';

self.onmessage = async e => {
  const { id, src, max, aj } = e.data;
  try {
    const res = await fetch(src, { mode: 'cors' });
    if (!res.ok) throw new Error('no se encontró la imagen ' + src);
    const bmp = await createImageBitmap(await res.blob());
    const t0 = performance.now();
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * s)), h = Math.max(1, Math.round(bmp.height * s));
    const c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(bmp, 0, 0, w, h); bmp.close();
    const d = x.getImageData(0, 0, w, h).data;
    if (!hasTransparency(d)) removeBackground(d, w, h);
    // recorte al frasco
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) if (d[(y * w + xx) * 4 + 3] > 128) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) throw new Error('la foto quedó vacía al quitar el fondo: ' + src);
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, data = new Uint8ClampedArray(bw * bh * 4);
    for (let y = 0; y < bh; y++) data.set(d.subarray(((y0 + y) * w + x0) * 4, ((y0 + y) * w + x1 + 1) * 4), y * bw * 4);
    const original = new Uint8ClampedArray(data);
    const im = { data, w: bw, h: bh };
    im.runs = mainRuns(im);
    solidify(im);
    const transferir = [data.buffer, original.buffer];
    let datos = null;
    if (aj) {
      datos = armarDatosFoto(im, aj);
      for (const g of Object.values(datos.geo)) transferir.push(g.pos.buffer, g.uv.buffer, g.nor.buffer, g.idx.buffer);
      transferir.push(datos.costado.data.buffer);
    }
    const ms = performance.now() - t0;
    self.postMessage({ id, ok: true, w: bw, h: bh, data: data.buffer, original: original.buffer, runs: im.runs, ms, datos }, transferir);
  } catch (err) {
    self.postMessage({ id, ok: false, error: err.message || String(err) });
  }
};
