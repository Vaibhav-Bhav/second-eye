/**
 * One-off diagnostic — answers the two questions Step 1 needs before the fix:
 *  1. Does the `roles` embed come back as an object or an array?
 *  2. Is there more than one 'Owner' row in `roles` (a duplicate)?
 *
 * Run this from a normal terminal with working internet access — NOT from
 * inside an agent's sandboxed terminal if that's what's failing to connect.
 *
 * Run: npx tsx src/_diagnose-role-shape.ts
 */
import 'dotenv/config';
import { supabaseAdmin } from './config/supabase';

async function main() {
  const { data: profile, error } = await supabaseAdmin
    .from('users')
    .select('id, full_name, email, is_active, roles(role_name), branch_id')
    .eq('email', 'owner@secondeye.dev')
    .single();

  if (error || !profile) {
    console.error('Query failed:', error?.message);
    process.exit(1);
  }

  console.log('--- roles embed shape ---');
  console.log('typeof profile.roles:', typeof profile.roles);
  console.log('Array.isArray(profile.roles):', Array.isArray(profile.roles));
  console.log('raw value:', JSON.stringify(profile.roles));

  const { data: ownerRoles, error: rolesError } = await supabaseAdmin
    .from('roles')
    .select('id, role_name')
    .eq('role_name', 'Owner');

  if (rolesError) {
    console.error('Roles query failed:', rolesError.message);
    process.exit(1);
  }

  console.log('');
  console.log('--- duplicate check ---');
  console.log(`Rows with role_name = 'Owner': ${ownerRoles?.length ?? 0}`);
  if (ownerRoles) console.log(JSON.stringify(ownerRoles, null, 2));
}

main();
