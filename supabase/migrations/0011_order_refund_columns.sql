-- ============================================================================
-- 0011_order_refund_columns.sql
-- Adds refund_id and cancelled_at columns to orders table,
-- and widens orders_payment_status_check constraint to include Refunded/refunded/Cancelled/cancelled.
-- ============================================================================

ALTER TABLE orders ADD COLUMN IF NOT EXISTS refund_id varchar(255);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;

ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_payment_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_payment_status_check 
  CHECK (payment_status in ('Pending', 'Success', 'Failed', 'Refunded', 'refunded', 'Cancelled', 'cancelled'));

-- Ensure lowercase cancelled is supported on order_status enum
ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'cancelled';
