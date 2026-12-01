/* =====================================================================
   GRINGO PERFUMERÍA: panel del dueño
   Pedidos, productos (precios, stock, fotos, 3D), banner y datos de la tienda.
   Lee y escribe en Supabase (ver supabase/*.sql). Los permisos los controla
   la base: solo los usuarios de la tabla "admins" pueden modificar.
   ===================================================================== */
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { quitarFondo } from '../js/silueta.js';

const CFG = window.GRINGO_CONFIG || {};
const BUCKET = 'fotos';

/* ---------- Utilidades ---------- */
const $ = (s,r=document)=>r.querySelector(s);
const $$ = (s,r=document)=>[...r.querySelectorAll(s)];
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => '$ ' + Math.round(n||0).toLocaleString('es-AR');
const fmtNum = n => n ? Number(n).toLocaleString('es-AR') : '';
const parseNum = s => { const d=String(s??'').replace(/\D/g,''); return d ? parseInt(d,10) : 0; };
const slug = s => String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
const fecha = d => new Date(d).toLocaleString('es-AR',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'});
// Las fotos locales (fotos/x.jpg) están en la raíz del sitio; el panel vive en /admin/
const imgSrc = u => /^(https?:|data:|blob:|\/)/.test(u) ? u : '../'+u;
const prodLabel = p => `${p.marca} ${p.nombre}${p.ml?` ${p.ml} ml`:''}`;

const ICON = {
  search:'<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  refresh:'<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4h-4"/></svg>',
  plus:'<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  percent:'<svg viewBox="0 0 24 24"><path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/></svg>',
  x:'<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  up:'<svg viewBox="0 0 24 24"><path d="m6 15 6-6 6 6"/></svg>',
  down:'<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>',
  wa:'<svg viewBox="0 0 24 24" style="fill:currentColor;stroke:none"><path d="M12 2.2A9.8 9.8 0 0 0 3.6 17l-1.4 4.8 4.9-1.3A9.8 9.8 0 1 0 12 2.2zm0 17.8a8 8 0 0 1-4.1-1.1l-.3-.2-2.9.8.8-2.8-.2-.3A8 8 0 1 1 12 20zm4.4-6c-.2-.1-1.4-.7-1.7-.8-.2-.1-.4-.1-.5.1l-.8 1c-.1.2-.3.2-.5.1a6.5 6.5 0 0 1-3.2-2.8c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.6.3 2.7 2.7 0 0 0-.9 2c0 1.2.9 2.3 1 2.5.1.2 1.7 2.6 4.2 3.7 1.6.7 2.2.7 3 .6.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1l-.6-.4z"/></svg>'
};

const GENEROS = ['Femenino','Masculino','Unisex'];
const FAMILIAS = ['Gourmand','Ámbar y especias','Amaderado y oud','Fresco y cítrico','Floral','Almizclado'];
const FORMAS = [['cuadrado','Cuadrado o rectangular'],['redondo','Redondo o cilíndrico'],['plano','Plano o finito']];
const ESTADOS = [['nuevo','Nuevo'],['confirmado','Confirmado'],['enviado','Enviado'],['entregado','Entregado'],['cancelado','Cancelado']];
const ESTADO_LABEL = Object.fromEntries(ESTADOS);
const PAGOS_SUGERIDOS = ['Transferencia','Mercado Pago','Efectivo','Tarjeta de débito','Tarjeta de crédito'];

let sb = null, user = null;
const state = {
  view:null, dirty:false,
  pedidos:null, pedFiltro:'nuevo', pedQ:'',
  productos:null, prodQ:'', prodMarca:'', prodFiltro:'todos',
  banner:null, tienda:null
};

/* ---------- Avisos y errores ---------- */
let toastTimer;
function toast(msg, err=false){
  const t=$('#toast'); t.textContent=msg; t.classList.toggle('err',err); t.classList.add('show');
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.remove('show'), err?6000:2600);
}
function explain(e){
  const m=(e&&(e.message||e.error_description))||String(e);
  if(/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'no hay conexión. Probá de nuevo.';
  if(/duplicate key/i.test(m)) return 'ya existe uno con ese identificador.';
  if(/row-level security|permission|Sin permiso/i.test(m)) return 'tu usuario no tiene permiso.';
  if(/JWT expired|invalid JWT/i.test(m)) return 'la sesión venció. Volvé a ingresar.';
  if(/check constraint/i.test(m)) return 'algún dato no tiene el formato correcto.';
  if(/column .*(recorte_|simetria|esquina|costado|foto_estado|foto_nota|moneda|foto_izq|foto_der).* (does not exist|not find)|find the .(recorte_|simetria|esquina|costado|foto_estado|foto_nota|moneda|foto_izq|foto_der)w*. column/i.test(m)) return 'la base está desactualizada: corré supabase/actualizar-base.sql en Supabase (SQL Editor) y volvé a guardar.';
  if(/Payload too large|exceeded the maximum/i.test(m)) return 'el archivo es demasiado grande (máximo 20 MB).';
  return m;
}
function fail(e, what){ console.error(e); toast(`${what}: ${explain(e)}`, true); }
async function busy(btn, fn){
  const prev=btn.innerHTML; btn.disabled=true; btn.textContent='Guardando…';
  try{ return await fn(); } finally { btn.disabled=false; btn.innerHTML=prev; }
}

/* ---------- Ventanas ---------- */
const dlg = $('#dlg');
function openDlg(html, small=false){
  dlg.className='dlg'+(small?' sm':''); dlg.innerHTML=html;
  if(!dlg.open) dlg.showModal();
  $$('[data-x]',dlg).forEach(b=>b.onclick=()=>dlg.close());
  return dlg;
}
const dlgHead = (title, sub='') => `<div class="dlg-head"><div><h2>${esc(title)}</h2>${sub?`<p>${sub}</p>`:''}</div><button class="x" type="button" data-x aria-label="Cerrar">${ICON.x}</button></div>`;
function confirmar(title, text, ok='Confirmar', danger=false){
  return new Promise(res=>{
    openDlg(`${dlgHead(title)}<div class="dlg-body"><p style="margin:0">${text}</p></div>
      <div class="dlg-foot"><button class="btn" type="button" data-x>Cancelar</button><button class="btn ${danger?'btn-danger':'btn-primary'}" type="button" id="cfOk">${esc(ok)}</button></div>`, true);
    $('#cfOk').onclick=()=>{ res(true); dlg.close(); };
    dlg.addEventListener('close',()=>res(false),{once:true});
  });
}

/* ---------- Ingreso ---------- */
function show(id){ ['boot','auth','shell'].forEach(x=>$('#'+x).hidden = x!==id); }
function authForm(id){ ['loginForm','forgotForm','resetForm','setupMsg'].forEach(x=>$('#'+x).hidden = x!==id); const f=$('#'+id+' input'); f&&f.focus(); }
function formMsg(sel, text, ok=false){ const m=$(sel); m.textContent=text; m.classList.toggle('ok',ok); m.hidden=!text; }

async function boot(){
  if(!CFG.supabaseUrl || !CFG.supabaseAnon){ show('auth'); authForm('setupMsg'); return; }
  const recovering = /type=recovery/.test(location.hash);
  sb = createClient(CFG.supabaseUrl, CFG.supabaseAnon, {auth:{persistSession:true, autoRefreshToken:true, detectSessionInUrl:true}});
  sb.auth.onAuthStateChange(ev=>{
    if(ev==='PASSWORD_RECOVERY'){ show('auth'); authForm('resetForm'); }
    if(ev==='SIGNED_OUT'){ user=null; show('auth'); authForm('loginForm'); }
  });
  const { data:{ session } } = await sb.auth.getSession();
  if(recovering){ show('auth'); authForm('resetForm'); return; }
  if(session) enter(session.user); else { show('auth'); authForm('loginForm'); }
}

async function enter(u){
  const { data, error } = await sb.from('admins').select('user_id').eq('user_id', u.id).maybeSingle();
  if(error || !data){
    await sb.auth.signOut();
    show('auth'); authForm('loginForm');
    formMsg('#loginMsg', error ? `No se pudo verificar el usuario: ${explain(error)}` : 'Este usuario no tiene permiso para usar el panel.');
    return;
  }
  user=u; $('#userEmail').textContent=u.email;
  show('shell'); route(); startPolling(); revisarBase();
}

/* La página se actualiza sola con cada publicación, pero la base de Supabase no: si a la base le falta algo
   que esta versión necesita (columnas, reglas), se avisa arriba antes de que falle al guardar. */
const VERSION_BASE = 1;   // = version_base() de supabase/actualizar-base.sql
async function revisarBase(){
  const { data, error } = await sb.rpc('version_base');
  if(!error && data >= VERSION_BASE) return;
  if(error && !/version_base|function|404|PGRST202/i.test(`${error.code} ${error.message}`)) return;   // otro problema (red): no molestar
  if($('#avisoBase')) return;
  const d=document.createElement('div'); d.id='avisoBase'; d.className='aviso-base'; d.setAttribute('role','alert');
  d.innerHTML=`<b>La base de datos está desactualizada.</b> Corré <code>supabase/actualizar-base.sql</code> en Supabase → SQL Editor (no toca tus datos ni ajustes) y recargá el panel. Hasta entonces, algunos cambios pueden no guardarse.`;
  document.body.append(d);
}

$('#loginForm').onsubmit = async e=>{
  e.preventDefault(); const f=e.target, b=f.querySelector('[type=submit]');
  formMsg('#loginMsg','');
  b.disabled=true; b.textContent='Ingresando…';
  const { data, error } = await sb.auth.signInWithPassword({email:f.email.value.trim(), password:f.password.value});
  b.disabled=false; b.textContent='Ingresar';
  if(error){ formMsg('#loginMsg', /Invalid login/i.test(error.message) ? 'El email o la contraseña no son correctos.' : explain(error)); return; }
  f.password.value=''; enter(data.user);
};
$('#forgotBtn').onclick=()=>{ $('#forgotForm').email.value=$('#loginForm').email.value; formMsg('#forgotMsg',''); authForm('forgotForm'); };
$('#backToLogin').onclick=()=>authForm('loginForm');
$('#forgotForm').onsubmit = async e=>{
  e.preventDefault(); const b=e.target.querySelector('[type=submit]'); b.disabled=true;
  const { error } = await sb.auth.resetPasswordForEmail(e.target.email.value.trim(), {redirectTo: location.origin+location.pathname});
  b.disabled=false;
  formMsg('#forgotMsg', error ? explain(error) : 'Listo. Si el email está registrado, te llega un link en unos minutos. Revisá también el correo no deseado.', !error);
};
$('#resetForm').onsubmit = async e=>{
  e.preventDefault(); const pw=e.target.password.value;
  if(pw.length<8){ formMsg('#resetMsg','La contraseña tiene que tener al menos 8 caracteres.'); return; }
  const { data, error } = await sb.auth.updateUser({password:pw});
  if(error){ formMsg('#resetMsg', explain(error)); return; }
  e.target.password.value=''; history.replaceState(null,'',location.pathname+'#pedidos');
  toast('Guardamos tu contraseña nueva'); enter(data.user);
};
async function logout(){
  if(state.dirty && !confirm('Tenés cambios sin guardar. ¿Salir igual?')) return;
  state.dirty=false; stopPolling(); await sb.auth.signOut(); location.hash='';
}
$('#logoutBtn').onclick=logout;

/* ---------- Navegación ---------- */
const VIEWS = {pedidos:viewPedidos, productos:viewProductos, banner:viewBanner, tienda:viewTienda};
let lastHash = '';
function route(){
  if(!user) return;
  let v=location.hash.slice(1); if(!VIEWS[v]) v='pedidos';
  if(state.dirty && state.view!==v){
    if(!confirm('Tenés cambios sin guardar. ¿Salir igual?')){ history.replaceState(null,'',lastHash||'#'+state.view); return; }
    state.dirty=false;
  }
  lastHash='#'+v; state.view=v;
  $$('.nav a').forEach(a=>{ const on=a.dataset.view===v; a.classList.toggle('on',on); on?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'); });
  VIEWS[v]();
}
addEventListener('hashchange', route);
addEventListener('beforeunload', e=>{ if(state.dirty){ e.preventDefault(); e.returnValue=''; } });

const mobileTop = () => `<div class="mobile-top"><span class="logo"><b>Gringo<i>.</i></b><small>Panel</small></span><div style="display:flex;gap:6px"><a class="btn btn-sm" href="../" target="_blank" rel="noopener">Ver tienda</a><button class="btn btn-sm" type="button" data-logout>Salir</button></div></div>`;
function render(html){ const v=$('#view'); v.innerHTML=mobileTop()+html; v.scrollTop=0; }
$('#view').addEventListener('click', e=>{ if(e.target.closest('[data-logout]')) logout(); });
const loading = txt => render(`<div class="loading">${esc(txt)}</div>`);
const emptyBox = (t,p='') => `<div class="empty"><h3>${esc(t)}</h3>${p?`<p>${p}</p>`:''}</div>`;

/* =====================================================================
   PEDIDOS
   ===================================================================== */
async function loadPedidos(){
  const { data, error } = await sb.from('pedidos').select('*').order('creado',{ascending:false}).limit(500);
  if(error) throw error;
  state.pedidos=data; updateNuevos();
}
function updateNuevos(){
  const n=(state.pedidos||[]).filter(p=>p.estado==='nuevo').length;
  const b=$('#navNuevos'); b.textContent=n; b.hidden=!n;
  document.title=(n?`(${n}) `:'')+'Panel | Gringo Perfumería';
}
let pollTimer=null;
function startPolling(){
  stopPolling();
  const tick=async()=>{
    if(document.hidden || !user) return;
    const before=new Set((state.pedidos||[]).map(p=>p.id));
    try{ await loadPedidos(); }catch(e){ return; }
    const nuevos=state.pedidos.filter(p=>!before.has(p.id));
    if(before.size && nuevos.length) toast(nuevos.length===1?`Llegó un pedido nuevo: ${nuevos[0].codigo}`:`Llegaron ${nuevos.length} pedidos nuevos`);
    if(state.view==='pedidos' && !dlg.open) drawPedidosList();
  };
  tick(); pollTimer=setInterval(tick, 60000);
  document.addEventListener('visibilitychange', onVisible);
}
function onVisible(){ if(!document.hidden && user && state.pedidos) loadPedidos().then(()=>{ if(state.view==='pedidos' && !dlg.open) drawPedidosList(); }).catch(()=>{}); }
function stopPolling(){ clearInterval(pollTimer); document.removeEventListener('visibilitychange', onVisible); }

async function viewPedidos(){
  if(!state.pedidos) loading('Cargando pedidos…');
  try{ await loadPedidos(); }
  catch(e){ fail(e,'No se pudieron cargar los pedidos'); render(emptyBox('No se pudieron cargar los pedidos','Revisá la conexión y volvé a entrar a esta sección.')); return; }
  if(state.view!=='pedidos') return;
  render(`
    <div class="head"><div><h1>Pedidos</h1><p>Los pedidos que los clientes envían por WhatsApp desde la tienda.</p></div>
      <div class="head-actions"><button class="btn" type="button" id="pedRefresh">${ICON.refresh}Actualizar</button></div></div>
    <div class="tabs" id="pedTabs" role="tablist" aria-label="Filtrar por estado"></div>
    <div class="toolbar"><label class="search">${ICON.search}<input class="input" type="search" id="pedQ" aria-label="Buscar pedidos" placeholder="Buscar por código, nombre o teléfono" value="${esc(state.pedQ)}"></label></div>
    <div id="pedList"></div>`);
  $('#pedRefresh').onclick=async e=>{ const b=e.currentTarget; b.disabled=true; try{ await loadPedidos(); drawPedidosList(); toast('Pedidos actualizados'); }catch(err){ fail(err,'No se pudo actualizar'); } b.disabled=false; };
  $('#pedQ').oninput=e=>{ state.pedQ=e.target.value; drawPedidosList(); };
  $('#pedTabs').onclick=e=>{ const b=e.target.closest('[data-f]'); if(!b) return; state.pedFiltro=b.dataset.f; drawPedidosList(); };
  $('#pedList').onclick=e=>{ const o=e.target.closest('[data-order]'); if(o) openPedido(+o.dataset.order); };
  drawPedidosList();
}
function drawPedidosList(){
  if(!$('#pedList')) return;
  const all=state.pedidos||[];
  const count=k=>k==='todos'?all.length:all.filter(p=>p.estado===k).length;
  $('#pedTabs').innerHTML=[...ESTADOS.map(([k,l])=>[k,l==='Nuevo'?'Nuevos':l+'s']),['todos','Todos']]
    .map(([k,l])=>`<button type="button" role="tab" data-f="${k}" class="${state.pedFiltro===k?'on':''}" aria-selected="${state.pedFiltro===k}">${l}<b>${count(k)}</b></button>`).join('');
  const q=slug(state.pedQ).replace(/-/g,' '), qd=state.pedQ.replace(/\D/g,'');
  const list=all.filter(p=>(state.pedFiltro==='todos'||p.estado===state.pedFiltro) && (!q || slug(`${p.codigo} ${p.nombre} ${p.apellido}`).replace(/-/g,' ').includes(q) || (qd.length>=3 && p.telefono.replace(/\D/g,'').includes(qd))));
  if(!list.length){
    $('#pedList').innerHTML = all.length ? emptyBox('No hay pedidos acá', state.pedQ?'Probá con otra búsqueda.':'Cuando cambies el estado de un pedido, va a aparecer en la pestaña que corresponde.')
      : emptyBox('Todavía no llegaron pedidos','Cuando un cliente toque “Enviar pedido por WhatsApp” en la tienda, el pedido aparece acá además de llegarte por WhatsApp.');
    return;
  }
  $('#pedList').innerHTML=`<div class="orders">${list.map(p=>{
    const n=p.items.reduce((a,i)=>a+(i.cantidad||0),0);
    return `<button type="button" class="order${p.estado==='nuevo'?' is-new':''}" data-order="${p.id}">
      <div><div class="o-code">${esc(p.codigo)}</div><div class="o-date">${fecha(p.creado)}</div></div>
      <div class="o-who"><strong>${esc(p.nombre)} ${esc(p.apellido)}</strong><span>${n} ${n===1?'perfume':'perfumes'} · ${p.entrega==='retiro'?'Retira en el local':esc(p.localidad||'Envío')}</span></div>
      <span class="badge b-${p.estado}">${ESTADO_LABEL[p.estado]}</span>
      <div class="o-total">${money(p.total)}</div></button>`;}).join('')}</div>`;
}
// WhatsApp del cliente: lo pasamos a formato internacional argentino (549 + número)
function waCliente(tel){
  let d=String(tel).replace(/\D/g,'');
  if(d.startsWith('00')) d=d.slice(2);
  if(d.startsWith('54')) return d.startsWith('549')?d:'549'+d.slice(2);
  d=d.replace(/^0/,'');
  // "351 15 1234567" → "3511234567": se quita el 15 que va después de la característica
  if(d.length===12){ const m=d.match(/^(\d{2,4})15(\d{6,8})$/); if(m && (m[1]+m[2]).length===10) d=m[1]+m[2]; }
  return '549'+d;
}
function openPedido(id){
  const p=state.pedidos.find(x=>x.id===id); if(!p) return;
  const hasTbd=p.items.some(i=>!i.precio);
  const waText=`Hola ${p.nombre}, te escribimos de Gringo Perfumería por tu pedido ${p.codigo}.`;
  openDlg(`${dlgHead(`Pedido ${p.codigo}`, `Recibido el ${fecha(p.creado)}`)}
    <form class="dlg-body" id="pedForm">
      <div class="grid2">
        <label class="field">Estado<select class="select" name="estado">${ESTADOS.map(([k,l])=>`<option value="${k}"${p.estado===k?' selected':''}>${l}</option>`).join('')}</select></label>
      </div>
      <div class="group"><h3>Perfumes</h3>
        <table class="items"><tbody>
          ${p.items.map(i=>`<tr><td>${i.cantidad} x ${esc(i.marca)} ${esc(i.nombre)}${i.ml?` ${i.ml} ml`:''}</td><td>${i.precio?money(i.precio*i.cantidad):'A confirmar'}</td></tr>`).join('')}
          ${p.descuento?`<tr class="sub"><td>Subtotal</td><td>${money(p.subtotal)}</td></tr><tr class="sub"><td>Descuento</td><td>−${money(p.descuento)}</td></tr>`:''}
          <tr class="tot"><td>Total${hasTbd?' (sin los precios a confirmar)':''}</td><td>${money(p.total)}</td></tr>
        </tbody></table>
      </div>
      <div class="group"><h3>Cliente</h3>
        <dl class="kv">
          <dt>Nombre</dt><dd>${esc(p.nombre)} ${esc(p.apellido)}</dd>
          <dt>Teléfono</dt><dd>${esc(p.telefono)}</dd>
          <dt>Entrega</dt><dd>${p.entrega==='retiro'?'Retira en el local':'Envío a domicilio'}</dd>
          ${p.entrega==='envio'?`<dt>Dirección</dt><dd>${esc(p.direccion)}${p.piso?`, ${esc(p.piso)}`:''}<br>${esc(p.localidad)}, ${esc(p.provincia)} (CP ${esc(p.cp)})</dd>`:''}
          ${p.pago?`<dt>Pago</dt><dd>${esc(p.pago)}</dd>`:''}
        </dl>
        ${p.comentarios?`<p class="quote">${esc(p.comentarios)}</p>`:''}
      </div>
      <label class="field">Notas internas<textarea class="textarea" name="notas_admin" rows="3" placeholder="Solo las ves vos. Ej: pagó por transferencia, sale el martes.">${esc(p.notas_admin)}</textarea></label>
    </form>
    <div class="dlg-foot">
      <button class="btn btn-danger grow" type="button" id="pedDel">Eliminar</button>
      <a class="btn btn-wa" href="https://wa.me/${waCliente(p.telefono)}?text=${encodeURIComponent(waText)}" target="_blank" rel="noopener">${ICON.wa}Escribirle</a>
      <button class="btn btn-primary" type="submit" form="pedForm" id="pedSave">Guardar</button>
    </div>`);
  $('#pedForm').onsubmit=async e=>{
    e.preventDefault(); const f=e.target;
    const upd={estado:f.estado.value, notas_admin:f.notas_admin.value.trim()};
    await busy($('#pedSave'), async()=>{
      const { error } = await sb.from('pedidos').update(upd).eq('id',p.id);
      if(error) return fail(error,'No se pudo guardar el pedido');
      Object.assign(p,upd); updateNuevos(); drawPedidosList(); dlg.close(); toast(`Pedido ${p.codigo}: ${ESTADO_LABEL[p.estado].toLowerCase()}`);
    });
  };
  $('#pedDel').onclick=async()=>{
    if(!await confirmar('Eliminar pedido', `Se borra el pedido <b>${esc(p.codigo)}</b> del panel. No se puede deshacer. Si solo no se concretó, mejor marcalo como cancelado.`, 'Eliminar', true)) return;
    const { error } = await sb.from('pedidos').delete().eq('id',p.id);
    if(error) return fail(error,'No se pudo eliminar');
    state.pedidos=state.pedidos.filter(x=>x.id!==p.id); updateNuevos(); drawPedidosList(); toast('Pedido eliminado');
  };
}

/* =====================================================================
   PRODUCTOS
   ===================================================================== */
async function loadProductos(){
  const { data, error } = await sb.from('productos').select('*').order('orden').order('marca').order('nombre');
  if(error) throw error;
  state.productos=data;
}
const PFILTROS = {
  todos:['Todos',()=>true], visibles:['Visibles en la tienda',p=>p.visible], ocultos:['Ocultos',p=>!p.visible],
  agotados:['Sin stock',p=>p.agotado], sinprecio:['Sin precio',p=>!p.precio], sinfoto:['Sin foto',p=>!p.foto],
  nuevos:['Marcados como nuevos',p=>p.nuevo], oferta:['En oferta',p=>p.precio_anterior>p.precio && p.precio>0]
};
function filteredProductos(){
  const q=slug(state.prodQ).replace(/-/g,' ');
  return (state.productos||[]).filter(p=>
    (!state.prodMarca || p.marca===state.prodMarca) &&
    PFILTROS[state.prodFiltro][1](p) &&
    (!q || slug(`${p.marca} ${p.nombre} ${p.ml||''}`).replace(/-/g,' ').includes(q)));
}
async function viewProductos(){
  if(!state.productos) loading('Cargando productos…');
  try{ await loadProductos(); }
  catch(e){ fail(e,'No se pudieron cargar los productos'); render(emptyBox('No se pudieron cargar los productos','Revisá la conexión y volvé a entrar a esta sección.')); return; }
  if(state.view!=='productos') return;
  const marcas=[...new Set(state.productos.map(p=>p.marca))].sort((a,b)=>a.localeCompare(b,'es'));
  if(state.prodMarca && !marcas.includes(state.prodMarca)) state.prodMarca='';
  render(`
    <div class="head"><div><h1>Productos</h1><p>Tocá el precio para cambiarlo. Los cambios se ven en la tienda al recargarla.</p></div>
      <div class="head-actions">
        <button class="btn" type="button" id="prodAdjust">${ICON.percent}Ajustar precios</button>
        <button class="btn btn-primary" type="button" id="prodNew">${ICON.plus}Nuevo perfume</button>
      </div></div>
    <div class="toolbar">
      <label class="search">${ICON.search}<input class="input" type="search" id="prodQ" placeholder="Buscar perfume" aria-label="Buscar perfume" value="${esc(state.prodQ)}"></label>
      <select class="select" id="prodMarca" aria-label="Marca"><option value="">Todas las marcas</option>${marcas.map(m=>`<option${m===state.prodMarca?' selected':''}>${esc(m)}</option>`).join('')}</select>
      <select class="select" id="prodFiltro" aria-label="Mostrar">${Object.entries(PFILTROS).map(([k,[l]])=>`<option value="${k}"${k===state.prodFiltro?' selected':''}>${l}</option>`).join('')}</select>
    </div>
    <p class="summary" id="prodSummary"></p>
    <div id="prodList"></div>`);
  $('#prodQ').oninput=e=>{ state.prodQ=e.target.value; drawProdList(); };
  $('#prodMarca').onchange=e=>{ state.prodMarca=e.target.value; drawProdList(); };
  $('#prodFiltro').onchange=e=>{ state.prodFiltro=e.target.value; drawProdList(); };
  $('#prodNew').onclick=()=>openEditor(null);
  $('#prodAdjust').onclick=openAdjust;
  $('#prodSummary').onclick=e=>{ const b=e.target.closest('[data-pf]'); if(!b) return; state.prodFiltro=b.dataset.pf; $('#prodFiltro').value=b.dataset.pf; drawProdList(); };
  bindProdList();
  drawProdList();
}
function prodRow(p){
  const tags=[
    p.agotado?'<span class="badge b-out">Sin stock</span>':'',
    !p.visible?'<span class="badge b-hidden">Oculto</span>':'',
    p.nuevo?'<span class="badge b-new">Nuevo</span>':'',
    p.precio_anterior>p.precio&&p.precio>0?'<span class="badge b-out">Oferta</span>':'',
    !p.foto?'<span class="badge">Sin foto</span>':''
  ].join('');
  return `<div class="prod${p.visible?'':' is-hidden'}" data-id="${esc(p.id)}">
    <div class="thumb">${p.foto?`<img src="${esc(imgSrc(p.foto))}" alt="" loading="lazy">`:`<span>${esc(p.marca.charAt(0))}</span>`}</div>
    <div class="p-info"><small>${esc(p.marca)}${p.ml?` · ${p.ml} ml`:''}</small><strong>${esc(p.nombre)}</strong>${tags?`<div class="p-tags">${tags}</div>`:''}</div>
    <label class="p-price input-pre"><span>${p.moneda==="USD"?"US$":"$"}</span><input class="input${p.precio?'':' zero'}" inputmode="numeric" data-price value="${fmtNum(p.precio)}" placeholder="A confirmar" aria-label="Precio de ${esc(prodLabel(p))}"></label>
    <div class="p-toggles">
      <label class="switch" title="Hay stock"><input type="checkbox" data-stock${p.agotado?'':' checked'}><i></i><span>Stock</span></label>
      <label class="switch" title="Se ve en la tienda"><input type="checkbox" data-visible${p.visible?' checked':''}><i></i><span>Visible</span></label>
      <button class="btn btn-sm" type="button" data-edit>Editar</button>
    </div>
  </div>`;
}
function drawSummary(){
  const all=state.productos, list=filteredProductos();
  const n=f=>all.filter(PFILTROS[f][1]).length;
  const link=(f,txt)=>n(f)?` · <button type="button" data-pf="${f}"><b>${n(f)}</b> ${txt}</button>`:'';
  $('#prodSummary').innerHTML=`<span><b>${all.length}</b> perfumes${list.length!==all.length?` (se ven ${list.length})`:''}</span>${link('sinprecio','sin precio')}${link('sinfoto','sin foto')}${link('agotados','sin stock')}${link('ocultos','ocultos')}`;
  return list;
}
function drawProdList(){
  if(!$('#prodList')) return;
  const all=state.productos, list=drawSummary();
  $('#prodList').innerHTML = list.length ? `<div class="prods">${list.map(prodRow).join('')}</div>`
    : emptyBox('No hay perfumes con ese filtro', all.length?'Probá con otra búsqueda o elegí “Todos”.':'Tocá “Nuevo perfume” para cargar el primero.');
}
function bindProdList(){
  const box=$('#prodList');
  const rowOf=el=>{ const r=el.closest('.prod'); return r && state.productos.find(p=>p.id===r.dataset.id); };
  const redrawRow=p=>{ const r=box.querySelector(`.prod[data-id="${CSS.escape(p.id)}"]`); if(r) r.outerHTML=prodRow(p); };
  box.addEventListener('click',e=>{ if(e.target.closest('[data-edit]')){ const p=rowOf(e.target); if(p) openEditor(p.id); } });
  box.addEventListener('focusin',e=>{ if(e.target.matches('[data-price]')) setTimeout(()=>e.target.select(),0); });
  box.addEventListener('input',e=>{ if(!e.target.matches('[data-price]')) return; const v=parseNum(e.target.value); e.target.value=fmtNum(v); });
  box.addEventListener('keydown',e=>{ if(e.target.matches('[data-price]') && e.key==='Enter'){ e.preventDefault(); e.target.blur(); } });
  box.addEventListener('change',async e=>{
    const el=e.target, p=rowOf(el); if(!p) return;
    if(el.matches('[data-price]')){
      const v=parseNum(el.value); if(v===p.precio) return;
      const { error } = await sb.from('productos').update({precio:v}).eq('id',p.id);
      if(error){ el.value=fmtNum(p.precio); return fail(error,'No se pudo guardar el precio'); }
      p.precio=v; el.classList.toggle('zero',!v); el.classList.add('saved'); setTimeout(()=>el.classList.remove('saved'),1400);
      toast(v?`${p.nombre}: ${money(v)}`:`${p.nombre}: precio a confirmar`);
      drawSummary();
    } else if(el.matches('[data-stock],[data-visible]')){
      const field=el.matches('[data-stock]')?'agotado':'visible';
      const val=field==='agotado'?!el.checked:el.checked;
      const { error } = await sb.from('productos').update({[field]:val}).eq('id',p.id);
      if(error){ el.checked=!el.checked; return fail(error,'No se pudo guardar'); }
      p[field]=val; redrawRow(p); drawSummary();
      toast(field==='agotado'?(val?`${p.nombre}: sin stock`:`${p.nombre}: con stock`):(val?`${p.nombre} se ve en la tienda`:`${p.nombre} quedó oculto`));
    }
  });
}

/* ---------- Ajuste de precios en bloque ---------- */
function openAdjust(){
  const list=filteredProductos().filter(p=>p.precio>0);
  const scope = list.length===state.productos.filter(p=>p.precio>0).length ? 'todos los perfumes con precio' : 'los perfumes que se ven con el filtro actual';
  if(!list.length){ toast('No hay perfumes con precio en esta lista. Cargá precios primero.', true); return; }
  const ex=list[0];
  openDlg(`${dlgHead('Ajustar precios', `Se aplica a ${scope}: <b>${list.length}</b>.`)}
    <form class="dlg-body" id="adjForm">
      <div class="grid2">
        <label class="field">Porcentaje<div class="input-pre"><span>%</span><input class="input" name="pct" type="number" step="0.1" min="-90" max="500" required placeholder="10"></div><span class="hint">Positivo sube, negativo baja. Ej: 10 o -5.</span></label>
        <label class="field">Redondear a<select class="select" name="red"><option value="1">Sin redondeo</option><option value="10">$ 10</option><option value="100" selected>$ 100</option><option value="500">$ 500</option><option value="1000">$ 1.000</option></select></label>
      </div>
      <p class="quote" id="adjPrev">Ejemplo: ${esc(prodLabel(ex))}, ${money(ex.precio)}.</p>
      <p class="hint">También se ajusta el precio tachado de las ofertas. Los perfumes con precio a confirmar no cambian.</p>
    </form>
    <div class="dlg-foot"><button class="btn" type="button" data-x>Cancelar</button><button class="btn btn-primary" type="submit" form="adjForm" id="adjOk">Aplicar</button></div>`, true);
  const f=$('#adjForm');
  const calc=v=>{ const pct=parseFloat(f.pct.value)||0, r=+f.red.value; return Math.round(v*(1+pct/100)/r)*r; };
  const prev=()=>{ $('#adjPrev').textContent=`Ejemplo: ${prodLabel(ex)}, ${money(ex.precio)} → ${money(calc(ex.precio))}.`; };
  f.pct.oninput=prev; f.red.onchange=prev;
  f.onsubmit=async e=>{
    e.preventDefault(); const pct=parseFloat(f.pct.value);
    if(!pct){ f.pct.focus(); return; }
    await busy($('#adjOk'), async()=>{
      const { data, error } = await sb.rpc('ajustar_precios',{ids:list.map(p=>p.id), porcentaje:pct, redondeo:+f.red.value});
      if(error) return fail(error,'No se pudieron ajustar los precios');
      await loadProductos(); dlg.close(); drawProdList();
      toast(`Listo: ${data} precios ${pct>0?'subieron':'bajaron'} ${Math.abs(pct)}%`);
    });
  };
}

/* ---------- Fotos y archivos ---------- */
const pathFromUrl = url => { const m=String(url||'').match(new RegExp(`/storage/v1/object/public/${BUCKET}/(.+)$`)); return m?decodeURIComponent(m[1]):null; };
async function removeFiles(urls){
  const paths=urls.map(pathFromUrl).filter(Boolean);
  if(paths.length) await sb.storage.from(BUCKET).remove(paths).catch(()=>{});
}
// Achica la foto (lado mayor 1400 px) y la pasa a WebP, que conserva la transparencia y pesa poco.
async function prepareImage(file){
  if(!/^image\//.test(file.type)) throw new Error('El archivo no es una imagen.');
  let src;
  try{ src=await createImageBitmap(file); }
  catch(_){ src=await new Promise((res,rej)=>{ const i=new Image(); i.onload=()=>res(i); i.onerror=()=>rej(new Error('No se pudo abrir la imagen. Probá con JPG o PNG.')); i.src=URL.createObjectURL(file); }); }
  const w=src.width, h=src.height, k=Math.min(1,1400/Math.max(w,h));
  let c=document.createElement('canvas'); c.width=Math.round(w*k); c.height=Math.round(h*k);
  const x=c.getContext('2d',{willReadFrequently:true}); x.drawImage(src,0,0,c.width,c.height);
  // se quita el fondo liso (blanco, gris…) y se recorta al frasco: así se ve igual que las demás
  // fotos en la tienda y en el banner, sin recuadro blanco
  try{
    const r=quitarFondo(x.getImageData(0,0,c.width,c.height).data, c.width, c.height);
    if(r){ c=document.createElement('canvas'); c.width=r.w; c.height=r.h; c.getContext('2d').putImageData(new ImageData(r.data,r.w,r.h),0,0); }
  }catch(e){ console.warn('No se pudo quitar el fondo; se sube la foto como está.', e); }
  let blob=await new Promise(r=>c.toBlob(r,'image/webp',.9));
  if(!blob || blob.type!=='image/webp') blob=await new Promise(r=>c.toBlob(r,'image/png'));
  return blob;
}
async function upload(blob, name, contentType){
  const ext = contentType==='image/webp'?'webp':contentType==='image/png'?'png':contentType==='image/jpeg'?'jpg':'glb';
  const path=`productos/${Date.now()}-${Math.random().toString(36).slice(2,8)}-${name}.${ext}`;
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, {contentType, cacheControl:'31536000', upsert:false});
  if(error) throw error;
  return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/* ---------- Ajuste del 3D (columnas de supabase/4-ajustes-3d.sql) ----------
   Retoques para que el frasco 3D quede fiel a la foto. Vacío = como se arma siempre.
   Lo más cómodo es ajustarlos en el calibrador, que muestra el frasco en vivo. */
const AJ3D = [
  {k:'recorte_izq', l:'Recortar a la izquierda', min:0, max:.4, step:.01, pct:true, h:'Saca del volumen lo que sobresale a la izquierda (asas, cintas, medallones). La foto del frente no cambia.'},
  {k:'recorte_der', l:'Recortar a la derecha', min:0, max:.4, step:.01, pct:true, h:'Lo mismo del lado derecho.'},
  {k:'recorte_arriba', l:'Enderezar la tapa', min:0, max:.15, step:.01, pct:true, h:'Si la tapa termina en punta por el bisel de la foto, esas filas toman el ancho de la fila sana.'},
  {k:'recorte_abajo', l:'Enderezar la base', min:0, max:.15, step:.01, pct:true, h:'Lo mismo para la base.'}
];
function ajuste3dHTML(p){
  const v=k=>p[k]??0, est=p.foto_estado||'';
  return `<details class="aj3d"${(p.recorte_izq||p.recorte_der||p.recorte_arriba||p.recorte_abajo||(p.simetria&&p.simetria!=='no')||p.esquina||p.color_costado||(p.textura_costado&&p.textura_costado!=='foto')||p.foto_estado)?' open':''}>
    <summary>Ajuste del 3D <span class="hint">(opcional; más cómodo en el calibrador)</span></summary>
    <div class="aj3d-body">
      ${p.id?`<a class="btn btn-sm" style="justify-self:start" href="../calibrar.html#id=${encodeURIComponent(p.id)}" target="_blank" rel="noopener">Abrir en el calibrador (vista en vivo)</a>`:''}
      ${AJ3D.map(a=>`<label class="field">${a.l}
        <div class="range-row"><input type="range" name="${a.k}" min="${a.min}" max="${a.max}" step="${a.step}" value="${v(a.k)}"><output data-for="${a.k}">${Math.round(v(a.k)*100)} %</output></div>
        <span class="hint">${a.h}</span></label>`).join('')}
      <div class="field">Ángulo de la esquina
        <label class="check" style="font-weight:500"><input type="checkbox" name="esquinaAuto"${p.esquina==null?' checked':''}>Automático según la forma</label>
        <div class="range-row"${p.esquina==null?' hidden':''} data-esquina><span class="hint">Más costado</span><input type="range" name="esquina" min="0.6" max="1.5" step="0.05" value="${p.esquina??1.35}"><span class="hint">Más frente</span><output data-for="esquina">${(p.esquina??1.35).toFixed(2)}</output></div>
        <span class="hint">Hasta dónde llega la foto del frente antes de pasar al costado.</span>
      </div>
      <label class="field">Simetría
        <select class="select" name="simetria">${[['no','No (usar la silueta tal cual)'],['auto','Automática (la mitad más prolija)'],['izquierda','Copiar la mitad izquierda'],['derecha','Copiar la mitad derecha']].map(([k,l])=>`<option value="${k}"${(p.simetria||'no')===k?' selected':''}>${l}</option>`).join('')}</select>
        <span class="hint">Usa una mitad de la silueta espejada. Sirve cuando un lado tiene un medallón, una sombra o un corte.</span></label>
      <div class="field">Costados
        <div class="seg">${[['foto','Con la foto'],['color','Color liso'],['lado','Cara lateral de la foto']].map(([k,l])=>`<label><input type="radio" name="textura_costado" value="${k}"${(p.textura_costado||'foto')===k?' checked':''}><span>${l}</span></label>`).join('')}</div>
        <label class="check" style="font-weight:500;margin-top:6px"><input type="checkbox" name="colorFijo"${p.color_costado?' checked':''}>Forzar un color <input type="color" name="color_costado" value="${p.color_costado||'#888888'}"${p.color_costado?'':' disabled'}></label>
        <span class="hint">“Con la foto” continúa el material del frasco en los costados. “Color liso” o un color fijo sirven si la foto tiene reflejos fuertes en los bordes. “Cara lateral de la foto” es para fotos de 3/4: el costado que se ve, marcado con el recorte de ese lado, se usa como costado sin cortarlo del frente.</span>
      </div>
      <div class="grid2">
        <label class="field">Estado de la foto
          <select class="select" name="foto_estado">${[['','Sin revisar'],['ok','Bien'],['ajustada','Ajustada'],['reemplazar','Hay que reemplazarla']].map(([k,l])=>`<option value="${k}"${est===k?' selected':''}>${l}</option>`).join('')}</select></label>
        <label class="field">Nota<input class="input" name="foto_nota" maxlength="300" value="${esc(p.foto_nota||'')}" placeholder="Ej: la foto es de otra edición"></label>
      </div>
    </div>
  </details>`;
}
function bindAjuste3d(f){
  f.addEventListener('input',e=>{
    const o=f.querySelector(`output[data-for="${e.target.name}"]`); if(!o) return;
    o.textContent = e.target.name==='esquina' ? (+e.target.value).toFixed(2) : `${Math.round(+e.target.value*100)} %`;
  });
  f.esquinaAuto.onchange=()=>{ $('[data-esquina]',f).hidden=f.esquinaAuto.checked; };
  f.colorFijo.onchange=()=>{ f.color_costado.disabled=!f.colorFijo.checked; };
}
function leerAjuste3d(f){
  const r=n=>Math.round(n*100)/100;
  return {
    recorte_izq:r(+f.recorte_izq.value), recorte_der:r(+f.recorte_der.value),
    recorte_arriba:r(+f.recorte_arriba.value), recorte_abajo:r(+f.recorte_abajo.value),
    esquina:f.esquinaAuto.checked?null:r(+f.esquina.value),
    simetria:f.simetria.value==='no'?null:f.simetria.value,
    textura_costado:f.textura_costado.value==='foto'?null:f.textura_costado.value,
    color_costado:f.colorFijo.checked?f.color_costado.value:null,
    foto_estado:f.foto_estado.value||null, foto_nota:f.foto_nota.value.trim()
  };
}

/* ---------- Editor de perfume ---------- */
function nextOrden(){ return (state.productos||[]).reduce((m,p)=>Math.max(m,p.orden||0),0)+10; }
function uniqueId(base, except){ let id=base||'perfume', n=2; while(state.productos.some(p=>p.id===id && p.id!==except)) id=`${base}-${n++}`; return id; }

function openEditor(id){
  const isNew=!id;
  const orig = isNew ? null : state.productos.find(p=>p.id===id);
  if(!isNew && !orig) return;
  const p = isNew ? {id:'',marca:state.prodMarca||'',nombre:'',ml:100,precio:0,precio_anterior:0,genero:null,familia:null,notas:null,foto:'',foto_atras:'',foto_izq:'',foto_der:'',forma:'cuadrado',profundidad:null,modelo:'',nuevo:true,agotado:false,visible:true,orden:nextOrden()} : {...orig};
  const uploaded=new Set();   // archivos subidos en esta edición (si se cancela, se borran)
  const replaced=new Set();   // archivos guardados que se reemplazaron (se borran al guardar)
  let saved=false;
  const marcas=[...new Set(state.productos.map(x=>x.marca))].sort((a,b)=>a.localeCompare(b,'es'));
  const notas=p.notas||{};
  const photoBox=(key,label)=>`<div class="photo" data-photo="${key}">
      <span class="field" style="margin:0">${label}</span>
      <div class="photo-box">${p[key]?`<img src="${esc(imgSrc(p[key]))}" alt="">`:'<span>Sin foto</span>'}</div>
      <div class="photo-actions"><label class="btn btn-sm">${p[key]?'Cambiar':'Subir foto'}<input type="file" accept="image/*" hidden></label>${p[key]?'<button class="btn btn-sm btn-danger" type="button" data-clear>Quitar</button>':''}</div>
    </div>`;

  openDlg(`${dlgHead(isNew?'Nuevo perfume':p.nombre, isNew?'Completá los datos y guardá.':esc(p.marca))}
    <form class="dlg-body" id="edForm" novalidate>
      <div class="group"><h3>Datos</h3>
        <div class="grid2">
          <label class="field">Marca<input class="input" name="marca" list="marcasList" required maxlength="60" value="${esc(p.marca)}"></label>
          <label class="field">Nombre<input class="input" name="nombre" required maxlength="120" value="${esc(p.nombre)}"></label>
        </div>
        <datalist id="marcasList">${marcas.map(m=>`<option value="${esc(m)}">`).join('')}</datalist>
        <div class="grid3">
          <label class="field">Tamaño (ml)<input class="input" name="ml" inputmode="numeric" value="${p.ml??''}" placeholder="Sin dato"></label>
          <label class="field">Género<select class="select" name="genero"><option value="">Sin definir</option>${GENEROS.map(g=>`<option${p.genero===g?' selected':''}>${g}</option>`).join('')}</select></label>
          <label class="field">Orden<input class="input" name="orden" type="number" step="1" value="${p.orden}"><span class="hint">Menor = aparece antes.</span></label>
        </div>
        ${isNew?`<label class="field">Identificador<input class="input" name="pid" value="" placeholder="se completa solo" pattern="[a-z0-9]+(-[a-z0-9]+)*"><span class="hint">Se arma solo con la marca y el nombre. No se puede cambiar después.</span></label>`:`<p class="hint">Identificador: <code>${esc(p.id)}</code></p>`}
      </div>

      <div class="group"><h3>Precio</h3>
        <div class="field">Moneda
          <div class="seg">${[['ARS','Pesos ($)'],['USD','Dólares (US$)']].map(([k,l])=>`<label><input type="radio" name="moneda" value="${k}"${(p.moneda||'ARS')===k?' checked':''}><span>${l}</span></label>`).join('')}</div>
          <span class="hint">En la tienda se muestra “US$” para que el cliente vea que el precio es en dólares.</span>
        </div>
        <div class="grid2">
          <label class="field">Precio<div class="input-pre"><span data-sim>${p.moneda==='USD'?'US$':'$'}</span><input class="input" name="precio" inputmode="numeric" value="${fmtNum(p.precio)}" placeholder="A confirmar"></div><span class="hint">Vacío = “Precio a confirmar”.</span></label>
          <label class="field">Precio anterior<div class="input-pre"><span data-sim>${p.moneda==='USD'?'US$':'$'}</span><input class="input" name="precio_anterior" inputmode="numeric" value="${fmtNum(p.precio_anterior)}" placeholder="Sin oferta"></div><span class="hint">Se muestra tachado. Tiene que ser mayor al precio.</span></label>
        </div>
      </div>

      <div class="group"><h3>Estado</h3>
        <div class="seg" style="gap:18px">
          <label class="switch"><input type="checkbox" name="stock"${p.agotado?'':' checked'}><i></i>Hay stock</label>
          <label class="switch"><input type="checkbox" name="visible"${p.visible?' checked':''}><i></i>Visible en la tienda</label>
          <label class="switch"><input type="checkbox" name="nuevo"${p.nuevo?' checked':''}><i></i>Nuevo</label>
        </div>
      </div>

      <div class="group"><h3>Fotos y 3D</h3>
        <p class="hint">Foto del frasco solo, de frente y con fondo liso (ideal: PNG sin fondo). Con la foto la tienda arma el frasco 3D que gira. La de atrás es opcional y mejora el giro.</p>
        <div class="photos">${photoBox('foto','Frente')}${photoBox('foto_atras','Atrás (opcional)')}</div>
        <details class="aj3d"${p.foto_izq||p.foto_der?' open':''}><summary>Fotos de los costados <span class="hint">(opcional; mejoran mucho el giro)</span></summary>
          <div class="aj3d-body"><p class="hint">Girá el frasco 90° y sacá cada costado de frente, con el mismo encuadre que la de adelante. Con estas fotos el 3D usa los costados reales y mide solo el grosor del frasco.</p>
          <div class="photos">${photoBox('foto_izq','Costado izquierdo')}${photoBox('foto_der','Costado derecho')}</div></div>
        </details>
        <div class="field">Forma del frasco
          <div class="seg">${FORMAS.map(([k,l])=>`<label><input type="radio" name="forma" value="${k}"${p.forma===k?' checked':''}><span>${l}</span></label>`).join('')}</div>
        </div>
        <div class="field">Grosor del frasco
          <label class="check" style="font-weight:500"><input type="checkbox" name="profAuto"${p.profundidad==null?' checked':''}>Automático según la forma</label>
          <div class="range-row"${p.profundidad==null?' hidden':''} id="profRow"><span class="hint">Fino</span><input type="range" name="profundidad" min="0.2" max="1" step="0.05" value="${p.profundidad??0.6}"><span class="hint">Grueso</span><output>${(p.profundidad??0.6).toFixed(2)}</output></div>
        </div>
        <div class="field" data-model>Modelo 3D real (.glb, opcional)
          <div class="photo-actions" style="align-items:center">
            <span class="hint" style="flex:1" data-model-name>${p.modelo?'Cargado. Tiene prioridad sobre la foto.':'Ninguno'}</span>
            <label class="btn btn-sm" style="flex:none">${p.modelo?'Cambiar':'Subir .glb'}<input type="file" accept=".glb,model/gltf-binary" hidden></label>
            ${p.modelo?'<button class="btn btn-sm btn-danger" style="flex:none" type="button" data-clear-model>Quitar</button>':''}
          </div>
        </div>
        ${ajuste3dHTML(p)}
      </div>

      <div class="group"><h3>Descripción</h3>
        <label class="field">Familia olfativa<select class="select" name="familia"><option value="">Sin definir</option>${FAMILIAS.map(f=>`<option${p.familia===f?' selected':''}>${f}</option>`).join('')}</select></label>
        <label class="field">Acordes principales (estilo Fragrantica)<input class="input" name="acordes" value="${esc((notas.acordes||[]).join(', '))}" placeholder="Ej: cálido especiado, dulce, avainillado, canela, ámbar"></label>
        <div class="grid3">
          <label class="field">Notas de salida<input class="input" name="salida" value="${esc((notas.salida||[]).join(', '))}" placeholder="Ej: bergamota, pimienta"></label>
          <label class="field">Notas de corazón<input class="input" name="corazon" value="${esc((notas.corazon||[]).join(', '))}" placeholder="Ej: rosa, canela"></label>
          <label class="field">Notas de fondo<input class="input" name="fondo" value="${esc((notas.fondo||[]).join(', '))}" placeholder="Ej: vainilla, oud"></label>
        </div>
        <p class="hint">Separá las notas con comas. Cuando al menos 6 perfumes tienen familia, en la tienda aparece el buscador “Tu aroma”.</p>
      </div>
      <p class="form-msg" id="edMsg" role="alert" hidden></p>
    </form>
    <div class="dlg-foot">
      ${isNew?'':'<button class="btn btn-danger grow" type="button" id="edDel">Eliminar</button>'}
      <button class="btn" type="button" data-x>Cancelar</button>
      <button class="btn btn-primary" type="submit" form="edForm" id="edSave">${isNew?'Crear perfume':'Guardar'}</button>
    </div>`);

  const f=$('#edForm');
  // Identificador automático para perfumes nuevos
  let idTouched=false;
  const autoId=()=>{ if(isNew && !idTouched) f.pid.value=uniqueId(slug(`${f.marca.value} ${f.nombre.value}`)); };
  if(isNew){ f.marca.oninput=autoId; f.nombre.oninput=autoId; f.pid.oninput=()=>{ idTouched=true; f.pid.value=slug(f.pid.value)||f.pid.value.toLowerCase(); }; }
  // Precios con separador de miles
  [f.precio,f.precio_anterior].forEach(i=>i.oninput=()=>{ i.value=fmtNum(parseNum(i.value)); });
  f.ml.oninput=()=>{ f.ml.value=f.ml.value.replace(/\D/g,''); };
  f.profAuto.onchange=()=>{ $('#profRow').hidden=f.profAuto.checked; };
  f.profundidad.oninput=()=>{ $('#profRow output').textContent=(+f.profundidad.value).toFixed(2); };
  bindAjuste3d(f);
  f.querySelectorAll("[name=moneda]").forEach(r=>r.onchange=()=>{ f.querySelectorAll("[data-sim]").forEach(s=>s.textContent=f.moneda.value==="USD"?"US$":"$"); });

  // Fotos
  const setFile=(key,url)=>{
    const old=p[key];
    if(old){ uploaded.has(old) ? (removeFiles([old]), uploaded.delete(old)) : replaced.add(old); }
    p[key]=url; if(url) uploaded.add(url);
  };
  const ETIQ_FOTO={foto:'Frente', foto_atras:'Atrás (opcional)', foto_izq:'Costado izquierdo', foto_der:'Costado derecho'};
  const redrawPhoto=key=>{ const box=$(`[data-photo="${key}"]`,f); box.outerHTML=photoBox(key, ETIQ_FOTO[key]); };
  f.addEventListener('change',async e=>{
    const ph=e.target.closest('[data-photo]');
    if(ph && e.target.type==='file' && e.target.files[0]){
      const key=ph.dataset.photo, box=$('.photo-box',ph); box.classList.add('busy');
      try{ const blob=await prepareImage(e.target.files[0]); const url=await upload(blob, `${slug(f.nombre.value)||'perfume'}-${({foto:'frente',foto_atras:'atras',foto_izq:'izq',foto_der:'der'})[key]}`, blob.type); setFile(key,url); redrawPhoto(key); }
      catch(err){ box.classList.remove('busy'); fail(err,'No se pudo subir la foto'); }
      return;
    }
    if(e.target.closest('[data-model]') && e.target.type==='file' && e.target.files[0]){
      const file=e.target.files[0];
      if(!/\.glb$/i.test(file.name)) return toast('El modelo tiene que ser un archivo .glb', true);
      const name=$('[data-model-name]',f); name.textContent='Subiendo…';
      try{ const url=await upload(file, `${slug(f.nombre.value)||'perfume'}-modelo`, 'model/gltf-binary'); setFile('modelo',url); name.textContent='Cargado. Se guarda al tocar Guardar.'; }
      catch(err){ name.textContent=p.modelo?'Cargado.':'Ninguno'; fail(err,'No se pudo subir el modelo'); }
    }
  });
  f.addEventListener('click',e=>{
    const c=e.target.closest('[data-clear]'); if(c){ const key=c.closest('[data-photo]').dataset.photo; setFile(key,''); redrawPhoto(key); return; }
    if(e.target.closest('[data-clear-model]')){ setFile('modelo',''); $('[data-model-name]',f).textContent='Se quita al guardar.'; e.target.closest('[data-clear-model]').remove(); }
  });
  dlg.addEventListener('close',()=>{ if(!saved && uploaded.size) removeFiles([...uploaded]); },{once:true});

  // Guardar
  f.onsubmit=async e=>{
    e.preventDefault();
    const msg=t=>{ const m=$('#edMsg'); m.textContent=t; m.hidden=!t; if(t) m.scrollIntoView({block:'nearest'}); };
    $$('[aria-invalid]',f).forEach(i=>i.removeAttribute('aria-invalid'));
    const bad=[];
    const marca=f.marca.value.trim(), nombre=f.nombre.value.trim();
    if(!marca) bad.push(f.marca); if(!nombre) bad.push(f.nombre);
    let newId=null;
    if(isNew){ autoId(); newId=slug(f.pid.value); if(!newId) bad.push(f.pid); else if(state.productos.some(x=>x.id===newId)){ f.pid.setAttribute('aria-invalid','true'); return msg('Ya hay un perfume con ese identificador. Cambialo un poco (por ejemplo, agregá el tamaño).'); } }
    if(bad.length){ bad.forEach(i=>i.setAttribute('aria-invalid','true')); bad[0].focus(); return msg('Completá los campos marcados.'); }
    const precio=parseNum(f.precio.value), precioAnt=parseNum(f.precio_anterior.value);
    if(precioAnt && precioAnt<=precio){ f.precio_anterior.setAttribute('aria-invalid','true'); return msg('El precio anterior tiene que ser mayor al precio actual (si no, dejalo vacío).'); }
    const list=s=>s.split(',').map(x=>x.trim()).filter(Boolean);
    const n={
      acordes:list(f.acordes?f.acordes.value:''),
      salida:list(f.salida.value),
      corazon:list(f.corazon.value),
      fondo:list(f.fondo.value)
    };
    const ml=parseNum(f.ml.value);
    const row={
      marca, nombre, ml:ml||null, precio, precio_anterior:precioAnt, moneda:f.moneda.value==='USD'?'USD':'ARS',
      genero:f.genero.value||null, familia:f.familia.value||null,
      notas:(n.salida.length||n.corazon.length||n.fondo.length||n.acordes.length)?n:null,
      foto:p.foto||'', foto_atras:p.foto_atras||'', foto_izq:p.foto_izq||'', foto_der:p.foto_der||'', modelo:p.modelo||'',
      forma:f.forma.value, profundidad:f.profAuto.checked?null:+f.profundidad.value,
      agotado:!f.stock.checked, visible:f.visible.checked, nuevo:f.nuevo.checked,
      orden:parseInt(f.orden.value,10)||0,
      ...leerAjuste3d(f)
    };
    // si la base todavía no tiene las columnas de los costados (falta 10-fotos-costados.sql) y no se usan, no se mandan
    if(!p.foto_izq && !p.foto_der && !state.productos.some(x=>'foto_izq' in x)){ delete row.foto_izq; delete row.foto_der; }
    await busy($('#edSave'), async()=>{
      const q = isNew ? sb.from('productos').insert({id:newId, ...row}).select().single()
                      : sb.from('productos').update(row).eq('id',p.id).select().single();
      const { data, error } = await q;
      if(error) return msg(`No se pudo guardar: ${explain(error)}`);
      saved=true;
      if(replaced.size) removeFiles([...replaced]);
      if(isNew) state.productos.push(data); else Object.assign(orig,data);
      state.productos.sort((a,b)=>(a.orden-b.orden)||a.marca.localeCompare(b.marca,'es')||a.nombre.localeCompare(b.nombre,'es'));
      dlg.close(); drawProdList(); toast(isNew?`Creaste ${data.nombre}`:'Cambios guardados');
    });
  };

  // Eliminar
  if(!isNew) $('#edDel').onclick=async()=>{
    const { data:slides } = await sb.from('banner').select('id,titulo,perfumes').contains('perfumes',[p.id]);
    const extra = slides&&slides.length ? `<br><br>También se saca del banner (${slides.map(s=>`“${esc(s.titulo)}”`).join(', ')}).` : '';
    if(!await confirmar('Eliminar perfume', `Se borra <b>${esc(prodLabel(p))}</b> de la tienda y del panel, con sus fotos. No se puede deshacer.<br><br>Si solo no hay stock o no lo querés mostrar por un tiempo, mejor apagá “Hay stock” o “Visible”.${extra}`, 'Eliminar', true)){ openEditor(p.id); return; }
    for(const s of (slides||[])) await sb.from('banner').update({perfumes:s.perfumes.filter(x=>x!==p.id)}).eq('id',s.id);
    const { error } = await sb.from('productos').delete().eq('id',p.id);
    if(error) return fail(error,'No se pudo eliminar');
    saved=true; removeFiles([orig.foto,orig.foto_atras,orig.foto_izq,orig.foto_der,orig.modelo,...uploaded].filter(Boolean));
    state.productos=state.productos.filter(x=>x.id!==p.id); state.banner=null;
    drawProdList(); toast(`Eliminaste ${p.nombre}`);
  };
}

/* =====================================================================
   BANNER
   ===================================================================== */
async function loadBanner(){
  const { data, error } = await sb.from('banner').select('*').order('orden').order('id');
  if(error) throw error;
  state.banner=data;
}
const tipoDe = f => f.marcas&&f.marcas.length?'marca' : f.generos&&f.generos.length?'genero' : f.buscar?'buscar' : f.nuevos?'nuevos' : f.ofertas?'ofertas' : 'todos';
async function viewBanner(){
  if(!state.banner) loading('Cargando banner…');
  try{ await Promise.all([loadBanner(), state.productos?null:loadProductos()]); }
  catch(e){ fail(e,'No se pudo cargar el banner'); render(emptyBox('No se pudo cargar el banner','Revisá la conexión y volvé a entrar a esta sección.')); return; }
  if(state.view!=='banner') return;
  render(`
    <div class="head"><div><h1>Banner</h1><p>Las diapositivas grandes del inicio, con los frascos que giran. Se muestran en este orden.</p></div>
      <div class="head-actions"><button class="btn btn-primary" type="button" id="slideNew">${ICON.plus}Agregar diapositiva</button></div></div>
    <div class="slides" id="slides"></div>`);
  $('#slideNew').onclick=addSlide;
  drawSlides();
}
function drawSlides(focusId){
  const box=$('#slides'); if(!box) return;
  if(!state.banner.length){ box.innerHTML=emptyBox('No hay diapositivas','Sin diapositivas, el banner no se muestra en la tienda. Tocá “Agregar diapositiva”.'); return; }
  const prods=[...state.productos].sort((a,b)=>prodLabel(a).localeCompare(prodLabel(b),'es'));
  const marcas=[...new Set(state.productos.map(p=>p.marca))].sort((a,b)=>a.localeCompare(b,'es'));
  const opts=sel=>`<option value="">Ninguno</option>`+prods.map(p=>`<option value="${esc(p.id)}"${p.id===sel?' selected':''}>${esc(prodLabel(p))}${!p.visible?' (oculto)':p.agotado?' (sin stock)':''}</option>`).join('');
  box.innerHTML=state.banner.map((s,i)=>{
    const t=tipoDe(s.filtro||{}), f=s.filtro||{};
    return `<form class="card slide-card" data-slide="${s.id}">
      <div class="slide-head"><span class="slide-num">${i+1}</span><strong>${esc(s.titulo||'Sin título')}</strong>
        <label class="switch"><input type="checkbox" name="activo"${s.activo?' checked':''}><i></i><span>Visible</span></label></div>
      <div class="slide-body">
        <label class="field">Título<input class="input" name="titulo" maxlength="80" value="${esc(s.titulo)}" required></label>
        <label class="field">Texto<textarea class="textarea" name="texto" rows="2" maxlength="220">${esc(s.texto)}</textarea></label>
        <div class="grid2">
          <label class="field">Texto del botón<input class="input" name="boton" maxlength="30" value="${esc(s.boton)}"></label>
          <label class="field">Al tocar el botón, mostrar<select class="select" name="tipo">
            ${[['todos','Todos los perfumes'],['marca','Una marca'],['genero','Un género'],['buscar','Una búsqueda'],['nuevos','Novedades'],['ofertas','Ofertas']].map(([k,l])=>`<option value="${k}"${t===k?' selected':''}>${l}</option>`).join('')}
          </select></label>
        </div>
        <label class="field" data-v="marca"${t==='marca'?'':' hidden'}>Marca<select class="select" name="v_marca">${marcas.map(m=>`<option${(f.marcas||[])[0]===m?' selected':''}>${esc(m)}</option>`).join('')}</select></label>
        <label class="field" data-v="genero"${t==='genero'?'':' hidden'}>Género<select class="select" name="v_genero">${GENEROS.map(g=>`<option${(f.generos||[])[0]===g?' selected':''}>${g}</option>`).join('')}</select></label>
        <label class="field" data-v="buscar"${t==='buscar'?'':' hidden'}>Buscar<input class="input" name="v_buscar" value="${esc(f.buscar||'')}" placeholder="Ej: odyssey"><span class="hint">Muestra los perfumes cuyo nombre o marca contienen esta palabra.</span></label>
        <div class="field">Frascos que giran (hasta 3)
          <div class="picks">${[0,1,2].map(k=>`<select class="select" name="p${k}" aria-label="Frasco ${k+1}">${opts((s.perfumes||[])[k])}</select>`).join('')}</div>
        </div>
      </div>
      <div class="slide-foot">
        <div style="display:flex;gap:6px">
          <button class="btn btn-sm btn-icon" type="button" data-move="-1" aria-label="Subir"${i===0?' disabled':''}>${ICON.up}</button>
          <button class="btn btn-sm btn-icon" type="button" data-move="1" aria-label="Bajar"${i===state.banner.length-1?' disabled':''}>${ICON.down}</button>
          <button class="btn btn-sm btn-danger" type="button" data-del>Eliminar</button>
        </div>
        <button class="btn btn-sm btn-primary" type="submit">Guardar</button>
      </div>
    </form>`;}).join('');
  $$('form[data-slide]',box).forEach(bindSlide);
  if(focusId){ const el=box.querySelector(`[data-slide="${focusId}"]`); if(el){ el.scrollIntoView({behavior:'smooth',block:'start'}); el.titulo.focus({preventScroll:true}); } }
}
function bindSlide(form){
  const s=state.banner.find(x=>x.id===+form.dataset.slide);
  form.tipo.onchange=()=>$$('[data-v]',form).forEach(el=>el.hidden=el.dataset.v!==form.tipo.value);
  form.addEventListener('input',()=>{ state.dirty=true; });
  form.activo.onchange=async()=>{
    const { error } = await sb.from('banner').update({activo:form.activo.checked}).eq('id',s.id);
    if(error){ form.activo.checked=!form.activo.checked; return fail(error,'No se pudo guardar'); }
    s.activo=form.activo.checked; toast(s.activo?'La diapositiva se ve en la tienda':'Diapositiva oculta');
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    const t=form.tipo.value, filtro={};
    if(t==='marca') filtro.marcas=[form.v_marca.value];
    if(t==='genero') filtro.generos=[form.v_genero.value];
    if(t==='buscar'){ const q=form.v_buscar.value.trim(); if(!q){ form.v_buscar.focus(); return toast('Escribí qué buscar', true); } filtro.buscar=q; }
    if(t==='nuevos') filtro.nuevos=true;
    if(t==='ofertas') filtro.ofertas=true;
    const perfumes=[...new Set([form.p0.value,form.p1.value,form.p2.value].filter(Boolean))];
    if(!form.titulo.value.trim()){ form.titulo.focus(); return toast('Poné un título', true); }
    const upd={titulo:form.titulo.value.trim(), texto:form.texto.value.trim(), boton:form.boton.value.trim()||'Ver perfumes', filtro, perfumes};
    await busy(form.querySelector('[type=submit]'), async()=>{
      const { error } = await sb.from('banner').update(upd).eq('id',s.id);
      if(error) return fail(error,'No se pudo guardar la diapositiva');
      Object.assign(s,upd); state.dirty=false;
      form.querySelector('.slide-head strong').textContent=upd.titulo;
      toast(perfumes.length?'Diapositiva guardada':'Guardada. Elegí al menos un frasco: sin frascos la diapositiva no se muestra.', !perfumes.length);
    });
  };
  form.querySelector('[data-del]').onclick=async()=>{
    if(!await confirmar('Eliminar diapositiva', `Se borra “${esc(s.titulo||'Sin título')}”. Si solo la querés esconder un tiempo, apagá “Visible”.`, 'Eliminar', true)) return;
    const { error } = await sb.from('banner').delete().eq('id',s.id);
    if(error) return fail(error,'No se pudo eliminar');
    state.banner=state.banner.filter(x=>x.id!==s.id); state.dirty=false; drawSlides(); toast('Diapositiva eliminada');
  };
  $$('[data-move]',form).forEach(b=>b.onclick=async()=>{
    if(state.dirty && !confirm('Hay cambios sin guardar en el banner. Si movés la diapositiva se pierden. ¿Seguir?')) return;
    const i=state.banner.indexOf(s), j=i+(+b.dataset.move), o=state.banner[j]; if(!o) return;
    // se reescribe el orden de todas para que quede prolijo (10, 20, 30…)
    const order=[...state.banner]; [order[i],order[j]]=[order[j],order[i]];
    const res=await Promise.all(order.map((x,k)=>sb.from('banner').update({orden:(k+1)*10}).eq('id',x.id)));
    const err=res.find(r=>r.error); if(err) return fail(err.error,'No se pudo mover');
    order.forEach((x,k)=>x.orden=(k+1)*10); state.banner=order; state.dirty=false; drawSlides(s.id);
  });
}
async function addSlide(){
  const orden=(state.banner||[]).reduce((m,s)=>Math.max(m,s.orden),0)+10;
  const { data, error } = await sb.from('banner').insert({orden, titulo:'Nueva diapositiva', texto:'', boton:'Ver perfumes', filtro:{}, perfumes:[], activo:false}).select().single();
  if(error) return fail(error,'No se pudo crear la diapositiva');
  state.banner.push(data); drawSlides(data.id);
  toast('Completala, guardala y después prendé “Visible”');
}

/* =====================================================================
   TIENDA (datos generales)
   ===================================================================== */
async function loadTienda(){
  const { data, error } = await sb.from('tienda').select('datos').eq('id',1).maybeSingle();
  if(error) throw error;
  state.tienda=(data&&data.datos)||{};
}
async function viewTienda(){
  if(!state.tienda) loading('Cargando datos de la tienda…');
  try{ await loadTienda(); }
  catch(e){ fail(e,'No se pudieron cargar los datos'); render(emptyBox('No se pudieron cargar los datos de la tienda','Revisá la conexión y volvé a entrar a esta sección.')); return; }
  if(state.view!=='tienda') return;
  const t=state.tienda, cd=t.codigoDescuento||null;
  let pagos=Array.isArray(t.pagos)?[...t.pagos]:[];
  const txtField=(name,label,hint)=>`<label class="field">${label}<input class="input" name="${name}" maxlength="120" value="${esc(t[name]||'')}"><span class="hint">${hint} Vacío = no se muestra.</span></label>`;
  render(`
    <div class="head"><div><h1>Tienda</h1><p>Datos generales de la página. Los cambios se ven en la tienda al recargarla.</p></div></div>
    <form class="card" id="tForm" novalidate>
      <div class="section"><h2>Pedidos y contacto</h2><p class="hint">Adónde llegan los pedidos y cómo te contactan los clientes.</p>
        <div class="stack">
          <label class="field">WhatsApp para pedidos
            <input class="input" name="whatsapp" inputmode="tel" value="${esc(t.whatsapp||'')}" placeholder="5493511234567">
            <span class="hint" id="waHint">Con 54, 9 y la característica, sin 0 ni 15 ni espacios. Ej: 5493511234567 para un celular de Córdoba.</span>
          </label>
          <div class="grid2">
            <label class="field">Email<input class="input" name="email" type="email" value="${esc(t.email||'')}" placeholder="hola@tutienda.com"></label>
            <label class="field">Instagram<div class="input-pre"><span>@</span><input class="input" name="instagram" value="${esc(String(t.instagram||'').replace(/^@/,''))}" placeholder="usuario"></div></label>
          </div>
          <label class="field">Texto del pie de página<textarea class="textarea" name="descripcion" rows="2" maxlength="240">${esc(t.descripcion||'')}</textarea></label>
        </div>
      </div>
      <div class="section"><h2>Envíos, entregas y garantías</h2><p class="hint">Lo que se promete a los clientes en la barra de arriba, en cada perfume y en el pie.</p>
        <div class="stack">
          <label class="field">Envío gratis desde<div class="input-pre" style="max-width:260px"><span>$</span><input class="input" name="envioGratisDesde" inputmode="numeric" value="${fmtNum(t.envioGratisDesde)}" placeholder="Sin envío gratis"></div><span class="hint">Vacío = no hay envío gratis (se oculta la barra de la bolsa).</span></label>
          <div class="grid2">
            ${txtField('envios','Envíos','Barra de arriba y pie. Ej: “Envíos a todo el país”.')}
            ${txtField('despacho','Despacho','Pie de página. Ej: “Despachamos en 24 h hábiles”.')}
            ${txtField('entrega','Tiempo de entrega','En cada perfume. Ej: “Llega en 24 a 48 h hábiles”.')}
            ${txtField('cambios','Cambios','En cada perfume. Ej: “Cambios dentro de los 30 días”.')}
          </div>
          ${txtField('originales','Garantía','Barra de arriba y pie. Ej: “Perfumes originales, sellados y con factura”.')}
        </div>
      </div>
      <div class="section"><h2>Cómo se ven los perfumes</h2><p class="hint">Elegí cómo se muestran los perfumes en toda la tienda: las tarjetas, el banner y la ficha de cada uno.</p>
        <div class="vista-opciones">
          <label class="vista-op"><input type="radio" name="vista" value="3d"${t.vista!=='fotos'?' checked':''}><span><b>Frascos 3D que giran</b><small>Cada perfume gira en 3D armado con su foto. El cliente lo puede girar con el dedo o el mouse.</small></span></label>
          <label class="vista-op"><input type="radio" name="vista" value="fotos"${t.vista==='fotos'?' checked':''}><span><b>Fotos fijas</b><small>Se muestra la foto de cada perfume, quieta y más grande. La página carga más rápido.</small></span></label>
        </div>
      </div>
      <div class="section"><h2>Medios de pago</h2><p class="hint">Aparecen en el formulario del pedido (el cliente elige uno) y en el pie de página.</p>
        <div class="stack">
          <div class="chips" id="pagos"></div>
          <div class="chips" id="pagosSug"></div>
          <div class="add-row"><input class="input" id="pagoNuevo" placeholder="Otro medio de pago" maxlength="40" aria-label="Otro medio de pago"><button class="btn" type="button" id="pagoAdd">Agregar</button></div>
        </div>
      </div>
      <div class="section"><h2>Código de descuento</h2><p class="hint">Si está activo, en la bolsa aparece un campo para cargar el código.</p>
        <div class="stack">
          <label class="switch"><input type="checkbox" name="cdActivo"${cd?' checked':''}><i></i>Activo</label>
          <div class="grid2" id="cdFields"${cd?'':' hidden'}>
            <label class="field">Código<input class="input" name="cdCodigo" maxlength="30" value="${esc(cd?cd.codigo:'')}" placeholder="Ej: GRINGO10" style="text-transform:uppercase"></label>
            <label class="field">Descuento<div class="input-pre"><span>%</span><input class="input" name="cdPct" type="number" min="1" max="90" value="${cd?cd.porcentaje:''}" placeholder="10"></div></label>
          </div>
        </div>
      </div>
      <div class="form-foot"><p class="form-msg" id="tMsg" hidden></p><button class="btn btn-primary" type="submit" id="tSave">Guardar cambios</button></div>
    </form>
    <div class="card section" style="margin-top:18px">
      <h2>Tu cuenta</h2><p class="hint">Ingresaste como ${esc(user.email)}.</p>
      <form class="add-row" id="pwForm" style="margin-top:12px"><input class="input" type="password" name="pw" minlength="8" autocomplete="new-password" placeholder="Contraseña nueva" aria-label="Contraseña nueva" required><button class="btn" type="submit">Cambiar</button></form>
    </div>`);

  const f=$('#tForm');
  const drawPagos=()=>{
    $('#pagos').innerHTML=pagos.length?pagos.map((p,i)=>`<span class="chip">${esc(p)}<button type="button" data-rm="${i}" aria-label="Quitar ${esc(p)}">${ICON.x}</button></span>`).join(''):'<span class="hint">Sin medios de pago: el formulario del pedido no pregunta cómo paga.</span>';
    const sug=PAGOS_SUGERIDOS.filter(s=>!pagos.some(p=>p.toLowerCase()===s.toLowerCase()));
    $('#pagosSug').innerHTML=sug.map(s=>`<button class="btn btn-sm" type="button" data-sug="${esc(s)}">${ICON.plus}${esc(s)}</button>`).join('');
  };
  const addPago=v=>{ v=v.trim(); if(!v || pagos.some(p=>p.toLowerCase()===v.toLowerCase())) return; pagos.push(v); state.dirty=true; drawPagos(); };
  $('#pagos').onclick=e=>{ const b=e.target.closest('[data-rm]'); if(b){ pagos.splice(+b.dataset.rm,1); state.dirty=true; drawPagos(); } };
  $('#pagosSug').onclick=e=>{ const b=e.target.closest('[data-sug]'); if(b) addPago(b.dataset.sug); };
  $('#pagoAdd').onclick=()=>{ addPago($('#pagoNuevo').value); $('#pagoNuevo').value=''; };
  $('#pagoNuevo').onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); $('#pagoAdd').click(); } };
  drawPagos();

  const waCheck=()=>{
    const d=f.whatsapp.value.replace(/\D/g,''), h=$('#waHint');
    if(!d){ h.innerHTML='<b style="color:var(--rose)">Sin número, la tienda no puede recibir pedidos.</b>'; return; }
    const ok=/^549\d{10}$/.test(d);
    h.innerHTML = ok ? `Bien. <a class="link" href="https://wa.me/${d}" target="_blank" rel="noopener">Probar el número</a>`
      : 'Revisalo: los celulares de Argentina van con 549 y 10 números más (característica sin 0 + número sin 15). Ej: 5493511234567.';
  };
  f.whatsapp.oninput=waCheck; waCheck();
  f.envioGratisDesde.oninput=()=>{ f.envioGratisDesde.value=fmtNum(parseNum(f.envioGratisDesde.value)); };
  f.cdActivo.onchange=()=>{ $('#cdFields').hidden=!f.cdActivo.checked; };
  f.addEventListener('input',()=>{ state.dirty=true; });
  f.addEventListener('change',()=>{ state.dirty=true; });

  f.onsubmit=async e=>{
    e.preventDefault();
    const m=$('#tMsg'); m.hidden=true;
    let codigoDescuento=null;
    if(f.cdActivo.checked){
      const codigo=f.cdCodigo.value.trim().toUpperCase(), pct=parseInt(f.cdPct.value,10);
      if(!codigo || !(pct>=1 && pct<=90)){ m.textContent='Completá el código y un descuento entre 1 y 90%, o desactivalo.'; m.classList.remove('ok'); m.hidden=false; return; }
      codigoDescuento={codigo, porcentaje:pct};
    }
    if(f.email.value.trim() && !f.email.checkValidity()){ m.textContent='Revisá el email.'; m.classList.remove('ok'); m.hidden=false; f.email.focus(); return; }
    const datos={...state.tienda,
      whatsapp:f.whatsapp.value.replace(/\D/g,''), email:f.email.value.trim(),
      instagram:f.instagram.value.trim().replace(/^@/,'').replace(/^https?:\/\/(www\.)?instagram\.com\//i,'').replace(/\/.*$/,''),
      descripcion:f.descripcion.value.trim(), envioGratisDesde:parseNum(f.envioGratisDesde.value),
      envios:f.envios.value.trim(), despacho:f.despacho.value.trim(), entrega:f.entrega.value.trim(),
      cambios:f.cambios.value.trim(), originales:f.originales.value.trim(),
      pagos, codigoDescuento,
      vista:f.vista.value==='fotos'?'fotos':'3d'
    };
    await busy($('#tSave'), async()=>{
      const { error } = await sb.from('tienda').upsert({id:1, datos});
      if(error) return fail(error,'No se pudieron guardar los datos');
      state.tienda=datos; state.dirty=false; toast('Datos de la tienda guardados');
    });
  };
  $('#pwForm').onsubmit=async e=>{
    e.preventDefault(); const pw=e.target.pw.value;
    if(pw.length<8) return toast('La contraseña tiene que tener al menos 8 caracteres', true);
    const { error } = await sb.auth.updateUser({password:pw});
    if(error) return fail(error,'No se pudo cambiar la contraseña');
    e.target.reset(); toast('Contraseña cambiada');
  };
}

boot().catch(e=>{ console.error(e); show('auth'); authForm('loginForm'); formMsg('#loginMsg', `No se pudo iniciar el panel: ${explain(e)}`); });
