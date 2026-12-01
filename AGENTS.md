# AGENTS.md: contexto del proyecto para asistentes de IA

> Leé este archivo entero antes de tocar código. Describe qué es el proyecto, cómo está armado y qué reglas pidió el cliente.

## Qué es

Tienda online de **Gringo Perfumería** (www.gringoperfumeria.com), que vende **solo perfumes**, en su mayoría árabes, de muchas marcas. Hay una sola categoría; las marcas son el eje de navegación.

- Lo desarrolla Elias (desarrollador freelance, Córdoba, Argentina) para un cliente.
- La referencia visual fue una tienda tipo "Parfumerie": header con buscador, menú en mayúsculas, banner con flechas, franja de marcas, filtros a la izquierda, grilla de tarjetas y cajón "Mi bolsa".
- **Requisito central del cliente:** los perfumes **giran en 3D a partir de sus fotos reales**, en PC y en celular.

## Stack

- HTML, CSS y JavaScript sin frameworks ni build.
- **Three.js 0.170.0** por CDN (jsdelivr), mapeado con `<script type="importmap">` en `index.html`.
- Fuentes de Google Fonts: Bodoni Moda (títulos), Instrument Sans (texto) y Reem Kufi (palabra árabe decorativa del banner).
- Se sirve como sitio estático (Netlify). En local: `npm run dev` (usa `npx serve`) o Live Server.
  - **No funciona por `file://`**: los módulos ES y el `getImageData` de las fotos lo bloquean. En ese caso la tienda funciona igual pero sin 3D.
- **Supabase** como backend (base Postgres, Auth y Storage). La tienda lo lee con `fetch` directo a la API REST (sin librería). El panel usa `@supabase/supabase-js@2.45.4` por CDN (jsdelivr, `+esm`).
  - Sin `js/config.js` completo, todo funciona en **modo local** con `js/catalogo.js`.

## Mapa de archivos

| Archivo | Qué hace |
|---|---|
| `index.html` | Estructura: anuncio, header, menú, banner (`#hero`), franja de marcas, catálogo (`#filters`, `#grid`), beneficios, footer, cajón `#bag`, modales (`#pModal` producto, `#aModal` "Tu aroma", `#oModal` datos del pedido, `#dModal` pedido enviado), toast, botón de WhatsApp. |
| `css/estilos.css` | Todos los estilos. Tokens en `:root`. Breakpoints en 1180, 900 y 760 px. Respeta `prefers-reduced-motion`. |
| `js/config.js` | `window.GRINGO_CONFIG = {supabaseUrl, supabaseAnon}`. Vacío = modo local. |
| `js/datos.js` | Arranque. Con Supabase: trae `productos` (visibles), `banner` (activos) y `tienda`, los convierte al formato de `catalogo.js`, guarda una copia en `localStorage` (`gringo-datos-v1`) por si la base no responde, y expone `window.GringoDB.guardarPedido()`. Sin Supabase: carga `catalogo.js`. Después carga `app.js` y recién al terminar `botellas3d.js`. |
| `js/catalogo.js` | Datos del **modo local**: `window.CATALOGO`, `window.HERO` y `window.TIENDA`. Con Supabase no se usa (los datos se manejan desde el panel). |
| `admin/` | Panel del dueño (`index.html`, `admin.css`, `admin.js`, módulo ES). Secciones por hash: `#pedidos`, `#productos`, `#banner`, `#tienda`. Usa `<dialog>` para editores y confirmaciones. |
| `supabase/` | `1-esquema.sql` (tablas, RLS, bucket `fotos`, función `ajustar_precios`), `2-datos-iniciales.sql` (generado desde `catalogo.js`), `3-admin.sql` (dar permiso al dueño), `4-ajustes-3d.sql` (columnas de ajuste del 3D para bases creadas antes), `6-ajustes-fotos.sql` (generado con `npm run ajustes-fotos`: deja en la base la foto y todos los ajustes 3D de cada perfume igual que en `catalogo.js`), `5-permisos.sql` (GRANT a `anon`/`authenticated`: los proyectos nuevos de Supabase no abren las tablas solos). Las instalaciones nuevas ya traen las dos cosas en `1-esquema.sql`. |
| `js/app.js` | Interfaz (IIFE, script clásico). Normaliza el catálogo, maneja filtros, búsqueda, orden, favoritos y bolsa (`localStorage`), modales, banner y toasts. **Tiene que funcionar sin el 3D.** Expone `window.Gringo`. |
| `js/botellas3d.js` | Módulo ES con Three.js. Arma los frascos (desde foto, `.glb` o genéricos) y dibuja la grilla, el banner y el visor 360°. Expone `window.Gringo3D` y exporta la sección A para el calibrador. |
| `calibrar.html` + `js/calibrar.js` + `css/calibrar.css` | **Calibrador del 3D** (uso interno). Ver "Calibrador". |
| `js/silueta.js` | Cuentas del 3D desde la foto (puras, sin DOM): fondo, contorno, textura opaca, silueta, ajustes, geometría y costados. |
| `js/foto3d.worker.js` | Web Worker que procesa cada foto con `silueta.js` fuera del hilo principal. |
| `js/botellas3d.antes.js` | Versión anterior guardada como referencia. No se usa ni se borra. |
| `tools/` | `auditar-fotos.mjs` (`npm run auditar`), `generar-datos-iniciales.mjs` (`npm run datos-iniciales`), `observaciones.json` (notas manuales de fotos). |
| `fotos/` | Fotos de productos. Convención de nombre: `<id>.png` y `<id>-atras.png`. Ver `fotos/LEEME.md`. |
| `modelos/` | Modelos `.glb` opcionales. |

