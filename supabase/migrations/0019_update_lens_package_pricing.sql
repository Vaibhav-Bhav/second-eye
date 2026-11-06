-- ============================================================================
-- Migration: 0019_update_lens_package_pricing.sql
-- Description: Update lens package prices, names, descriptions, and feature
--              badges across Single Vision, Zero Power, Reading, Progressive,
--              and Bifocal groups.
-- ============================================================================

-- 1. Single Vision, Zero Power, and Reading Lenses (IDs starting with 8a000001):
--    - Standard BLUE Protection: ₹750
--    - Premium Low Reflection BLUE Protection: ₹999
--    - Driving Lenses: ₹1,499
--    - High Index Lenses: ₹1,999
UPDATE lens_packages
SET price = 750.00,
    name = 'Standard BLUE Protection',
    description = 'Standard everyday blue light blocking protection',
    features = '["Blue Light Block", "UV400 Shield", "Scratch Resistant"]'::jsonb,
    updated_at = now()
WHERE id = '8a000001-0000-0000-0000-000000000001';

UPDATE lens_packages
SET price = 999.00,
    name = 'Premium Low Reflection BLUE Protection',
    description = 'Easy to clean, anti-glare & blue light block',
    features = '["Easy to clean • Anti-glare • Blue light block"]'::jsonb,
    updated_at = now()
WHERE id = '8a000001-0000-0000-0000-000000000002';

UPDATE lens_packages
SET price = 1499.00,
    name = 'Driving Lenses',
    description = 'Specialized contrast-enhancing anti-glare for night and day driving',
    features = '["Drive Coat", "Blue Light Block", "Low Reflection"]'::jsonb,
    updated_at = now()
WHERE id = '8a000001-0000-0000-0000-000000000003';

UPDATE lens_packages
SET price = 1999.00,
    name = 'High Index Lenses',
    description = 'Ultra-thin lightweight high index lenses for higher powers',
    features = '["Thinnest Lens", "Blue Light Block", "Low Reflection", "Smudge Resistance"]'::jsonb,
    updated_at = now()
WHERE id = '8a000001-0000-0000-0000-000000000004';

-- 2. Progressive and Bifocal Lenses (IDs starting with 8a000002):
--    - Standard BLUE Protection: ₹999
--    - Wider Low Reflection BLUE Protection: ₹1,499
--    - Driving Lenses: ₹1,999
--    - High Index Lenses: ₹2,499
UPDATE lens_packages
SET price = 999.00,
    name = 'Standard BLUE Protection',
    description = 'Multifocal corridor with everyday digital blue protection',
    features = '["Standard Corridor", "Blue Light Block", "Anti-Glare"]'::jsonb,
    updated_at = now()
WHERE id = '8a000002-0000-0000-0000-000000000001';

UPDATE lens_packages
SET price = 1499.00,
    name = 'Wider Low Reflection BLUE Protection',
    description = 'Expanded viewing zones with minimal side distortion',
    features = '["Wider Corridor", "Blue Light Block", "Easy to Clean"]'::jsonb,
    updated_at = now()
WHERE id = '8a000002-0000-0000-0000-000000000002';

UPDATE lens_packages
SET price = 1999.00,
    name = 'Driving Lenses',
    description = 'Optimized multi-distance corridor with anti-headlight drivecoat',
    features = '["Drivecoat", "Blue Light Block", "Anti-Glare"]'::jsonb,
    updated_at = now()
WHERE id = '8a000002-0000-0000-0000-000000000003';

UPDATE lens_packages
SET price = 2499.00,
    name = 'High Index Lenses',
    description = 'Ultra-light thin progressive lenses with high aesthetic appeal',
    features = '["Thinnest Lenses", "Blue Light Block", "Drive Coat", "Smudge Resistance"]'::jsonb,
    updated_at = now()
WHERE id = '8a000002-0000-0000-0000-000000000004';

-- 3. Sync lens_package_prices table for all active option & package combinations
UPDATE lens_package_prices lpp
SET price = lp.price
FROM lens_packages lp
WHERE lpp.lens_package_id = lp.id
  AND (lp.id::text LIKE '8a000001%' OR lp.id::text LIKE '8a000002%');

NOTIFY pgrst, 'reload schema';

