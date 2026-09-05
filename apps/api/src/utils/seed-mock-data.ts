import { supabaseAdmin } from '../config/supabase';
import { env } from '../config/env';

async function seedMockData() {
  console.log('🌱 Starting mock data seed...');

  try {
    // 1. Get Roles
    console.log('Fetching roles...');
    const { data: roles, error: rolesError } = await supabaseAdmin.from('roles').select('id, role_name');
    if (rolesError) throw rolesError;

    const managerRole = roles.find((r) => r.role_name === 'Branch Manager');
    const customerRole = roles.find((r) => r.role_name === 'Customer');
    if (!managerRole || !customerRole) throw new Error('Required roles not found');

    // 2. Create Branches
    console.log('Creating 3 mock branches...');
    const mockBranches = [
      { branch_name: 'Branch 1', city: 'Mumbai', address: '123 Main St', state: 'MH', pincode: '400001', phone: '9999999991' },
      { branch_name: 'Branch 2', city: 'Delhi', address: '456 High St', state: 'DL', pincode: '110001', phone: '9999999992' },
      { branch_name: 'Branch 3', city: 'Bangalore', address: '789 Low St', state: 'KA', pincode: '560001', phone: '9999999993' },
    ];
    
    const { data: branches, error: branchError } = await supabaseAdmin
      .from('branches')
      .insert(mockBranches)
      .select();
    
    if (branchError) throw branchError;

    // 3. Create Managers & Assign
    console.log('Handling branch managers...');
    
    // Find unassigned existing manager
    const { data: existingUnassignedManager } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('role_id', managerRole.id)
      .is('branch_id', null)
      .limit(1)
      .single();

    if (existingUnassignedManager) {
      console.log('Assigning existing manager to Branch 1...');
      await supabaseAdmin
        .from('users')
        .update({ branch_id: branches[0].id })
        .eq('id', existingUnassignedManager.id);
    }

    // Create 2 new managers for the other 2 branches
    for (let i = 1; i < 3; i++) {
      const email = `mockmanager${i}_${Date.now()}@test.com`;
      console.log(`Creating manager: ${email}`);
      const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password: 'Password123!',
        email_confirm: true,
      });

      if (authError && !authError.message.includes('already exists')) {
        throw authError;
      }

      if (authUser?.user) {
        await supabaseAdmin.from('users').upsert({
          id: authUser.user.id,
          role_id: managerRole.id,
          branch_id: branches[i].id,
          full_name: `Mock Manager ${i}`,
          email,
        });
      }
    }

    // 4. Create Categories & Brands
    console.log('Creating categories and brands...');
    
    let { data: catEyeglasses } = await supabaseAdmin.from('categories').select().eq('category_name', 'Mock Eyeglasses').single();
    if (!catEyeglasses) {
      const { data, error } = await supabaseAdmin.from('categories').insert({ category_name: 'Mock Eyeglasses', display_order: 1 }).select().single();
      if (error) throw error;
      catEyeglasses = data;
    }

    let { data: catSunglasses } = await supabaseAdmin.from('categories').select().eq('category_name', 'Mock Sunglasses').single();
    if (!catSunglasses) {
      const { data, error } = await supabaseAdmin.from('categories').insert({ category_name: 'Mock Sunglasses', display_order: 2 }).select().single();
      if (error) throw error;
      catSunglasses = data;
    }

    const categories = [catEyeglasses, catSunglasses];

    let { data: brandMock } = await supabaseAdmin.from('brands').select().eq('brand_name', 'MockRay').single();
    if (!brandMock) {
      const { data, error } = await supabaseAdmin.from('brands').insert({ brand_name: 'MockRay' }).select().single();
      if (error) throw error;
      brandMock = data;
    }
    const brands = [brandMock];

    // 5. Create Products & Variants
    console.log('Creating products and variants...');
    const productsToInsert = [];
    for (let i = 1; i <= 5; i++) {
      productsToInsert.push({
        category_id: categories[i % 2].id,
        brand_id: brands[0].id,
        model_number: `MOCK-MODEL-${i}-${Date.now()}`,
        product_name: `Mock Glasses ${i}`,
        frame_shape: 'Round',
      });
    }

    const { data: products, error: prodError } = await supabaseAdmin
      .from('products')
      .insert(productsToInsert)
      .select();
    if (prodError) throw prodError;

    const variantsToInsert = [];
    for (const prod of products) {
      variantsToInsert.push({
        product_id: prod.id,
        color: 'Black',
        sku: `SKU-${prod.model_number}-BLK`,
        selling_price: 1500,
        mrp: 2000,
      });
      variantsToInsert.push({
        product_id: prod.id,
        color: 'Blue',
        sku: `SKU-${prod.model_number}-BLU`,
        selling_price: 1600,
        mrp: 2100,
      });
    }

    const { data: variants, error: varError } = await supabaseAdmin
      .from('product_variants')
      .insert(variantsToInsert)
      .select();
    if (varError) throw varError;

    // 6. Create Inventory
    console.log('Distributing inventory across branches...');
    const inventoryToInsert = [];
    for (const branch of branches) {
      for (const variant of variants) {
        inventoryToInsert.push({
          branch_id: branch.id,
          variant_id: variant.id,
          available_quantity: Math.floor(Math.random() * 50) + 10,
        });
      }
    }

    const { error: invError } = await supabaseAdmin
      .from('branch_inventory')
      .insert(inventoryToInsert);
    if (invError) throw invError;

    // 7. Create Mock Customer & Orders
    console.log('Creating mock customer and orders...');
    const customerEmail = `mockcustomer_${Date.now()}@test.com`;
    const { data: authCust, error: authCustErr } = await supabaseAdmin.auth.admin.createUser({
      email: customerEmail,
      password: 'Password123!',
      email_confirm: true,
    });
    if (authCustErr) throw authCustErr;

    await supabaseAdmin.from('users').insert({
      id: authCust.user.id,
      role_id: customerRole.id,
      full_name: 'Mock Customer',
      email: customerEmail,
    });

    const { data: address, error: addrErr } = await supabaseAdmin
      .from('addresses')
      .insert({
        user_id: authCust.user.id,
        full_name: 'Mock Customer Address',
        phone: '9876543210',
        address_line1: '123 Customer Lane',
        city: 'Mumbai',
        state: 'MH',
        pincode: '400002',
        address_type: 'Home',
      })
      .select()
      .single();
    if (addrErr) throw addrErr;

    const statuses = ['Pending', 'Confirmed', 'Processing', 'Ready for Dispatch', 'Shipped', 'Delivered'];
    const ordersToInsert = [];
    for (let i = 0; i < 5; i++) {
      ordersToInsert.push({
        order_number: `MOCK-ORD-${Date.now()}-${i}`,
        user_id: authCust.user.id,
        branch_id: branches[i % branches.length].id,
        address_id: address.id,
        subtotal: 1500,
        grand_total: 1500,
        order_status: statuses[i % statuses.length],
        payment_status: 'Success',
      });
    }

    const { error: ordersErr } = await supabaseAdmin
      .from('orders')
      .insert(ordersToInsert);
    if (ordersErr) throw ordersErr;

    console.log('✅ Mock data seeded successfully!');
  } catch (error) {
    console.error('❌ Error seeding mock data:', error);
  }
}

seedMockData();