### Contrato entre app.js y botellas3d.js

- `window.Gringo` (lo define `app.js`): `products`, `byId`, `openProduct(id)`, `suppressClick()`, `viewerReady(id)`, `viewerInteracted()`, `on3DReady()`.
- `window.Gringo3D` (lo define `botellas3d.js`): `refresh()` (después de re-renderizar la grilla), `openViewer(id)`, `closeViewer()`, `setHeroSlide(ids, instant)`, `thumb(id)`.
- Cada tarjeta tiene `.well[data-id]` con un `<canvas class="bottle-canvas">` y un `.fallback` (foto estática o frasco SVG). Cuando el 3D de esa tarjeta está listo, `botellas3d.js` le agrega la clase `.ready`; el CSS entonces oculta el fallback y muestra el canvas.

## Base de datos (Supabase)

| Tabla | Contenido | Quién lee / escribe (RLS) |
|---|---|---|
| `productos` | Columnas en snake_case: `precio_anterior`, `foto_atras`, `foto_izq`, `foto_der`, más `agotado`, `visible`, `orden`. `datos.js` las pasa a camelCase (`precioAnterior`, `fotoAtras`). | Público lee solo `visible`; admin todo. |
| `banner` | `titulo`, `texto`, `boton`, `filtro` (jsonb, mismo formato que `HERO.filtro`), `perfumes` (text[]), `orden`, `activo`. | Público lee `activo`; admin todo. |
| `tienda` | Una sola fila (`id=1`) con `datos` jsonb = mismo objeto que `window.TIENDA`. | Público lee; admin escribe. |
| `pedidos` | Código `GP-XXXXXX`, datos del cliente, `items` (jsonb), totales, `estado`, `notas_admin`. | Público **solo inserta** (con `estado='nuevo'`); admin lee, edita y borra. |
| `admins` | `user_id` de los usuarios que pueden editar. `es_admin()` la consulta. | Cada usuario ve su propia fila. |

- Fotos y `.glb` en el bucket público `fotos`, ruta `productos/<timestamp>-<random>-<nombre>.<ext>`. El panel las achica a 1400 px y las pasa a WebP antes de subirlas. Solo admin sube o borra.
- `botellas3d.js` carga las imágenes con `crossOrigin='anonymous'`; sin eso, `getImageData` falla con fotos de Storage.
- El pedido se guarda con `fetch(..., {keepalive:true})` sin esperar respuesta: WhatsApp se abre igual aunque la base falle.
- Freno contra pedidos falsos (trigger `limitar_pedidos`): máximo 3 pedidos por teléfono cada 10 minutos (compara solo los dígitos) y 20 en total por minuto. La fecha `creado` la pone la base. Si se pasa, el pedido no se guarda en el panel pero el cliente igual llega a WhatsApp.
- En Storage, borrar o reemplazar un archivo necesita también la regla de lectura (`admin ve fotos`).
- Si se agrega un campo al producto: columna en `1-esquema.sql` (con `alter table ... add column if not exists`), mapeo en `toProduct()` de `datos.js`, normalización en `app.js` y campo en el editor de `admin.js`.

