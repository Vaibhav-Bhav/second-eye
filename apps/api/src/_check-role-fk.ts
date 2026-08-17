/**
 * Check the actual role_id stored on the owner user row and whether it matches
 * anything in the roles table.
 * Run: npx tsx src/_check-role-fk.ts
 */
import 'dotenv/config';
import { supabaseAdmin } from './config/supabase';

async function main() {
  // 1. Get the raw user row (no join)
  const { data: user, error: userErr } = await supabaseAdmin
    .from('users')
    .select('id, email, role_id')
    .eq('email', 'owner@secondeye.dev')
    .single();

  if (userErr || !user) {
    console.error('User query failed:', userErr?.message);
    process.exit(1);
  }
  console.log('User row:', JSON.stringify(user, null, 2));

  // 2. Get all roles
  const { data: roles, error: rolesErr } = await supabaseAdmin
    .from('roles')
    .select('id, role_name');

  if (rolesErr) {
    console.error('Roles query failed:', rolesErr.message);
    process.exit(1);
  }
  console.log('\nAll roles:', JSON.stringify(roles, null, 2));

  // 3. Does the FK match?
  const match = roles?.find(r => r.id === user.role_id);
  console.log('\nFK match:', match ? `YES → ${match.role_name}` : 'NO — role_id points to nothing!');

  // 4. Try the join explicitly
  const { data: joined, error: joinErr } = await supabaseAdmin
    .from('users')
    .select('id, email, roles(id, role_name)')
    .eq('email', 'owner@secondeye.dev')
    .single();

  console.log('\nJoined query result:', JSON.stringify(joined, null, 2));
  if (joinErr) console.log('Join error:', joinErr.message);
}

main();
