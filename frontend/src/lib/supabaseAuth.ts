import { createClient } from "@supabase/supabase-js";

export function createSupabaseAuthClient() {
  // Read runtime bindings on Workers. Next.js can inline direct NEXT_PUBLIC_
  // references at build time, when the dashboard's runtime variables are absent.
  const env = process.env;
  const url = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
