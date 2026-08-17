-- ============================================================================
-- SecondEye OMS — Mock customers/orders/reviews (0004)
-- Run AFTER 0003_mock_catalog.sql.
--
-- IMPORTANT — read before running:
-- The `users.id` column is meant to equal the matching `auth.users.id` from
-- Supabase Auth, but there is no enforced foreign key on it (checked the
-- migration — it's a plain uuid PK with a comment, not a `references
-- auth.users(id)`). That means this script CAN insert rows straight into
-- public.users with random UUIDs, and it will not error.
--
-- The catch: none of these 10 "customers" can actually log in — there's no
-- matching Supabase Auth account, so Supabase Auth will reject any login
-- attempt for these emails. They're only useful for exercising read-side
-- screens that don't require that specific user to authenticate: admin
-- order lists, purchase-history-by-customer lookups, reports, review
-- moderation. Do NOT use these to test the customer-facing login/checkout
-- flow — for that, sign up 1-2 real test accounts through the actual
-- /register endpoint instead.
--
-- FIXES applied vs original script:
--   1. Removed `p.sales_channel = 'online_offline'` — column doesn't exist
--      in 0001_init_schema.sql. Replaced with `pv.sku like 'SE-%'` to pick
--      SecondEye online products only.
--   2. Removed `customer_prescriptions` insert — table doesn't exist in
--      0001_init_schema.sql (was meant for a future 0002 migration).
--   3. Removed right_sph, left_sph, pd from order_items insert — those
--      columns don't exist on order_items (only on customer_prescriptions).
-- ============================================================================

do $$
declare
  v_customer_role_id uuid;
  v_branch_1 uuid;
  v_branch_2 uuid;
  v_user_id uuid;
  v_order_id uuid;
  v_variant record;
  i int;
begin
  select id into v_customer_role_id from roles where role_name = 'Customer';
  select id into v_branch_1 from branches order by branch_name limit 1;
  select id into v_branch_2 from branches order by branch_name offset 1 limit 1;

  -- 10 mock customers (non-loginable, see header note)
  insert into users (id, role_id, full_name, email, phone, is_active)
  select gen_random_uuid(), v_customer_role_id, name, email, phone, true
  from (values
    ('Rohan Mehta', 'rohan.mehta.mock@example.com', '9800000001'),
    ('Priya Sharma', 'priya.sharma.mock@example.com', '9800000002'),
    ('Aditya Kulkarni', 'aditya.kulkarni.mock@example.com', '9800000003'),
    ('Sneha Patil', 'sneha.patil.mock@example.com', '9800000004'),
    ('Vikram Singh', 'vikram.singh.mock@example.com', '9800000005'),
    ('Ananya Iyer', 'ananya.iyer.mock@example.com', '9800000006'),
    ('Karan Malhotra', 'karan.malhotra.mock@example.com', '9800000007'),
    ('Divya Nair', 'divya.nair.mock@example.com', '9800000008'),
    ('Arjun Reddy', 'arjun.reddy.mock@example.com', '9800000009'),
    ('Meera Joshi', 'meera.joshi.mock@example.com', '9800000010')
  ) as t(name, email, phone)
  on conflict do nothing;

  -- NOTE: customer_prescriptions insert skipped — that table is defined in
  -- 0002_offline_brands_and_prescriptions.sql which isn't in the repo yet.
  -- Add prescriptions once that migration exists.

  -- 15 mock orders spread across the mock customers, various statuses.
  -- Each order needs an address_id (NOT NULL FK) — create one default
  -- address per customer first if they don't have one yet.
  insert into addresses (user_id, full_name, phone, address_line1, city, state, pincode, address_type, is_default)
  select u.id, u.full_name, u.phone, '123 Mock Street', 'Mumbai', 'Maharashtra', '400001', 'Home', true
  from users u
  where u.email like '%.mock@example.com'
    and not exists (select 1 from addresses a where a.user_id = u.id);

  for i in 1..15 loop
    select id into v_user_id from users where email like '%.mock@example.com' order by random() limit 1;

    insert into orders (order_number, user_id, branch_id, address_id, subtotal, discount, gst, delivery_charge, grand_total, order_status, payment_status, created_at)
    select
      'MOCK-ORD-' || lpad(i::text, 4, '0'),
      v_user_id,
      case when i % 2 = 0 then v_branch_1 else v_branch_2 end,
      a.id,
      0, 0, 0, 0, 0,
      (array['Pending','Confirmed','Shipped','Delivered','Delivered','Delivered'])[1 + (random() * 5)::int]::order_status,
      'Success',
      now() - (random() * 90 || ' days')::interval
    from addresses a where a.user_id = v_user_id limit 1
    returning id into v_order_id;

    -- 1-2 line items per order, real SecondEye variants only
    -- FIX: replaced `p.sales_channel = 'online_offline'` with SKU prefix check
    -- FIX: removed right_sph, left_sph, pd (not in order_items schema)
    for v_variant in
      select pv.id, pv.selling_price from product_variants pv
      join products p on p.id = pv.product_id
      where pv.sku like 'SE-%'
      order by random() limit (1 + (random())::int)
    loop
      insert into order_items (order_id, variant_id, quantity, unit_price, total_price)
      values (v_order_id, v_variant.id, 1, v_variant.selling_price, v_variant.selling_price);
    end loop;

    update orders o set
      subtotal = coalesce((select sum(total_price) from order_items where order_id = o.id), 0),
      grand_total = coalesce((select sum(total_price) from order_items where order_id = o.id), 0)
    where o.id = v_order_id;
  end loop;

  -- A handful of reviews on delivered orders' variants
  insert into product_reviews (product_variant_id, user_id, order_id, rating, comment, is_approved)
  select distinct on (oi.variant_id, o.user_id)
    oi.variant_id, o.user_id, o.id, 3 + (random() * 2)::int,
    (array['Great quality for the price.', 'Comfortable fit, arrived on time.', 'Good but delivery took a while.', 'Exactly as described, happy with it.'])[1 + (random() * 3)::int],
    true
  from orders o
  join order_items oi on oi.order_id = o.id
  where o.order_status = 'Delivered'
  limit 10
  on conflict do nothing;

end $$;
