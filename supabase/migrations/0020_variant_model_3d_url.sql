-- ============================================================================
-- Migration: 0020_variant_model_3d_url.sql
-- Description: Add nullable model_3d_url column to product_variants so each
--              colorway can reference its own .glb 3D model for 360° viewing
--              and 3D Virtual Try-On.
-- ============================================================================

ALTER TABLE public.product_variants
ADD COLUMN IF NOT EXISTS model_3d_url text;

NOTIFY pgrst, 'reload schema';