## Modelo de datos (`js/catalogo.js`)

```js
{
  id:'lattafa-khamrah',       // único, kebab-case. Se usa como nombre de las fotos.
  marca:'Lattafa',
  nombre:'Khamrah',
  ml:100,                     // o null
  precio:0,                   // en ARS, entero. 0 = "Precio a confirmar".
  genero:'Unisex',            // 'Femenino' | 'Masculino' | 'Unisex' | null
  foto:'',                    // 'fotos/lattafa-khamrah.png'
  // opcionales:
  fotoAtras:'', fotoIzq:'', fotoDer:'' /* costados reales, opcionales */, forma:'cuadrado' /* | 'redondo' | 'plano' */, profundidad:null /* 0.2–1 */,
  // ajustes del 3D (ver "Ajustes por producto"): esquina, recorteIzq, recorteDer, recorteArriba, recorteAbajo,
  // simetria, texturaCostado, colorCostado, fotoEstado, fotoNota
  modelo:'' /* 'modelos/x.glb' */, precioAnterior:0, nuevo:false,
  familia:null /* 'Gourmand' | 'Ámbar y especias' | 'Amaderado y oud' | 'Fresco y cítrico' | 'Floral' | 'Almizclado' */,
  notas:null /* {salida:[], corazon:[], fondo:[]} */,
  frasco:null /* para forzar el frasco genérico: {body, cap, capColor, glass, liquid, dark} */
}
```

`app.js` lo normaliza a nombres internos en inglés (`brand`, `name`, `price`, `old`, `gender`, `family`, `notes`, `isNew`, `b`). Si no hay `frasco`, `autoBottle()` elige forma y color del frasco genérico según el nombre.

Comportamientos que dependen de los datos:
- El botón **"Tu aroma"** y el filtro de familia aparecen solo si al menos 6 productos tienen `familia`.
- **Novedades** y **Ofertas** se ocultan del menú si ningún producto tiene `nuevo` o `precioAnterior`.
- Con `precio:0`, las tarjetas y el modal dicen "Precio a confirmar" y no se muestra "Precio sin impuestos nacionales".

## Cómo funciona el 3D desde la foto

Archivos:
- `js/silueta.js`: **todas las cuentas**, funciones puras sin DOM ni Three.js. Las usan la tienda, el worker y la auditoría (Node), así los tres miden exactamente lo mismo.
- `js/foto3d.worker.js`: Web Worker de módulo que hace todo el procesamiento fuera del hilo principal (en celulares tarda 100–400 ms por foto; en el hilo principal quedan ~1 ms).
- `js/botellas3d.js`, sección A (a nivel de módulo, exportada para el calibrador): envuelve los números en objetos de Three (`BufferGeometry`, `DataTexture`, material). Si no hay `OffscreenCanvas` o workers de módulo, hace lo mismo en el hilo principal con `prepareImage()`.

