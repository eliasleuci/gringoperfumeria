/* =====================================================================
   CATÁLOGO DE GRINGO PERFUMERÍA (modo local)
   Con Supabase conectado (js/config.js), los productos se manejan desde el
   panel /admin y este archivo no se usa. Sirve para trabajar sin conexión y
   como origen de supabase/2-datos-iniciales.sql.

   Campos de cada perfume:
   - id         Identificador único (minúsculas y guiones). No repetir.
   - marca      Tal como se muestra en la tienda.
   - nombre     Nombre del perfume.
   - ml         Número (100) o null si no se sabe.
   - precio     En pesos y sin puntos (68000). 0 = se muestra "Precio a confirmar".
   - genero     'Femenino' | 'Masculino' | 'Unisex' | null (sin definir).
   - foto       Ruta a la foto de frente. Ej: 'fotos/lattafa-khamrah.png'
                Vacío ('') = se muestra un frasco 3D genérico.
   Opcionales:
   - fotoAtras      Foto de la parte de atrás (mejora el giro de 360°).
   - forma          'cuadrado' (por defecto) | 'redondo' | 'plano'.
                    Define el volumen 3D que se arma a partir de la foto.
   - profundidad    0.2 a 1. Ajuste fino de qué tan "grueso" es el frasco.
   - modelo         Ruta a un modelo 3D real (.glb). Si está, se usa en vez de la foto.
   - precioAnterior Precio tachado (para ofertas).
   - nuevo          true = etiqueta "Nuevo" y aparece en Novedades.
   - familia        'Gourmand' | 'Ámbar y especias' | 'Amaderado y oud' |
                    'Fresco y cítrico' | 'Floral' | 'Almizclado'
   - notas          { salida:[...], corazon:[...], fondo:[...] }
   ===================================================================== */

