-- ============================================================================
-- Initial seed data — DDD §21
-- Run after 0001_init_schema.sql. Owner account creation is handled via
-- Supabase Auth (create the auth user first, then insert the matching row
-- into public.users with role_id = Owner's id — see docs/schema-decisions.md).
-- ============================================================================

insert into roles (role_name, description) values
  ('Owner', 'Full system access'),
  ('Branch Manager', 'Access limited to assigned branch'),
  ('Customer', 'Shopping features only');

insert into branches (branch_name, address, city, state, pincode, phone) values
  ('Branch 1', 'TBD — fill in real address', 'TBD', 'TBD', '000000', null),
  ('Branch 2', 'TBD — fill in real address', 'TBD', 'TBD', '000000', null),
  ('Branch 3', 'TBD — fill in real address', 'TBD', 'TBD', '000000', null);

insert into brands (brand_name, description) values
  ('SecondEye', 'House brand');

insert into categories (category_name, display_order) values
  ('Eyeglasses', 1),
  ('Sunglasses', 2),
  ('Computer Glasses', 3),
  ('Reading Glasses', 4);

insert into lens_options (lens_name, description, additional_price) values
  ('Single Vision', 'Standard single vision lens', 0),
  ('Progressive', 'Progressive multifocal lens', 0),
  ('Blue Cut', 'Blue light filtering coating', 0),
  ('Photochromic', 'Light-adaptive tinted lens', 0);

-- Owner account: create the Supabase Auth user separately (dashboard or
-- supabase.auth.admin.createUser), then run:
--
-- insert into users (id, role_id, full_name, email, is_active)
-- select '<auth-user-uuid>', id, 'Owner Name', 'owner@secondeye.in', true
-- from roles where role_name = 'Owner';
