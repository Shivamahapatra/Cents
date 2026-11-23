"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  canResetFriendMfa,
  checkOwnerRateLimit,
  generateTemporaryPassword,
  RATE_LIMIT_ERROR,
  validateFriendEmail,
} from "@/lib/friends";
import { SIGNED_OUT, type ActionResult, type Fail } from "@/lib/session";
import {
  OWNER_ACTION_COLUMNS,
  type AllowedUserDirectoryRow,
  type OwnerActionRow,
} from "@/lib/types";
import { isUuid, validateDisplayName } from "@/lib/validation";

const OWNER_DENIED: Fail = { ok: false, error: "You do not have permission to do that." };
const FRIEND_GENERIC_ERROR = "Could not complete this request. Please try again.";
const POST_CREATE_FAILURE_ERROR =
  "Could not finish setup after creating the login. No temporary password is shown. Run 'Admin script - remove a customer completely.sql' in the Supabase SQL Editor before trying again.";

// Per-instance burst guard (supplements database-backed owner_actions window).
const recentBurstByActor = new Map<string, number[]>();

interface OwnerContext {
  supabase: SupabaseClient;
  userId: string;
}

/**
 * Re-verifies on the server that the caller holds a valid, AAL2-verified session
 * and that public.is_owner() returns true in PostgreSQL. Never trusts client claims.
 */
async function requireOwner(): Promise<OwnerContext | { fail: Fail }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { fail: SIGNED_OUT };
  }

  const { data: aalData, error: aalError } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aalError || aalData?.currentLevel !== "aal2") {
    return { fail: OWNER_DENIED };
  }

  const { data: isOwnerDb, error: ownerError } = await supabase.rpc("is_owner");
  if (ownerError || isOwnerDb !== true) {
    return { fail: OWNER_DENIED };
  }

  return { supabase, userId: user.id };
}

/**
 * Enforces rate limits across both in-memory bursts and persisted owner_actions.
 */
async function enforceOwnerRateLimit(
  supabase: SupabaseClient,
  actorId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const nowMs = Date.now();
  const tenMinutesAgo = nowMs - 10 * 60_000;
  const tenMinutesAgoIso = new Date(tenMinutesAgo).toISOString();

  const cached = (recentBurstByActor.get(actorId) ?? []).filter((ts) => ts >= tenMinutesAgo);
  const memCheck = checkOwnerRateLimit(
    cached.map((ts) => new Date(ts).toISOString()),
    nowMs,
  );
  if (!memCheck.allowed) {
    return { ok: false, error: RATE_LIMIT_ERROR };
  }

  const { data: recentRows, error } = await supabase
    .from("owner_actions")
    .select("created_at")
    .eq("actor_id", actorId)
    .gte("created_at", tenMinutesAgoIso)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    console.error("owner rate limit query error", error.code);
    return { ok: false, error: FRIEND_GENERIC_ERROR };
  }

  const dbTimestamps = (recentRows ?? []).map((r) => String(r.created_at));
  const dbCheck = checkOwnerRateLimit(dbTimestamps, nowMs);
  if (!dbCheck.allowed) {
    return { ok: false, error: RATE_LIMIT_ERROR };
  }

  cached.push(nowMs);
  recentBurstByActor.set(actorId, cached);
  return { ok: true };
}

/**
 * Lists allowlisted accounts (without any financial figures) and recent owner audit logs.
 */
export async function listFriendsOverview(): Promise<
  ActionResult<{
    users: AllowedUserDirectoryRow[];
    actions: OwnerActionRow[];
  }>