window.CATALOGO = [
  // --- Xerjoff / Moschino ---
  {id:'xerjoff-erba-pura', marca:'Xerjoff', nombre:'Erba Pura', ml:null, precio:0, genero:'Unisex', foto:'fotos/xerjoff-erba-pura.webp', forma:'redondo', recorteArriba:0.03}, // el cliente lo pasó en USD (230 USD)
  {id:'moschino-toy-boy', marca:'Moschino', nombre:'Toy Boy EDP', ml:100, precio:0, genero:'Masculino', foto:'fotos/moschino-toy-boy.webp'},

  // --- Armaf ---
  {id:'armaf-odyssey-mandarin-sky', marca:'Armaf', nombre:'Odyssey Mandarin Sky', ml:100, precio:0, genero:'Masculino', foto:'fotos/armaf-odyssey-mandarin-sky.webp', forma:'redondo',
   familia:'Fresco y cítrico',
   notas:{
     acordes:['cítrico', 'caramelo', 'dulce', 'ámbar', 'aromático', 'amaderado'],
     salida:['Mandarina', 'Naranja', 'Azafrán', 'Salvia'],
     corazon:['Caramelo', 'Haba tonka', 'Cempasúchil (Tagetes)'],
     fondo:['Ambroxan', 'Cedro', 'Vetiver']
   }},
  {id:'armaf-odyssey-mandarin-sky-elixir', marca:'Armaf', nombre:'Odyssey Mandarin Sky Elixir', ml:100, precio:0, genero:'Masculino', foto:'fotos/armaf-odyssey-mandarin-sky-elixir.webp', forma:'redondo'},
  {id:'armaf-odyssey-homme-white', marca:'Armaf', nombre:'Odyssey Homme White Edition', ml:100, precio:0, genero:'Masculino', foto:'fotos/armaf-odyssey-homme-white.webp', forma:'redondo'},
  {id:'armaf-odyssey-aqua', marca:'Armaf', nombre:'Odyssey Aqua', ml:100, precio:0, genero:null, foto:'fotos/armaf-odyssey-aqua.webp', forma:'redondo'},
  {id:'armaf-odyssey-homme-black', marca:'Armaf', nombre:'Odyssey Homme Black', ml:100, precio:0, genero:'Masculino', foto:'fotos/armaf-odyssey-homme-black.webp', forma:'redondo'},
  {id:'armaf-odyssey-mega', marca:'Armaf', nombre:'Odyssey Mega', ml:100, precio:0, genero:null, foto:'fotos/armaf-odyssey-mega.webp', forma:'redondo'},
  {id:'armaf-odyssey-limoni', marca:'Armaf', nombre:'Odyssey Limoni', ml:100, precio:0, genero:null, foto:'fotos/armaf-odyssey-limoni.webp', forma:'redondo'},
  {id:'armaf-odyssey-artisto', marca:'Armaf', nombre:'Odyssey Artisto', ml:100, precio:0, genero:null, foto:'fotos/armaf-odyssey-artisto.webp', forma:'redondo'},
  {id:'armaf-odyssey-candee', marca:'Armaf', nombre:'Odyssey Candee', ml:null, precio:0, genero:'Femenino', foto:'fotos/armaf-odyssey-candee.webp', forma:'redondo'},
  {id:'armaf-cdn-women', marca:'Armaf', nombre:'Club de Nuit Women', ml:null, precio:0, genero:'Femenino', foto:'fotos/armaf-cdn-women.webp'},
  {id:'armaf-cdn-intense-man', marca:'Armaf', nombre:'Club de Nuit Intense Man', ml:105, precio:0, genero:'Masculino', foto:'fotos/armaf-cdn-intense-man.webp'},
  {id:'armaf-cdn-precieux', marca:'Armaf', nombre:'Club de Nuit Precieux', ml:55, precio:0, genero:null, foto:'fotos/armaf-cdn-precieux.webp'},
  {id:'armaf-cdn-urban-man-elixir', marca:'Armaf', nombre:'Club de Nuit Urban Man Elixir', ml:105, precio:0, genero:'Masculino', foto:'fotos/armaf-cdn-urban-man-elixir.webp'},
  {id:'armaf-cdn-iconic', marca:'Armaf', nombre:'Club de Nuit Iconic', ml:105, precio:0, genero:'Masculino', foto:'fotos/armaf-cdn-iconic.webp'},
  {id:'armaf-cdn-untold', marca:'Armaf', nombre:'Club de Nuit Untold', ml:105, precio:0, genero:'Unisex', foto:'fotos/armaf-cdn-untold.webp'},
  {id:'armaf-king-checkmate', marca:'Armaf', nombre:'King Checkmate', ml:100, precio:0, genero:null, foto:'fotos/armaf-king-checkmate.webp'},
  {id:'armaf-dunescape', marca:'Armaf', nombre:'Dunescape', ml:100, precio:0, genero:null, foto:'fotos/armaf-dunescape.webp'},

  // --- Al Haramain ---
  {id:'al-haramain-amber-oud-gold', marca:'Al Haramain', nombre:'Amber Oud Gold Edition EDP', ml:120, precio:0, genero:'Unisex', foto:'fotos/al-haramain-amber-oud-gold.webp', recorteIzq:0.16},
  {id:'al-haramain-aqua-dubai', marca:'Al Haramain', nombre:'Aqua Dubai', ml:100, precio:0, genero:null, foto:'fotos/al-haramain-aqua-dubai.webp'},
  {id:'al-haramain-dubai-night', marca:'Al Haramain', nombre:'Dubai Night', ml:100, precio:0, genero:null, foto:'fotos/al-haramain-dubai-night.webp'},

  // --- Bharara ---
  {id:'bharara-king-edp-100', marca:'Bharara', nombre:'King EDP', ml:100, precio:0, genero:'Masculino', foto:'fotos/bharara-king-edp-100.webp'},
  {id:'bharara-king-edp-150', marca:'Bharara', nombre:'King EDP', ml:150, precio:0, genero:'Masculino', foto:''},
  {id:'bharara-king-parfum', marca:'Bharara', nombre:'King Parfum', ml:100, precio:0, genero:'Masculino', foto:'fotos/bharara-king-parfum.webp'},

  // --- Lattafa ---
  {id:'lattafa-honor-glory', marca:'Lattafa', nombre:'Honor & Glory', ml:100, precio:0, genero:null, foto:'fotos/lattafa-honor-glory.webp', colorCostado:'#efeadb'},
  {id:'lattafa-sublime', marca:'Lattafa', nombre:'Sublime', ml:100, precio:0, genero:null, foto:'fotos/lattafa-sublime.webp'},
  {id:'lattafa-fakhar-men', marca:'Lattafa', nombre:'Fakhar Men', ml:100, precio:0, genero:'Masculino', foto:'fotos/lattafa-fakhar-men.webp', forma:'plano'},
  {id:'lattafa-asad-elixir', marca:'Lattafa', nombre:'Asad Elixir', ml:100, precio:0, genero:'Masculino', foto:'fotos/lattafa-asad-elixir.webp', forma:'redondo'},
  {id:'lattafa-asad-bourbon', marca:'Lattafa', nombre:'Asad Bourbon', ml:100, precio:0, genero:'Masculino', foto:'fotos/lattafa-asad-bourbon.webp', forma:'redondo'},
  {id:'lattafa-khamrah', marca:'Lattafa', nombre:'Khamrah', ml:100, precio:0, genero:'Unisex', foto:'fotos/lattafa-khamrah.webp',
   familia:'Gourmand',
   notas:{
     acordes:['cálido especiado', 'dulce', 'avainillado', 'canela', 'ámbar', 'amaderado'],
     salida:['Canela', 'Nuez moscada', 'Bergamota'],
     corazon:['Dátiles', 'Praliné', 'Nardos', 'Mahonial'],
     fondo:['Vainilla', 'Haba tonka', 'Benjuí', 'Mirra', 'Madera de ámbar', 'Akigalawood']
   }},
  {id:'lattafa-khamrah-qahwa', marca:'Lattafa', nombre:'Khamrah Qahwa', ml:100, precio:0, genero:'Unisex', foto:'fotos/lattafa-khamrah-qahwa.webp',
   familia:'Gourmand',
   notas:{
     acordes:['cálido especiado', 'dulce', 'avainillado', 'canela', 'café', 'ámbar', 'atalcado'],
     salida:['Canela', 'Cardamomo', 'Jengibre'],
     corazon:['Praliné', 'Frutas confitadas', 'Flores blancas'],
     fondo:['Café', 'Vainilla', 'Haba tonka', 'Benjuí', 'Almizcle']
   }},
  {id:'lattafa-his-confession', marca:'Lattafa', nombre:'His Confession', ml:100, precio:0, genero:'Masculino', foto:'fotos/lattafa-his-confession.webp'},
  {id:'lattafa-qaed-al-fursan-negro', marca:'Lattafa', nombre:'Qaed Al Fursan Negro', ml:90, precio:0, genero:null, foto:'fotos/lattafa-qaed-al-fursan-negro.webp'},
  {id:'lattafa-opulent-dubai', marca:'Lattafa', nombre:'Opulent Dubai', ml:100, precio:0, genero:null, foto:'fotos/lattafa-opulent-dubai.webp', forma:'redondo'},
  {id:'lattafa-atlas', marca:'Lattafa', nombre:'Atlas', ml:55, precio:0, genero:null, foto:'fotos/lattafa-atlas.webp'},
  {id:'lattafa-art-of-universe', marca:'Lattafa', nombre:'Art of Universe', ml:100, precio:0, genero:null, foto:'fotos/lattafa-art-of-universe.webp'},
  {id:'lattafa-vintage-radio', marca:'Lattafa', nombre:'Vintage Radio', ml:100, precio:0, genero:null, foto:'fotos/lattafa-vintage-radio.webp'},
  {id:'lattafa-the-kingdom', marca:'Lattafa', nombre:'The Kingdom', ml:100, precio:0, genero:null, foto:'fotos/lattafa-the-kingdom.webp'},
  {id:'lattafa-teriaq-intense', marca:'Lattafa', nombre:'Teriaq Intense', ml:null, precio:0, genero:'Unisex', foto:'fotos/lattafa-teriaq-intense.webp', forma:'redondo'},
  {id:'lattafa-confidential-gold', marca:'Lattafa', nombre:'Confidential Gold', ml:100, precio:0, genero:null, foto:'fotos/lattafa-confidential-gold.webp', forma:'redondo'},
  {id:'lattafa-maahir-legacy', marca:'Lattafa', nombre:'Maahir Legacy', ml:null, precio:0, genero:null, foto:'fotos/lattafa-maahir-legacy.webp'},
  {id:'lattafa-hayaati-black', marca:'Lattafa', nombre:'Hayaati Black', ml:100, precio:0, genero:null, foto:'fotos/lattafa-hayaati-black.webp'},
  {id:'lattafa-eclaire', marca:'Lattafa', nombre:'Eclaire', ml:100, precio:0, genero:'Femenino', foto:'fotos/lattafa-eclaire.webp', forma:'redondo'},
  {id:'lattafa-jouri', marca:'Lattafa', nombre:'Jouri', ml:100, precio:0, genero:null, foto:'fotos/lattafa-jouri.webp'},
  {id:'lattafa-yara-candy', marca:'Lattafa', nombre:'Yara Candy', ml:100, precio:0, genero:'Femenino', foto:'fotos/lattafa-yara-candy.webp', forma:'redondo'},
  {id:'lattafa-yara-rose', marca:'Lattafa', nombre:'Yara Rose', ml:100, precio:0, genero:'Femenino', foto:'fotos/lattafa-yara-rose.webp', forma:'redondo'},
  {id:'lattafa-yara-tous', marca:'Lattafa', nombre:'Yara Tous', ml:100, precio:0, genero:'Femenino', foto:'fotos/lattafa-yara-tous.webp', forma:'redondo'},
  {id:'lattafa-yara-moi', marca:'Lattafa', nombre:'Yara Moi', ml:100, precio:0, genero:'Femenino', foto:'fotos/lattafa-yara-moi.webp', forma:'redondo'},
  {id:'lattafa-yara-elixir', marca:'Lattafa', nombre:'Yara Elixir', ml:100, precio:0, genero:'Femenino', foto:'fotos/lattafa-yara-elixir.webp', forma:'redondo'},
  {id:'lattafa-angham', marca:'Lattafa', nombre:'Angham', ml:100, precio:0, genero:null, foto:'fotos/lattafa-angham.webp'},
  {id:'lattafa-her-confession', marca:'Lattafa', nombre:'Her Confession', ml:null, precio:0, genero:'Femenino', foto:'fotos/lattafa-her-confession.webp'},
  {id:'lattafa-qimmah-women', marca:'Lattafa', nombre:'Qimmah Women', ml:null, precio:0, genero:'Femenino', foto:'fotos/lattafa-qimmah-women.webp', forma:'redondo'},
  {id:'lattafa-noble-blush', marca:'Lattafa', nombre:'Noble Blush', ml:null, precio:0, genero:'Femenino', foto:'fotos/lattafa-noble-blush.webp'},
  {id:'lattafa-mayar', marca:'Lattafa', nombre:'Mayar', ml:null, precio:0, genero:'Femenino', foto:'fotos/lattafa-mayar.webp'},

  // --- Lattafa Pride ---
  {id:'lattafa-pride-al-shukukh-silver', marca:'Lattafa Pride', nombre:'Al Shukukh Silver', ml:100, precio:0, genero:null, foto:'fotos/lattafa-pride-al-shukukh-silver.webp'},
  {id:'lattafa-pride-pisa', marca:'Lattafa Pride', nombre:'Pisa', ml:100, precio:0, genero:null, foto:'fotos/lattafa-pride-pisa.webp', forma:'redondo', esquina:1.1},

  // --- Rasasi ---
  {id:'rasasi-hawas-ice', marca:'Rasasi', nombre:'Hawas Ice', ml:100, precio:0, genero:'Masculino', foto:'fotos/rasasi-hawas-ice.webp'},
  {id:'rasasi-hawas-for-him', marca:'Rasasi', nombre:'Hawas for Him', ml:100, precio:0, genero:'Masculino', foto:'fotos/rasasi-hawas-for-him.webp'},
  {id:'rasasi-hawas-malibu', marca:'Rasasi', nombre:'Hawas Malibú', ml:100, precio:0, genero:'Masculino', foto:'fotos/rasasi-hawas-malibu.webp'},
  {id:'rasasi-hawas-fire', marca:'Rasasi', nombre:'Hawas Fire', ml:100, precio:0, genero:'Masculino', foto:'fotos/rasasi-hawas-fire.webp'},
  {id:'rasasi-hawas-tropical', marca:'Rasasi', nombre:'Hawas Tropical', ml:100, precio:0, genero:'Masculino', foto:'fotos/rasasi-hawas-tropical.webp'},
  {id:'rasasi-hawas-verde', marca:'Rasasi', nombre:'Hawas Verde', ml:100, precio:0, genero:null, foto:'fotos/rasasi-hawas-verde.webp'},
  {id:'rasasi-hawas-elixir', marca:'Rasasi', nombre:'Hawas Elixir', ml:100, precio:0, genero:'Masculino', foto:'fotos/rasasi-hawas-elixir.webp'},
  {id:'rasasi-hawas-fire-2', marca:'Rasasi', nombre:'Hawas Fire', ml:100, precio:0, genero:'Masculino', foto:'fotos/rasasi-hawas-fire-2.webp'}, // REVISAR: aparece dos veces en la lista del cliente ($81.000 y $77.000)
  {id:'rasasi-hawas-kobra', marca:'Rasasi', nombre:'Hawas Kobra', ml:null, precio:0, genero:'Masculino', foto:'fotos/rasasi-hawas-kobra.webp'},
  {id:'rasasi-hawas-diva', marca:'Rasasi', nombre:'Hawas Diva', ml:null, precio:0, genero:'Femenino', foto:'fotos/rasasi-hawas-diva.webp'},

  // --- French Avenue ---
  {id:'french-avenue-liquid-brun', marca:'French Avenue', nombre:'Liquid Brun', ml:100, precio:0, genero:null, foto:'fotos/french-avenue-liquid-brun.webp'},
  {id:'french-avenue-veneno', marca:'French Avenue', nombre:'Veneno', ml:100, precio:0, genero:null, foto:'fotos/french-avenue-veneno.webp'},
  {id:'french-avenue-atlantis-extrait', marca:'French Avenue', nombre:'Atlantis Extrait', ml:100, precio:0, genero:null, foto:'fotos/french-avenue-atlantis-extrait.webp', recorteArriba:0.04},
  {id:'french-avenue-vulcan-feu', marca:'French Avenue', nombre:'Vulcan Feu', ml:null, precio:0, genero:null, foto:'fotos/french-avenue-vulcan-feu.webp'},
  {id:'french-avenue-spectre-ghost', marca:'French Avenue', nombre:'Spectre Ghost', ml:100, precio:0, genero:null, foto:'fotos/french-avenue-spectre-ghost.webp', recorteDer:0.12},

  // --- Afnan ---
  {id:'afnan-9pm', marca:'Afnan', nombre:'9PM', ml:100, precio:0, genero:'Masculino', foto:'fotos/afnan-9pm.webp'},
  {id:'afnan-9pm-night-out', marca:'Afnan', nombre:'9PM Night Out', ml:100, precio:0, genero:'Masculino', foto:'fotos/afnan-9pm-night-out.webp'},
  {id:'afnan-9pm-elixir', marca:'Afnan', nombre:'9PM Elixir', ml:100, precio:0, genero:'Masculino', foto:'fotos/afnan-9pm-elixir.webp'},
  {id:'afnan-9am-dive', marca:'Afnan', nombre:'9AM Dive', ml:100, precio:0, genero:null, foto:'fotos/afnan-9am-dive.webp'},
  {id:'afnan-turathi-blue', marca:'Afnan', nombre:'Turathi Blue', ml:100, precio:0, genero:'Masculino', foto:'fotos/afnan-turathi-blue.webp'},

  // --- Maison Alhambra ---
  {id:'maison-alhambra-philos-pura', marca:'Maison Alhambra', nombre:'Philos Pura', ml:100, precio:0, genero:null, foto:'fotos/maison-alhambra-philos-pura.webp'},
  {id:'maison-alhambra-salvo', marca:'Maison Alhambra', nombre:'Salvo EDP', ml:100, precio:0, genero:'Masculino', foto:'fotos/maison-alhambra-salvo.webp'},
  {id:'maison-alhambra-salvo-elixir', marca:'Maison Alhambra', nombre:'Salvo Elixir', ml:100, precio:0, genero:'Masculino', foto:'fotos/maison-alhambra-salvo-elixir.webp'},
  {id:'maison-alhambra-inmortel', marca:'Maison Alhambra', nombre:'Inmortel', ml:100, precio:0, genero:null, foto:'fotos/maison-alhambra-inmortel.webp'},

  // --- Otras casas ---
  {id:'rayhaan-italia', marca:'Rayhaan', nombre:'Italia', ml:null, precio:0, genero:null, foto:'fotos/rayhaan-italia.webp'},
  {id:'rayhaan-aquatica', marca:'Rayhaan', nombre:'Aquatica', ml:null, precio:0, genero:null, foto:'fotos/rayhaan-aquatica.webp'},
  {id:'dumont-nitro-red', marca:'Dumont', nombre:'Nitro Red', ml:null, precio:0, genero:'Masculino', foto:'fotos/dumont-nitro-red.webp'},
  {id:'dumont-nitro-red-intensely', marca:'Dumont', nombre:'Nitro Red Intensely', ml:null, precio:0, genero:'Masculino', foto:'fotos/dumont-nitro-red-intensely.webp'},
  {id:'riiffs-momento', marca:'Riiffs', nombre:'Momento', ml:100, precio:0, genero:null, foto:'fotos/riiffs-momento.webp', forma:'redondo'},
  {id:'stallion-33-uomo-intense', marca:'Stallion 33', nombre:'Uomo Intense', ml:null, precio:0, genero:'Masculino', foto:'fotos/stallion-33-uomo-intense.webp'}
];

