import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/types";
import { cache } from "react";
import { AsyncLocalStorage } from "node:async_hooks";

export interface Session {
  supabase: SupabaseClient;
  user: User;
  /** null when the user is not on the allowlist (the database then returns nothing anyway). */
  role: Role | null;
  /** When role === 'customer', customerId === user.id. When role === 'auditor', customerId === null. */
  customerId: string | null;
  /** True only when the user is the designated database owner (allowed_users.is_owner = true). */
  isOwner: boolean;
  /** True only when the user is the designated public demo customer (allowed_users.is_demo = true). */
  isDemo: boolean;
  /** True when a customer created with a temporary password must change it before using the app. */
  mustChangePassword: boolean;
  displayName: string | null;
  privacyAckAt?: string | null;
  shareWithCa?: boolean;
}

export interface RequestSessionStore {
  session: Session | null | undefined;
}

const asyncLocalStorage = new AsyncLocalStorage<RequestSessionStore>();

/**
 * Request-scoped session store powered by React's cache().
 * Yields an isolated container for each HTTP request, preventing leakage across requests.
 */
const getReactRequestStore = cache((): RequestSessionStore => {
  return { session: undefined };
});

export function getRequestSessionStore(): RequestSessionStore {
  const store = asyncLocalStorage.getStore();
  if (store) return store;
  return getReactRequestStore();
}

/**
 * Executes a function within an explicit session store scope.
 * Primarily used by unit tests and background jobs to simulate request boundaries.
 */
export function runWithSessionStore<T>(store: RequestSessionStore, fn: () => T): T {
  return asyncLocalStorage.run(store, fn);
}

/**
 * Clears the cached session for the current request.
 * Call this immediately following any in-request mutation (such as privacy acknowledgement
 * or profile updates) so downstream server component re-renders receive fresh database state.
 */
export function invalidateSessionCache(): void {
  const store = getRequestSessionStore();
  store.session = undefined;
}

/** Detects Postgres 42703 ("undefined_column") on `allowed_users.is_demo` before migration 00016 runs. */
function isMissingIsDemoColumnError(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error || error.code !== "42703") return false;
  return !error.message || /is_demo/i.test(error.message);
}

/** Returns the logged-in user's session and role, or null when logged out. Runs as the user (RLS applies). */
export async function getSession(options?: { forceFresh?: boolean }): Promise<Session | null> {
  const store = getRequestSessionStore();
  if (!options?.forceFresh && store.session !== undefined) {
    return store.session;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    store.session = null;
    return null;
  }

  // Fetch allowed_users and customers concurrently in a single database roundtrip
  const [allowedRes, custRes] = await Promise.all([
    supabase
      .from("allowed_users")
      .select("role, display_name, user_id, is_owner, is_demo")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("customers")
      .select("display_name, privacy_ack_at, must_change_password, share_with_ca")
      .eq("id", user.id)
      .maybeSingle(),
  ]);

  let allowed: {
    role?: string | null;
    display_name?: string | null;
    user_id?: string | null;
    is_owner?: boolean | null;
    is_demo?: boolean | null;
  } | null = allowedRes.data;

  const missingIsDemoColumn = isMissingIsDemoColumnError(allowedRes.error);
  if (missingIsDemoColumn) {
    const { data: legacyById } = await supabase
      .from("allowed_users")
      .select("role, display_name, user_id, is_owner")
      .eq("user_id", user.id)
      .maybeSingle();
    allowed = legacyById;
  }

  if (!allowed && user.email) {
    const emailLower = user.email.toLowerCase();
    if (missingIsDemoColumn) {
      const { data: legacyByEmail } = await supabase
        .from("allowed_users")
        .select("role, display_name, user_id, is_owner")
        .eq("email", emailLower)
        .maybeSingle();
      allowed = legacyByEmail;
    } else {
      const { data: byEmail, error: byEmailError } = await supabase
        .from("allowed_users")
        .select("role, display_name, user_id, is_owner, is_demo")
        .eq("email", emailLower)
        .maybeSingle();
      if (!byEmail && isMissingIsDemoColumnError(byEmailError)) {
        const { data: legacyByEmail } = await supabase
          .from("allowed_users")
          .select("role, display_name, user_id, is_owner")
          .eq("email", emailLower)
          .maybeSingle();
        allowed = legacyByEmail;
      } else {
        allowed = byEmail;
      }
    }
  }

  const role: Role | null =
    allowed?.role === "customer"
      ? "customer"
      : allowed?.role === "auditor"
        ? "auditor"
        : null;

  let customerId: string | null = null;
  const displayName: string | null = custRes.data?.display_name ?? allowed?.display_name ?? null;
  const privacyAckAt: string | null = custRes.data?.privacy_ack_at ?? null;
  const isOwner: boolean = role === "customer" && Boolean(allowed?.is_owner);
  const isDemo: boolean =
    !missingIsDemoColumn && role === "customer" && !isOwner && Boolean(allowed?.is_demo);
  const shareWithCa: boolean = isDemo ? false : Boolean(custRes.data?.share_with_ca);
  const mustChangePassword: boolean =
    role === "customer" && !isDemo && Boolean(custRes.data?.must_change_password);

  if (role === "customer") {
    customerId = user.id;
  }

  const session: Session = {
    supabase,
    user,
    role,
    customerId,
    isOwner,
    isDemo,
    mustChangePassword,
    displayName,
    privacyAckAt,
    shareWithCa,
  };

  store.session = session;
  return session;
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