Pasos (en `silueta.js`):
1. Procesar la foto (una vez por foto, cacheada): reducir a 1200 px de lado mayor (900 con poca memoria); si no trae transparencia, `removeBackground()`; recortar al frasco.
2. `mainRuns()`: **contorno** por fila. Cierra huecos chicos (vidrio), se queda con el cuerpo más las piezas centradas arriba o abajo (tapas) y descarta lo que cuelga a los costados.
3. `solidify()`: textura **opaca**. Los transparentes y los 3 px que los rodean no se usan como color (traen mezclado el fondo blanco de la foto); los huecos de adentro se rellenan con el color de alrededor y se suavizan en todas las direcciones; por fuera del contorno se extiende el color del borde. Sin `alphaTest`: la forma la da la geometría, así que el frasco no puede verse hueco al girar.
4. `silhouette()` (~80–220 filas, centro y medio ancho, mediana) → `ajustarFilas()` con los **ajustes del producto** (ver tabla).
5. `geometriaFoto()`: sólido en 4 caras + tapas. Sección **superelipse** según `FORMAS` (`n=2` redondo, `n=5` rectángulo redondeado; profundidad = ancho × `d`). El frente lleva la foto **proyectada** (la coordenada de la textura sigue la posición), hasta el ángulo `esquina`: mirado de frente, el frasco es exactamente la foto, sin deformar; atrás, `fotoAtras` o la de frente espejada alrededor del centro de cada fila.
6. `pixelesCostado()`: textura de los costados. Por defecto (`'foto'`) continúa la foto donde termina el frente (misma columna, sin corte), sigue hasta el borde y vuelve en espejo por una franja real (`FRANJA`), así conserva el detalle vertical (costuras, bandas, vidrio tallado) sin estirar la última columna. Con `'lado'` (fotos de 3/4) la franja marcada con `recorteIzq`/`recorteDer` NO se corta del frente: se usa como textura real de los dos costados (ej. el vidrio lateral del Amber Oud Gold). Con `'color'` es un tono liso por costado; con `colorCostado` un color fijo.
6b. **Fotos de los costados** (`fotoIzq`/`fotoDer`, columnas `foto_izq`/`foto_der` de `10-fotos-costados.sql`): si hay al menos una, cada costado usa su foto real (`pixelesLado()`, cada fila se estira de borde a borde) en vez de `pixelesCostado()`, y si `profundidad` está vacía se mide sola comparando anchos (`profundidadDesdeLado()`). Si hay una sola, sirve para los dos lados. Este camino no usa el worker. Cómo sacarlas: frasco en el centro, cámara a la altura del medio, a la misma distancia que la de frente, girando el frasco 90° (el izquierdo es el que se ve con el frente del frasco hacia la derecha de la foto, el derecho al revés), fondo liso y sin recortar la tapa ni la base. Primer caso: Amber Oud Gold Edition.
7. Material `MeshPhysicalMaterial` con la foto como `map` y `emissiveMap` (0.74) + `clearcoat`. Todo se escala a 2 unidades de alto con sombra suave (`finalize()`).

Prioridad por producto: `modelo` (.glb) → `foto` → frasco genérico. Si la foto falla, la tarjeta queda con la imagen estática y aparece un `console.warn` `[Gringo 3D]`.

### Ajustes por producto (opcionales; vacíos = como siempre)

| catálogo | base | rango | qué hace |
|---|---|---|---|
| `forma` | `forma` | cuadrado / redondo / plano | sección del volumen |
| `profundidad` | `profundidad` | 0.2–1 | grosor de costado (null = según la forma) |
| `esquina` | `esquina` | 0.6–1.5 rad | dónde termina la foto proyectada del frente y empieza el costado (null: 1.40 redondo, 1.35 resto: la foto llega al 99 % del ancho y de frente se ve igual a la foto) |
| `recorteIzq` / `recorteDer` | `recorte_izq` / `recorte_der` | 0–0.4 | fracción del ancho de la silueta que sale del **volumen** desde ese borde (asas, cintas, medallones). La foto del frente no se deforma |
| (fotos en 3/4) | | | Si la foto muestra también un costado del frasco, `recorteIzq`/`recorteDer` con el ancho de esa cara: el frente queda solo con la cara de frente y **la franja recortada se usa como textura real de los costados** (`pixelesCostado` con `info.filasOrig`). Ej.: Noble Blush 0.32, Iconic 0.25, Dubai Night 0.17, Aqua Dubai 0.12 |
| `recorteArriba` / `recorteAbajo` | `recorte_arriba` / `recorte_abajo` | 0–0.15 | fracción del alto cuyas filas toman el ancho de la primera fila sana (puntas por bisel) |
| `simetria` | `simetria` | no / auto / izquierda / derecha | usa una mitad de la silueta espejada (`auto`: la mitad con menos saltos) |
| `texturaCostado` | `textura_costado` | foto / color | costados con la foto real (defecto) o tono liso |
| `colorCostado` | `color_costado` | `#rrggbb` | fuerza el color de los costados |
| `fotoEstado` / `fotoNota` | `foto_estado` / `foto_nota` | ok / ajustada / reemplazar + texto | estado de la revisión de la foto |

