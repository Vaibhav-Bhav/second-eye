-- ============================================================================
-- SecondEye OMS — Atomic stock-transfer RPCs
-- Replaces the multi-step JS await chain with two ACID-safe stored procedures.
--
-- Why SECURITY DEFINER?
--   Both functions are called by the service-role client (supabaseAdmin), but
--   SECURITY DEFINER makes the intent explicit and future-proofs the functions
--   in case a non-service-role path ever tries to call them directly.  They
--   still enforce their own business rules (stock check, status guard, etc.)
--   rather than relying purely on the caller to be trustworthy.
-- ============================================================================

-- ─────────────────────────────────────────────────────────────────────────────
-- RPC 1: initiate_stock_transfer
--   Creates the stock_transfers record, logs TRANSFER_OUT on the source branch,
--   and flips status to 'In Transit' — all inside one implicit transaction.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function initiate_stock_transfer(
  p_variant_id           uuid,
  p_source_branch_id     uuid,
  p_destination_branch_id uuid,
  p_quantity             integer,
  p_initiated_by         uuid
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_source_bi_id   uuid;
  v_transfer_id    uuid;
  v_result         jsonb;
begin
  -- ① Guard: source branch must have an inventory row for this variant.
  --    We do NOT create it here — if the source has never stocked this
  --    variant, the transfer should not be allowed.
  select id
    into v_source_bi_id
    from branch_inventory
   where branch_id  = p_source_branch_id
     and variant_id = p_variant_id;

  if v_source_bi_id is null then
    raise exception 'SOURCE_NO_INVENTORY'
      using detail = 'Source branch has no inventory record for this variant.';
  end if;

  -- ② Create the stock_transfers record (status = 'Pending' initially).
  insert into stock_transfers (
    variant_id, source_branch_id, destination_branch_id,
    quantity, transfer_status, initiated_by
  ) values (
    p_variant_id, p_source_branch_id, p_destination_branch_id,
    p_quantity, 'Pending', p_initiated_by
  )
  returning id into v_transfer_id;

  -- ③ Log TRANSFER_OUT on the source.
  --    The apply_inventory_transaction trigger fires here, subtracting qty
  --    from branch_inventory.available_quantity.  If the result would go
  --    negative, the table's CHECK (available_quantity >= 0) rejects the
  --    UPDATE and the whole transaction rolls back — including the INSERT
  --    above.  No orphaned transfer record is possible.
  insert into inventory_transactions (
    branch_inventory_id, transaction_type, quantity, reference_id,
    performed_by, remarks
  ) values (
    v_source_bi_id, 'TRANSFER_OUT', p_quantity, v_transfer_id,
    p_initiated_by,
    'Transfer to branch ' || p_destination_branch_id::text
  );

  -- ④ Advance status to 'In Transit'.
  update stock_transfers
     set transfer_status = 'In Transit'
   where id = v_transfer_id;

  -- ⑤ Return the final transfer row as JSONB so the caller can forward it.
  select to_jsonb(st)
    into v_result
    from stock_transfers st
   where st.id = v_transfer_id;

  return v_result;

exception
  when check_violation then
    -- branch_inventory.available_quantity CHECK failed → insufficient stock.
    -- Postgres already rolled back everything above.
    raise exception 'INSUFFICIENT_STOCK'
      using detail = 'Not enough available stock at the source branch.';
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- RPC 2: complete_stock_transfer
--   Upserts the destination branch_inventory row, logs TRANSFER_IN, and marks
--   the transfer Completed — all inside one implicit transaction.
--   Uses SELECT … FOR UPDATE to prevent double-completion races.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function complete_stock_transfer(
  p_transfer_id  uuid,
  p_received_by  uuid
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_transfer       stock_transfers%rowtype;
  v_dest_bi_id     uuid;
  v_result         jsonb;
begin
  -- ① Lock the transfer row to prevent concurrent completions.
  select *
    into v_transfer
    from stock_transfers
   where id = p_transfer_id
     for update;

  if not found then
    raise exception 'TRANSFER_NOT_FOUND'
      using detail = 'No stock transfer found with the given ID.';
  end if;

  if v_transfer.transfer_status = 'Completed' then
    raise exception 'ALREADY_COMPLETED'
      using detail = 'This transfer has already been completed.';
  end if;

  if v_transfer.transfer_status = 'Cancelled' then
    raise exception 'TRANSFER_CANCELLED'
      using detail = 'This transfer has been cancelled and cannot be completed.';
  end if;

  -- ② Upsert destination branch_inventory.
  --    INSERT … ON CONFLICT DO NOTHING + follow-up SELECT avoids the race
  --    condition of maybeSingle() + separate INSERT.
  insert into branch_inventory (branch_id, variant_id, available_quantity)
  values (v_transfer.destination_branch_id, v_transfer.variant_id, 0)
  on conflict (branch_id, variant_id) do nothing;

  select id
    into v_dest_bi_id
    from branch_inventory
   where branch_id  = v_transfer.destination_branch_id
     and variant_id = v_transfer.variant_id;

  -- ③ Log TRANSFER_IN on the destination.
  --    The trigger fires and adds qty to available_quantity.
  insert into inventory_transactions (
    branch_inventory_id, transaction_type, quantity, reference_id,
    performed_by, remarks
  ) values (
    v_dest_bi_id, 'TRANSFER_IN', v_transfer.quantity, p_transfer_id,
    p_received_by,
    'Transfer from branch ' || v_transfer.source_branch_id::text
  );

  -- ④ Mark the transfer Completed.
  update stock_transfers
     set transfer_status = 'Completed',
         received_by     = p_received_by,
         completed_at    = now()
   where id = p_transfer_id;

  -- ⑤ Return the final transfer row.
  select to_jsonb(st)
    into v_result
    from stock_transfers st
   where st.id = p_transfer_id;

  return v_result;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Grant EXECUTE to service_role so supabaseAdmin can call both functions.
-- anon / authenticated roles are intentionally NOT granted execute — these
-- are trusted back-end operations only.
-- ─────────────────────────────────────────────────────────────────────────────
grant execute on function initiate_stock_transfer(uuid, uuid, uuid, integer, uuid) to service_role;
grant execute on function complete_stock_transfer(uuid, uuid) to service_role;
