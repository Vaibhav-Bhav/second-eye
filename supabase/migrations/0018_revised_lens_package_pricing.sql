-- ============================================================================
-- Migration: 0018_revised_lens_package_pricing.sql
-- Description: Update lens package pricing across single vision & progressive
--              groups to adhere to the revised pricing schedule.
-- ============================================================================

-- 1. Single Vision, Zero Power, Reading:
--    - Standard Blue Protection: ₹750
--    - Premium Low Reflection Blue: ₹999
--    - Driving Lenses: ₹1,499
--    - High Index: ₹1,999
UPDATE lens_packages
SET price = 750.00, name = 'Standard BLUE Protection', description = 'Standard everyday blue light blocking protection', features = '["Blue Light Block", "UV400 Shield", "Scratch Resistant"]'::jsonb, updated_at = now()
WHERE id = '8a000001-0000-0000-0000-000000000001';

UPDATE lens_packages
SET price = 999.00, name = 'Premium Low Reflection BLUE Protection', description = 'Easy to clean, anti-glare & blue light block', features = '["Easy to clean • Anti-glare • Blue light block"]'::jsonb, updated_at = now()
WHERE id = '8a000001-0000-0000-0000-000000000002';

UPDATE lens_packages
SET price = 1499.00, name = 'Driving Lenses', description = 'Specialized contrast-enhancing anti-glare for night and day driving', features = '["Drive Coat", "Blue Light Block", "Low Reflection"]'::jsonb, updated_at = now()
WHERE id = '8a000001-0000-0000-0000-000000000003';

UPDATE lens_packages
SET price = 1999.00, name = 'High Index Lenses', description = 'Ultra-thin lightweight high index lenses for higher powers', features = '["Thinnest Lens", "Blue Light Block", "Low Reflection", "Smudge Resistance"]'::jsonb, updated_at = now()
WHERE id = '8a000001-0000-0000-0000-000000000004';

-- 2. Progressive, Bifocal:
--    - Standard Blue Protection: ₹999
--    - Wider Low Reflection Blue: ₹1,499
--    - Driving Lenses: ₹1,999
--    - High Index: ₹2,499
UPDATE lens_packages
SET price = 999.00, name = 'Standard BLUE Protection', description = 'Multifocal corridor with everyday digital blue protection', features = '["Standard Corridor", "Blue Light Block", "Anti-Glare"]'::jsonb, updated_at = now()
WHERE id = '8a000002-0000-0000-0000-000000000001';

UPDATE lens_packages
SET price = 1499.00, name = 'Wider Low Reflection BLUE Protection', description = 'Expanded viewing zones with minimal side distortion', features = '["Wider Corridor", "Blue Light Block", "Easy to Clean"]'::jsonb, updated_at = now()
WHERE id = '8a000002-0000-0000-0000-000000000002';

UPDATE lens_packages
SET price = 1999.00, name = 'Driving Lenses', description = 'Optimized multi-distance corridor with anti-headlight drivecoat', features = '["Drivecoat", "Blue Light Block", "Anti-Glare"]'::jsonb, updated_at = now()
WHERE id = '8a000002-0000-0000-0000-000000000003';

UPDATE lens_packages
SET price = 2499.00, name = 'High Index Lenses', description = 'Ultra-light thin progressive lenses with high aesthetic appeal', features = '["Thinnest Lenses", "Blue Light Block", "Drive Coat", "Smudge Resistance"]'::jsonb, updated_at = now()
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
