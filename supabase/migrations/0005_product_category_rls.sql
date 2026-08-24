-- ============================================================================
-- SecondEye OMS — RLS policies for products & categories
-- Adds defense-in-depth: Owner-only write access at the DB level.
-- NOTE: The API already enforces this via requireRole('Owner') middleware,
-- and controllers use supabaseAdmin (service role) which bypasses RLS.
-- These policies guard against any future code path that might use a
-- user-scoped Supabase client, or direct PostgREST access.
-- ============================================================================

-- ────────────────────────────────────────────────────────────────────────────
-- PRODUCTS — public read, Owner-only write
-- ────────────────────────────────────────────────────────────────────────────
alter table products enable row level security;

create policy products_public_read on products
  for select using (true);

create policy products_owner_insert on products
  for insert with check (auth_role_name() = 'Owner');

create policy products_owner_update on products
  for update using (auth_role_name() = 'Owner');

create policy products_owner_delete on products
  for delete using (auth_role_name() = 'Owner');

-- ────────────────────────────────────────────────────────────────────────────
-- CATEGORIES — public read, Owner-only write
-- ────────────────────────────────────────────────────────────────────────────
alter table categories enable row level security;

create policy categories_public_read on categories
  for select using (true);

create policy categories_owner_insert on categories
  for insert with check (auth_role_name() = 'Owner');

create policy categories_owner_update on categories
  for update using (auth_role_name() = 'Owner');

create policy categories_owner_delete on categories
  for delete using (auth_role_name() = 'Owner');

-- ────────────────────────────────────────────────────────────────────────────
-- PRODUCT_VARIANTS — public read (via product catalog), Owner-only write
-- (included for completeness — variants are always mutated alongside products)
-- ────────────────────────────────────────────────────────────────────────────
alter table product_variants enable row level security;

create policy product_variants_public_read on product_variants
  for select using (true);

create policy product_variants_owner_insert on product_variants
  for insert with check (auth_role_name() = 'Owner');

create policy product_variants_owner_update on product_variants
  for update using (auth_role_name() = 'Owner');

create policy product_variants_owner_delete on product_variants
  for delete using (auth_role_name() = 'Owner');
