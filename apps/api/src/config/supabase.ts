import { createClient } from '@supabase/supabase-js';
import { env } from './env';

// Service-role client: bypasses RLS. Only use inside trusted server-side
// code paths that have already checked req.user's role/branch themselves.
export const supabaseAdmin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

export const supabase = supabaseAdmin;
