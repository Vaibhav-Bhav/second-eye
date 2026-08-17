-- ============================================================================
-- SecondEye OMS — Mock catalog + inventory data (0003)
-- Run AFTER 0001_init_schema.sql AND 0002_offline_brands_and_prescriptions.sql
-- and AFTER 0001_seed.sql (needs roles/branches/brands/categories/lens_options).
--
-- Purpose: the client has no existing product data (confirmed no spreadsheet/
-- DB of their own) — this is placeholder catalog data so Products, Variants,
-- Inventory, Offers, and Reports can be built and tested against something
-- realistic. EVERY price, SKU, and image URL here is invented and MUST be
-- reviewed/replaced with real client data before go-live. Do not ship this to
-- production as-is.
--
-- Placeholder images point at picsum.photos (stable, license-free placeholder
-- service) purely so <img> tags don't render broken during development —
-- swap for real product photography before launch.
--
-- FIX: removed sales_channel column (does not exist in 0001_init_schema.sql).
-- FIX: offline-only products given a placeholder frame_shape (column is NOT NULL).
-- ============================================================================

do $$
declare
  v_cat_id uuid;
  v_brand_id uuid;
  v_product_id uuid;
  v_variant_id uuid;
  v_branch record;
  seed_counter int := 0;
begin

  -- Extra other-brand rows for existing 'brands' table (SecondEye already seeded)
  insert into brands (brand_name, description) values
    ('Titan Eyeplus', 'Third-party brand — in-store only'),
    ('Fastrack', 'Third-party brand — in-store only'),
    ('Vogue Eyewear', 'Third-party brand — in-store only'),
    ('IDEE', 'Third-party brand — in-store only'),
    ('John Jacobs', 'Third-party brand — in-store only')
  on conflict do nothing;

  -- Three sample suppliers
  insert into suppliers (supplier_name, contact_person, phone, email, address) values
    ('Mumbai Optical Distributors', 'Rajesh Shah', '9820011122', 'sales@mumbaiopticals.example', 'Zaveri Bazaar, Mumbai'),
    ('National Eyewear Supplies', 'Anita Verma', '9930022233', 'orders@nationaleyewear.example', 'Karol Bagh, Delhi'),
    ('Titan Eyeplus Regional Dist.', 'Suresh Iyer', '9840033344', 'dist@titaneyeplus.example', 'Anna Nagar, Chennai')
  on conflict do nothing;

  -- ---- Aviator Classic (SE-EG-101) ----
  select id into v_cat_id from categories where category_name = 'Eyeglasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-EG-101', 'Aviator Classic', 'Aviator eyeglasses in metal. Placeholder description — replace with real copy.', 'Aviator', 'Metal', 'Men', true)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Gunmetal', 'Medium', 'SE-EG-101-GUNMET', 1999, 2499)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/11/600/400', 1, true, 'Aviator Classic - Gunmetal');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Gold', 'Medium', 'SE-EG-101-GOLD', 1999, 2499)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/12/600/400', 1, true, 'Aviator Classic - Gold');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- Wayfarer Bold (SE-EG-102) ----
  select id into v_cat_id from categories where category_name = 'Eyeglasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-EG-102', 'Wayfarer Bold', 'Wayfarer eyeglasses in acetate. Placeholder description — replace with real copy.', 'Wayfarer', 'Acetate', 'Unisex', false)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Black', 'Medium', 'SE-EG-102-BLACK', 1799, 2199)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/13/600/400', 1, true, 'Wayfarer Bold - Black');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Tortoise', 'Medium', 'SE-EG-102-TORTOI', 1799, 2199)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/14/600/400', 1, true, 'Wayfarer Bold - Tortoise');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- Round Vintage (SE-EG-103) ----
  select id into v_cat_id from categories where category_name = 'Eyeglasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-EG-103', 'Round Vintage', 'Round eyeglasses in metal. Placeholder description — replace with real copy.', 'Round', 'Metal', 'Unisex', false)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Silver', 'Medium', 'SE-EG-103-SILVER', 1599, 1999)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/15/600/400', 1, true, 'Round Vintage - Silver');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Rose Gold', 'Medium', 'SE-EG-103-ROSEGO', 1599, 1999)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/16/600/400', 1, true, 'Round Vintage - Rose Gold');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- Cat Eye Elegance (SE-EG-104) ----
  select id into v_cat_id from categories where category_name = 'Eyeglasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-EG-104', 'Cat Eye Elegance', 'Cat Eye eyeglasses in acetate. Placeholder description — replace with real copy.', 'Cat Eye', 'Acetate', 'Women', false)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Black', 'Medium', 'SE-EG-104-BLACK', 1899, 2299)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/17/600/400', 1, true, 'Cat Eye Elegance - Black');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Blush Pink', 'Medium', 'SE-EG-104-BLUSHP', 1899, 2299)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/18/600/400', 1, true, 'Cat Eye Elegance - Blush Pink');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- Rectangle Pro (SE-EG-105) ----
  select id into v_cat_id from categories where category_name = 'Eyeglasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-EG-105', 'Rectangle Pro', 'Rectangle eyeglasses in tr90. Placeholder description — replace with real copy.', 'Rectangle', 'TR90', 'Men', false)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Matte Black', 'Medium', 'SE-EG-105-MATTEB', 1499, 1799)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/19/600/400', 1, true, 'Rectangle Pro - Matte Black');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Navy', 'Medium', 'SE-EG-105-NAVY', 1499, 1799)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/20/600/400', 1, true, 'Rectangle Pro - Navy');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- Square Edge (SE-EG-106) ----
  select id into v_cat_id from categories where category_name = 'Eyeglasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-EG-106', 'Square Edge', 'Square eyeglasses in metal. Placeholder description — replace with real copy.', 'Square', 'Metal', 'Men', true)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Gunmetal', 'Medium', 'SE-EG-106-GUNMET', 1699, 2099)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/21/600/400', 1, true, 'Square Edge - Gunmetal');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- Oval Soft (SE-EG-107) ----
  select id into v_cat_id from categories where category_name = 'Eyeglasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-EG-107', 'Oval Soft', 'Oval eyeglasses in acetate. Placeholder description — replace with real copy.', 'Oval', 'Acetate', 'Women', false)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Brown', 'Medium', 'SE-EG-107-BROWN', 1599, 1899)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/22/600/400', 1, true, 'Oval Soft - Brown');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Grey', 'Medium', 'SE-EG-107-GREY', 1599, 1899)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/23/600/400', 1, true, 'Oval Soft - Grey');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- Rimless Air (SE-EG-108) ----
  select id into v_cat_id from categories where category_name = 'Eyeglasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-EG-108', 'Rimless Air', 'Rimless eyeglasses in titanium. Placeholder description — replace with real copy.', 'Rimless', 'Titanium', 'Unisex', false)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Silver', 'Medium', 'SE-EG-108-SILVER', 2799, 3299)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/24/600/400', 1, true, 'Rimless Air - Silver');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- Kids Flex Round (SE-EG-109) ----
  select id into v_cat_id from categories where category_name = 'Eyeglasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-EG-109', 'Kids Flex Round', 'Round eyeglasses in tr90. Placeholder description — replace with real copy.', 'Round', 'TR90', 'Kids', false)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Blue', 'Medium', 'SE-EG-109-BLUE', 999, 1299)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/25/600/400', 1, true, 'Kids Flex Round - Blue');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Pink', 'Medium', 'SE-EG-109-PINK', 999, 1299)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/26/600/400', 1, true, 'Kids Flex Round - Pink');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- Half Rim Classic (SE-EG-110) ----
  select id into v_cat_id from categories where category_name = 'Eyeglasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-EG-110', 'Half Rim Classic', 'Rectangle eyeglasses in metal. Placeholder description — replace with real copy.', 'Rectangle', 'Metal', 'Men', false)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Bronze', 'Medium', 'SE-EG-110-BRONZE', 1999, 2399)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/27/600/400', 1, true, 'Half Rim Classic - Bronze');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- Sun Aviator UV (SE-SG-201) ----
  select id into v_cat_id from categories where category_name = 'Sunglasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-SG-201', 'Sun Aviator UV', 'Aviator sunglasses in metal. Placeholder description — replace with real copy.', 'Aviator', 'Metal', 'Men', true)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Black/Grey', 'Medium', 'SE-SG-201-BLACKG', 1599, 1999)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/28/600/400', 1, true, 'Sun Aviator UV - Black/Grey');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Gold/Brown', 'Medium', 'SE-SG-201-GOLDBR', 1599, 1999)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/29/600/400', 1, true, 'Sun Aviator UV - Gold/Brown');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- Sun Wayfarer Polarized (SE-SG-202) ----
  select id into v_cat_id from categories where category_name = 'Sunglasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-SG-202', 'Sun Wayfarer Polarized', 'Wayfarer sunglasses in acetate. Placeholder description — replace with real copy.', 'Wayfarer', 'Acetate', 'Unisex', false)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Black', 'Medium', 'SE-SG-202-BLACK', 1899, 2299)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/30/600/400', 1, true, 'Sun Wayfarer Polarized - Black');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Tortoise', 'Medium', 'SE-SG-202-TORTOI', 1899, 2299)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/31/600/400', 1, true, 'Sun Wayfarer Polarized - Tortoise');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- Sun Round Retro (SE-SG-203) ----
  select id into v_cat_id from categories where category_name = 'Sunglasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-SG-203', 'Sun Round Retro', 'Round sunglasses in metal. Placeholder description — replace with real copy.', 'Round', 'Metal', 'Unisex', false)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Gold/Green', 'Medium', 'SE-SG-203-GOLDGR', 1499, 1799)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/32/600/400', 1, true, 'Sun Round Retro - Gold/Green');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- Sun Sport Wrap (SE-SG-204) ----
  select id into v_cat_id from categories where category_name = 'Sunglasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-SG-204', 'Sun Sport Wrap', 'Sports sunglasses in tr90. Placeholder description — replace with real copy.', 'Sports', 'TR90', 'Men', false)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Black/Red', 'Medium', 'SE-SG-204-BLACKR', 1399, 1699)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/33/600/400', 1, true, 'Sun Sport Wrap - Black/Red');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Grey/Blue', 'Medium', 'SE-SG-204-GREYBL', 1399, 1699)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/34/600/400', 1, true, 'Sun Sport Wrap - Grey/Blue');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- Sun Cat Eye Glam (SE-SG-205) ----
  select id into v_cat_id from categories where category_name = 'Sunglasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-SG-205', 'Sun Cat Eye Glam', 'Cat Eye sunglasses in acetate. Placeholder description — replace with real copy.', 'Cat Eye', 'Acetate', 'Women', false)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Black', 'Medium', 'SE-SG-205-BLACK', 1599, 1899)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/35/600/400', 1, true, 'Sun Cat Eye Glam - Black');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Leopard', 'Medium', 'SE-SG-205-LEOPAR', 1599, 1899)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/36/600/400', 1, true, 'Sun Cat Eye Glam - Leopard');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- Sun Kids Wrap (SE-SG-206) ----
  select id into v_cat_id from categories where category_name = 'Sunglasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-SG-206', 'Sun Kids Wrap', 'Sports sunglasses in tr90. Placeholder description — replace with real copy.', 'Sports', 'TR90', 'Kids', true)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Blue', 'Medium', 'SE-SG-206-BLUE', 699, 899)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/37/600/400', 1, true, 'Sun Kids Wrap - Blue');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- CompuGlare Rectangle (SE-CG-301) ----
  select id into v_cat_id from categories where category_name = 'Computer Glasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-CG-301', 'CompuGlare Rectangle', 'Rectangle computer glasses in tr90. Placeholder description — replace with real copy.', 'Rectangle', 'TR90', 'Unisex', false)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Black', 'Medium', 'SE-CG-301-BLACK', 1199, 1499)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/38/600/400', 1, true, 'CompuGlare Rectangle - Black');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Grey', 'Medium', 'SE-CG-301-GREY', 1199, 1499)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/39/600/400', 1, true, 'CompuGlare Rectangle - Grey');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- CompuGlare Round (SE-CG-302) ----
  select id into v_cat_id from categories where category_name = 'Computer Glasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-CG-302', 'CompuGlare Round', 'Round computer glasses in acetate. Placeholder description — replace with real copy.', 'Round', 'Acetate', 'Unisex', false)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Tortoise', 'Medium', 'SE-CG-302-TORTOI', 1299, 1599)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/40/600/400', 1, true, 'CompuGlare Round - Tortoise');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- CompuGlare Square Zero-Power (SE-CG-303) ----
  select id into v_cat_id from categories where category_name = 'Computer Glasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-CG-303', 'CompuGlare Square Zero-Power', 'Square computer glasses in metal. Placeholder description — replace with real copy.', 'Square', 'Metal', 'Men', false)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Gunmetal', 'Medium', 'SE-CG-303-GUNMET', 1399, 1699)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/41/600/400', 1, true, 'CompuGlare Square Zero-Power - Gunmetal');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- Read Easy Rectangle (SE-RG-401) ----
  select id into v_cat_id from categories where category_name = 'Reading Glasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-RG-401', 'Read Easy Rectangle', 'Rectangle reading glasses in plastic. Placeholder description — replace with real copy.', 'Rectangle', 'Plastic', 'Unisex', false)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Black', 'Medium', 'SE-RG-401-BLACK', 599, 799)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/42/600/400', 1, true, 'Read Easy Rectangle - Black');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Brown', 'Medium', 'SE-RG-401-BROWN', 599, 799)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/43/600/400', 1, true, 'Read Easy Rectangle - Brown');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- Read Easy Round (SE-RG-402) ----
  select id into v_cat_id from categories where category_name = 'Reading Glasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-RG-402', 'Read Easy Round', 'Round reading glasses in metal. Placeholder description — replace with real copy.', 'Round', 'Metal', 'Unisex', true)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Silver', 'Medium', 'SE-RG-402-SILVER', 699, 899)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/44/600/400', 1, true, 'Read Easy Round - Silver');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- Read Easy Foldable (SE-RG-403) ----
  select id into v_cat_id from categories where category_name = 'Reading Glasses';
  select id into v_brand_id from brands where brand_name = 'SecondEye';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, frame_material, gender, is_featured)
  values (v_cat_id, v_brand_id, 'SE-RG-403', 'Read Easy Foldable', 'Rectangle reading glasses in metal. Placeholder description — replace with real copy.', 'Rectangle', 'Metal', 'Unisex', false)
  returning id into v_product_id;

  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Gunmetal', 'Medium', 'SE-RG-403-GUNMET', 999, 1199)
  returning id into v_variant_id;
  insert into product_images (variant_id, image_url, display_order, is_primary, alt_text) values
    (v_variant_id, 'https://picsum.photos/seed/45/600/400', 1, true, 'Read Easy Foldable - Gunmetal');
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 8 + (random() * 15)::int);
  end loop;

  -- ---- Titan Eyeplus: Titan Classic Metal Frame (offline-only, minimal record) ----
  -- FIX: frame_shape is NOT NULL in schema — using a generic placeholder
  select id into v_brand_id from brands where brand_name = 'Titan Eyeplus';
  select id into v_cat_id from categories where category_name = 'Eyeglasses';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, gender)
  values (v_cat_id, v_brand_id, 'TE-OF-001', 'Titan Classic Metal Frame', null, 'Rectangle', 'Unisex')
  returning id into v_product_id;
  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Standard', null, 'TE-OF-001-STD', 2499, 2999)
  returning id into v_variant_id;
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 3 + (random() * 10)::int);
  end loop;

  -- ---- Titan Eyeplus: Titan Kids Flex Frame (offline-only, minimal record) ----
  select id into v_brand_id from brands where brand_name = 'Titan Eyeplus';
  select id into v_cat_id from categories where category_name = 'Eyeglasses';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, gender)
  values (v_cat_id, v_brand_id, 'TE-OF-002', 'Titan Kids Flex Frame', null, 'Round', 'Unisex')
  returning id into v_product_id;
  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Standard', null, 'TE-OF-002-STD', 1199, 1499)
  returning id into v_variant_id;
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 3 + (random() * 10)::int);
  end loop;

  -- ---- Fastrack: Fastrack Sporty Wrap (offline-only, minimal record) ----
  select id into v_brand_id from brands where brand_name = 'Fastrack';
  select id into v_cat_id from categories where category_name = 'Eyeglasses';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, gender)
  values (v_cat_id, v_brand_id, 'FT-OF-001', 'Fastrack Sporty Wrap', null, 'Sports', 'Unisex')
  returning id into v_product_id;
  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Standard', null, 'FT-OF-001-STD', 1499, 1799)
  returning id into v_variant_id;
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 3 + (random() * 10)::int);
  end loop;

  -- ---- Fastrack: Fastrack Aviator Metal (offline-only, minimal record) ----
  select id into v_brand_id from brands where brand_name = 'Fastrack';
  select id into v_cat_id from categories where category_name = 'Eyeglasses';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, gender)
  values (v_cat_id, v_brand_id, 'FT-OF-002', 'Fastrack Aviator Metal', null, 'Aviator', 'Unisex')
  returning id into v_product_id;
  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Standard', null, 'FT-OF-002-STD', 1699, 1999)
  returning id into v_variant_id;
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 3 + (random() * 10)::int);
  end loop;

  -- ---- Vogue Eyewear: Vogue Cat Eye Acetate (offline-only, minimal record) ----
  select id into v_brand_id from brands where brand_name = 'Vogue Eyewear';
  select id into v_cat_id from categories where category_name = 'Eyeglasses';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, gender)
  values (v_cat_id, v_brand_id, 'VG-OF-001', 'Vogue Cat Eye Acetate', null, 'Cat Eye', 'Unisex')
  returning id into v_product_id;
  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Standard', null, 'VG-OF-001-STD', 2999, 3499)
  returning id into v_variant_id;
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 3 + (random() * 10)::int);
  end loop;

  -- ---- IDEE: IDEE Rectangle Classic (offline-only, minimal record) ----
  select id into v_brand_id from brands where brand_name = 'IDEE';
  select id into v_cat_id from categories where category_name = 'Eyeglasses';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, gender)
  values (v_cat_id, v_brand_id, 'ID-OF-001', 'IDEE Rectangle Classic', null, 'Rectangle', 'Unisex')
  returning id into v_product_id;
  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Standard', null, 'ID-OF-001-STD', 1399, 1699)
  returning id into v_variant_id;
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 3 + (random() * 10)::int);
  end loop;

  -- ---- IDEE: IDEE Round Retro (offline-only, minimal record) ----
  select id into v_brand_id from brands where brand_name = 'IDEE';
  select id into v_cat_id from categories where category_name = 'Eyeglasses';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, gender)
  values (v_cat_id, v_brand_id, 'ID-OF-002', 'IDEE Round Retro', null, 'Round', 'Unisex')
  returning id into v_product_id;
  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Standard', null, 'ID-OF-002-STD', 1599, 1899)
  returning id into v_variant_id;
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 3 + (random() * 10)::int);
  end loop;

  -- ---- John Jacobs: John Jacobs Bold Square (offline-only, minimal record) ----
  select id into v_brand_id from brands where brand_name = 'John Jacobs';
  select id into v_cat_id from categories where category_name = 'Eyeglasses';
  insert into products (category_id, brand_id, model_number, product_name, description, frame_shape, gender)
  values (v_cat_id, v_brand_id, 'JJ-OF-001', 'John Jacobs Bold Square', null, 'Square', 'Unisex')
  returning id into v_product_id;
  insert into product_variants (product_id, color, frame_size, sku, selling_price, mrp)
  values (v_product_id, 'Standard', null, 'JJ-OF-001-STD', 2099, 2499)
  returning id into v_variant_id;
  for v_branch in select id from branches loop
    insert into branch_inventory (branch_id, variant_id, available_quantity) values (v_branch.id, v_variant_id, 3 + (random() * 10)::int);
  end loop;

end $$;

-- Two sample offers, applied to a handful of SecondEye variants
do $$
declare
  v_offer_id uuid;
begin
  insert into offers (offer_name, offer_type, discount_value, start_date, end_date, is_active)
  values ('Monsoon Sale', 'Percentage', 15, current_date, current_date + interval '30 days', true)
  returning id into v_offer_id;

  insert into offer_products (offer_id, variant_id)
  select v_offer_id, id from product_variants
  where sku like 'SE-EG-10%' limit 6
  on conflict do nothing;

  insert into offers (offer_name, offer_type, discount_value, start_date, end_date, is_active)
  values ('Sunglasses Flat 300 Off', 'Flat', 300, current_date, current_date + interval '45 days', true)
  returning id into v_offer_id;

  insert into offer_products (offer_id, variant_id)
  select v_offer_id, id from product_variants
  where sku like 'SE-SG-%' limit 6
  on conflict do nothing;
end $$;
