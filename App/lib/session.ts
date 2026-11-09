import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/types";

export interface Session {
  supabase: SupabaseClient;
  user: User;
  /** null when the user is not on the allowlist (the database then returns nothing anyway). */
  role: Role | null;
  /** When role === 'customer', customerId === user.id. When role === 'auditor', customerId === null. */
  customerId: string | null;
  displayName: string | null;
}

/** Returns the logged-in user's session and role, or null when logged out. Runs as the user (RLS applies). */
export async function getSession(): Promise<Session | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  let { data: allowed } = await supabase
    .from("allowed_users")
    .select("role, display_name, user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!allowed && user.email) {
    const { data: byEmail } = await supabase
      .from("allowed_users")
      .select("role, display_name, user_id")
      .eq("email", user.email.toLowerCase())
      .maybeSingle();
    allowed = byEmail;
  }

  const role: Role | null =
    allowed?.role === "customer"
      ? "customer"
      : allowed?.role === "auditor"
        ? "auditor"
        : null;

  let customerId: string | null = null;
  let displayName: string | null = allowed?.display_name ?? null;

  if (role === "customer") {
    customerId = user.id;
    const { data: cust } = await supabase
      .from("customers")
      .select("display_name")
      .eq("id", user.id)
      .maybeSingle();
    if (cust?.display_name) {
      displayName = cust.display_name;
    }
  }

  return { supabase, user, role, customerId, displayName };
}

export type ActionResult<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string; conflict?: boolean };

export type Fail = { ok: false; error: string; conflict?: boolean };

export const NOT_ALLOWED: Fail = { ok: false, error: "This account is read-only." };
export const SIGNED_OUT: Fail = { ok: false, error: "You are signed out. Please sign in again." };
export const GENERIC_ERROR = "Could not save. Please try again.";

/** For write actions: the customer's session, or a ready-made failure result. */
export async function requireCustomer(): Promise<
  { session: Session & { customerId: string } } | { fail: Fail }
> {
  const session = await getSession();
  if (!session) return { fail: SIGNED_OUT };
  if (session.role !== "customer" || !session.customerId) return { fail: NOT_ALLOWED };
  return { session: session as Session & { customerId: string } };
}

/** For auditor-only actions: the auditor's session, or a ready-made failure result. */
export async function requireAuditor(): Promise<
  { session: Session } | { fail: Fail }
> {
  const session = await getSession();
  if (!session) return { fail: SIGNED_OUT };
  if (session.role !== "auditor") return { fail: NOT_ALLOWED };
  return { session };
}
