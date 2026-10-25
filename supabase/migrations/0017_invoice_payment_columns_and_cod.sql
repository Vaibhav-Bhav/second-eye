-- ============================================================================
-- Migration: 0017_invoice_payment_columns_and_cod.sql
-- 1. Add amount_paid, balance_due, and payment_status to invoices table
-- 2. Update payment_status constraints on orders and payment_transactions
--    to support pending/Pending status for COD orders
-- ============================================================================

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS amount_paid NUMERIC(10,2) DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS balance_due NUMERIC(10,2) DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS payment_status VARCHAR(50) DEFAULT 'PAID IN FULL';

ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_payment_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_payment_status_check 
  CHECK (payment_status IN ('Pending', 'pending', 'Success', 'success', 'paid', 'Failed', 'failed', 'Refunded', 'refunded', 'Cancelled', 'cancelled'));

ALTER TABLE payment_transactions DROP CONSTRAINT IF EXISTS payment_transactions_payment_status_check;
ALTER TABLE payment_transactions ADD CONSTRAINT payment_transactions_payment_status_check 
  CHECK (payment_status IN ('Pending', 'pending', 'Success', 'success', 'Failed', 'failed'));

NOTIFY pgrst, 'reload schema';