/* Banner principal: hasta 3 perfumes por diapositiva (por id).
   filtro: { marcas:[...], buscar:'texto', generos:[...], nuevos:true, ofertas:true } */
window.HERO = [
  {titulo:'Perfumes árabes originales', texto:'Lattafa, Armaf, Rasasi, Afnan y más casas de Medio Oriente, en un solo lugar.', boton:'Ver perfumes', filtro:{}, perfumes:['armaf-cdn-intense-man','lattafa-khamrah','rasasi-hawas-for-him']},
  {titulo:'Los más pedidos de Lattafa', texto:'Khamrah, Asad y toda la familia Yara, listos para enviar.', boton:'Ver Lattafa', filtro:{marcas:['Lattafa']}, perfumes:['lattafa-asad-elixir','lattafa-khamrah','lattafa-yara-elixir']},
  {titulo:'La línea Odyssey de Armaf', texto:'Mandarin Sky, Homme White, Aqua y toda la colección.', boton:'Ver Odyssey', filtro:{buscar:'odyssey'}, perfumes:['armaf-odyssey-aqua','armaf-odyssey-mandarin-sky','armaf-odyssey-homme-white']}
];

/* Datos de la tienda */
window.TIENDA = {
  /* Envíos, entregas y garantías: los define el dueño.
     Si un texto queda vacío ('') esa línea no se muestra en ningún lado.
     ⚠ Los valores de abajo son provisorios: CONFIRMAR CON EL DUEÑO antes de publicar. */
  envioGratisDesde: 150000,                     // en pesos. 0 = no hay envío gratis (se oculta la barra de la bolsa)
  envios:     'Envíos a todo el país',          // barra de anuncios y beneficios del pie
  despacho:   'Despachamos en 24 h hábiles',    // beneficios del pie
  entrega:    'Llega en 24 a 48 h hábiles',     // tarjetas y ficha de cada perfume
  cambios:    'Cambios dentro de los 30 días, con el envase cerrado',  // ficha de cada perfume
  originales: 'Perfumes originales, sellados y con factura',           // barra de anuncios y beneficios del pie

  whatsapp: '5493516774389',   // número del dueño, adonde llegan los pedidos (54 + 9 + característica sin 0 + número sin 15, sin + ni espacios).
  codigoDescuento: null,   // ej: {codigo:'GRINGO10', porcentaje:10}. null = no se muestra el campo de código en la bolsa
  pagos: ['Transferencia','Mercado Pago','Efectivo'],   // formulario de pedido y pie de página
  email: 'hola@gringoperfumeria.com',                   // pie de página. '' = no se muestra
  instagram: 'gringoperfumeria',                        // usuario sin @. '' = no se muestra
  descripcion: 'Perfumes árabes originales de las casas más buscadas de Medio Oriente, con envío a todo el país.',  // pie de página
  vista: '3d'   // cómo se ven los perfumes: '3d' (frascos que giran) | 'fotos' (fotos fijas). Con Supabase se elige en el panel → Tienda
};
/* Cuando js/config.js tiene los datos de Supabase, este archivo NO se usa:
   los productos, el banner y los datos de la tienda se manejan desde el panel (/admin). */
