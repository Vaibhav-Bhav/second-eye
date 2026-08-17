import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL!.trim();
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!.trim();

console.log('URL:', JSON.stringify(SUPABASE_URL));
console.log('KEY:', JSON.stringify(SUPABASE_SERVICE_ROLE_KEY.slice(0, 10) + '...'));

const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  const { data: cats, error: catsErr } = await sb.from('categories').select('id').limit(1);
  console.log('categories:', JSON.stringify(cats), 'error:', JSON.stringify(catsErr));

  const { data: brands, error: brandsErr } = await sb.from('brands').select('id').limit(1);
  console.log('brands:', JSON.stringify(brands), 'error:', JSON.stringify(brandsErr));
}

main();