> {
  const auth = await requireOwner();
  if ("fail" in auth) return auth.fail;

  const [usersRes, actionsRes] = await Promise.all([
    auth.supabase.rpc("owner_list_allowed_users"),
    auth.supabase
      .from("owner_actions")
      .select(OWNER_ACTION_COLUMNS)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  if (usersRes.error || actionsRes.error) {
    console.error(
      "owner list error",
      usersRes.error?.code ?? null,
      actionsRes.error?.code ?? null,
    );
    return { ok: false, error: FRIEND_GENERIC_ERROR };
  }

  return {
    ok: true,
    users: (usersRes.data ?? []) as AllowedUserDirectoryRow[],
    actions: (actionsRes.data ?? []) as OwnerActionRow[],
  };
}

/**
 * Owner-only action: creates an allowlist entry (role = 'customer') and Supabase login with
 * a strong server-generated temporary password and atomic must_change_password = true.
 */
export async function addFriend(input: {
  email: string;
  displayName: string;
}): Promise<
  ActionResult<{
    email: string;
    displayName: string;
    temporaryPassword: string;
  }>
> {
  const auth = await requireOwner();
  if ("fail" in auth) return auth.fail;

  const limit = await enforceOwnerRateLimit(auth.supabase, auth.userId);
  if (!limit.ok) return { ok: false, error: limit.error };

  const validEmail = validateFriendEmail(input?.email);
  if (!validEmail.ok) return { ok: false, error: validEmail.error };

  const validName = validateDisplayName(input?.displayName);
  if (!validName.ok) return { ok: false, error: validName.error };

  const email = validEmail.value;
  const displayName = validName.value;

  const { data: existingList, error: listErr } = await auth.supabase.rpc(
    "owner_list_allowed_users",
  );
  if (listErr) {
    console.error("owner addFriend precheck error", listErr.code);
    return { ok: false, error: FRIEND_GENERIC_ERROR };
  }

  const existingRows = (existingList ?? []) as AllowedUserDirectoryRow[];
  if (existingRows.some((row) => row.email.toLowerCase() === email)) {
    return { ok: false, error: FRIEND_GENERIC_ERROR };
  }

  let admin: SupabaseClient;
  try {
    admin = createAdminClient();
  } catch {
    return { ok: false, error: FRIEND_GENERIC_ERROR };
  }

  // Generated on the server via CSPRNG; never logged or persisted.
  const temporaryPassword = generateTemporaryPassword();

  // 1. Insert allowlist row first (guard_allowed_users_registration requires it before auth.users insert).
  const { data: allowRow, error: allowErr } = await admin
    .from("allowed_users")
    .insert({
      email,
      role: "customer",
      display_name: displayName,
      is_owner: false,
    })
    .select("id")
    .single();

  if (allowErr || !allowRow?.id) {
    console.error("owner addFriend allowlist insert failed", allowErr?.code ?? "unknown");
    return { ok: false, error: FRIEND_GENERIC_ERROR };
  }

  // 2. Create auth login; on_auth_user_created_provision sets must_change_password = true
  //    atomically inside the same Postgres transaction via app_metadata.require_password_change.
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password: temporaryPassword,
    email_confirm: true,
    app_metadata: { require_password_change: true },
    user_metadata: { display_name: displayName },
  });

  if (createErr || !created?.user?.id) {
    console.error("owner addFriend createUser failed", createErr?.code ?? "unknown");
    // Login does not exist yet: delete only the unlinked allowlist placeholder row.
    await admin
      .from("allowed_users")
      .delete()
      .eq("id", allowRow.id)
      .is("user_id", null);
    return { ok: false, error: FRIEND_GENERIC_ERROR };
  }

  // 3. Verify atomic provisioning and append immutable audit entry.
  //    If anything fails now that the login exists, never delete ledger/customer tables
  //    and never expose the temporary password; instruct removal via the admin script.
  const [custVerifyRes, logRes] = await Promise.all([
    admin
      .from("customers")
      .select("must_change_password")
      .eq("id", created.user.id)
      .maybeSingle(),
    auth.supabase.rpc("log_owner_action", {
      p_action: "add_friend",
      p_target_email: email,
      p_target_user_id: created.user.id,
      p_metadata: { display_name: displayName },
    }),
  ]);

  if (
    custVerifyRes.error ||
    custVerifyRes.data?.must_change_password !== true ||
    logRes.error
  ) {
    console.error(
      "owner addFriend post-create failure",
      custVerifyRes.error?.code ?? null,
      logRes.error?.code ?? null,
    );
    return { ok: false, error: POST_CREATE_FAILURE_ERROR };
  }

  revalidatePath("/friends");
  return {
    ok: true,
    email,
    displayName,
    temporaryPassword,
  };
}

/**
 * Owner-only action: deletes all MFA factors and sessions for a non-owner customer
 * so they must re-enroll TOTP on their next sign-in. Never touches owner or auditor.
 */
export async function resetFriendAuthenticator(
  allowedUserId: string,
): Promise<ActionResult> {
  const auth = await requireOwner();
  if ("fail" in auth) return auth.fail;

  const limit = await enforceOwnerRateLimit(auth.supabase, auth.userId);
  if (!limit.ok) return { ok: false, error: limit.error };

  if (!isUuid(allowedUserId)) {
    return { ok: false, error: FRIEND_GENERIC_ERROR };
  }

  const { data: listData, error: listErr } = await auth.supabase.rpc(
    "owner_list_allowed_users",
  );
  if (listErr) {
    console.error("owner resetFriendAuthenticator list error", listErr.code);
    return { ok: false, error: FRIEND_GENERIC_ERROR };
  }

  const target = ((listData ?? []) as AllowedUserDirectoryRow[]).find(
    (row) => row.id === allowedUserId,
  );

  if (!target || !canResetFriendMfa(target, auth.userId) || !target.user_id) {
    return { ok: false, error: OWNER_DENIED.error };
  }

  let admin: SupabaseClient;
  try {
    admin = createAdminClient();
  } catch {
    return { ok: false, error: FRIEND_GENERIC_ERROR };
  }

  const { data: factorsData, error: factorsErr } = await admin.auth.admin.mfa.listFactors({
    userId: target.user_id,
  });

  if (factorsErr || !factorsData) {
    console.error("owner listFactors error", factorsErr?.code ?? "unknown");
    return { ok: false, error: FRIEND_GENERIC_ERROR };
  }

  for (const factor of factorsData.factors) {
    const { error: delErr } = await admin.auth.admin.mfa.deleteFactor({
      userId: target.user_id,
      id: factor.id,
    });
    if (delErr) {
      console.error("owner deleteFactor error", delErr.code);
      return { ok: false, error: FRIEND_GENERIC_ERROR };
    }
  }

  const { error: clearErr } = await auth.supabase.rpc("owner_clear_customer_sessions", {
    p_target_user_id: target.user_id,
  });
  if (clearErr) {
    console.error("owner_clear_customer_sessions error", clearErr.code);
    return { ok: false, error: FRIEND_GENERIC_ERROR };
  }

  const { error: logErr } = await auth.supabase.rpc("log_owner_action", {
    p_action: "reset_mfa",
    p_target_email: target.email,
    p_target_user_id: target.user_id,
    p_metadata: { factors_removed: factorsData.factors.length },
  });
  if (logErr) {
    console.error("owner log_owner_action error (reset_mfa)", logErr.code);
    return { ok: false, error: FRIEND_GENERIC_ERROR };
  }

  revalidatePath("/friends");
  return { ok: true };
}
