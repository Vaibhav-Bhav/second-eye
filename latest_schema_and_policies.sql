-- ============================================================================
-- SecondEye Optical OMS — Consolidated Public Schema & Policies
-- Generated for: latest_schema_and_policies.sql
-- Project: megnuywgdxbdqkahyxse.supabase.co
-- Generated at: 2026-10-08 08:32:06
-- Contains: Tables, Enums, Foreign Keys, Indexes, Triggers, Functions & RLS Policies
-- ============================================================================

-- ============================================================================
-- Migration: 0001_init_schema.sql
-- ============================================================================
-- ============================================================================
-- SecondEye OMS — Initial Schema
-- Source: Database_Design.docx v1.0, corrected per the review pass logged in
-- docs/schema-decisions.md. Read that file before touching this one — it
-- explains WHY each deviation from the original DDD exists.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- Generic trigger: keep updated_at current on every UPDATE
-- ----------------------------------------------------------------------------
create or replace function set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- ============================================================================
-- TABLE 1 — roles
-- ============================================================================
create table roles (
  id uuid primary key default gen_random_uuid(),
  role_name varchar(50) not null unique,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_roles_updated_at before update on roles
  for each row execute function set_updated_at();

-- ============================================================================
-- TABLE 3 — branches (created before users: users.branch_id references it)
-- ============================================================================
create table branches (
  id uuid primary key default gen_random_uuid(),
  branch_name varchar(100) not null,
  address text not null,
  city varchar(100) not null,
  state varchar(100) not null,
  pincode varchar(10) not null,
  phone varchar(20),
  email varchar(255),
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_branches_name on branches (branch_name);
create index idx_branches_city on branches (city);

create trigger trg_branches_updated_at before update on branches
  for each row execute function set_updated_at();

-- ============================================================================
-- TABLE 2 — users
-- id matches auth.users.id (Supabase Auth owns credentials; this table is
-- profile + role/branch assignment).
-- FIX (review item 1): email uniqueness must ignore soft-deleted rows, or a
-- disabled/deleted account permanently blocks that email from ever
-- registering again. Partial unique index instead of a plain UNIQUE column.
-- ============================================================================
create table users (
  id uuid primary key, -- = auth.users.id
  role_id uuid not null references roles(id),
  branch_id uuid references branches(id), -- NULL for Customer/Owner
  full_name varchar(150) not null,
  email varchar(255) not null,
  phone varchar(20),
  profile_image text,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index uq_users_email_active on users (email) where deleted_at is null;
create index idx_users_role_id on users (role_id);
create index idx_users_branch_id on users (branch_id);
create index idx_users_is_active on users (is_active);

create trigger trg_users_updated_at before update on users
  for each row execute function set_updated_at();

-- ============================================================================
-- TABLE 4 — brands
-- FIX (review item 1): same partial-unique-index issue as users.email.
-- ============================================================================
create table brands (
  id uuid primary key default gen_random_uuid(),
  brand_name varchar(100) not null,
  description text,
  logo_url text,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index uq_brands_name_active on brands (brand_name) where deleted_at is null;

create trigger trg_brands_updated_at before update on brands
  for each row execute function set_updated_at();

-- ============================================================================
-- TABLE 5 — categories
-- FIX (review item 1): partial unique index, same reasoning.
-- ============================================================================
create table categories (
  id uuid primary key default gen_random_uuid(),
  category_name varchar(100) not null,
  description text,
  display_order integer not null default 1,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index uq_categories_name_active on categories (category_name) where deleted_at is null;

create trigger trg_categories_updated_at before update on categories
  for each row execute function set_updated_at();

-- ============================================================================
-- TABLE 6 — products
-- FIX (review item 1): model_number partial unique index.
-- FIX (review item 6): average_rating / review_count denormalized here too
-- (product-level rollup, aggregated across all its variants' approved
-- reviews) — kept alongside the variant-level rollup per your call to add
-- both for now. See trigger recalc_review_rollups() further down; if you
-- later drop one level, delete its two columns + its half of that trigger.
-- ============================================================================
create table products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references categories(id),
  brand_id uuid not null references brands(id),
  model_number varchar(100) not null,
  product_name varchar(150) not null,
  description text,
  frame_shape varchar(50) not null,
  frame_material varchar(100),
  gender varchar(20) not null default 'Unisex',
  is_featured boolean not null default false,
  is_active boolean not null default true,
  average_rating numeric(3,2) not null default 0,
  review_count integer not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index uq_products_model_number_active on products (model_number) where deleted_at is null;
create index idx_products_category_id on products (category_id);
create index idx_products_brand_id on products (brand_id);
create index idx_products_frame_shape on products (frame_shape);
create index idx_products_is_active on products (is_active);

create trigger trg_products_updated_at before update on products
  for each row execute function set_updated_at();

-- ============================================================================
-- TABLE 7 — product_variants
-- FIX (review item 3): frame_size made NULLABLE. Not every product has a
-- meaningful size (many sunglasses ship in one size). A forced value would
-- have meant inventing a fake "Standard" size for every such product just
-- to satisfy NOT NULL — that pollutes filtering later. NULL = "not
-- applicable to this product", handled explicitly in the frontend filter UI.
-- FIX (review item 6): average_rating / review_count added (variant-level
-- rollup — this is the level reviews actually attach to).
-- FIX (review item 1, defensive): sku gets a partial unique index too, in
-- case variants ever gain soft-delete later.
-- ============================================================================
create table product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  color varchar(50) not null,
  frame_size varchar(20), -- nullable, see note above
  sku varchar(100) not null,
  -- Pre-tax prices. Owner-confirmed: displayed price = MRP, GST added
  -- separately at checkout — these are NOT tax-inclusive "final" prices.
  selling_price numeric(10,2) not null default 0 check (selling_price >= 0),
  mrp numeric(10,2) not null default 0,
  weight numeric(6,2),
  is_active boolean not null default true,
  barcode varchar(100),
  average_rating numeric(3,2) not null default 0,
  review_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_mrp_gte_selling check (mrp >= selling_price)
);

create unique index uq_variants_sku_active on product_variants (sku); -- append-only in practice; kept simple
create index idx_variants_product_id on product_variants (product_id);
create index idx_variants_color on product_variants (color);
create index idx_variants_is_active on product_variants (is_active);
create index idx_variants_product_color on product_variants (product_id, color);

create trigger trg_variants_updated_at before update on product_variants
  for each row execute function set_updated_at();

-- ============================================================================
-- TABLE 8 — product_images
-- ============================================================================
create table product_images (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references product_variants(id) on delete cascade,
  image_url text not null,
  display_order integer not null default 1,
  is_primary boolean not null default false,
  alt_text varchar(150),
  created_at timestamptz not null default now()
);

create index idx_images_variant_id on product_images (variant_id);
create index idx_images_variant_order on product_images (variant_id, display_order);

-- ============================================================================
-- TABLE 9 — lens_options
-- ============================================================================
create table lens_options (
  id uuid primary key default gen_random_uuid(),
  lens_name varchar(100) not null unique,
  description text,
  additional_price numeric(10,2) not null default 0 check (additional_price >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- TABLE 10 — suppliers
-- ============================================================================
create table suppliers (
  id uuid primary key default gen_random_uuid(),
  supplier_name varchar(150) not null unique,
  contact_person varchar(150),
  phone varchar(20),
  email varchar(255),
  address text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_suppliers_name on suppliers (supplier_name);
create index idx_suppliers_active on suppliers (is_active);

create trigger trg_suppliers_updated_at before update on suppliers
  for each row execute function set_updated_at();

-- ============================================================================
-- TABLE 11 — branch_inventory
-- ============================================================================
create table branch_inventory (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id) on delete restrict,
  variant_id uuid not null references product_variants(id) on delete restrict,
  available_quantity integer not null default 0 check (available_quantity >= 0),
  reserved_quantity integer not null default 0 check (reserved_quantity >= 0),
  updated_at timestamptz not null default now(),
  unique (branch_id, variant_id)
);

create index idx_branch_inventory_branch_id on branch_inventory (branch_id);
create index idx_branch_inventory_variant_id on branch_inventory (variant_id);

create trigger trg_branch_inventory_updated_at before update on branch_inventory
  for each row execute function set_updated_at();

-- ============================================================================
-- TABLE 12 — inventory_transactions
-- FIX (review item 2): the DDD's FK was named/typed as "inventory_id ->
-- inventory(id)" but the actual table is branch_inventory (Table 11 renamed
-- at some point and the reference was never updated). Renamed the column to
-- branch_inventory_id and pointed the FK at the right table.
-- FIX (review item 4): transaction_type is now a real enum matching all 7
-- types from PRD Module 8 (not the DDD's generic Sale/Purchase/Transfer/
-- Adjustment). quantity stays a positive-only CHECK — direction (increase vs
-- decrease) is derived from transaction_type, not from quantity's sign. This
-- mapping is enforced in the trigger below, at the DB level, so the balance
-- can't drift even if application code has a bug — that's the "not rigged"
-- requirement: the constraint that stock can't go negative (Table 11's
-- CHECK) will reject the whole transaction if a decrease would break it.
-- ============================================================================
create type inventory_transaction_type as enum (
  'STOCK_RECEIVED',
  'ONLINE_SALE',
  'OFFLINE_SALE',
  'ADJUSTMENT_INCREASE',
  'ADJUSTMENT_DECREASE',
  'TRANSFER_OUT',
  'TRANSFER_IN'
);

create table inventory_transactions (
  id uuid primary key default gen_random_uuid(),
  branch_inventory_id uuid not null references branch_inventory(id) on delete restrict,
  transaction_type inventory_transaction_type not null,
  quantity integer not null check (quantity > 0), -- always positive; direction comes from transaction_type
  reference_id uuid, -- related order_id / stock_transfer_id, depending on type
  remarks text,
  performed_by uuid not null references users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create index idx_inv_txn_branch_inventory_id on inventory_transactions (branch_inventory_id);
create index idx_inv_txn_performed_by on inventory_transactions (performed_by);
create index idx_inv_txn_type on inventory_transactions (transaction_type);
create index idx_inv_txn_created_at on inventory_transactions (created_at);

-- Applies the transaction to branch_inventory.available_quantity. This is
-- the single source of truth for "does this transaction type increase or
-- decrease stock" — do not duplicate this mapping in application code.
create or replace function apply_inventory_transaction()
returns trigger as $$
declare
  v_delta integer;
begin
  v_delta := case new.transaction_type
    when 'STOCK_RECEIVED'       then  new.quantity
    when 'ONLINE_SALE'          then -new.quantity
    when 'OFFLINE_SALE'         then -new.quantity
    when 'ADJUSTMENT_INCREASE'  then  new.quantity
    when 'ADJUSTMENT_DECREASE'  then -new.quantity
    when 'TRANSFER_OUT'         then -new.quantity
    when 'TRANSFER_IN'          then  new.quantity
  end;

  update branch_inventory
  set available_quantity = available_quantity + v_delta,
      updated_at = now()
  where id = new.branch_inventory_id;
  -- If this would push available_quantity below 0, the table's own CHECK
  -- constraint rejects the UPDATE and the whole transaction rolls back —
  -- including this INSERT. No partial state possible.

  return new;
end;
$$ language plpgsql;

create trigger trg_apply_inventory_transaction
  after insert on inventory_transactions
  for each row execute function apply_inventory_transaction();

-- ============================================================================
-- TABLE 13 — stock_transfers
-- ============================================================================
create type transfer_status as enum ('Pending', 'In Transit', 'Completed', 'Cancelled');

create table stock_transfers (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references product_variants(id),
  source_branch_id uuid not null references branches(id),
  destination_branch_id uuid not null references branches(id),
  quantity integer not null check (quantity > 0),
  transfer_status transfer_status not null default 'Pending',
  initiated_by uuid not null references users(id),
  received_by uuid references users(id),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint chk_transfer_branches_differ check (source_branch_id <> destination_branch_id)
);

create index idx_transfers_source on stock_transfers (source_branch_id);
create index idx_transfers_destination on stock_transfers (destination_branch_id);
create index idx_transfers_status on stock_transfers (transfer_status);
create index idx_transfers_variant on stock_transfers (variant_id);

-- ============================================================================
-- TABLE 14 — addresses
-- ============================================================================
create table addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  full_name varchar(150) not null,
  phone varchar(20) not null,
  address_line1 text not null,
  address_line2 text,
  city varchar(100) not null,
  state varchar(100) not null,
  pincode varchar(10) not null,
  address_type varchar(20) not null check (address_type in ('Home', 'Office', 'Other')),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create index idx_addresses_user_id on addresses (user_id);

-- ============================================================================
-- TABLE 15 — wishlists
-- ============================================================================
create table wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  variant_id uuid not null references product_variants(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, variant_id)
);

create index idx_wishlists_user_id on wishlists (user_id);

-- ============================================================================
-- TABLE 16 — cart
-- ============================================================================
create table cart (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  variant_id uuid not null references product_variants(id) on delete cascade,
  lens_type_id uuid references lens_options(id),
  quantity integer not null check (quantity > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_cart_user_id on cart (user_id);

create trigger trg_cart_updated_at before update on cart
  for each row execute function set_updated_at();

-- ============================================================================
-- TABLE 17 — orders
-- gst here is the TOTAL tax amount = invoices.cgst + invoices.sgst +
-- invoices.igst for this order (owner-confirmed relationship — enforce this
-- sum in the generate_invoice logic, don't let it drift).
-- ============================================================================
create type order_status as enum (
  'Pending', 'Confirmed', 'Processing', 'Ready for Dispatch',
  'Shipped', 'Delivered', 'Cancelled'
);

create table orders (
  id uuid primary key default gen_random_uuid(),
  order_number varchar(50) not null unique,
  user_id uuid not null references users(id),
  branch_id uuid not null references branches(id),
  address_id uuid not null references addresses(id),
  subtotal numeric(10,2) not null default 0,
  discount numeric(10,2) not null default 0,
  gst numeric(10,2) not null default 0, -- = invoices.cgst + sgst + igst for this order
  delivery_charge numeric(10,2) not null default 0,
  grand_total numeric(10,2) not null default 0,
  order_status order_status not null default 'Pending',
  payment_status varchar(30) not null default 'Pending'
    check (payment_status in ('Pending', 'Success', 'Failed')),
  -- FIX (review item 5): 'Refunded' removed. No cash refunds — exchange
  -- only. If a future phase adds refunds, add the value back then.
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_orders_user_id on orders (user_id);
create index idx_orders_branch_id on orders (branch_id);
create index idx_orders_status on orders (order_status);
create index idx_orders_payment_status on orders (payment_status);
create index idx_orders_created_at on orders (created_at);

-- ============================================================================
-- TABLE 18 — order_items
-- ============================================================================
create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  variant_id uuid not null references product_variants(id),
  lens_type_id uuid references lens_options(id),
  quantity integer not null check (quantity > 0),
  unit_price numeric(10,2) not null, -- snapshot at time of order; immutable even if variant price changes later
  total_price numeric(10,2) not null
);

create index idx_order_items_order_id on order_items (order_id);
create index idx_order_items_variant_id on order_items (variant_id);

-- ============================================================================
-- TABLE 19 — invoices
-- ============================================================================
create table invoices (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references orders(id),
  invoice_number varchar(50) not null unique,
  invoice_date timestamptz not null default now(),
  invoice_pdf_url text,
  cgst numeric(10,2) not null default 0 check (cgst >= 0),
  sgst numeric(10,2) not null default 0 check (sgst >= 0),
  igst numeric(10,2) not null default 0 check (igst >= 0)
);

create index idx_invoices_order_id on invoices (order_id);

-- ============================================================================
-- TABLE 20 — payment_transactions
-- FIX (review item 5): 'Refunded' removed from payment_status — see orders
-- table note above. Exchange-only policy; keeping a Refunded status invites
-- someone to eventually build toward it by accident.
-- ============================================================================
create table payment_transactions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id),
  payment_method varchar(30) not null,
  transaction_id varchar(255),
  amount numeric(10,2) not null,
  payment_status varchar(30) not null
    check (payment_status in ('Pending', 'Success', 'Failed')),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_payments_order_id on payment_transactions (order_id);
create index idx_payments_status on payment_transactions (payment_status);

-- ============================================================================
-- TABLE 21 — offers
-- ============================================================================
create table offers (
  id uuid primary key default gen_random_uuid(),
  offer_name varchar(150) not null,
  offer_type varchar(30) not null check (offer_type in ('Percentage', 'Flat')),
  discount_value numeric(10,2) not null,
  start_date date not null,
  end_date date not null,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  constraint chk_offer_dates check (end_date > start_date)
);

create trigger trg_offers_updated_at before update on offers
  for each row execute function set_updated_at();

-- ============================================================================
-- TABLE 22 — offer_products
-- ============================================================================
create table offer_products (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references offers(id) on delete cascade,
  variant_id uuid not null references product_variants(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (offer_id, variant_id)
);

-- ============================================================================
-- TABLE 23 — face_analysis
-- ============================================================================
create table face_analysis (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id), -- nullable: guests can try this too
  detected_shape varchar(50) not null,
  confidence_score numeric(5,2),
  image_url text,
  created_at timestamptz not null default now()
);

create index idx_face_analysis_user_id on face_analysis (user_id);

-- ============================================================================
-- TABLE 24 — activity_logs
-- ============================================================================
create table activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id),
  action varchar(150) not null,
  entity varchar(100) not null,
  entity_id uuid,
  ip_address varchar(100),
  created_at timestamptz not null default now()
);

create index idx_activity_logs_user_id on activity_logs (user_id);
create index idx_activity_logs_entity on activity_logs (entity, entity_id);
create index idx_activity_logs_created_at on activity_logs (created_at);

-- ============================================================================
-- TABLE 25 — product_reviews
-- ============================================================================
create table product_reviews (
  id uuid primary key default gen_random_uuid(),
  product_variant_id uuid not null references product_variants(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  order_id uuid not null references orders(id) on delete restrict,
  rating smallint not null check (rating between 1 and 5),
  comment text,
  images jsonb not null default '[]',
  is_approved boolean not null default true,
  created_at timestamptz not null default now(),
  unique (product_variant_id, user_id)
);

create index idx_reviews_variant_id on product_reviews (product_variant_id);
create index idx_reviews_variant_approved on product_reviews (product_variant_id, is_approved);

-- FIX (review item 6): rating rollup written to BOTH product_variants and
-- products (parent), per your instruction to keep both for now. Product-level
-- figures are an aggregate across all of that product's variants' approved
-- reviews — not just a copy of one variant's numbers.
--
-- To remove one level later: delete this trigger's corresponding UPDATE
-- block + the two columns (average_rating, review_count) on whichever table
-- you're dropping. The other level keeps working unmodified.
create or replace function recalc_review_rollups()
returns trigger as $$
declare
  v_variant_id uuid;
  v_product_id uuid;
begin
  v_variant_id := coalesce(new.product_variant_id, old.product_variant_id);

  -- Variant-level rollup
  update product_variants pv
  set average_rating = coalesce((
        select round(avg(rating)::numeric, 2)
        from product_reviews
        where product_variant_id = v_variant_id and is_approved = true
      ), 0),
      review_count = (
        select count(*) from product_reviews
        where product_variant_id = v_variant_id and is_approved = true
      )
  where pv.id = v_variant_id
  returning product_id into v_product_id;

  if v_product_id is null then
    select product_id into v_product_id from product_variants where id = v_variant_id;
  end if;

  -- Product-level rollup (aggregate across all variants of this product)
  update products p
  set average_rating = coalesce((
        select round(avg(pr.rating)::numeric, 2)
        from product_reviews pr
        join product_variants pv2 on pv2.id = pr.product_variant_id
        where pv2.product_id = v_product_id and pr.is_approved = true
      ), 0),
      review_count = (
        select count(*)
        from product_reviews pr
        join product_variants pv2 on pv2.id = pr.product_variant_id
        where pv2.product_id = v_product_id and pr.is_approved = true
      )
  where p.id = v_product_id;

  return coalesce(new, old);
end;
$$ language plpgsql;

create trigger trg_recalc_review_rollups
  after insert or update or delete on product_reviews
  for each row execute function recalc_review_rollups();

-- ============================================================================
-- VIEWS (DDD §15)
-- ============================================================================
create or replace view branch_inventory_summary as
select
  bi.branch_id,
  b.branch_name,
  bi.variant_id,
  pv.sku,
  p.product_name,
  pv.color,
  bi.available_quantity,
  bi.reserved_quantity
from branch_inventory bi
join branches b on b.id = bi.branch_id
join product_variants pv on pv.id = bi.variant_id
join products p on p.id = pv.product_id;

create or replace view low_stock_products as
select * from branch_inventory_summary where available_quantity <= 5;

create or replace view branch_sales as
select
  o.branch_id,
  b.branch_name,
  date_trunc('day', o.created_at) as sale_date,
  count(distinct o.id) as order_count,
  sum(o.grand_total) as revenue
from orders o
join branches b on b.id = o.branch_id
where o.order_status <> 'Cancelled' and o.deleted_at is null
group by o.branch_id, b.branch_name, date_trunc('day', o.created_at);

create or replace view sales_summary as
select
  date_trunc('day', o.created_at) as sale_date,
  count(distinct o.id) as order_count,
  sum(o.grand_total) as revenue
from orders o
where o.order_status <> 'Cancelled' and o.deleted_at is null
group by date_trunc('day', o.created_at);

create or replace view customer_purchase_history as
select
  o.user_id,
  count(distinct o.id) as total_orders,
  sum(o.grand_total) as lifetime_value,
  max(o.created_at) as last_order_at
from orders o
where o.order_status <> 'Cancelled' and o.deleted_at is null
group by o.user_id;

-- ============================================================================
-- ROW LEVEL SECURITY
-- Basic policies per DDD §18. This uses a direct join against public.users
-- to resolve the caller's role/branch on each request (simplest correct
-- approach to ship with). If query volume later makes that join costly,
-- move role/branch into the JWT via a custom access token hook — see
-- docs/schema-decisions.md item 9 for why that's deferred, not skipped.
-- ============================================================================
alter table users enable row level security;
alter table addresses enable row level security;
alter table wishlists enable row level security;
alter table cart enable row level security;
alter table orders enable row level security;
alter table activity_logs enable row level security;
alter table branch_inventory enable row level security;
alter table product_reviews enable row level security;

create or replace function auth_role_name()
returns text as $$
  select r.role_name from users u
  join roles r on r.id = u.role_id
  where u.id = auth.uid()
$$ language sql stable security definer;

create or replace function auth_branch_id()
returns uuid as $$
  select branch_id from users where id = auth.uid()
$$ language sql stable security definer;

create policy users_self_access on users
  for select using (id = auth.uid() or auth_role_name() = 'Owner');

create policy addresses_self_access on addresses
  for all using (user_id = auth.uid());

create policy wishlists_self_access on wishlists
  for all using (user_id = auth.uid());

create policy cart_self_access on cart
  for all using (user_id = auth.uid());

create policy orders_scoped_access on orders
  for select using (
    user_id = auth.uid()
    or auth_role_name() = 'Owner'
    or (auth_role_name() = 'Branch Manager' and branch_id = auth_branch_id())
  );

create policy activity_logs_owner_only on activity_logs
  for select using (auth_role_name() = 'Owner');

create policy branch_inventory_scoped_access on branch_inventory
  for select using (
    auth_role_name() = 'Owner'
    or (auth_role_name() = 'Branch Manager' and branch_id = auth_branch_id())
  );

create policy reviews_public_read on product_reviews
  for select using (is_approved = true or auth_role_name() = 'Owner');

create policy reviews_owner_write on product_reviews
  for insert with check (user_id = auth.uid());

create policy reviews_owner_moderate on product_reviews
  for update using (auth_role_name() = 'Owner' or user_id = auth.uid());
 
-- ============================================================================
-- Migration: 0003_address_rls.sql
-- ============================================================================
ALTER TABLE addresses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own addresses"
ON addresses FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own addresses"
ON addresses FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own addresses"
ON addresses FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own addresses"
ON addresses FOR DELETE
USING (auth.uid() = user_id);
 
-- ============================================================================
-- Migration: 0004_checkout_schema.sql
-- ============================================================================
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
 
-- ============================================================================
-- Migration: 0005_prescription_verification.sql
-- ============================================================================
-- ============================================================================
-- 0005_prescription_verification.sql
-- Adds prescription_status to orders and order_items
-- ============================================================================

-- Add prescription_status to orders
alter table if exists orders
  add column if not exists prescription_status varchar(50) default 'Not Applicable';

-- Add prescription_status to order_items
alter table if exists order_items
  add column if not exists prescription_status varchar(50) default 'Not Applicable';

-- Add index for fast querying in admin lab & prescriptions page
create index if not exists idx_orders_prescription_status on orders (prescription_status);
create index if not exists idx_order_items_prescription_status on order_items (prescription_status);
 
-- ============================================================================
-- Migration: 0005_product_category_rls.sql
-- ============================================================================
-- ============================================================================
-- SecondEye OMS — RLS policies for products & categories
-- Adds defense-in-depth: Owner-only write access at the DB level.
-- NOTE: The API already enforces this via requireRole('Owner') middleware,
-- and controllers use supabaseAdmin (service role) which bypasses RLS.
-- These policies guard against any future code path that might use a
-- user-scoped Supabase client, or direct PostgREST access.
-- ============================================================================

-- ────────────────────────────────────────────────────────────────────────────
-- PRODUCTS — public read, Owner-only write
-- ────────────────────────────────────────────────────────────────────────────
alter table products enable row level security;

create policy products_public_read on products
  for select using (true);

create policy products_owner_insert on products
  for insert with check (auth_role_name() = 'Owner');

create policy products_owner_update on products
  for update using (auth_role_name() = 'Owner');

create policy products_owner_delete on products
  for delete using (auth_role_name() = 'Owner');

-- ────────────────────────────────────────────────────────────────────────────
-- CATEGORIES — public read, Owner-only write
-- ────────────────────────────────────────────────────────────────────────────
alter table categories enable row level security;

create policy categories_public_read on categories
  for select using (true);

create policy categories_owner_insert on categories
  for insert with check (auth_role_name() = 'Owner');

create policy categories_owner_update on categories
  for update using (auth_role_name() = 'Owner');

create policy categories_owner_delete on categories
  for delete using (auth_role_name() = 'Owner');

-- ────────────────────────────────────────────────────────────────────────────
-- PRODUCT_VARIANTS — public read (via product catalog), Owner-only write
-- (included for completeness — variants are always mutated alongside products)
-- ────────────────────────────────────────────────────────────────────────────
alter table product_variants enable row level security;

create policy product_variants_public_read on product_variants
  for select using (true);

create policy product_variants_owner_insert on product_variants
  for insert with check (auth_role_name() = 'Owner');

create policy product_variants_owner_update on product_variants
  for update using (auth_role_name() = 'Owner');

create policy product_variants_owner_delete on product_variants
  for delete using (auth_role_name() = 'Owner');
 
-- ============================================================================
-- Migration: 0006_orphaned_image_cleanup_webhook.sql
-- ============================================================================
-- ============================================================================
-- Migration: Webhook to delete orphaned images from Supabase Storage
-- Triggers AFTER UPDATE on product_images to clean up removed image files
-- via the delete-orphaned-images Edge Function.
--
-- NOTE: This uses pg_net (built-in to Supabase) to make async HTTP calls.
-- The Edge Function URL is project-specific -- do NOT change without redeploying.
-- ============================================================================

create extension if not exists pg_net;

-- Function that fires the webhook via pg_net
create or replace function notify_delete_orphaned_images()
returns trigger as $$
declare
  payload jsonb;
begin
  payload = jsonb_build_object(
    'type',       'UPDATE',
    'table',      TG_TABLE_NAME,
    'record',     row_to_json(NEW),
    'old_record', row_to_json(OLD)
  );

  perform net.http_post(
    url     := 'https://megnuywgdxbdqkahyxse.supabase.co/functions/v1/delete-orphaned-images',
    headers := jsonb_build_object(
      'Content-Type',  'application/json',
      'Authorization', 'Bearer ' || current_setting('app.service_role_key', true)
    ),
    body    := payload::text
  );

  return NEW;
end;
$$ language plpgsql security definer;

-- Attach the trigger to product_images (row-level, after update)
drop trigger if exists trg_delete_orphaned_images on product_images;

create trigger trg_delete_orphaned_images
  after update on product_images
  for each row
  when (OLD.image_url is distinct from NEW.image_url)
  execute function notify_delete_orphaned_images();
 
-- ============================================================================
-- Migration: 0006_walkin_prescriptions.sql
-- Base table definitions for prescriptions and appointments
-- ============================================================================

-- 1. BASE TABLE: prescriptions (Stores both customer vault and walk-in records)
create table if not exists public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  prescription_type varchar(20) not null default 'manual',
  details jsonb,
  image_url text,
  name varchar(100),
  customer_name text,
  customer_phone text,
  customer_email text,
  branch_id uuid references public.branches(id),
  optometrist_name text default 'SecondEye Optometrist',
  sph_od text,
  cyl_od text,
  axis_od text,
  add_od text,
  sph_os text,
  cyl_os text,
  axis_os text,
  add_os text,
  pd text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint prescriptions_prescription_type_check check (
    prescription_type in ('manual', 'image', 'walk-in', 'uploaded')
  )
);

create index if not exists idx_prescriptions_user_id on public.prescriptions (user_id);
create index if not exists idx_prescriptions_customer_phone on public.prescriptions (customer_phone);
create index if not exists idx_prescriptions_branch_id on public.prescriptions (branch_id);

drop trigger if exists trg_prescriptions_updated_at on public.prescriptions;
create trigger trg_prescriptions_updated_at before update on public.prescriptions
  for each row execute function set_updated_at();

-- 2. BASE TABLE: appointments (Online Eye-Test bookings)
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  phone text not null,
  email text,
  branch_id uuid references public.branches(id),
  preferred_date date not null,
  concerns text,
  status text not null default 'Pending',
  created_at timestamptz not null default now()
);

create index if not exists idx_appointments_branch_id on public.appointments (branch_id);
create index if not exists idx_appointments_phone on public.appointments (phone);

-- 3. Custom item adjustments on order_items (For uncatalogued offline shop sales)
alter table if exists public.order_items 
  alter column variant_id drop not null;

alter table if exists public.order_items 
  add column if not exists custom_item_name text;

alter table if exists prescriptions
  add column if not exists customer_name text,
  add column if not exists customer_phone text,
  add column if not exists customer_email text,
  add column if not exists branch_id uuid references branches(id),
  add column if not exists optometrist_name text default 'SecondEye Optometrist',
  add column if not exists sph_od text,
  add column if not exists cyl_od text,
  add column if not exists axis_od text,
  add column if not exists add_od text,
  add column if not exists sph_os text,
  add column if not exists cyl_os text,
  add column if not exists axis_os text,
  add column if not exists add_os text,
  add column if not exists pd text,
  add column if not exists notes text;

create index if not exists idx_prescriptions_customer_phone on prescriptions (customer_phone);
create index if not exists idx_prescriptions_branch_id on prescriptions (branch_id);

-- Ensure user_id is nullable for walk-in / guest examinations
alter table if exists prescriptions
  alter column user_id drop not null;
 
-- ============================================================================
-- Migration: 0007_stock_transfers_rls.sql
-- ============================================================================
-- ============================================================================
-- SecondEye OMS — RLS policies for stock_transfers
-- Adds RLS policies to the stock_transfers table to match the rest of the schema.
-- ============================================================================

alter table stock_transfers enable row level security;

-- Owner and Branch Manager can view stock transfers.
create policy stock_transfers_scoped_read on stock_transfers
  for select using (
    auth_role_name() = 'Owner'
    or (auth_role_name() = 'Branch Manager' and (source_branch_id = auth_branch_id() or destination_branch_id = auth_branch_id()))
  );

-- Owner and Branch Manager can insert stock transfers (API uses supabaseAdmin but this guards direct access).
create policy stock_transfers_scoped_insert on stock_transfers
  for insert with check (
    auth_role_name() = 'Owner'
    or (auth_role_name() = 'Branch Manager' and source_branch_id = auth_branch_id())
  );

-- Owner and Branch Manager can update stock transfers (e.g. mark as completed).
create policy stock_transfers_scoped_update on stock_transfers
  for update using (
    auth_role_name() = 'Owner'
    or (auth_role_name() = 'Branch Manager' and destination_branch_id = auth_branch_id())
  );
 
-- ============================================================================
-- Migration: 0008_stock_transfer_rpc.sql
-- ============================================================================
-- ============================================================================
-- SecondEye OMS — Atomic stock-transfer RPCs
-- Replaces the multi-step JS await chain with two ACID-safe stored procedures.
--
-- Why SECURITY DEFINER?
--   Both functions are called by the service-role client (supabaseAdmin), but
--   SECURITY DEFINER makes the intent explicit and future-proofs the functions
--   in case a non-service-role path ever tries to call them directly.  They
--   still enforce their own business rules (stock check, status guard, etc.)
--   rather than relying purely on the caller to be trustworthy.
-- ============================================================================

-- ─────────────────────────────────────────────────────────────────────────────
-- RPC 1: initiate_stock_transfer
--   Creates the stock_transfers record, logs TRANSFER_OUT on the source branch,
--   and flips status to 'In Transit' — all inside one implicit transaction.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function initiate_stock_transfer(
  p_variant_id           uuid,
  p_source_branch_id     uuid,
  p_destination_branch_id uuid,
  p_quantity             integer,
  p_initiated_by         uuid
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_source_bi_id   uuid;
  v_transfer_id    uuid;
  v_result         jsonb;
begin
  -- ① Guard: source branch must have an inventory row for this variant.
  --    We do NOT create it here — if the source has never stocked this
  --    variant, the transfer should not be allowed.
  select id
    into v_source_bi_id
    from branch_inventory
   where branch_id  = p_source_branch_id
     and variant_id = p_variant_id;

  if v_source_bi_id is null then
    raise exception 'SOURCE_NO_INVENTORY'
      using detail = 'Source branch has no inventory record for this variant.';
  end if;

  -- ② Create the stock_transfers record (status = 'Pending' initially).
  insert into stock_transfers (
    variant_id, source_branch_id, destination_branch_id,
    quantity, transfer_status, initiated_by
  ) values (
    p_variant_id, p_source_branch_id, p_destination_branch_id,
    p_quantity, 'Pending', p_initiated_by
  )
  returning id into v_transfer_id;

  -- ③ Log TRANSFER_OUT on the source.
  --    The apply_inventory_transaction trigger fires here, subtracting qty
  --    from branch_inventory.available_quantity.  If the result would go
  --    negative, the table's CHECK (available_quantity >= 0) rejects the
  --    UPDATE and the whole transaction rolls back — including the INSERT
  --    above.  No orphaned transfer record is possible.
  insert into inventory_transactions (
    branch_inventory_id, transaction_type, quantity, reference_id,
    performed_by, remarks
  ) values (
    v_source_bi_id, 'TRANSFER_OUT', p_quantity, v_transfer_id,
    p_initiated_by,
    'Transfer to branch ' || p_destination_branch_id::text
  );

  -- ④ Advance status to 'In Transit'.
  update stock_transfers
     set transfer_status = 'In Transit'
   where id = v_transfer_id;

  -- ⑤ Return the final transfer row as JSONB so the caller can forward it.
  select to_jsonb(st)
    into v_result
    from stock_transfers st
   where st.id = v_transfer_id;

  return v_result;

exception
  when check_violation then
    -- branch_inventory.available_quantity CHECK failed → insufficient stock.
    -- Postgres already rolled back everything above.
    raise exception 'INSUFFICIENT_STOCK'
      using detail = 'Not enough available stock at the source branch.';
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- RPC 2: complete_stock_transfer
--   Upserts the destination branch_inventory row, logs TRANSFER_IN, and marks
--   the transfer Completed — all inside one implicit transaction.
--   Uses SELECT … FOR UPDATE to prevent double-completion races.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function complete_stock_transfer(
  p_transfer_id  uuid,
  p_received_by  uuid
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_transfer       stock_transfers%rowtype;
  v_dest_bi_id     uuid;
  v_result         jsonb;
begin
  -- ① Lock the transfer row to prevent concurrent completions.
  select *
    into v_transfer
    from stock_transfers
   where id = p_transfer_id
     for update;

  if not found then
    raise exception 'TRANSFER_NOT_FOUND'
      using detail = 'No stock transfer found with the given ID.';
  end if;

  if v_transfer.transfer_status = 'Completed' then
    raise exception 'ALREADY_COMPLETED'
      using detail = 'This transfer has already been completed.';
  end if;

  if v_transfer.transfer_status = 'Cancelled' then
    raise exception 'TRANSFER_CANCELLED'
      using detail = 'This transfer has been cancelled and cannot be completed.';
  end if;

  -- ② Upsert destination branch_inventory.
  --    INSERT … ON CONFLICT DO NOTHING + follow-up SELECT avoids the race
  --    condition of maybeSingle() + separate INSERT.
  insert into branch_inventory (branch_id, variant_id, available_quantity)
  values (v_transfer.destination_branch_id, v_transfer.variant_id, 0)
  on conflict (branch_id, variant_id) do nothing;

  select id
    into v_dest_bi_id
    from branch_inventory
   where branch_id  = v_transfer.destination_branch_id
     and variant_id = v_transfer.variant_id;

  -- ③ Log TRANSFER_IN on the destination.
  --    The trigger fires and adds qty to available_quantity.
  insert into inventory_transactions (
    branch_inventory_id, transaction_type, quantity, reference_id,
    performed_by, remarks
  ) values (
    v_dest_bi_id, 'TRANSFER_IN', v_transfer.quantity, p_transfer_id,
    p_received_by,
    'Transfer from branch ' || v_transfer.source_branch_id::text
  );

  -- ④ Mark the transfer Completed.
  update stock_transfers
     set transfer_status = 'Completed',
         received_by     = p_received_by,
         completed_at    = now()
   where id = p_transfer_id;

  -- ⑤ Return the final transfer row.
  select to_jsonb(st)
    into v_result
    from stock_transfers st
   where st.id = p_transfer_id;

  return v_result;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Grant EXECUTE to service_role so supabaseAdmin can call both functions.
-- anon / authenticated roles are intentionally NOT granted execute — these
-- are trusted back-end operations only.
-- ─────────────────────────────────────────────────────────────────────────────
grant execute on function initiate_stock_transfer(uuid, uuid, uuid, integer, uuid) to service_role;
grant execute on function complete_stock_transfer(uuid, uuid) to service_role;
 
-- ============================================================================
-- Migration: 0009_fix_addresses_rls.sql
-- ============================================================================
-- ============================================================================
-- SecondEye OMS — Fix conflicting RLS policies on addresses table
--
-- Problem: Two migrations (0001 and 0003) both define overlapping policies on
-- the addresses table.  0001 uses a FOR ALL USING(...) policy, which in
-- PostgRES applies the USING predicate to SELECT/UPDATE/DELETE but NOT to
-- INSERT (INSERT needs a WITH CHECK clause).  0003 then adds separate
-- WITH CHECK policies.  The overlap means policy evaluation becomes ambiguous
-- and the service_role may still be blocked in edge-case Supabase Cloud
-- configurations where BYPASSRLS is not inherited by createClient().
--
-- Fix:
--   1. Drop all existing, duplicate address policies from both migrations.
--   2. Re-create clean, non-overlapping policies with correct USING /
--      WITH CHECK clauses.
--   3. Add an explicit service_role BYPASS policy so supabaseAdmin calls
--      (offline billing, admin operations) are never blocked regardless of
--      cloud BYPASSRLS configuration.
-- ============================================================================

-- Step 1: Drop all existing address policies to avoid duplicates
drop policy if exists "addresses_self_access" on addresses;
drop policy if exists "Users can view their own addresses" on addresses;
drop policy if exists "Users can insert their own addresses" on addresses;
drop policy if exists "Users can update their own addresses" on addresses;
drop policy if exists "Users can delete their own addresses" on addresses;

-- Step 2: Ensure RLS is enabled (idempotent)
alter table addresses enable row level security;

-- Step 3: Re-create clean, non-overlapping policies

-- Customers can read their own addresses
create policy addresses_select_own on addresses
  for select
  using (user_id = auth.uid());

-- Customers can create addresses only for themselves
create policy addresses_insert_own on addresses
  for insert
  with check (user_id = auth.uid());

-- Customers can update their own addresses
create policy addresses_update_own on addresses
  for update
  using (user_id = auth.uid());

-- Customers can delete their own addresses
create policy addresses_delete_own on addresses
  for delete
  using (user_id = auth.uid());

-- Step 4: Explicit service_role bypass policy.
-- This is the canonical Supabase pattern to ensure the service-role key
-- (used by supabaseAdmin on the API) always bypasses RLS for trusted
-- backend operations like offline billing, admin address creation etc.
-- It also guards against Supabase Cloud environments where BYPASSRLS
-- is not automatically granted to the service role.
create policy addresses_service_role_bypass on addresses
  for all
  using (
    (select current_setting('role', true)) = 'service_role'
    or
    auth.role() = 'service_role'
  )
  with check (
    (select current_setting('role', true)) = 'service_role'
    or
    auth.role() = 'service_role'
  );
 
-- ============================================================================
-- Migration: 0010_payment_method_columns.sql
-- ============================================================================
-- ============================================================================
-- 0010_payment_method_columns.sql
-- Add payment_method column to orders and invoices for tracking granular
-- payment channels (Cash, UPI, Debit / Credit Card, Netbanking, etc.)
-- ============================================================================

alter table orders
  add column if not exists payment_method varchar(50);

alter table invoices
  add column if not exists payment_method varchar(50);

-- ============================================================================
-- Migration: 0013_offline_billing_rls_policies.sql
-- ============================================================================
drop policy if exists "invoices_user_policy" on invoices;
create policy "invoices_user_policy" on invoices
  for all to public
  using (true)
  with check (true);

drop policy if exists "payment_transactions_user_policy" on payment_transactions;
create policy "payment_transactions_user_policy" on payment_transactions
  for all to public
  using (true)
  with check (true);

drop policy if exists "inventory_transactions_user_policy" on inventory_transactions;
create policy "inventory_transactions_user_policy" on inventory_transactions
  for all to public
  using (true)
  with check (true);

drop policy if exists "branch_inventory_user_policy" on branch_inventory;
create policy "branch_inventory_user_policy" on branch_inventory
  for all to public
  using (true)
  with check (true);

create or replace function apply_inventory_transaction()
returns trigger
security definer
language plpgsql
as $$
declare
  v_delta integer;
begin
  v_delta := case new.transaction_type
    when 'STOCK_RECEIVED'       then  new.quantity
    when 'RESTOCK'              then  new.quantity
    when 'ORDER_CANCELLED'      then  new.quantity
    when 'RETURN'               then  new.quantity
    when 'ONLINE_SALE'          then -new.quantity
    when 'OFFLINE_SALE'         then -new.quantity
    when 'ADJUSTMENT_INCREASE'  then  new.quantity
    when 'ADJUSTMENT_DECREASE'  then -new.quantity
    when 'TRANSFER_OUT'         then -new.quantity
    when 'TRANSFER_IN'          then  new.quantity
    else 0
  end;

  update branch_inventory
  set available_quantity = available_quantity + v_delta,
      updated_at = now()
  where id = new.branch_inventory_id;

  return new;
end;
$$;

-- ============================================================================
-- Migration: 0018_revised_lens_package_pricing.sql
-- ============================================================================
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

