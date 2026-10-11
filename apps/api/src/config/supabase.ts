import { createClient } from '@supabase/supabase-js';
import { env } from './env';

const supabaseUrl = process.env.SUPABASE_URL || env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY;

// Explicit startup validation for Supabase Service Role credentials
if (!serviceRoleKey) {
  console.error(
    '\n================================================================================\n' +
    '❌ [FATAL CONFIG ERROR] SUPABASE_SERVICE_ROLE_KEY is not set in environment!\n' +
    'The backend API requires the Supabase Service Role Key to bypass Row Level Security\n' +
    '(RLS) for user creation (Google OAuth / registration), orders, and administrative tasks.\n' +
    'Without this, PostgreSQL will reject database writes with error 42501 (RLS violation).\n' +
    '================================================================================\n'
  );
} else {
  // Guard against accidental configuration of publishable/anon key
  const isPublishableFormat = serviceRoleKey.startsWith('sb_publishable_');
  let isAnonJwt = false;

  if (serviceRoleKey.startsWith('eyJ')) {
    try {
      const parts = serviceRoleKey.split('.');
      if (parts.length >= 2) {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
        if (payload?.role === 'anon') {
          isAnonJwt = true;
        }
      }
    } catch {
      // Ignore decoding errors
    }
  }

  if (isPublishableFormat || isAnonJwt) {
    console.error(
      '\n================================================================================\n' +
      '❌ [CRITICAL CONFIGURATION ERROR] SUPABASE_SERVICE_ROLE_KEY is set to an ANONYMOUS KEY\n' +
      `(${isPublishableFormat ? 'sb_publishable_...' : 'JWT role: anon'})!\n` +
      'The backend server MUST use the SECRET SERVICE ROLE KEY (sb_secret_... or secret JWT with role: "service_role").\n' +
      'The anonymous key is subject to RLS and will fail with PostgreSQL 42501 on user inserts.\n' +
      'Please update SUPABASE_SERVICE_ROLE_KEY in your Railway environment variables.\n' +
      '================================================================================\n'
    );
  } else {
    console.log('✅ [Supabase] Server-side client initialized with Service Role Key (RLS bypassed).');
  }
}

// Service-role client: bypasses RLS.
export const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey || '', {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

export const supabase = supabaseAdmin;

