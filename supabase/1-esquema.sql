-- =====================================================================
-- GRINGO PERFUMERÍA: base de datos en Supabase
-- Pegar entero en Supabase → SQL Editor → Run. Se puede volver a correr.
-- Después correr 2-datos-iniciales.sql (una sola vez) y 3-admin.sql.
-- =====================================================================

-- ---------- Administradores ----------
-- Solo los usuarios de esta tabla pueden editar. Que alguien tenga cuenta no alcanza.
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.admins enable row level security;
drop policy if exists "admin ve su fila" on public.admins;
create policy "admin ve su fila" on public.admins for select to authenticated using (user_id = auth.uid());

create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create or replace function public.tocar_actualizado() returns trigger language plpgsql as $$
begin new.actualizado = now(); return new; end $$;

-- ---------- Productos ----------
create table if not exists public.productos (
  id              text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  marca           text not null check (char_length(marca) between 1 and 60),
  nombre          text not null check (char_length(nombre) between 1 and 120),
  ml              int check (ml is null or ml between 1 and 5000),
  precio          int not null default 0 check (precio >= 0),
  precio_anterior int not null default 0 check (precio_anterior >= 0),
  genero          text check (genero in ('Femenino','Masculino','Unisex')),
  familia         text check (familia in ('Gourmand','Ámbar y especias','Amaderado y oud','Fresco y cítrico','Floral','Almizclado')),
  notas           jsonb,                       -- {"salida":[],"corazon":[],"fondo":[]}
  foto            text not null default '',
  foto_atras      text not null default '',
  forma           text not null default 'cuadrado' check (forma in ('cuadrado','redondo','plano')),
  profundidad     real check (profundidad is null or profundidad between 0.2 and 1),
  modelo          text not null default '',
  nuevo           boolean not null default false,
  agotado         boolean not null default false,
  visible         boolean not null default true,
  orden           int not null default 0,
  creado          timestamptz not null default now(),
  actualizado     timestamptz not null default now()
);
create index if not exists productos_orden on public.productos (orden, marca, nombre);
drop trigger if exists productos_actualizado on public.productos;
create trigger productos_actualizado before update on public.productos for each row execute function public.tocar_actualizado();

alter table public.productos enable row level security;
drop policy if exists "ver productos" on public.productos;
create policy "ver productos" on public.productos for select using (visible or public.es_admin());
drop policy if exists "admin edita productos" on public.productos;
create policy "admin edita productos" on public.productos for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- Ajustes del 3D por producto (mismo contenido que 4-ajustes-3d.sql, para instalaciones nuevas)
alter table public.productos
  add column if not exists esquina         real,
  add column if not exists recorte_izq     real not null default 0,
  add column if not exists recorte_der     real not null default 0,
  add column if not exists recorte_arriba  real not null default 0,
  add column if not exists recorte_abajo   real not null default 0,
  add column if not exists simetria        text,
  add column if not exists color_costado   text,
  add column if not exists textura_costado text,
  add column if not exists foto_estado     text,
  add column if not exists foto_nota       text not null default '';

-- rangos válidos (se recrean para poder correr el archivo más de una vez)
alter table public.productos drop constraint if exists productos_esquina_rango;
alter table public.productos add constraint productos_esquina_rango check (esquina is null or esquina between 0.6::real and 1.5::real);
alter table public.productos drop constraint if exists productos_recortes_rango;
alter table public.productos add constraint productos_recortes_rango check (
  recorte_izq between 0 and 0.4::real and recorte_der between 0 and 0.4::real and
  recorte_arriba between 0 and 0.15::real and recorte_abajo between 0 and 0.15::real);
alter table public.productos drop constraint if exists productos_simetria_valida;
alter table public.productos add constraint productos_simetria_valida check (simetria is null or simetria in ('no','auto','izquierda','derecha'));
alter table public.productos drop constraint if exists productos_color_costado_hex;
alter table public.productos add constraint productos_color_costado_hex check (color_costado is null or color_costado ~ '^#[0-9a-fA-F]{6}$');
alter table public.productos drop constraint if exists productos_textura_costado_valida;
alter table public.productos add constraint productos_textura_costado_valida check (textura_costado is null or textura_costado in ('color','foto','lado'));
alter table public.productos drop constraint if exists productos_foto_estado_valido;
alter table public.productos add constraint productos_foto_estado_valido check (foto_estado is null or foto_estado in ('ok','ajustada','reemplazar'));
alter table public.productos drop constraint if exists productos_foto_nota_largo;
alter table public.productos add constraint productos_foto_nota_largo check (char_length(foto_nota) <= 300);

