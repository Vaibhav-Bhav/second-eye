/**
 * Apply seed data (0001_seed.sql) via the Supabase JS client.
 * Since the seed is just INSERTs (DML, not DDL), this works via PostgREST.
 *
 * Run: npx tsx src/_apply-seed.ts
 */
import 'dotenv/config';
import { supabaseAdmin } from './config/supabase';

async function main() {
  console.log('Applying seed data via Supabase client...\n');

  // Check if already seeded
  const { data: existingRoles } = await supabaseAdmin.from('roles').select('role_name');
  if (existingRoles && existingRoles.length > 0) {
    console.log('Seed data already present:');
    console.log('  Roles:', existingRoles.map(r => r.role_name).join(', '));
    return;
  }

  // 1. Roles
  const { error: rolesErr } = await supabaseAdmin.from('roles').insert([
    { role_name: 'Owner', description: 'Full system access' },
    { role_name: 'Branch Manager', description: 'Access limited to assigned branch' },
    { role_name: 'Customer', description: 'Shopping features only' },
  ]);
  if (rolesErr) { console.error('❌ Roles:', rolesErr.message); return; }
  console.log('✅ Roles inserted');

  // 2. Branches
  const { error: branchesErr } = await supabaseAdmin.from('branches').insert([
    { branch_name: 'Branch 1', address: 'TBD — fill in real address', city: 'TBD', state: 'TBD', pincode: '000000' },
    { branch_name: 'Branch 2', address: 'TBD — fill in real address', city: 'TBD', state: 'TBD', pincode: '000000' },
    { branch_name: 'Branch 3', address: 'TBD — fill in real address', city: 'TBD', state: 'TBD', pincode: '000000' },
  ]);
  if (branchesErr) { console.error('❌ Branches:', branchesErr.message); return; }
  console.log('✅ Branches inserted');

  // 3. Brands
  const { error: brandsErr } = await supabaseAdmin.from('brands').insert([
    { brand_name: 'SecondEye', description: 'House brand' },
  ]);
  if (brandsErr) { console.error('❌ Brands:', brandsErr.message); return; }
  console.log('✅ Brands inserted');

  // 4. Categories
  const { error: catsErr } = await supabaseAdmin.from('categories').insert([
    { category_name: 'Eyeglasses', display_order: 1 },
    { category_name: 'Sunglasses', display_order: 2 },
    { category_name: 'Computer Glasses', display_order: 3 },
    { category_name: 'Reading Glasses', display_order: 4 },
  ]);
  if (catsErr) { console.error('❌ Categories:', catsErr.message); return; }
  console.log('✅ Categories inserted');

  // 5. Lens options
  const { error: lensErr } = await supabaseAdmin.from('lens_options').insert([
    { lens_name: 'Single Vision', description: 'Standard single vision lens', additional_price: 0 },
    { lens_name: 'Progressive', description: 'Progressive multifocal lens', additional_price: 0 },
    { lens_name: 'Blue Cut', description: 'Blue light filtering coating', additional_price: 0 },
    { lens_name: 'Photochromic', description: 'Light-adaptive tinted lens', additional_price: 0 },
  ]);
  if (lensErr) { console.error('❌ Lens options:', lensErr.message); return; }
  console.log('✅ Lens options inserted');

  // Verify
  const { data: roles } = await supabaseAdmin.from('roles').select('role_name');
  const { data: branches } = await supabaseAdmin.from('branches').select('branch_name');
  console.log('\nVerification:');
  console.log('  Roles:', roles?.map(r => r.role_name).join(', '));
  console.log('  Branches:', branches?.map(b => b.branch_name).join(', '));
  console.log('\n✅ Seed complete. Now run: npx tsx src/_seed-owner.ts');
}

main().catch(err => {
  console.error('Fatal:', err);
  process.exit(1);
});