Llegan de punta a punta: `catalogo.js` → normalización en `app.js` → `datos.js` (columnas de Supabase, `supabase/4-ajustes-3d.sql`) → editor del panel (sección "Ajuste del 3D"). `ajustesDe(p)` en `botellas3d.js` completa los valores por defecto.

### Calibrador (`calibrar.html`)
- Uso interno para dejar cada frasco fiel a la foto. Abrí `http://localhost:5173/calibrar.html` (o desde el panel: editor del perfume → Ajuste del 3D → "Abrir en el calibrador"). Un perfume puntual: `calibrar.html#id=<id>`.
- Muestra 6 vistas fijas (0°, 45°, 90°, 135°, 180° y desde arriba), un visor grande que se gira arrastrando (vertical = inclinar, doble clic = frente), y la foto con la silueta que usa el 3D (verde), la detectada sin ajustes (gris punteado), lo que sale del volumen (rojo) y la franja que usan los costados (azul).
- Controles para todos los ajustes con vista previa en vivo (la foto se procesa una vez; se rearman filas, geometría y costados). Filtro por semáforo de la auditoría y "Sin revisar" (sin `fotoEstado`).
- **Sugerido** carga `sugerido` de `tools/auditoria.json`; **Por defecto** vuelve a los valores de fábrica; **Siguiente pendiente** salta al próximo sin revisar.
- **Guardar**: con Supabase hace `update` de las columnas de ajuste (solo administradores, misma sesión que `/admin`; sin sesión o sin permiso, no abre). Sin Supabase solo abre en `localhost`, anota los cambios en el navegador y ofrece copiar la línea o descargar `catalogo.js` con todos los cambios aplicados.
- No duplica lógica: importa `fotoProcesada`, `filasDe`, `buildPhotoGeometry`, `sideTexture`, `photoMaterial`, `finalize`, `makeRenderer`, `studio`, `nuevoFrasco` y `piezasFoto` de `botellas3d.js`, y `silhouette`, `esquinaDe`, `FORMAS`, `FRANJA` de `silueta.js`. Misma cámara, luces y fondo que el visor de la tienda.

### Fotos y herramientas
- Las fotos de `fotos/` vienen recortadas con IA (fondo transparente). En la zona de la tapa (30 % de arriba) los huecos quedan transparentes (abertura de asas); en el cuerpo, los huecos de vidrio quedan opacos con su color real.
- `npm run auditar` → `tools/auditoria.json`, `REVISION-FOTOS.md` y `tools/auditoria-hoja.png` (duplicados, resolución, silueta, forma sugerida y parámetros sugeridos por foto). No toca datos.
- `npm run datos-iniciales` regenera `supabase/2-datos-iniciales.sql` desde `catalogo.js` (con los ajustes).
- Diagnóstico: `?debug3d` en la URL habilita `window.__setAngle(rad)` en el visor (fija el ángulo; `null` vuelve a girar) y guarda tiempos en `window.__tiempos3d` (procesamiento, en el worker) y `window.__hilo3d` (hilo principal). Revisar siempre varios ángulos: los problemas aparecen al girar.

Rendimiento: un único `WebGLRenderer` dibuja todas las tarjetas visibles (`IntersectionObserver`) y copia cada cuadro a su canvas 2D. Los frascos se crean cuando la tarjeta aparece. Si el render tarda, la grilla baja sola los cuadros por segundo (`grid.skip`). El banner y el visor usan su propio renderer (3 contextos WebGL en total). Cada foto se procesa una sola vez.

## Reglas del cliente y de diseño

