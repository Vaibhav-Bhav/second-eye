-- ============================================================================
-- Migration: 0014_order_items_tax_columns.sql
-- Add explicit cgst_amount and sgst_amount columns to order_items,
-- and add gst_rate, cgst_amount, and sgst_amount to invoices table
-- to ensure full 18% / 5% GST breakdown propagation.
-- ============================================================================

ALTER TABLE order_items ADD COLUMN IF NOT EXISTS cgst_amount NUMERIC(10,2) DEFAULT 0;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS sgst_amount NUMERIC(10,2) DEFAULT 0;

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS gst_rate NUMERIC(5,2);
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS cgst_amount NUMERIC(10,2);
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS sgst_amount NUMERIC(10,2);
