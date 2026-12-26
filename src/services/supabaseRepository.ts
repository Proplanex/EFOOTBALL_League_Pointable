import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Optional drop-in Supabase client configured without browser storage caching.
 * Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY when deploying standalone with Supabase
 * (pairing with supabase/migrations/001_init_pitchpulse.sql).
 */
export function createEphemeralSupabaseClient(): SupabaseClient | null {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (!url || !anonKey) return null;

  return createClient(url, anonKey, {
    auth: {
      persistSession: false, // Never store auth tokens in localStorage or sessionStorage
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
}