-- Moneda del precio (mismo contenido que 9-moneda.sql)
alter table public.productos add column if not exists moneda text not null default 'ARS';
alter table public.productos drop constraint if exists productos_moneda_valida;
alter table public.productos add constraint productos_moneda_valida check (moneda in ('ARS','USD'));

-- Fotos reales de los costados (mismo contenido que 10-fotos-costados.sql)
alter table public.productos add column if not exists foto_izq text not null default '';
alter table public.productos add column if not exists foto_der text not null default '';

-- Ajuste de precios en bloque (por inflación, por ejemplo). Redondea al múltiplo indicado.
create or replace function public.ajustar_precios(ids text[], porcentaje numeric, redondeo int default 100)
returns int language plpgsql security invoker set search_path = public as $$
declare n int; r int := greatest(coalesce(redondeo,1),1);
begin
  if not public.es_admin() then raise exception 'Sin permiso'; end if;
  if porcentaje <= -100 or porcentaje > 1000 then raise exception 'Porcentaje fuera de rango'; end if;
  update public.productos set
    precio          = case when precio > 0 then (round(precio * (1 + porcentaje/100.0) / r) * r)::int else 0 end,
    precio_anterior = case when precio_anterior > 0 then (round(precio_anterior * (1 + porcentaje/100.0) / r) * r)::int else 0 end
  where id = any(ids) and precio > 0;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------- Banner ----------
create table if not exists public.banner (
  id        bigint generated always as identity primary key,
  orden     int not null default 0,
  titulo    text not null default '',
  texto     text not null default '',
  boton     text not null default 'Ver perfumes',
  filtro    jsonb not null default '{}',     -- {"marcas":[],"generos":[],"buscar":"","nuevos":true,"ofertas":true}
  perfumes  text[] not null default '{}',    -- hasta 3 ids de productos
  activo    boolean not null default true
);
alter table public.banner enable row level security;
drop policy if exists "ver banner" on public.banner;
create policy "ver banner" on public.banner for select using (activo or public.es_admin());
drop policy if exists "admin edita banner" on public.banner;
create policy "admin edita banner" on public.banner for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- ---------- Datos de la tienda (una sola fila) ----------
create table if not exists public.tienda (
  id          int primary key default 1 check (id = 1),
  datos       jsonb not null default '{}',
  actualizado timestamptz not null default now()
);
drop trigger if exists tienda_actualizado on public.tienda;
create trigger tienda_actualizado before update on public.tienda for each row execute function public.tocar_actualizado();
alter table public.tienda enable row level security;
drop policy if exists "ver tienda" on public.tienda;
create policy "ver tienda" on public.tienda for select using (true);
drop policy if exists "admin edita tienda" on public.tienda;
create policy "admin edita tienda" on public.tienda for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- ---------- Pedidos ----------
-- El público puede crear pedidos (se guardan al tocar "Enviar pedido por WhatsApp"),
-- pero no puede leerlos ni modificarlos. Solo el dueño los ve.
create table if not exists public.pedidos (
  id          bigint generated always as identity primary key,
  codigo      text not null unique check (codigo ~ '^GP-[A-Z0-9]{4,10}$'),
  creado      timestamptz not null default now(),
  estado      text not null default 'nuevo' check (estado in ('nuevo','confirmado','enviado','entregado','cancelado')),
  nombre      text not null check (char_length(nombre) between 1 and 80),
  apellido    text not null check (char_length(apellido) between 1 and 80),
  telefono    text not null check (char_length(telefono) between 6 and 40),
  entrega     text not null check (entrega in ('envio','retiro')),
  direccion   text not null default '' check (char_length(direccion) <= 160),
  piso        text not null default '' check (char_length(piso) <= 60),
  localidad   text not null default '' check (char_length(localidad) <= 80),
  provincia   text not null default '' check (char_length(provincia) <= 80),
  cp          text not null default '' check (char_length(cp) <= 20),
  pago        text not null default '' check (char_length(pago) <= 40),
  comentarios text not null default '' check (char_length(comentarios) <= 1000),
  items       jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 60),
  subtotal    int not null default 0,
  descuento   int not null default 0,
  total       int not null default 0,
  notas_admin text not null default ''
);
create index if not exists pedidos_creado on public.pedidos (creado desc);
alter table public.pedidos enable row level security;
drop policy if exists "cualquiera crea pedidos" on public.pedidos;
create policy "cualquiera crea pedidos" on public.pedidos for insert to anon, authenticated
  with check (estado = 'nuevo' and notas_admin = '');
