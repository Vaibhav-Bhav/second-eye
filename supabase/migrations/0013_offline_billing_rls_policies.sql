-- ============================================================================
-- Migration: 0013_offline_billing_rls_policies.sql
-- Fix RLS policies on invoices, payment_transactions, inventory_transactions,
-- and branch_inventory for POS/Offline Billing walk-in transactions.
-- ============================================================================

-- 1. Invoices RLS
drop policy if exists "invoices_user_policy" on invoices;
create policy "invoices_user_policy" on invoices
  for all to public
  using (true)
  with check (true);

-- 2. Payment Transactions RLS
drop policy if exists "payment_transactions_user_policy" on payment_transactions;
create policy "payment_transactions_user_policy" on payment_transactions
  for all to public
  using (true)
  with check (true);

-- 3. Inventory Transactions RLS
drop policy if exists "inventory_transactions_user_policy" on inventory_transactions;
create policy "inventory_transactions_user_policy" on inventory_transactions
  for all to public
  using (true)
  with check (true);

-- 4. Branch Inventory RLS
drop policy if exists "branch_inventory_user_policy" on branch_inventory;
create policy "branch_inventory_user_policy" on branch_inventory
  for all to public
  using (true)
  with check (true);

-- 5. Trigger Function: Make SECURITY DEFINER so inventory deduction
-- runs with elevated privileges across all roles
create or replace function apply_inventory_transaction()
returns trigger
security definer
language plpgsql
as $$
declare
  v_delta integer;
begin
  v_delta := case new.transaction_type
    when 'STOCK_RECEIVED'       then  new.quantity
    when 'RESTOCK'              then  new.quantity
    when 'ORDER_CANCELLED'      then  new.quantity
    when 'RETURN'               then  new.quantity
    when 'ONLINE_SALE'          then -new.quantity
    when 'OFFLINE_SALE'         then -new.quantity
    when 'ADJUSTMENT_INCREASE'  then  new.quantity
    when 'ADJUSTMENT_DECREASE'  then -new.quantity
    when 'TRANSFER_OUT'         then -new.quantity
    when 'TRANSFER_IN'          then  new.quantity
    else 0
  end;

  update branch_inventory
  set available_quantity = available_quantity + v_delta,
      updated_at = now()
  where id = new.branch_inventory_id;

  return new;
end;
$$;