- **No mostrar "cuotas sin interés" en ningún lado.** El cliente lo pidió explícitamente.
- **Sin cuentas de usuario ni pago online.** El cliente arma la bolsa, toca "Completar pedido", carga nombre, apellido, teléfono, entrega (envío a domicilio o retiro en el local), dirección, forma de pago (transferencia, Mercado Pago o efectivo) y comentarios, y se abre WhatsApp al número de `TIENDA.whatsapp` con el pedido armado. El pago y el envío se coordinan por ese chat. Los datos del cliente (menos los comentarios) se guardan en `localStorage` (`gringo-cliente`) para la próxima compra. Al enviar, la bolsa se vacía.
- Textos en español rioplatense, con voseo ("buscás", "tocá"), en oraciones normales y sin relleno. Moneda: `$ 68.000` (formato es-AR, con espacio duro después del `$`).
- Paleta (`:root`): oud `#1E1713` (tinta), azafrán `#A97C37` (detalles), rosa de Taif `#8E2C3A` (ofertas), escenario oscuro del banner `#1C1511`, fondo de los frascos `#F1EEEA`.
- El 3D es el elemento protagonista; el resto se mantiene sobrio.
- Accesibilidad: foco visible, Escape cierra modales y cajones, el foco queda atrapado en los modales, `prefers-reduced-motion` frena las animaciones de la interfaz. **Los frascos giran siempre** (pedido del cliente): con reducir movimiento giran más lento (0.3 rad/s) y no aceleran con el mouse.
- **Dos formas de ver la tienda** (`TIENDA.vista`, panel → Tienda → "Cómo se ven los perfumes"): `'3d'` (por defecto, frascos 3D que giran) o `'fotos'` (fotos fijas: `datos.js` no carga `botellas3d.js`, pone la clase `vista-fotos` en `<html>` y la tienda usa las imágenes estáticas; las fotos del banner abren la ficha). Se guarda en `tienda.datos` (jsonb), no necesita SQL.
- **En el banner los frascos 3D quedan quietos y de frente** (pedido del cliente); en la grilla y en la ficha giran.
- Cambio foto → 3D en las tarjetas: `alinearFoto()` ubica la foto exactamente donde va el frente del 3D (con la misma sombra), el 3D arranca de frente, aparece con fundido de .5 s y recién después gira. Los frascos se preparan 900 px antes de entrar en pantalla.
- **Fotos subidas desde el panel:** al subirlas se les quita el fondo liso y se recortan al frasco (`quitarFondo` de `silueta.js`). Las que ya estaban subidas con fondo blanco se limpian en la tienda al mostrarse (`limpiarFoto` en `app.js`, solo para URLs de Supabase, `data-limpiar`).
- **Moneda por producto** (`moneda`: `'ARS'` por defecto | `'USD'`, columna de `supabase/9-moneda.sql`): se elige en el editor del panel; la tienda muestra `US$`, la bolsa y el WhatsApp suman por moneda (`$ 68.000 + US$ 230`) y el envío gratis cuenta solo pesos. El filtro de precio es en pesos (los productos en dólares no entran si hay un rango).
- **Acordes (barras de colores):** si un perfume de la base tiene notas pero no `acordes`, `datos.js` los toma del respaldo `FALLBACK_NOTAS`; `npm run acordes` genera `supabase/8-acordes.sql` para cargarlos en la base sin tocar las notas editadas. Los perfumes nuevos los carga el dueño en el campo "Acordes principales" del editor.
- **Historial / botón "atrás":** cada ventana (fichas y demás modales, bolsa, filtros del celular) suma un paso al historial (`historialAbrir`/`historialCerrar` en `app.js`); "atrás" la cierra en vez de salir del sitio. Pasar de una ventana a otra (ficha → bolsa → pedido) reemplaza el paso, así un solo "atrás" vuelve a la tienda. La ficha pone `#p=<id>` en la dirección: ese link abre la tienda con el perfume (sirve para compartir). Al cerrar desde código sin tocar el historial, pasar `true` (`closeModal(id,true)`, `closeBag(true)`).
- **Logo del cliente:** `img/logo-negro.png` (fondos claros) e `img/logo-blanco.png` (pie y panel, fondos oscuros).
- No agregar frameworks ni pasos de build sin que Elias lo pida.
- Probar siempre en desktop y en móvil (390 px de ancho).

## Datos del cliente: cosas a revisar

