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
  "xerjoff-erba-pura": {
    "familia": "Fresco y cítrico",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "frutal",
        "cítrico",
        "almizclado",
        "dulce",
        "ámbar"
      ],
      "salida": [
        "Naranja siciliana",
        "Bergamota de Calabria",
        "Limón siciliano"
      ],
      "corazon": [
        "Frutas mediterráneas"
      ],
      "fondo": [
        "Almizcle blanco",
        "Vainilla de Madagascar",
        "Ámbar"
      ]
    }
  },
  "moschino-toy-boy": {
    "familia": "Amaderado y oud",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "rosas",
        "fresco especiado",
        "amaderado",
        "floral",
        "almizclado",
        "cálido especiado"
      ],
      "salida": [
        "Pimienta rosa",
        "Pera",
        "Nuez moscada de Indonesia",
        "Elemí",
        "Bergamota"
      ],
      "corazon": [
        "Rosa",
        "Clavo de olor",
        "Magnolia",
        "Flor de lino"
      ],
      "fondo": [
        "Cashmeran",
        "Vetiver de Haití",
        "Sándalo",
        "Ámbar",
        "Sylkolide"
      ]
    }
  },
  "armaf-odyssey-mandarin-sky": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "cítrico",
        "caramelo",
        "dulce",
        "ámbar",
        "aromático",
        "amaderado"
      ],
      "salida": [
        "Mandarina",
        "Naranja",
        "Azafrán",
        "Salvia"
      ],
      "corazon": [
        "Caramelo",
        "Haba tonka",
        "Cempasúchil (Tagetes)"
      ],
      "fondo": [
        "Ambroxan",
        "Cedro",
        "Vetiver"
      ]
    }
  },
  "armaf-odyssey-mandarin-sky-elixir": {
    "familia": "Ámbar y especias",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "dulce",
        "cítrico",
        "aromático",
        "cálido especiado",
        "ámbar",
        "amaderado"
      ],
      "salida": [
        "Mandarina",
        "Naranja",
        "Lavanda",
        "Cardamomo",
        "Pimienta negra"
      ],
      "corazon": [
        "Caramelo",
        "Haba tonka",
        "Incienso",
        "Pachulí"
      ],
      "fondo": [
        "Vainilla",
        "Vetiver",
        "Cedro"
      ]
    }
  },
  "armaf-odyssey-homme-white": {
    "familia": "Ámbar y especias",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "ámbar",
        "amaderado",
        "cálido especiado",
        "aromático",
        "avainillado",
        "dulce"
      ],
      "salida": [
        "Pimienta rosa",
        "Menta",
        "Cardamomo",
        "Yuzu"
      ],
      "corazon": [
        "Salvia",
        "Piña",
        "Notas marinas",
        "Hojas de violeta"
      ],
      "fondo": [
        "Vainilla",
        "Ámbar",
        "Madera de ámbar",
        "Cedro",
        "Madera de guayaco"
      ]
    }
  },
  "armaf-odyssey-aqua": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "aromático",
        "cítrico",
        "fresco especiado",
        "verde",
        "amaderado",
        "ámbar"
      ],
      "salida": [
        "Naranja",
        "Toronja (Pomelo)",
        "Abrótano (Artemisia)"
      ],
      "corazon": [
        "Menta",
        "Lavanda"
      ],
      "fondo": [
        "Ambroxan",
        "Ciprés",
        "Pachulí"
      ]
    }
  },
  "armaf-odyssey-homme-black": {
    "familia": "Ámbar y especias",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "ámbar",
        "cálido especiado",
        "avainillado",
        "atalcado",
        "iris",
        "cuero"
      ],
      "salida": [
        "Vainilla",
        "Ámbar"
      ],
      "corazon": [
        "Especias orientales",
        "Iris"
      ],
      "fondo": [
        "Vainilla",
        "Cuero",
        "Jazmín"
      ]
    }
  },
  "armaf-odyssey-mega": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "cítrico",
        "aromático",
        "fresco especiado",
        "frutal",
        "amaderado"
      ],
      "salida": [
        "Limón",
        "Bergamota",
        "Naranja",
        "Jengibre",
        "Menta"
      ],
      "corazon": [
        "Piña",
        "Salvia",
        "Bayas de enebro",
        "Geranio"
      ],
      "fondo": [
        "Almizcle",
        "Cedro",
        "Haba tonka",
        "Vetiver"
      ]
    }
  },
  "armaf-odyssey-limoni": {
    "familia": "Fresco y cítrico",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "cítrico",
        "fresco especiado",
        "marino",
        "frutal",
        "aromático"
      ],
      "salida": [
        "Limón",
        "Naranja dulce",
        "Bergamota",
        "Mandarina"
      ],
      "corazon": [
        "Jengibre",
        "Notas marinas",
        "Flor de azahar"
      ],
      "fondo": [
        "Té azul",
        "Almizcle",
        "Ámbar"
      ]
    }
  },
  "armaf-odyssey-artisto": {
    "familia": "Gourmand",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "dulce",
        "avainillado",
        "ámbar",
        "tropical",
        "cálido especiado",
        "amaderado"
      ],
      "salida": [
        "Bergamota",
        "Frutos secos",
        "Salvia"
      ],
      "corazon": [
        "Coco",
        "Frutas tropicales",
        "Canela"
      ],
      "fondo": [
        "Ámbar",
        "Vainilla",
        "Haba tonka"
      ]
    }
  },
  "armaf-odyssey-candee": {
    "familia": "Floral",
    "genero": "Femenino",
    "notas": {
      "acordes": [
        "dulce",
        "frutal",
        "caramelo",
        "floral",
        "almizclado",
        "ámbar"
      ],
      "salida": [
        "Fresa",
        "Frambuesa",
        "Durazno",
        "Bergamota",
        "Geranio"
      ],
      "corazon": [
        "Caramelo",
        "Maracuyá",
        "Jazmín"
      ],
      "fondo": [
        "Pachulí",
        "Almizcle",
        "Ámbar"
      ]
    }
  },
  "armaf-cdn-women": {
    "familia": "Floral",
    "genero": "Femenino",
    "notas": {
      "acordes": [
        "cítrico",
        "pachulí",
        "rosas",
        "floral",
        "frutal",
        "amaderado"
      ],
      "salida": [
        "Naranja",
        "Bergamota",
        "Toronja (Pomelo)",
        "Durazno"
      ],
      "corazon": [
        "Rosa",
        "Jazmín",
        "Lichi",
        "Geranio"
      ],
      "fondo": [
        "Pachulí",
        "Almizcle",
        "Vainilla",
        "Vetiver"
      ]
    }
  },
  "armaf-cdn-intense-man": {
    "familia": "Amaderado y oud",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "cítrico",
        "frutal",
        "ahumado",
        "amaderado",
        "cuero",
        "almizclado"
      ],
      "salida": [
        "Limón",
        "Piña",
        "Bergamota",
        "Grosellas negras",
        "Manzana"
      ],
      "corazon": [
        "Abedul",
        "Jazmín",
        "Rosa"
      ],
      "fondo": [
        "Almizcle",
        "Ámbar gris",
        "Pachulí",
        "Vainilla"
      ]
    }
  },
  "armaf-cdn-precieux": {
    "familia": "Gourmand",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "frutal",
        "dulce",
        "ámbar",
        "caramelo",
        "amaderado",
        "cítrico"
      ],
      "salida": [
        "Piña",
        "Caramelo",
        "Pera",
        "Limón",
        "Bergamota",
        "Pimienta rosa"
      ],
      "corazon": [
        "Musgo de roble",
        "Madera blanca",
        "Anís",
        "Jazmín",
        "Lirio de los valles"
      ],
      "fondo": [
        "Ambroxan",
        "Vainilla",
        "Cuero",
        "Ámbar",
        "Almizcle blanco",
        "Cedro"
      ]
    }
  },
  "armaf-cdn-urban-man-elixir": {
    "familia": "Ámbar y especias",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "ámbar",
        "aromático",
        "cítrico",
        "fresco especiado",
        "amaderado",
        "ahumado"
      ],
      "salida": [
        "Bergamota",
        "Pimienta rosa",
        "Jazmín",
        "Flor de azahar"
      ],
      "corazon": [
        "Lavanda",
        "Geranio",
        "Azafrán",
        "Elemí",
        "Vetiver",
        "Tagetes"
      ],
      "fondo": [
        "Ambroxan",
        "Ámbar",
        "Pachulí",
        "Cedro",
        "Ládano"
      ]
    }
  },
  "armaf-cdn-iconic": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "cítrico",
        "fresco especiado",
        "aromático",
        "amaderado",
        "ahumado"
      ],
      "salida": [
        "Toronja (Pomelo)",
        "Limón",
        "Menta",
        "Pimienta rosa",
        "Cilantro"
      ],
      "corazon": [
        "Jengibre",
        "Melón",
        "Nuez moscada",
        "Jazmín"
      ],
      "fondo": [
        "Incienso",
        "Sándalo",
        "Ámbar",
        "Cedro",
        "Pachulí",
        "Ládano"
      ]
    }
  },
  "armaf-cdn-untold": {
    "familia": "Ámbar y especias",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "ámbar",
        "amaderado",
        "cálido especiado",
        "metálico",
        "flores blancas"
      ],
      "salida": [
        "Azafrán",
        "Jazmín"
      ],
      "corazon": [
        "Madera de ámbar (Amberwood)",
        "Ámbar gris"
      ],
      "fondo": [
        "Resina de abeto",
        "Cedro"
      ]
    }
  },
  "armaf-king-checkmate": {
    "familia": "Gourmand",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "dulce",
        "frutal",
        "atalcado",
        "amaderado",
        "cálido especiado",
        "balsámico"
      ],
      "salida": [
        "Ciruela Mirabel",
        "Notas afrutadas"
      ],
      "corazon": [
        "Castaña",
        "Especias cálidas",
        "Acorde gourmand"
      ],
      "fondo": [
        "Sándalo",
        "Notas atalcadas",
        "Ámbar",
        "Notas balsámicas"
      ]
    }
  },
  "armaf-dunescape": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "cítrico",
        "fresco especiado",
        "frutal",
        "amaderado",
        "aromático"
      ],
      "salida": [
        "Naranja sanguina",
        "Bergamota",
        "Mandarina",
        "Limón",
        "Jengibre",
        "Enebro"
      ],
      "corazon": [
        "Manzana",
        "Notas ozónicas",
        "Cashmeran",
        "Geranio",
        "Rosa"
      ],
      "fondo": [
        "Ámbar seco",
        "Almizcle",
        "Sándalo"
      ]
    }
  },
  "al-haramain-amber-oud-gold": {
    "familia": "Gourmand",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "dulce",
        "frutal",
        "avainillado",
        "ámbar",
        "tropical",
        "almizclado"
      ],
      "salida": [
        "Bergamota",
        "Notas verdes"
      ],
      "corazon": [
        "Melón",
        "Piña",
        "Notas dulces",
        "Ámbar"
      ],
      "fondo": [
        "Vainilla",
        "Almizcle",
        "Notas amaderadas"
      ]
    }
  },
  "al-haramain-aqua-dubai": {
    "familia": "Fresco y cítrico",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "cítrico",
        "fresco especiado",
        "frutal",
        "marino",
        "verde",
        "ámbar"
      ],
      "salida": [
        "Bergamota",
        "Mandarina",
        "Notas verdes"
      ],
      "corazon": [
        "Melón",
        "Piña",
        "Grosellas negras",
        "Ámbar"
      ],
      "fondo": [
        "Almizcle",
        "Vainilla",
        "Gálbano",
        "Petitgrain"
      ]
    }
  },
  "al-haramain-dubai-night": {
    "familia": "Ámbar y especias",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "ámbar",
        "cálido especiado",
        "dulce",
        "oud",
        "rosas",
        "aromático"
      ],
      "salida": [
        "Azafrán",
        "Bergamota",
        "Elemí"
      ],
      "corazon": [
        "Madera de oud",
        "Rosa de Bulgaria",
        "Lirio de los valles"
      ],
      "fondo": [
        "Haba tonka",
        "Ámbar",
        "Almizcle blanco",
        "Musgo de roble"
      ]
    }
  },
  "bharara-king-edp-100": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "cítrico",
        "frutal",
        "dulce",
        "avainillado",
        "almizclado",
        "ámbar"
      ],
      "salida": [
        "Naranja",
        "Limón",
        "Bergamota"
      ],
      "corazon": [
        "Notas afrutadas (Tutti Frutti)"
      ],
      "fondo": [
        "Vainilla",
        "Almizcle blanco",
        "Ámbar"
      ]
    }
  },
  "bharara-king-edp-150": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "cítrico",
        "frutal",
        "dulce",
        "avainillado",
        "almizclado",
        "ámbar"
      ],
      "salida": [
        "Naranja",
        "Limón",
        "Bergamota"
      ],
      "corazon": [
        "Notas afrutadas (Tutti Frutti)"
      ],
      "fondo": [
        "Vainilla",
        "Almizcle blanco",
        "Ámbar"
      ]
    }
  },
  "bharara-king-parfum": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "dulce",
        "frutal",
        "cítrico",
        "almizclado",
        "avainillado",
        "ámbar"
      ],
      "salida": [
        "Naranja",
        "Limón",
        "Bergamota"
      ],
      "corazon": [
        "Notas afrutadas intensas"
      ],
      "fondo": [
        "Vainilla",
        "Almizcle blanco",
        "Ámbar"
      ]
    }
  },
  "lattafa-honor-glory": {
    "familia": "Gourmand",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "dulce",
        "cálido especiado",
        "avainillado",
        "frutal",
        "amaderado"
      ],
      "salida": [
        "Piña",
        "Crème Brûlée"
      ],
      "corazon": [
        "Canela",
        "Cúrcuma",
        "Pimienta negra",
        "Benjuí"
      ],
      "fondo": [
        "Vainilla",
        "Cashmeran",
        "Sándalo",
        "Musgo"
      ]
    }
  },
  "lattafa-sublime": {
    "familia": "Floral",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "frutal",
        "rosas",
        "dulce",
        "fresco especiado",
        "avainillado",
        "terroso"
      ],
      "salida": [
        "Manzana",
        "Lichi",
        "Rosa"
      ],
      "corazon": [
        "Ciruela",
        "Jazmín"
      ],
      "fondo": [
        "Vainilla",
        "Musgo",
        "Pachulí"
      ]
    }
  },
  "lattafa-fakhar-men": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "aromático",
        "fresco especiado",
        "frutal",
        "amaderado",
        "lavanda",
        "cítrico"
      ],
      "salida": [
        "Manzana",
        "Bergamota",
        "Jengibre"
      ],
      "corazon": [
        "Lavanda",
        "Salvia",
        "Bayas de enebro",
        "Geranio"
      ],
      "fondo": [
        "Haba tonka",
        "Madera de ámbar",
        "Cedro",
        "Vetiver"
      ]
    }
  },
  "lattafa-asad-elixir": {
    "familia": "Ámbar y especias",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "ámbar",
        "amaderado",
        "tabaco",
        "avainillado",
        "dulce",
        "cálido especiado"
      ],
      "salida": [
        "Pimienta rosa",
        "Azafrán",
        "Toronja (Pomelo)"
      ],
      "corazon": [
        "Tabaco",
        "Vainilla",
        "Cedro"
      ],
      "fondo": [
        "Ámbar",
        "Incienso",
        "Pachulí",
        "Cashmeran"
      ]
    }
  },
  "lattafa-asad-bourbon": {
    "familia": "Gourmand",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "dulce",
        "cálido especiado",
        "avainillado",
        "chocolate",
        "amaderado"
      ],
      "salida": [
        "Lavanda",
        "Ciruela Mirabel",
        "Pimienta rosa"
      ],
      "corazon": [
        "Cacao",
        "Davana",
        "Nuez moscada"
      ],
      "fondo": [
        "Vainilla Bourbon",
        "Ámbar",
        "Vetiver"
      ]
    }
  },
  "lattafa-khamrah": {
    "familia": "Gourmand",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "cálido especiado",
        "dulce",
        "avainillado",
        "canela",
        "ámbar",
        "amaderado"
      ],
      "salida": [
        "Canela",
        "Nuez moscada",
        "Bergamota"
      ],
      "corazon": [
        "Dátiles",
        "Praliné",
        "Nardos",
        "Mahonial"
      ],
      "fondo": [
        "Vainilla",
        "Haba tonka",
        "Benjuí",
        "Mirra",
        "Madera de ámbar",
        "Akigalawood"
      ]
    }
  },
  "lattafa-khamrah-qahwa": {
    "familia": "Gourmand",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "cálido especiado",
        "dulce",
        "avainillado",
        "canela",
        "café",
        "ámbar",
        "atalcado"
      ],
      "salida": [
        "Canela",
        "Cardamomo",
        "Jengibre"
      ],
      "corazon": [
        "Praliné",
        "Frutas confitadas",
        "Flores blancas"
      ],
      "fondo": [
        "Café",
        "Vainilla",
        "Haba tonka",
        "Benjuí",
        "Almizcle"
      ]
    }
  },
  "lattafa-his-confession": {
    "familia": "Ámbar y especias",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "avainillado",
        "ámbar",
        "atalcado",
        "cálido especiado",
        "iris",
        "amaderado"
      ],
      "salida": [
        "Canela",
        "Lavanda",
        "Mandarina"
      ],
      "corazon": [
        "Iris",
        "Benjuí",
        "Ciprés",
        "Mahonial"
      ],
      "fondo": [
        "Vainilla",
        "Haba tonka",
        "Incienso",
        "Ámbar",
        "Cedro",
        "Pachulí"
      ]
    }
  },
  "lattafa-her-confession": {
    "familia": "Floral",
    "genero": "Femenino",
    "notas": {
      "acordes": [
        "avainillado",
        "flores blancas",
        "cálido especiado",
        "nardos",
        "ámbar",
        "dulce"
      ],
      "salida": [
        "Canela",
        "Místico (Mystikal)"
      ],
      "corazon": [
        "Nardos",
        "Jazmín",
        "Incienso",
        "Mahonial"
      ],
      "fondo": [
        "Vainilla",
        "Haba tonka",
        "Almizcle"
      ]
    }
  },
  "lattafa-qaed-al-fursan-negro": {
    "familia": "Amaderado y oud",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "frutal",
        "dulce",
        "amaderado",
        "tropical",
        "ámbar",
        "oud"
      ],
      "salida": [
        "Piña",
        "Azafrán"
      ],
      "corazon": [
        "Abeto balsámico",
        "Jazmín"
      ],
      "fondo": [
        "Madera de oud",
        "Ámbar",
        "Cedro"
      ]
    }
  },
  "lattafa-opulent-dubai": {
    "familia": "Fresco y cítrico",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "tropical",
        "cítrico",
        "fresco especiado",
        "frutal",
        "amaderado",
        "ámbar"
      ],
      "salida": [
        "Mango",
        "Pomelo",
        "Limón",
        "Jengibre"
      ],
      "corazon": [
        "Jazmín",
        "Cedro",
        "Violeta"
      ],
      "fondo": [
        "Notas amaderadas",
        "Ámbar gris",
        "Benjuí",
        "Musgo de roble"
      ]
    }
  },
  "lattafa-atlas": {
    "familia": "Fresco y cítrico",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "marino",
        "acuático",
        "ámbar",
        "aromático",
        "amaderado"
      ],
      "salida": [
        "Notas marinas",
        "Sal marina",
        "Limón"
      ],
      "corazon": [
        "Davana",
        "Iris"
      ],
      "fondo": [
        "Ámbar gris",
        "Musgo de roble",
        "Sándalo"
      ]
    }
  },
  "lattafa-art-of-universe": {
    "familia": "Fresco y cítrico",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "cítrico",
        "fresco especiado",
        "frutal",
        "aromático",
        "amaderado"
      ],
      "salida": [
        "Mandarina",
        "Bergamota",
        "Jengibre",
        "Menta"
      ],
      "corazon": [
        "Pera",
        "Flor de azahar"
      ],
      "fondo": [
        "Almizcle",
        "Ámbar",
        "Cedro"
      ]
    }
  },
  "lattafa-vintage-radio": {
    "familia": "Amaderado y oud",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "amaderado",
        "frutal",
        "aromático",
        "fresco especiado",
        "cítrico"
      ],
      "salida": [
        "Lavanda",
        "Salvia",
        "Bergamota"
      ],
      "corazon": [
        "Ciruela",
        "Palo Santo",
        "Pimienta negra"
      ],
      "fondo": [
        "Sándalo",
        "Madera de ámbar"
      ]
    }
  },
  "lattafa-the-kingdom": {
    "familia": "Ámbar y especias",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "aromático",
        "avainillado",
        "dulce",
        "cálido especiado",
        "ámbar",
        "amaderado"
      ],
      "salida": [
        "Lavanda",
        "Menta",
        "Salvia"
      ],
      "corazon": [
        "Vainilla",
        "Tabaco",
        "Flor de azahar"
      ],
      "fondo": [
        "Haba tonka",
        "Benjuí",
        "Ládano"
      ]
    }
  },
  "lattafa-noble-blush": {
    "familia": "Gourmand",
    "genero": "Femenino",
    "notas": {
      "acordes": [
        "dulce",
        "lactónico",
        "atalcado",
        "avainillado",
        "rosas",
        "amaderado"
      ],
      "salida": [
        "Leche de rosa (Rose Milk)"
      ],
      "corazon": [
        "Merengue",
        "Almendra"
      ],
      "fondo": [
        "Vainilla",
        "Almizcle",
        "Sándalo"
      ]
    }
  },
  "lattafa-angham": {
    "familia": "Gourmand",
    "genero": "Femenino",
    "notas": {
      "acordes": [
        "avainillado",
        "dulce",
        "aromático",
        "lavanda",
        "fresco especiado",
        "chocolate"
      ],
      "salida": [
        "Jengibre",
        "Mandarina",
        "Pimienta rosa"
      ],
      "corazon": [
        "Lavanda",
        "Praliné",
        "Cacao",
        "Jazmín"
      ],
      "fondo": [
        "Vainilla",
        "Ámbar",
        "Almizcle"
      ]
    }
  },
  "lattafa-jouri": {
    "familia": "Floral",
    "genero": "Femenino",
    "notas": {
      "acordes": [
        "frutal",
        "dulce",
        "floral",
        "tropical",
        "avainillado"
      ],
      "salida": [
        "Pitahaya (Fruta del dragón)",
        "Cereza",
        "Naranja"
      ],
      "corazon": [
        "Peonía",
        "Frangipani",
        "Frambuesa",
        "Nenúfar"
      ],
      "fondo": [
        "Vainilla",
        "Pachulí",
        "Haba tonka"
      ]
    }
  },
  "lattafa-confidential-gold": {
    "familia": "Floral",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "frutal",
        "dulce",
        "atalcado",
        "fresco especiado",
        "tropical",
        "almizclado"
      ],
      "salida": [
        "Durazno",
        "Maracuyá",
        "Pera",
        "Frambuesa",
        "Casis"
      ],
      "corazon": [
        "Lirio de los valles"
      ],
      "fondo": [
        "Almizcle",
        "Vainilla",
        "Sándalo",
        "Pachulí",
        "Heliotropo"
      ]
    }
  },
  "lattafa-teriaq-intense": {
    "familia": "Ámbar y especias",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "dulce",
        "cálido especiado",
        "ámbar",
        "balsámico",
        "frutal"
      ],
      "salida": [
        "Azafrán",
        "Bergamota"
      ],
      "corazon": [
        "Licor de ciruela",
        "Canela"
      ],
      "fondo": [
        "Ámbar",
        "Haba tonka",
        "Benjuí"
      ]
    }
  },
  "lattafa-qimmah-women": {
    "familia": "Floral",
    "genero": "Femenino",
    "notas": {
      "acordes": [
        "flores blancas",
        "avainillado",
        "dulce",
        "café",
        "nardos",
        "cálido especiado"
      ],
      "salida": [
        "Almendra",
        "Café"
      ],
      "corazon": [
        "Jazmín",
        "Nardos",
        "Haba tonka"
      ],
      "fondo": [
        "Vainilla",
        "Cacao",
        "Sándalo"
      ]
    }
  },
  "lattafa-hayaati-black": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "frutal",
        "dulce",
        "fresco especiado",
        "canela",
        "amaderado",
        "cítrico"
      ],
      "salida": [
        "Manzana",
        "Bergamota"
      ],
      "corazon": [
        "Canela",
        "Notas amaderadas"
      ],
      "fondo": [
        "Almizcle",
        "Vainilla"
      ]
    }
  },
  "lattafa-eclaire": {
    "familia": "Gourmand",
    "genero": "Femenino",
    "notas": {
      "acordes": [
        "dulce",
        "caramelo",
        "avainillado",
        "lactónico",
        "miel",
        "atalcado"
      ],
      "salida": [
        "Caramelo",
        "Leche",
        "Azúcar"
      ],
      "corazon": [
        "Miel",
        "Flores blancas"
      ],
      "fondo": [
        "Vainilla",
        "Praliné",
        "Almizcle"
      ]
    }
  },
  "lattafa-yara-rose": {
    "familia": "Floral",
    "genero": "Femenino",
    "notas": {
      "acordes": [
        "dulce",
        "avainillado",
        "atalcado",
        "tropical",
        "frutal",
        "almizclado"
      ],
      "salida": [
        "Orquídea",
        "Heliotropo",
        "Mandarina"
      ],
      "corazon": [
        "Acorde gourmand",
        "Frutas tropicales"
      ],
      "fondo": [
        "Vainilla",
        "Almizcle",
        "Sándalo"
      ]
    }
  },
  "lattafa-yara-candy": {
    "familia": "Gourmand",
    "genero": "Femenino",
    "notas": {
      "acordes": [
        "dulce",
        "frutal",
        "avainillado",
        "caramelo",
        "almizclado"
      ],
      "salida": [
        "Grosellas negras",
        "Mandarina verde"
      ],
      "corazon": [
        "Caramelo de fresa",
        "Gardenia"
      ],
      "fondo": [
        "Sirope de vainilla",
        "Almizcle",
        "Ámbar",
        "Sándalo"
      ]
    }
  },
  "lattafa-yara-tous": {
    "familia": "Gourmand",
    "genero": "Femenino",
    "notas": {
      "acordes": [
        "tropical",
        "dulce",
        "avainillado",
        "frutal",
        "flores blancas",
        "atalcado"
      ],
      "salida": [
        "Mango",
        "Coco",
        "Maracuyá"
      ],
      "corazon": [
        "Jazmín",
        "Heliotropo",
        "Flor de azahar"
      ],
      "fondo": [
        "Vainilla",
        "Almizcle",
        "Cashmeran"
      ]
    }
  },
  "lattafa-yara-moi": {
    "familia": "Gourmand",
    "genero": "Femenino",
    "notas": {
      "acordes": [
        "dulce",
        "caramelo",
        "ámbar",
        "frutal",
        "flores blancas",
        "amaderado"
      ],
      "salida": [
        "Durazno",
        "Jazmín"
      ],
      "corazon": [
        "Caramelo",
        "Ámbar"
      ],
      "fondo": [
        "Pachulí",
        "Sándalo"
      ]
    }
  },
  "lattafa-yara-elixir": {
    "familia": "Gourmand",
    "genero": "Femenino",
    "notas": {
      "acordes": [
        "dulce",
        "avainillado",
        "frutal",
        "caramelo",
        "ámbar",
        "flores blancas"
      ],
      "salida": [
        "Malvavisco de fresa",
        "Grosellas negras"
      ],
      "corazon": [
        "Jazmín",
        "Flor de azahar"
      ],
      "fondo": [
        "Vainilla",
        "Caramelo",
        "Ámbar",
        "Almizcle"
      ]
    }
  },
  "lattafa-maahir-legacy": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "cítrico",
        "fresco especiado",
        "aromático",
        "verde",
        "amaderado"
      ],
      "salida": [
        "Lima",
        "Menta",
        "Toronja (Pomelo)",
        "Lavanda",
        "Piña"
      ],
      "corazon": [
        "Bayas de enebro",
        "Pimienta negra",
        "Romero",
        "Geranio",
        "Incienso"
      ],
      "fondo": [
        "Ambroxan",
        "Musgo de roble",
        "Vetiver",
        "Cashmeran",
        "Haba tonka"
      ]
    }
  },
  "lattafa-mayar": {
    "familia": "Floral",
    "genero": "Femenino",
    "notas": {
      "acordes": [
        "frutal",
        "rosas",
        "fresco especiado",
        "dulce",
        "tropical",
        "almizclado"
      ],
      "salida": [
        "Lichi",
        "Frambuesa",
        "Hojas de violeta"
      ],
      "corazon": [
        "Rosa blanca",
        "Peonía",
        "Jazmín"
      ],
      "fondo": [
        "Almizcle",
        "Vainilla"
      ]
    }
  },
  "lattafa-pride-al-shukukh-silver": {
    "familia": "Ámbar y especias",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "dulce",
        "frutal",
        "avainillado",
        "cítrico",
        "fresco especiado",
        "amaderado"
      ],
      "salida": [
        "Limón",
        "Bergamota"
      ],
      "corazon": [
        "Piña",
        "Pimienta negra"
      ],
      "fondo": [
        "Vainilla",
        "Madera de ámbar",
        "Cedro",
        "Pachulí"
      ]
    }
  },
  "lattafa-pride-pisa": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "cítrico",
        "amaderado",
        "fresco especiado",
        "ámbar"
      ],
      "salida": [
        "Mandarina",
        "Limón",
        "Bergamota"
      ],
      "corazon": [
        "Madera de cedro"
      ],
      "fondo": [
        "Ámbar",
        "Sándalo"
      ]
    }
  },
  "rasasi-hawas-for-him": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "frutal",
        "cítrico",
        "marino",
        "fresco especiado",
        "cálido especiado",
        "ámbar"
      ],
      "salida": [
        "Manzana",
        "Bergamota",
        "Canela",
        "Limón"
      ],
      "corazon": [
        "Notas acuáticas",
        "Ciruela",
        "Flor de azahar",
        "Cardamomo"
      ],
      "fondo": [
        "Ámbar gris",
        "Almizcle",
        "Madera flotante",
        "Pachulí"
      ]
    }
  },
  "rasasi-hawas-ice": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "frutal",
        "cítrico",
        "dulce",
        "fresco especiado",
        "marino",
        "aromático"
      ],
      "salida": [
        "Manzana escarchada",
        "Limón italiano",
        "Bergamota de Sicilia",
        "Anís estrellado"
      ],
      "corazon": [
        "Ciruela",
        "Flor de azahar",
        "Cardamomo"
      ],
      "fondo": [
        "Almizcle",
        "Ámbar",
        "Madera flotante",
        "Musgo"
      ]
    }
  },
  "rasasi-hawas-malibu": {
    "familia": "Gourmand",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "dulce",
        "frutal",
        "tropical",
        "cítrico",
        "avainillado",
        "amaderado"
      ],
      "salida": [
        "Piña",
        "Naranja",
        "Toronja (Pomelo)"
      ],
      "corazon": [
        "Raíz de lirio (Orris)",
        "Ámbar",
        "Lavanda"
      ],
      "fondo": [
        "Haba tonka",
        "Almizcle",
        "Pachulí",
        "Cashmeran"
      ]
    }
  },
  "rasasi-hawas-fire": {
    "familia": "Ámbar y especias",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "dulce",
        "cálido especiado",
        "frutal",
        "marino",
        "ámbar"
      ],
      "salida": [
        "Salvia esclarea",
        "Manzana",
        "Bergamota"
      ],
      "corazon": [
        "Notas marinas",
        "Jazmín egipcio"
      ],
      "fondo": [
        "Ámbar",
        "Ámbar gris",
        "Notas minerales"
      ]
    }
  },
  "rasasi-hawas-fire-2": {
    "familia": "Ámbar y especias",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "dulce",
        "cálido especiado",
        "frutal",
        "marino",
        "ámbar"
      ],
      "salida": [
        "Salvia esclarea",
        "Manzana",
        "Bergamota"
      ],
      "corazon": [
        "Notas marinas",
        "Jazmín egipcio"
      ],
      "fondo": [
        "Ámbar",
        "Ámbar gris",
        "Notas minerales"
      ]
    }
  },
  "rasasi-hawas-tropical": {
    "familia": "Gourmand",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "tropical",
        "frutal",
        "dulce",
        "verde",
        "fresco especiado"
      ],
      "salida": [
        "Agua de coco",
        "Hoja de higo",
        "Jengibre"
      ],
      "corazon": [
        "Coco",
        "Higo",
        "Menta"
      ],
      "fondo": [
        "Haba tonka",
        "Almizcle",
        "Sándalo"
      ]
    }
  },
  "rasasi-hawas-verde": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "cítrico",
        "verde",
        "fresco especiado",
        "aromático",
        "amaderado"
      ],
      "salida": [
        "Lima",
        "Manzana verde",
        "Romero"
      ],
      "corazon": [
        "Notas mentoladas",
        "Notas herbales",
        "Cítricos"
      ],
      "fondo": [
        "Pachulí",
        "Ámbar",
        "Almizcle"
      ]
    }
  },
  "rasasi-hawas-elixir": {
    "familia": "Gourmand",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "avainillado",
        "dulce",
        "aromático",
        "chocolate",
        "verde",
        "ámbar"
      ],
      "salida": [
        "Menta",
        "Bergamota",
        "Abrótano (Artemisia)"
      ],
      "corazon": [
        "Chocolate negro",
        "Lavanda",
        "Benjuí"
      ],
      "fondo": [
        "Vainilla",
        "Haba tonka",
        "Almizcle blanco"
      ]
    }
  },
  "rasasi-hawas-kobra": {
    "familia": "Ámbar y especias",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "cítrico",
        "fresco especiado",
        "amaderado",
        "canela",
        "verde",
        "ámbar"
      ],
      "salida": [
        "Jengibre",
        "Bergamota",
        "Mandarina"
      ],
      "corazon": [
        "Canela",
        "Té verde",
        "Neroli"
      ],
      "fondo": [
        "Almizcle",
        "Notas amaderadas",
        "Ámbar"
      ]
    }
  },
  "rasasi-hawas-diva": {
    "familia": "Floral",
    "genero": "Femenino",
    "notas": {
      "acordes": [
        "frutal",
        "rosas",
        "ámbar",
        "avainillado",
        "dulce",
        "ahumado"
      ],
      "salida": [
        "Frutos rojos",
        "Ruibarbo",
        "Lichi"
      ],
      "corazon": [
        "Incienso",
        "Rosa",
        "Cedro"
      ],
      "fondo": [
        "Vainilla",
        "Ámbar gris",
        "Almizcle"
      ]
    }
  },
  "french-avenue-liquid-brun": {
    "familia": "Gourmand",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "dulce",
        "cálido especiado",
        "avainillado",
        "canela",
        "amaderado"
      ],
      "salida": [
        "Canela",
        "Flor de azahar",
        "Cardamomo",
        "Bergamota"
      ],
      "corazon": [
        "Vainilla Bourbon",
        "Elemí"
      ],
      "fondo": [
        "Praliné",
        "Ambroxan",
        "Madera de guayaco",
        "Almizcle"
      ]
    }
  },
  "french-avenue-veneno": {
    "familia": "Ámbar y especias",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "ahumado",
        "frutal",
        "dulce",
        "cálido especiado",
        "tabaco",
        "avainillado"
      ],
      "salida": [
        "Manzana",
        "Canela",
        "Notas ahumadas"
      ],
      "corazon": [
        "Tabaco",
        "Musgo"
      ],
      "fondo": [
        "Vainilla Bourbon",
        "Orcanox™ (Ámbar)"
      ]
    }
  },
  "french-avenue-atlantis-extrait": {
    "familia": "Fresco y cítrico",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "marino",
        "cítrico",
        "frutal",
        "tropical",
        "ámbar",
        "chocolate"
      ],
      "salida": [
        "Naranja",
        "Mandarina",
        "Limón"
      ],
      "corazon": [
        "Sandía",
        "Coco"
      ],
      "fondo": [
        "Cacao",
        "Madera de ámbar",
        "Ámbar gris"
      ]
    }
  },
  "french-avenue-vulcan-feu": {
    "familia": "Fresco y cítrico",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "tropical",
        "frutal",
        "cítrico",
        "dulce",
        "fresco especiado",
        "amaderado"
      ],
      "salida": [
        "Mango",
        "Limón",
        "Jengibre",
        "Ruibarbo"
      ],
      "corazon": [
        "Pimienta rosa",
        "Jazmín",
        "Violeta",
        "Praliné"
      ],
      "fondo": [
        "Haba tonka",
        "Cedro",
        "Ámbar gris",
        "Musgo"
      ]
    }
  },
  "french-avenue-spectre-ghost": {
    "familia": "Ámbar y especias",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "avainillado",
        "cálido especiado",
        "dulce",
        "amaderado",
        "fresco especiado",
        "ámbar"
      ],
      "salida": [
        "Jengibre",
        "Bergamota",
        "Notas verdes",
        "Pimienta rosa",
        "Cardamomo"
      ],
      "corazon": [
        "Grosellas negras",
        "Cardamomo",
        "Rosa turca"
      ],
      "fondo": [
        "Vainilla",
        "Benjuí",
        "Ámbar",
        "Cedro",
        "Pachulí",
        "Sándalo"
      ]
    }
  },
  "afnan-9pm": {
    "familia": "Gourmand",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "avainillado",
        "ámbar",
        "cálido especiado",
        "frutal",
        "canela",
        "dulce"
      ],
      "salida": [
        "Manzana",
        "Canela",
        "Lavanda silvestre",
        "Bergamota"
      ],
      "corazon": [
        "Flor de azahar",
        "Lirio de los valles"
      ],
      "fondo": [
        "Vainilla",
        "Haba tonka",
        "Ámbar",
        "Pachulí"
      ]
    }
  },
  "afnan-9pm-night-out": {
    "familia": "Ámbar y especias",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "amaderado",
        "frutal",
        "cálido especiado",
        "dulce",
        "tropical",
        "aromático"
      ],
      "salida": [
        "Fruta del dragón",
        "Bergamota",
        "Coñac",
        "Lavanda",
        "Manzana"
      ],
      "corazon": [
        "Cardamomo",
        "Mahonial",
        "Ante (Gamuza)",
        "Toffee",
        "Cedro"
      ],
      "fondo": [
        "Haba tonka",
        "Akigalawood",
        "Ambrofix",
        "Pachulí"
      ]
    }
  },
  "afnan-9pm-elixir": {
    "familia": "Ámbar y especias",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "cálido especiado",
        "avainillado",
        "cuero",
        "aromático",
        "ámbar",
        "amaderado"
      ],
      "salida": [
        "Cardamomo",
        "Nuez moscada",
        "Elemí"
      ],
      "corazon": [
        "Pimienta de Jamaica",
        "Cuero",
        "Lavanda"
      ],
      "fondo": [
        "Vainilla",
        "Pachulí",
        "Ládano",
        "Jara (Cistus)"
      ]
    }
  },
  "afnan-9am-dive": {
    "familia": "Fresco y cítrico",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "cítrico",
        "marino",
        "frutal",
        "fresco especiado",
        "amaderado",
        "aromático"
      ],
      "salida": [
        "Limón",
        "Menta",
        "Grosellas negras",
        "Pimienta rosa"
      ],
      "corazon": [
        "Manzana",
        "Incienso",
        "Cedro"
      ],
      "fondo": [
        "Jengibre",
        "Sándalo",
        "Pachulí",
        "Jazmín"
      ]
    }
  },
  "afnan-turathi-blue": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "cítrico",
        "almizclado",
        "fresco especiado",
        "amaderado",
        "ámbar"
      ],
      "salida": [
        "Cítricos",
        "Bergamota",
        "Mandarina"
      ],
      "corazon": [
        "Ámbar",
        "Notas amaderadas",
        "Ámbar gris"
      ],
      "fondo": [
        "Almizcle",
        "Pachulí",
        "Especias"
      ]
    }
  },
  "maison-alhambra-philos-pura": {
    "familia": "Fresco y cítrico",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "cítrico",
        "frutal",
        "dulce",
        "almizclado",
        "ámbar",
        "avainillado"
      ],
      "salida": [
        "Naranja siciliana",
        "Limón siciliano",
        "Bergamota de Calabria"
      ],
      "corazon": [
        "Notas frutales dulces"
      ],
      "fondo": [
        "Almizcle blanco",
        "Vainilla de Madagascar",
        "Ámbar"
      ]
    }
  },
  "maison-alhambra-salvo": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "fresco especiado",
        "cítrico",
        "lavanda",
        "ámbar",
        "aromático"
      ],
      "salida": [
        "Bergamota"
      ],
      "corazon": [
        "Lavanda",
        "Pimienta de Sichuan",
        "Anís estrellado",
        "Nuez moscada"
      ],
      "fondo": [
        "Ambroxan",
        "Vainilla"
      ]
    }
  },
  "maison-alhambra-salvo-elixir": {
    "familia": "Ámbar y especias",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "cálido especiado",
        "amaderado",
        "ahumado",
        "café",
        "dulce"
      ],
      "salida": [
        "Pimienta negra",
        "Tabaco",
        "Piña"
      ],
      "corazon": [
        "Pachulí",
        "Café",
        "Iris"
      ],
      "fondo": [
        "Vainilla",
        "Ámbar",
        "Notas amaderadas",
        "Benjuí",
        "Ládano"
      ]
    }
  },
  "maison-alhambra-inmortel": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "cítrico",
        "fresco especiado",
        "aromático",
        "ámbar",
        "acuático"
      ],
      "salida": [
        "Jengibre",
        "Toronja (Pomelo)",
        "Bergamota"
      ],
      "corazon": [
        "Notas acuáticas",
        "Romero",
        "Salvia",
        "Geranio"
      ],
      "fondo": [
        "Ambroxan",
        "Ámbar",
        "Ládano"
      ]
    }
  },
  "rayhaan-italia": {
    "familia": "Ámbar y especias",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "miel",
        "dulce",
        "tabaco",
        "avainillado",
        "cítrico",
        "aromático"
      ],
      "salida": [
        "Lavanda",
        "Limón",
        "Bergamota"
      ],
      "corazon": [
        "Miel",
        "Cashmeran",
        "Canela",
        "Jazmín Sambac"
      ],
      "fondo": [
        "Vainilla",
        "Hojas de tabaco",
        "Haba tonka"
      ]
    }
  },
  "rayhaan-aquatica": {
    "familia": "Fresco y cítrico",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "cítrico",
        "tropical",
        "dulce",
        "marino",
        "avainillado"
      ],
      "salida": [
        "Lima",
        "Leche de coco",
        "Bergamota",
        "Mandarina"
      ],
      "corazon": [
        "Caña de azúcar",
        "Jazmín",
        "Hibisco",
        "Jengibre"
      ],
      "fondo": [
        "Ron blanco",
        "Almizcle",
        "Haba tonka",
        "Pachulí"
      ]
    }
  },
  "dumont-nitro-red": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "frutal",
        "marino",
        "amaderado",
        "aromático",
        "ámbar"
      ],
      "salida": [
        "Manzana",
        "Lavanda",
        "Bergamota"
      ],
      "corazon": [
        "Sandía",
        "Cedro",
        "Cálamo"
      ],
      "fondo": [
        "Ámbar",
        "Sándalo",
        "Pachulí"
      ]
    }
  },
  "dumont-nitro-red-intensely": {
    "familia": "Fresco y cítrico",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "frutal",
        "ámbar",
        "amaderado",
        "marino",
        "fresco especiado"
      ],
      "salida": [
        "Durazno",
        "Manzana",
        "Melón",
        "Bergamota"
      ],
      "corazon": [
        "Ámbar",
        "Sal de mar",
        "Cedro",
        "Lirio de los valles"
      ],
      "fondo": [
        "Ámbar",
        "Sándalo",
        "Pachulí",
        "Musgo"
      ]
    }
  },
  "riiffs-momento": {
    "familia": "Ámbar y especias",
    "genero": "Unisex",
    "notas": {
      "acordes": [
        "dulce",
        "ámbar",
        "cálido especiado",
        "rosas",
        "oud"
      ],
      "salida": [
        "Azúcar",
        "Azafrán",
        "Mandarina"
      ],
      "corazon": [
        "Haba tonka",
        "Rosa de Damasco",
        "Madera de oud"
      ],
      "fondo": [
        "Caramelo",
        "Madera de ámbar",
        "Cedro"
      ]
    }
  },
  "stallion-33-uomo-intense": {
    "familia": "Amaderado y oud",
    "genero": "Masculino",
    "notas": {
      "acordes": [
        "amaderado",
        "cuero",
        "atalcado",
        "cálido especiado",
        "iris"
      ],
      "salida": [
        "Violeta",
        "Cardamomo"
      ],
      "corazon": [
        "Iris",
        "Ámbar"
      ],
      "fondo": [
        "Sándalo",
        "Cuero",
        "Papiro de Egipto",
        "Cedro de Virginia"
      ]
    }
  }
};

const toProduct = r => {
  const fb = FALLBACK_NOTAS[r.id];
  return {
    id:r.id, marca:r.marca, nombre:r.nombre, ml:r.ml, precio:r.precio, precioAnterior:r.precio_anterior,
    genero:r.genero,
    familia:r.familia || (fb ? fb.familia : null),
    // notas de la base; si les faltan los acordes (barras de colores), se toman del respaldo
    notas:(r.notas && Object.keys(r.notas).length)
      ? ((!r.notas.acordes || !r.notas.acordes.length) && fb && fb.notas && fb.notas.acordes ? {...r.notas, acordes:fb.notas.acordes} : r.notas)
      : (fb ? fb.notas : null),
    foto:r.foto, fotoAtras:r.foto_atras, fotoIzq:r.foto_izq, fotoDer:r.foto_der, forma:r.forma,
    profundidad:r.profundidad, modelo:r.modelo, nuevo:r.nuevo, agotado:r.agotado, moneda:r.moneda,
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
