-- ============================================================================
-- Migration: 0018_revised_lens_package_pricing.sql
-- Description: Update lens package pricing across single vision & progressive
--              groups to adhere to the revised pricing schedule.
-- ============================================================================

-- 1. Single Vision, Zero Power, Reading:
--    - Standard Blue Protection: ₹999
--    - Premium Low Reflection Blue: ₹1,499
--    - Driving Lenses: ₹2,000
--    - High Index: ₹2,499
UPDATE lens_packages
SET price = 999.00, updated_at = now()
WHERE id = '8a000001-0000-0000-0000-000000000001';

UPDATE lens_packages
SET price = 1499.00, updated_at = now()
WHERE id = '8a000001-0000-0000-0000-000000000002';

UPDATE lens_packages
SET price = 2000.00, updated_at = now()
WHERE id = '8a000001-0000-0000-0000-000000000003';

UPDATE lens_packages
SET price = 2499.00, updated_at = now()
WHERE id = '8a000001-0000-0000-0000-000000000004';

-- 2. Progressive, Bifocal:
--    - Wider Blue Protection: ₹1,499
--    - Premium Low Reflection: ₹2,000
--    - Night Driving: ₹2,499
--    - High Index: ₹2,999
UPDATE lens_packages
SET price = 1499.00, name = 'Wider BLUE Protection', updated_at = now()
WHERE id = '8a000002-0000-0000-0000-000000000001';

UPDATE lens_packages
SET price = 2000.00, name = 'Wider Low Reflection BLUE Protection', updated_at = now()
WHERE id = '8a000002-0000-0000-0000-000000000002';

UPDATE lens_packages
SET price = 2499.00, name = 'Night Driving Lenses', updated_at = now()
WHERE id = '8a000002-0000-0000-0000-000000000003';

UPDATE lens_packages
SET price = 2999.00, name = 'High Index Lenses', updated_at = now()
WHERE id = '8a000002-0000-0000-0000-000000000004';

-- 3. Sync lens_package_prices table for all active option & package combinations
DO $$
DECLARE
  sv_pkg RECORD;
  prog_pkg RECORD;
  opt RECORD;
BEGIN
  DELETE FROM lens_package_prices 
  WHERE lens_package_id IN (
    '8a000001-0000-0000-0000-000000000001',
    '8a000001-0000-0000-0000-000000000002',
    '8a000001-0000-0000-0000-000000000003',
    '8a000001-0000-0000-0000-000000000004',
    '8a000002-0000-0000-0000-000000000001',
    '8a000002-0000-0000-0000-000000000002',
    '8a000002-0000-0000-0000-000000000003',
    '8a000002-0000-0000-0000-000000000004'
  );

  -- Single Vision Group options (Single Vision, Zero Power, Reading)
  FOR opt IN SELECT id FROM lens_options WHERE category = 'single_vision_group' AND is_active = true LOOP
    FOR sv_pkg IN SELECT id, price FROM lens_packages WHERE category = 'single_vision_group' AND is_active = true LOOP
      INSERT INTO lens_package_prices (lens_option_id, lens_package_id, price)
      VALUES (opt.id, sv_pkg.id, sv_pkg.price);
    END LOOP;
  END LOOP;

  -- Progressive Group options (Progressive Lenses, Bifocal)
  FOR opt IN SELECT id FROM lens_options WHERE category = 'progressive_group' AND is_active = true LOOP
    FOR prog_pkg IN SELECT id, price FROM lens_packages WHERE category = 'progressive_group' AND is_active = true LOOP
      INSERT INTO lens_package_prices (lens_option_id, lens_package_id, price)
      VALUES (opt.id, prog_pkg.id, prog_pkg.price);
    END LOOP;
  END LOOP;
END $$;
