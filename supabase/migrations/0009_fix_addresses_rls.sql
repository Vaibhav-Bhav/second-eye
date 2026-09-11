-- ============================================================================
-- SecondEye OMS — Fix conflicting RLS policies on addresses table
--
-- Problem: Two migrations (0001 and 0003) both define overlapping policies on
-- the addresses table.  0001 uses a FOR ALL USING(...) policy, which in
-- PostgRES applies the USING predicate to SELECT/UPDATE/DELETE but NOT to
-- INSERT (INSERT needs a WITH CHECK clause).  0003 then adds separate
-- WITH CHECK policies.  The overlap means policy evaluation becomes ambiguous
-- and the service_role may still be blocked in edge-case Supabase Cloud
-- configurations where BYPASSRLS is not inherited by createClient().
--
-- Fix:
--   1. Drop all existing, duplicate address policies from both migrations.
--   2. Re-create clean, non-overlapping policies with correct USING /
--      WITH CHECK clauses.
--   3. Add an explicit service_role BYPASS policy so supabaseAdmin calls
--      (offline billing, admin operations) are never blocked regardless of
--      cloud BYPASSRLS configuration.
-- ============================================================================

-- Step 1: Drop all existing address policies to avoid duplicates
drop policy if exists "addresses_self_access" on addresses;
drop policy if exists "Users can view their own addresses" on addresses;
drop policy if exists "Users can insert their own addresses" on addresses;
drop policy if exists "Users can update their own addresses" on addresses;
drop policy if exists "Users can delete their own addresses" on addresses;

-- Step 2: Ensure RLS is enabled (idempotent)
alter table addresses enable row level security;

-- Step 3: Re-create clean, non-overlapping policies

-- Customers can read their own addresses
create policy addresses_select_own on addresses
  for select
  using (user_id = auth.uid());

-- Customers can create addresses only for themselves
create policy addresses_insert_own on addresses
  for insert
  with check (user_id = auth.uid());

-- Customers can update their own addresses
create policy addresses_update_own on addresses
  for update
  using (user_id = auth.uid());

-- Customers can delete their own addresses
create policy addresses_delete_own on addresses
  for delete
  using (user_id = auth.uid());

-- Step 4: Explicit service_role bypass policy.
-- This is the canonical Supabase pattern to ensure the service-role key
-- (used by supabaseAdmin on the API) always bypasses RLS for trusted
-- backend operations like offline billing, admin address creation etc.
-- It also guards against Supabase Cloud environments where BYPASSRLS
-- is not automatically granted to the service role.
create policy addresses_service_role_bypass on addresses
  for all
  using (
    (select current_setting('role', true)) = 'service_role'
    or
    auth.role() = 'service_role'
  )
  with check (
    (select current_setting('role', true)) = 'service_role'
    or
    auth.role() = 'service_role'
  );