drop policy if exists "admin ve pedidos" on public.pedidos;
create policy "admin ve pedidos" on public.pedidos for select to authenticated using (public.es_admin());
drop policy if exists "admin edita pedidos" on public.pedidos;
create policy "admin edita pedidos" on public.pedidos for update to authenticated using (public.es_admin()) with check (public.es_admin());
drop policy if exists "admin borra pedidos" on public.pedidos;
create policy "admin borra pedidos" on public.pedidos for delete to authenticated using (public.es_admin());

-- Freno contra pedidos falsos en masa. Como cualquiera puede crear pedidos, se limita
-- cuántos entran por teléfono y en total. Si se pasa, la base rechaza el pedido:
-- el cliente igual llega a WhatsApp, solo que ese pedido no queda guardado en el panel.
create or replace function public.limitar_pedidos() returns trigger
language plpgsql security definer set search_path = public as $$
declare tel text := regexp_replace(new.telefono, '[^0-9]', '', 'g');
begin
  new.creado := now();   -- la fecha la pone la base, no el navegador
  if (select count(*) from public.pedidos
        where creado > now() - interval '10 minutes'
          and regexp_replace(telefono, '[^0-9]', '', 'g') = tel) >= 3 then
    raise exception 'Demasiados pedidos desde este teléfono. Probá en unos minutos.';
  end if;
  if (select count(*) from public.pedidos where creado > now() - interval '1 minute') >= 20 then
    raise exception 'Demasiados pedidos seguidos. Probá en un minuto.';
  end if;
  return new;
end $$;
drop trigger if exists pedidos_limite on public.pedidos;
create trigger pedidos_limite before insert on public.pedidos for each row execute function public.limitar_pedidos();

-- ---------- Fotos y modelos 3D (Storage) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 20971520, array['image/png','image/jpeg','image/webp','model/gltf-binary','application/octet-stream'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Leer hace falta para borrar y reemplazar (Storage consulta el archivo antes).
-- Las fotos se ven en la tienda por la URL pública, que no pasa por estas reglas.
drop policy if exists "admin ve fotos" on storage.objects;
create policy "admin ve fotos" on storage.objects for select to authenticated using (bucket_id = 'fotos' and public.es_admin());
drop policy if exists "admin sube fotos" on storage.objects;
create policy "admin sube fotos" on storage.objects for insert to authenticated with check (bucket_id = 'fotos' and public.es_admin());
drop policy if exists "admin cambia fotos" on storage.objects;
create policy "admin cambia fotos" on storage.objects for update to authenticated using (bucket_id = 'fotos' and public.es_admin());
drop policy if exists "admin borra fotos" on storage.objects;
create policy "admin borra fotos" on storage.objects for delete to authenticated using (bucket_id = 'fotos' and public.es_admin());

-- ---------- Permisos de acceso a las tablas desde la web (Data API).
-- Los proyectos nuevos de Supabase ya no abren las tablas automáticamente:
-- sin esto, la tienda y el panel reciben "permission denied for table".
-- Estos permisos solo habilitan el acceso; QUÉ puede ver o cambiar cada uno lo
-- siguen decidiendo las reglas (RLS) de 1-esquema.sql: el público solo lee lo
-- visible y crea pedidos; solo los administradores editan.
grant usage on schema public to anon, authenticated;

-- catálogo, banner y datos de la tienda: todos leen, los administradores editan (RLS)
grant select on public.productos, public.banner, public.tienda to anon, authenticated;
grant insert, update, delete on public.productos, public.banner, public.tienda to authenticated;

-- pedidos: cualquiera crea; solo los administradores ven, editan y borran (RLS)
grant insert on public.pedidos to anon, authenticated;
grant select, update, delete on public.pedidos to authenticated;

-- administradores: cada usuario puede ver si figura (RLS)
grant select on public.admins to authenticated;

-- numeración automática de pedidos y diapositivas
grant usage, select on all sequences in schema public to anon, authenticated;

-- funciones
grant execute on function public.es_admin() to anon, authenticated;
grant execute on function public.ajustar_precios(text[], numeric, int) to authenticated;

-- versión de la estructura (el panel avisa si la base quedó atrás; ver actualizar-base.sql)
create or replace function public.version_base() returns int language sql immutable as $$ select 1 $$;
grant execute on function public.version_base() to anon, authenticated;
