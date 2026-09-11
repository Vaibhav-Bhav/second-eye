-- ============================================================================
-- SecondEye OMS — RLS policies for stock_transfers
-- Adds RLS policies to the stock_transfers table to match the rest of the schema.
-- ============================================================================

alter table stock_transfers enable row level security;

-- Owner and Branch Manager can view stock transfers.
create policy stock_transfers_scoped_read on stock_transfers
  for select using (
    auth_role_name() = 'Owner'
    or (auth_role_name() = 'Branch Manager' and (source_branch_id = auth_branch_id() or destination_branch_id = auth_branch_id()))
  );

-- Owner and Branch Manager can insert stock transfers (API uses supabaseAdmin but this guards direct access).
create policy stock_transfers_scoped_insert on stock_transfers
  for insert with check (
    auth_role_name() = 'Owner'
    or (auth_role_name() = 'Branch Manager' and source_branch_id = auth_branch_id())
  );

-- Owner and Branch Manager can update stock transfers (e.g. mark as completed).
create policy stock_transfers_scoped_update on stock_transfers
  for update using (
    auth_role_name() = 'Owner'
    or (auth_role_name() = 'Branch Manager' and destination_branch_id = auth_branch_id())
  );
