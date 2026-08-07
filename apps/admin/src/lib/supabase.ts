import { createClient } from '@supabase/supabase-js';

// Public anon client — for Supabase Auth session handling and any direct
// client-side reads that RLS allows (e.g. public product catalog if you
// choose to bypass the Express API for pure reads later).
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);
