/**
 * Fix: The auth user for owner@secondeye.dev already exists (created by a
 * previous run) but the public.users row was never inserted because the
 * roles table didn't exist at the time. This script finds the existing
 * auth user and inserts the matching profile row.
 *
 * Run: npx tsx src/_fix-owner.ts
 */
import 'dotenv/config';
import { supabaseAdmin } from './config/supabase';

const OWNER_EMAIL = 'owner@secondeye.dev';

async function main() {
  // 1. Find the existing auth user
  const { data: { users }, error: listErr } = await supabaseAdmin.auth.admin.listUsers();
  if (listErr) { console.error('List users failed:', listErr.message); process.exit(1); }

  const authUser = users.find(u => u.email === OWNER_EMAIL);
  if (!authUser) {
    console.error(`No auth user found for ${OWNER_EMAIL}. Run _seed-owner.ts instead.`);
    process.exit(1);
  }
  console.log(`Found auth user: ${authUser.id} (${authUser.email})`);

  // 2. Check if public.users row already exists
  const { data: existing } = await supabaseAdmin
    .from('users')
    .select('id')
    .eq('id', authUser.id)
    .maybeSingle();

  if (existing) {
    console.log('public.users row already exists. Nothing to do.');
    console.log('Owner account ready:');
    console.log(`  email:    ${OWNER_EMAIL}`);
    console.log(`  password: SecondEye@Dev2026`);
    return;
  }

  // 3. Get Owner role
  const { data: role, error: roleErr } = await supabaseAdmin
    .from('roles')
    .select('id')
    .eq('role_name', 'Owner')
    .single();

  if (roleErr || !role) {
    console.error("'Owner' role not found. Schema + seed must be applied first.");
    console.error('Error:', roleErr?.message);
    process.exit(1);
  }

  // 4. Insert public.users row
  const { error: insertErr } = await supabaseAdmin.from('users').insert({
    id: authUser.id,
    role_id: role.id,
    branch_id: null,
    full_name: 'Demo Owner',
    email: OWNER_EMAIL,
    is_active: true,
  });

  if (insertErr) {
    console.error('Insert failed:', insertErr.message);
    process.exit(1);
  }

  console.log('Owner account ready:');
  console.log(`  email:    ${OWNER_EMAIL}`);
  console.log(`  password: SecondEye@Dev2026`);
}

main();
