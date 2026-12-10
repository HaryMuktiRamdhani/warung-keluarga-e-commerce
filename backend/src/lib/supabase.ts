import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env';

/**
 * Client Supabase dengan service_role key -> melewati RLS.
 * HANYA dipakai di backend. Semua otorisasi harus dicek manual di middleware.
 */
export const supabaseAdmin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
