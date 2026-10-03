-- ============================================================================
-- 0005_prescription_verification.sql
-- Adds prescription_status to orders and order_items
-- ============================================================================

-- Add prescription_status to orders
alter table if exists orders
  add column if not exists prescription_status varchar(50) default 'Not Applicable';

-- Add prescription_status to order_items
alter table if exists order_items
  add column if not exists prescription_status varchar(50) default 'Not Applicable';

-- Add index for fast querying in admin lab & prescriptions page
create index if not exists idx_orders_prescription_status on orders (prescription_status);
create index if not exists idx_order_items_prescription_status on order_items (prescription_status);
