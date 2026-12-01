# Gringo Perfumería

Tienda online de perfumes árabes (www.gringoperfumeria.com). Cada perfume se ve como un frasco 3D que gira, armado a partir de **la foto real del producto**. Anda en PC y en celular.

- **La tienda** (`/`) es un sitio estático: HTML, CSS y JavaScript, más Three.js por CDN. No hay que compilar nada.
- **El panel del dueño** (`/admin/`) maneja productos, precios, stock, fotos, banner, datos de la tienda y pedidos.
- **Los datos** viven en [Supabase](https://supabase.com) (base de datos, login y fotos). Plan gratis.

Los pedidos llegan por WhatsApp y además quedan guardados en el panel. No hay pago online.

## Cómo correrlo en tu compu

El 3D necesita servirse por `http://`. Si abrís `index.html` con doble clic, la tienda funciona pero los frascos no giran.

```bash
npm run dev
# tienda: http://localhost:5173
# panel:  http://localhost:5173/admin/
```

Mientras `js/config.js` esté vacío, la tienda usa los datos de `js/catalogo.js` y el panel avisa que falta conectar la base. Sirve para trabajar en el diseño sin tocar los datos reales.

Otros comandos (necesitan `npm install` una vez):

```bash
npm run auditar          # revisa las fotos: REVISION-FOTOS.md y tools/auditoria-hoja.png
npm run datos-iniciales  # regenera supabase/2-datos-iniciales.sql desde js/catalogo.js
```

**Calibrador del 3D** (uso interno): `http://localhost:5173/calibrar.html`. Muestra cada perfume desde 6 ángulos con la foto al lado y permite corregir asas, puntas, simetría y costados en vivo. Con Supabase conectado guarda en la base (solo administradores); sin Supabase te da la línea para `js/catalogo.js`.

## Conectar Supabase (una sola vez)

1. Creá una cuenta en [supabase.com](https://supabase.com) y un proyecto nuevo. Región: **São Paulo** (la más cercana a Argentina).
2. En el proyecto, andá a **SQL Editor** y corré, en este orden, los archivos de la carpeta `supabase/`:
   1. `1-esquema.sql`: crea las tablas, los permisos y el lugar para las fotos.
   2. `2-datos-iniciales.sql`: carga los 87 perfumes (con sus fotos y ajustes del 3D), el banner y los datos que hoy están en `js/catalogo.js`.

   3. `actualizar-base.sql`: deja la estructura al día (columnas, reglas y permisos).

   **Después de cada actualización de la página** (o cuando el panel muestre "La base de datos está desactualizada"), corré `supabase/actualizar-base.sql`. Se puede correr siempre: solo agrega lo que falta y no toca datos, precios, pedidos ni los ajustes 3D del calibrador. Los archivos numerados 4 a 11 quedan como historial. **No corras `6-ajustes-fotos.sql`** si ya calibraste perfumes: pisa esos ajustes.
3. Creá el usuario del dueño: **Authentication → Users → Add user → Create new user**. Cargá su email y una contraseña y tildá *Auto Confirm User*.
4. Abrí `supabase/3-admin.sql`, cambiá `EMAIL_DEL_DUEÑO@ejemplo.com` por ese email y corrélo. Sin este paso el usuario puede ingresar, pero el panel no lo deja editar.
5. En **Authentication → Sign In / Providers**, desactivá *Allow new users to sign up*. Así nadie más puede crearse una cuenta. Igual, solo los usuarios de la tabla `admins` pueden editar.
6. En **Authentication → URL Configuration**:
   - *Site URL*: `https://www.gringoperfumeria.com`
   - *Redirect URLs*: agregá `https://www.gringoperfumeria.com/admin/` y `http://localhost:5173/admin/`. Lo usa el link de "Me olvidé la contraseña".
7. En **Project Settings → API** copiá *Project URL* y la clave *anon public*, y pegalas en `js/config.js`:
   ```js
   window.GRINGO_CONFIG = {
     supabaseUrl: 'https://xxxxxxxx.supabase.co',
     supabaseAnon: 'eyJhbGciOi...'
   };
   ```
   Es la **Publishable key** (`sb_publishable_…`, en Settings → API Keys; en proyectos viejos se llama *anon*). Es pública a propósito: los permisos los controla la base de datos. **Nunca** pegues la clave *service_role*.
8. Publicá el sitio. Desde ese momento la tienda lee todo de Supabase y `js/catalogo.js` deja de usarse.

## Qué puede hacer el dueño en el panel

| Sección | Qué maneja |
|---|---|
| **Pedidos** | Ve cada pedido que se mandó por WhatsApp, con código (`GP-XXXXXX`), productos, datos del cliente y comentarios. Le cambia el estado (nuevo, confirmado, enviado, entregado, cancelado), anota notas internas y le escribe al cliente por WhatsApp con un toque. Avisa cuando llegan pedidos nuevos. |
| **Productos** | Cambia precios directo en la lista. Prende y apaga stock y visibilidad. Crea, edita y elimina perfumes, con marca, nombre, ml, género, precio, precio anterior (oferta), "nuevo", fotos de frente y de atrás, forma y grosor del frasco 3D, ajustes del 3D (recortar asas o cintas, enderezar tapa y base, simetría, costados), modelo `.glb`, familia olfativa y notas. **Ajustar precios** sube o baja un % todos los precios, o solo los de una marca o un filtro. |
| **Banner** | Diapositivas del inicio: título, texto, botón (qué muestra al tocarlo), los 3 frascos que giran, orden y visibilidad. |
| **Tienda** | WhatsApp de pedidos, email, Instagram, texto del pie, envío gratis, tiempos de entrega, cambios y garantía, medios de pago, código de descuento y su contraseña. |

Las fotos que se suben desde el panel se achican y se pasan a WebP solas. Conviene que sean del frasco solo, de frente y con fondo liso; las indicaciones están en `fotos/LEEME.md`.

## Estructura

```
index.html            Tienda
css/estilos.css       Estilos de la tienda
js/config.js          Conexión con Supabase (URL y clave pública)
js/datos.js           Trae los datos (Supabase o catalogo.js) y arranca la tienda
js/catalogo.js        Datos para trabajar en local, sin Supabase
js/app.js             Interfaz: filtros, búsqueda, favoritos, bolsa, pedido por WhatsApp
js/botellas3d.js      3D: foto → frasco 3D, frascos genéricos, banner y visor 360°
js/silueta.js         Cuentas del 3D desde la foto (las comparten tienda, worker y auditoría)
js/foto3d.worker.js   Procesa las fotos fuera del hilo principal (la página no se traba)
admin/                Panel del dueño (index.html, admin.css, admin.js)
supabase/             SQL para crear la base, cargar los datos, dar permisos y ajustes del 3D
tools/                Auditoría de fotos y generador de datos iniciales
calibrar.html         Calibrador del 3D (uso interno) + js/calibrar.js + css/calibrar.css
fotos/, modelos/      Fotos y modelos .glb locales (solo para el modo sin Supabase)
_redirects            Redirección de Netlify (/admin → /admin/)
AGENTS.md             Contexto completo para la IA del IDE
```

## Publicar

- **Rápido:** [app.netlify.com/drop](https://app.netlify.com/drop). Arrastrás la carpeta entera y te da un link.
- **Definitivo:** subís la carpeta a un repo de GitHub y lo conectás a Netlify, sin comando de build y con el directorio raíz como carpeta publicada.

Después de cambiar el dominio, actualizá las URLs del paso 6.

## Pendientes

Están en `AGENTS.md`, en la sección "Pendientes".