- **Precios:** todos en `0` a propósito, hasta que el cliente confirme.
- **Hawas Fire 100 ml** aparece dos veces en la lista del cliente ($81.000 y $77.000). Están como `rasasi-hawas-fire` y `rasasi-hawas-fire-2`. Hay que preguntar si es un duplicado.
- **Xerjoff Erba Pura** vino en USD (230 USD).
- Nombres corregidos de la lista: "Oddysey" → "Odyssey" y "Odyssey home" → "Odyssey Homme".
- `genero` se completó solo donde el nombre o el producto lo dejan claro; el resto está en `null`.
- `familia` y `notas` están vacías para no inventar datos. Cuando se carguen, vuelve a aparecer "Tu aroma".
- El banner (`window.HERO`) usa Asad Elixir, Khamrah, Yara Elixir, la línea Odyssey, CDN Intense y Hawas for Him. Se cambia por `id`.

### Más reglas

- **Todo lo del negocio lo maneja el dueño desde el panel**: productos, precios, stock, fotos, banner, WhatsApp, contacto, texto del pie, envíos, entregas, cambios, garantías, medios de pago y código de descuento. No escribir esos datos fijos en el HTML ni en `app.js`. Texto vacío = la línea no se muestra.
- Productos con `agotado`: se ven con "Sin stock", van al final y no se pueden agregar a la bolsa (si ya estaban, se sacan al cargar).
- Ya no es una demo: no dejar textos ni funciones de prueba. Sin newsletter (no hay backend).
- Si `TIENDA.whatsapp` está vacío, el botón verde se oculta y el formulario dice "Por el momento no podemos recibir pedidos" (el aviso técnico va a la consola).

## Pendientes

1. Crear el proyecto de Supabase y conectarlo (pasos en el README).
2. Que el dueño cargue precios reales desde el panel. WhatsApp de pedidos: 5493516774389 (ya cargado en `catalogo.js`); Instagram: @gringoperfumeria.
   - Fotos: 86 de 87 cargadas en `fotos/<id>.webp` (ya incluidas en `2-datos-iniciales.sql`). Falta **Bharara King EDP 150 ml** (se ve con frasco genérico). Las de Odyssey Limoni y King Parfum las sumó Elias en `fotos/originales/` con su nombre comercial; se copiaron con el id (los archivos originales quedan como estaban).
   - Las 84 fotos se recortaron con IA (modelo ISNet) y quedaron como WebP con fondo transparente; los huecos encerrados (vidrio) quedan opacos con el color real. Her Confession, Pride Pisa y Spectre Ghost se recortaron antes a la zona del frasco (traían caja o frutas). Las originales están en `fotos/originales/` (no las usa la tienda; se pueden borrar antes de publicar).
   - Fotos repetidas: 9PM y 9PM Night Out son la misma imagen; Nitro Red y Nitro Red Intensely también. Conseguir la propia de cada uno.
   - `forma` cargada según cada foto: `redondo` para las líneas Odyssey y Yara, Asad, Confidential Gold, Opulent Dubai, Teriaq Intense, Qimmah, Eclaire y Momento; `plano` para Fakhar Men.
3. Confirmar con el dueño los textos de envíos, entregas, cambios y garantía (hoy son provisorios).
4. Páginas de ayuda (cómo comprar, envíos, cambios, preguntas frecuentes): se sacaron del footer hasta tener los textos del cliente.
5. SEO: metadatos Open Graph y datos estructurados `Product` cuando haya precios.

## Cómo probar

```bash
npm run dev     # http://localhost:5173
```

Para probar el 3D con fotos: poné una foto en `fotos/`, cargá su ruta en el campo `foto` de un producto y recargá. En la consola no tiene que aparecer ningún `[Gringo 3D]` con error.

Diagnóstico del 3D: abrí `http://localhost:5173/?debug3d`, abrí un perfume y en la consola `__setAngle(Math.PI/2)` fija el ángulo del visor (`__setAngle(null)` vuelve a girar). Revisá siempre varios ángulos (0°, 45°, 90°, 135°, 180°, 270°): los problemas aparecen al girar, no de frente.

Panel: `http://localhost:5173/admin/`. Necesita `js/config.js` completo y un usuario en la tabla `admins`.

## Cambios en la base (regla)

Cualquier columna, regla o permiso nuevo va en `supabase/actualizar-base.sql` (idempotente, sin tocar datos) y también en `1-esquema.sql`. Al hacerlo, subir el número de `version_base()` en los dos archivos y `VERSION_BASE` en `admin/admin.js`: el panel avisa al dueño si su base quedó atrás. Al entregar, recordarle correr `actualizar-base.sql`.
