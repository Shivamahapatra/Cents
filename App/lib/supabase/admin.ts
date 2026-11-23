import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Returns a stateless Supabase Admin client scoped solely to server-only owner management actions.
 * The service role key is read exclusively from process.env.SUPABASE_SERVICE_ROLE_KEY (set in Vercel
 * Production as a Sensitive env var) and is never logged, exported, or included in errors.
 */
export function createAdminClient(): SupabaseClient {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Server administration is not configured.");
  }

  if (anonKey && serviceRoleKey === anonKey) {
    throw new Error("Server administration is misconfigured.");
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
