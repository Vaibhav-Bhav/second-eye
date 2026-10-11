-- ============================================================================
-- 0012_fix_prescription_type_check.sql
-- Widens prescriptions_prescription_type_check constraint to allow 'upload',
-- 'uploaded', 'image', 'manual', 'walk-in', 'file', 'later', 'none' case-insensitively.
-- ============================================================================

ALTER TABLE public.prescriptions DROP CONSTRAINT IF EXISTS prescriptions_prescription_type_check;
ALTER TABLE public.prescriptions ADD CONSTRAINT prescriptions_prescription_type_check 
  CHECK (LOWER(prescription_type::text) IN ('manual', 'image', 'walk-in', 'uploaded', 'upload', 'file', 'later', 'none'));
