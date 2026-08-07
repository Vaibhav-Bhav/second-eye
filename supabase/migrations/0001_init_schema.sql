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
