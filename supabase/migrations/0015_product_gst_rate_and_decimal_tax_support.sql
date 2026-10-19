-- ============================================================================
-- Migration: 0015_product_gst_rate_and_decimal_tax_support.sql
-- Add gst_rate to products and ensure order_items & invoices use NUMERIC(5,2)
-- to support 2.5%, 5%, 9%, and 18% GST rates accurately without truncation.
-- ============================================================================

-- Add gst_rate to products
ALTER TABLE products ADD COLUMN IF NOT EXISTS gst_rate NUMERIC(5,2) DEFAULT 5.00;

-- Set sunglasses category to 18% if exists
UPDATE products 
SET gst_rate = 18.00 
WHERE category_id IN (SELECT id FROM categories WHERE LOWER(category_name) IN ('sunglasses', 'sunglass'))
  AND (gst_rate IS NULL OR gst_rate = 5.00);

-- Normalize existing decimal percentage representations in order_items if any
UPDATE order_items SET gst_rate = 5.00 WHERE gst_rate = 0.05;
UPDATE order_items SET gst_rate = 18.00 WHERE gst_rate = 0.18;

-- Ensure order_items.gst_rate is NUMERIC(5,2) with default 5.00
ALTER TABLE order_items ALTER COLUMN gst_rate TYPE NUMERIC(5,2);
ALTER TABLE order_items ALTER COLUMN gst_rate SET DEFAULT 5.00;

-- Ensure invoices.gst_rate is NUMERIC(5,2)
ALTER TABLE invoices ALTER COLUMN gst_rate TYPE NUMERIC(5,2);
