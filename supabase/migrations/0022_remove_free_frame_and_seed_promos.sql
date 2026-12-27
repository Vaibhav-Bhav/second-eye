-- 1. Ensure public.offers has updated_at so existing trg_offers_updated_at trigger does not fail on UPDATE
ALTER TABLE public.offers
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- 2. Add coupon_code and discount_amount columns to orders and invoices (preserving legacy orders.discount)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS coupon_code varchar(50),
  ADD COLUMN IF NOT EXISTS discount_amount numeric(10,2) NOT NULL DEFAULT 0;

UPDATE public.orders
  SET discount_amount = COALESCE(discount, 0)
  WHERE discount_amount = 0 AND COALESCE(discount, 0) > 0;

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS coupon_code varchar(50),
  ADD COLUMN IF NOT EXISTS discount_amount numeric(10,2) NOT NULL DEFAULT 0;

-- 3. Remove stale inactive mappings from lens_package_prices (verified 0 order_items and 0 cart references)
DELETE FROM public.lens_package_prices lpp
USING public.lens_packages lp
WHERE lpp.lens_package_id = lp.id
  AND lp.is_active = false;

-- 4. Normalize feature array on Premium Low Reflection BLUE Protection (8a000001-...-0002)
UPDATE public.lens_packages
SET features = '["Easy to clean", "Anti-glare", "Blue light block"]'::jsonb,
    updated_at = now()
WHERE id = '8a000001-0000-0000-0000-000000000002';

-- 5. Remove legacy promo codes (NAVRATRI, DIWALI) and tighten offer_type check constraint
DELETE FROM public.offer_products;
DELETE FROM public.offers;

ALTER TABLE public.offers
  DROP CONSTRAINT IF EXISTS offers_offer_type_check;

ALTER TABLE public.offers
  ADD CONSTRAINT offers_offer_type_check
  CHECK ((offer_type)::text = ANY (ARRAY['Percentage'::text, 'Flat'::text]));

-- 6. Seed 3 clean percentage-off promo codes controlled from Admin
INSERT INTO public.offers (offer_name, coupon_code, offer_type, discount_value, start_date, end_date, is_active)
VALUES
  ('SecondEye 10% Off', 'SE10', 'Percentage', 10.00, '2026-12-01', '2028-12-31', true),
  ('SecondEye 20% Off', 'SE20', 'Percentage', 20.00, '2026-12-01', '2028-12-31', false),
  ('SecondEye 30% Off', 'SE30', 'Percentage', 30.00, '2026-12-01', '2028-12-31', false)
ON CONFLICT (coupon_code) DO UPDATE SET
  offer_name = EXCLUDED.offer_name,
  offer_type = EXCLUDED.offer_type,
  discount_value = EXCLUDED.discount_value,
  start_date = EXCLUDED.start_date,
  end_date = EXCLUDED.end_date,
  deleted_at = NULL;

NOTIFY pgrst, 'reload schema';
