-- ============================================================================
-- 0004_checkout_schema.sql
-- Adds lens_packages, extends cart/orders/order_items for the checkout flow,
-- sets up RLS policies, and seeds initial lens package data.
-- ============================================================================

-- ============================================================================
-- TABLE: lens_packages  (lens upgrade tiers: Anti-Glare, BLU Screen, etc.)
-- ============================================================================
create table if not exists lens_packages (
  id uuid primary key default gen_random_uuid(),
  name varchar(100) not null unique,
  description text,
  price numeric(10,2) not null default 0 check (price >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_lens_packages_updated_at before update on lens_packages
  for each row execute function set_updated_at();

-- ============================================================================
-- ALTER cart: add lens_package_id + prescription JSONB
-- ============================================================================
alter table cart
  add column if not exists lens_package_id uuid references lens_packages(id),
  add column if not exists prescription jsonb;

-- ============================================================================
-- ALTER orders: add razorpay columns
-- ============================================================================
alter table orders
  add column if not exists razorpay_order_id varchar(255),
  add column if not exists razorpay_payment_id varchar(255);

-- ============================================================================
-- ALTER order_items: add lens_package_id + prescription JSONB
-- ============================================================================
alter table order_items
  add column if not exists lens_package_id uuid references lens_packages(id),
  add column if not exists prescription jsonb;

-- ============================================================================
-- RLS: lens_packages (read-only for all authenticated users)
-- ============================================================================
alter table lens_packages enable row level security;

create policy "Authenticated users can read lens_packages"
  on lens_packages for select
  to authenticated
  using (true);

-- ============================================================================
-- RLS: cart (full CRUD for own rows)
-- ============================================================================
alter table cart enable row level security;

create policy "Users can read own cart"
  on cart for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert own cart"
  on cart for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update own cart"
  on cart for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own cart"
  on cart for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- RLS: orders (read own orders)
-- ============================================================================
alter table orders enable row level security;

create policy "Users can read own orders"
  on orders for select
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- RLS: order_items (read own order items via orders join)
-- ============================================================================
alter table order_items enable row level security;

create policy "Users can read own order items"
  on order_items for select
  to authenticated
  using (
    exists (
      select 1 from orders
      where orders.id = order_items.order_id
        and orders.user_id = auth.uid()
    )
  );

-- ============================================================================
-- RLS: lens_options (read for authenticated — needed by configurator)
-- ============================================================================
alter table lens_options enable row level security;

create policy "Authenticated users can read lens_options"
  on lens_options for select
  to authenticated
  using (true);

-- ============================================================================
-- Seed: lens_packages
-- ============================================================================
insert into lens_packages (name, description, price) values
  ('Classic',     'Standard uncoated lenses — clear vision, basic protection.',              0),
  ('Anti-Glare',  'Multi-layer anti-reflective coating for reduced eye strain and glare.',  499),
  ('BLU Screen',  'Blue light filtering lenses — ideal for prolonged screen use.',          799),
  ('Progressive',  'No-line multifocal lenses for near, intermediate, and distance vision.', 1499)
on conflict (name) do nothing;

-- ============================================================================
-- Seed: lens_options (if empty)
-- ============================================================================
insert into lens_options (lens_name, description, additional_price) values
  ('Zero Power',   'Non-prescription clear lenses for style or screen protection.', 0),
  ('Single Vision', 'Corrective lenses for a single field of vision (near or distance).', 0),
  ('Bifocal',       'Dual-zone lenses for near and distance vision.', 200),
  ('Progressive',   'Seamless multifocal lenses for all distances.', 500)
on conflict (lens_name) do nothing;
