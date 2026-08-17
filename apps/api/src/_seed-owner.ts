/**
 * One-time: create the Owner (admin) test account for local dev/testing.
 * NOT for production use. Creates a real Supabase Auth user + the matching
 * public.users row (role_id = Owner) so you can actually log into apps/admin.
 *
 * Requires supabase/seed/0001_seed.sql to have been run first (needs the
 * 'Owner' role to exist).
 *
 * Run: npx tsx src/_seed-owner.ts
 */
import 'dotenv/config';
import { supabaseAdmin } from './config/supabase';

const OWNER_EMAIL = 'owner@secondeye.dev';
const OWNER_PASSWORD = 'SecondEye@Dev2026';

async function main() {
  // 1. Real Supabase Auth account — this is what /auth/login actually checks.
  const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email: OWNER_EMAIL,
    password: OWNER_PASSWORD,
    email_confirm: true, // skip verification email — local dev only
  });

  if (authError || !authUser.user) {
    console.error('Auth user creation failed:', authError?.message);
    process.exit(1);
  }

  // 2. Owner role_id
  const { data: role, error: roleError } = await supabaseAdmin
    .from('roles')
    .select('id')
    .eq('role_name', 'Owner')
    .single();

  if (roleError || !role) {
    console.error("Could not find the 'Owner' role — run supabase/seed/0001_seed.sql first.");
    process.exit(1);
  }

  // 3. public.users row. id MUST equal the auth user's id — there's no FK
  //    enforcing this (see users table comment in 0001_init_schema.sql), but
  //    auth.middleware.ts's role/branch lookup joins on it matching exactly.
  const { error: userError } = await supabaseAdmin.from('users').insert({
    id: authUser.user.id,
    role_id: role.id,
    branch_id: null, // Owner has no branch — per users table comment
    full_name: 'Demo Owner',
    email: OWNER_EMAIL,
    is_active: true,
  });

  if (userError) {
    console.error('public.users insert failed:', userError.message);
    console.error(
      `Auth user WAS created (id: ${authUser.user.id}). Delete it in Supabase ` +
      `Dashboard > Authentication before re-running, or this fails again with "already exists".`
    );
    process.exit(1);
  }

  console.log('Owner account ready:');
  console.log(`  email:    ${OWNER_EMAIL}`);
  console.log(`  password: ${OWNER_PASSWORD}`);
}

main();
