-- ============================================================================
-- 0006_walkin_prescriptions.sql
-- Adds dedicated walk-in columns to prescriptions table for in-store eye checkups
-- ============================================================================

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
