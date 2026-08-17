/**
 * Reload PostgREST schema cache on Supabase.
 * 
 * When tables/FKs are created via raw SQL (not Supabase migrations),
 * PostgREST may not know about the new foreign key relationships,
 * causing embedded selects like `roles(role_name)` to return null.
 * 
 * This script sends `NOTIFY pgrst, 'reload schema'` to flush the cache.
 * 
 * Run: npx tsx src/_reload-postgrest.ts
 */
import 'dotenv/config';
import { supabaseAdmin } from './config/supabase';

async function main() {
  console.log('Sending NOTIFY pgrst to reload schema cache...');
  
  const { error } = await supabaseAdmin.rpc('pg_notify', {
    channel: 'pgrst',
    payload: 'reload schema',
  });

  // rpc('pg_notify') may not exist as an RPC, so fall back to raw SQL via supabase
  if (error) {
    console.log('RPC approach failed, trying via direct query...');
    // Use a raw RPC or the REST API workaround
    const { error: err2 } = await supabaseAdmin
      .from('roles')
      .select('id')
      .limit(0);
    
    if (err2) {
      console.log('Could not reach Supabase at all:', err2.message);
      process.exit(1);
    }
    
    console.log('');
    console.log('Could not send NOTIFY via PostgREST (expected — no direct SQL access).');
    console.log('');
    console.log('Please do this manually:');
    console.log('  1. Go to: https://supabase.com/dashboard/project/megnuywgdxbdqkahyxse/sql/new');
    console.log("  2. Run:   NOTIFY pgrst, 'reload schema';");
    console.log('  3. Retry login');
    console.log('');
    console.log('Or alternatively, go to Settings → API in the Supabase dashboard');
    console.log('and click "Reload" next to the schema cache.');
    return;
  }

  console.log('✅ Schema cache reload triggered. Retry login now.');
}

main();
