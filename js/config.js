/* =====================================================================
   Conexión con Supabase (la base de datos que maneja el panel /admin).
   Se copian de Supabase → Project Settings:
   - url:  "Project URL" (Data API)
   - anon: la "Publishable key" (sb_publishable_…) de API Keys, o la "anon" vieja
           (eyJ…). Es pública a propósito: los permisos los controla la base.
           NUNCA la "secret key" (sb_secret_…).
   Vacío = la tienda usa js/catalogo.js (sirve para trabajar en local).
   ===================================================================== */
window.GRINGO_CONFIG = {
  supabaseUrl: 'https://ynizuebkzvyljdftwmow.supabase.co',
  supabaseAnon: 'sb_publishable_54MRN78hfYp964K9RvgD2A_Ytq0GV1K'
};
