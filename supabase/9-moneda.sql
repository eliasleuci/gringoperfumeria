-- =====================================================================
-- Moneda del precio por producto: 'ARS' (pesos, por defecto) o 'USD' (dólares).
-- Se elige en el panel, al lado del precio. Correr en Supabase → SQL Editor.
-- Se puede repetir.
-- =====================================================================
alter table public.productos add column if not exists moneda text not null default 'ARS';
alter table public.productos drop constraint if exists productos_moneda_valida;
alter table public.productos add constraint productos_moneda_valida check (moneda in ('ARS','USD'));

-- Xerjoff Erba Pura se vende en dólares
update public.productos set moneda = 'USD' where id = 'xerjoff-erba-pura';

select id, nombre, precio, moneda from public.productos where moneda = 'USD';
