import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/types";

export interface Session {
  supabase: SupabaseClient;
  user: User;
  /** null when the email is not on the allowlist (the database then returns nothing anyway). */
  role: Role | null;
}

/** Returns the logged-in user's session and role, or null when logged out. Runs as the user (RLS applies). */
export async function getSession(): Promise<Session | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("allowed_users")
    .select("role")
    .eq("email", (user.email ?? "").toLowerCase())
    .maybeSingle();

  const role: Role | null = data?.role === "admin" ? "admin" : data?.role === "auditor" ? "auditor" : null;
  return { supabase, user, role };
}

export type ActionResult<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string; conflict?: boolean };

export type Fail = { ok: false; error: string; conflict?: boolean };

export const NOT_ALLOWED: Fail = { ok: false, error: "This account is read-only." };
export const SIGNED_OUT: Fail = { ok: false, error: "You are signed out. Please sign in again." };
export const GENERIC_ERROR = "Could not save. Please try again.";

/** For write actions: the owner's session, or a ready-made failure result. */
export async function requireAdmin(): Promise<{ session: Session } | { fail: Fail }> {
  const session = await getSession();
  if (!session) return { fail: SIGNED_OUT };
  if (session.role !== "admin") return { fail: NOT_ALLOWED };
  return { session };
}
