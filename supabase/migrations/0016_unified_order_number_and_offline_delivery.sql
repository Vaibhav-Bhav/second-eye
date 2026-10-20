-- ============================================================================
-- Migration: 0016_unified_order_number_and_offline_delivery.sql
-- 1. Create unified sequence starting at 1
-- 2. Generator function to format order numbers (SE-0001, SE-0002, etc.)
-- 3. Add delivery_method, courier_status, and shipping_address to orders
-- ============================================================================

-- 1. Create unified sequence starting at 1
create sequence if not exists public.order_number_seq start with 1 increment by 1;

-- 2. Helper function to format order numbers (SE-0001, SE-0002, etc.)
create or replace function public.generate_unified_order_number()
returns text as $$
declare
  seq_val bigint;
begin
  seq_val := nextval('public.order_number_seq');
  return 'SE-' || lpad(seq_val::text, 4, '0');
end;
$$ language plpgsql;

-- 3. Add delivery columns to orders table
alter table public.orders add column if not exists delivery_method text default 'STORE_PICKUP';
alter table public.orders add column if not exists courier_status text;
alter table public.orders add column if not exists shipping_address jsonb;

notify pgrst, 'reload schema';
