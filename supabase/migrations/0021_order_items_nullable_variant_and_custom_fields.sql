-- ============================================================================
-- Migration: 0021_order_items_nullable_variant_and_custom_fields.sql
-- Ensure order_items allows NULL variant_id for Custom In-Shop Items and
-- includes the custom item / lens customization / prescription columns.
-- ============================================================================

ALTER TABLE public.order_items
  ALTER COLUMN variant_id DROP NOT NULL;

ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS custom_item_name text,
  ADD COLUMN IF NOT EXISTS custom_name text,
  ADD COLUMN IF NOT EXISTS prescription_id uuid REFERENCES public.prescriptions(id),
  ADD COLUMN IF NOT EXISTS lens_customization jsonb,
  ADD COLUMN IF NOT EXISTS gst_rate numeric(5,2) DEFAULT 5.00;

NOTIFY pgrst, 'reload schema';
