"use server";

import { revalidatePath } from "next/cache";
import { DEMO_RESTRICTED_ERROR } from "@/lib/demo";
import {
  GENERIC_ERROR,
  SIGNED_OUT,
  getSession,
  invalidateSessionCache,
  requireCustomer,
  type ActionResult,
} from "@/lib/session";
import {
  CUSTOMER_COLUMNS,
  SETTINGS_COLUMNS,
  type CustomerRow,
  type ExportLogRow,
  type SettingsRow,
} from "@/lib/types";
import {
  isUuid,
  validateDisplayName,
  validateSettings,
  type SettingsInput,
} from "@/lib/validation";

const CONFLICT_MESSAGE =
  "Settings were updated somewhere else. Reload the latest version before saving.";

function refresh() {
  revalidatePath("/", "layout");
}

function dbMessage(error: { code?: string; message?: string; details?: string }): string {
  console.error("db error (settings)", error.code, error.message);
  if (error.code === "42501") return "You do not have permission to do that.";
  return GENERIC_ERROR;
}

/** Returns the customer's settings row. */
export async function getSettings(
  targetCustomerId?: string,
): Promise<ActionResult<{ settings: SettingsRow | null }>> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;

  let customerId: string | null = null;
  if (session.role === "customer") {
    customerId = session.customerId;
  } else if (session.role === "auditor") {
    if (!targetCustomerId || !isUuid(targetCustomerId)) {
      return { ok: false, error: "Invalid customer ID." };
    }
    customerId = targetCustomerId;
  }

  if (!customerId) return { ok: false, error: "Customer not identified." };

  const { data, error } = await session.supabase
    .from("settings")
    .select(SETTINGS_COLUMNS)
    .eq("customer_id", customerId)
    .maybeSingle();

  if (error) return { ok: false, error: dbMessage(error) };
  return { ok: true, settings: (data as unknown as SettingsRow) ?? null };
}

/** Returns the customer's profile row (display_name, share_with_ca). */
export async function getCustomerProfile(
  targetCustomerId?: string,
): Promise<ActionResult<{ customer: CustomerRow | null }>> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;

  let customerId: string | null = null;
  if (session.role === "customer") {
    customerId = session.customerId;
  } else if (session.role === "auditor") {
    if (!targetCustomerId || !isUuid(targetCustomerId)) {
      return { ok: false, error: "Invalid customer ID." };
    }
    customerId = targetCustomerId;
  }

  if (!customerId) return { ok: false, error: "Customer not identified." };

  const { data, error } = await session.supabase
    .from("customers")
    .select(CUSTOMER_COLUMNS)
    .eq("id", customerId)
    .maybeSingle();

  if (error) return { ok: false, error: dbMessage(error) };
  return { ok: true, customer: (data as unknown as CustomerRow) ?? null };
}

/** Updates customer's settings with optimistic locking. Customer only. */
export async function updateSettings(
  loadedUpdatedAt: string,
  input: SettingsInput,
): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  if (auth.session.isDemo) return { ok: false, error: DEMO_RESTRICTED_ERROR };
  if (typeof loadedUpdatedAt !== "string") return { ok: false, error: GENERIC_ERROR };

  const v = validateSettings(input);
  if (!v.ok) return { ok: false, error: v.error };

  const { data, error } = await auth.session.supabase
    .from("settings")
    .update({
      ...v.value,
      updated_by: auth.session.user.id,
    })
    .eq("customer_id", auth.session.customerId)
    .eq("updated_at", loadedUpdatedAt)
    .select("customer_id");

  if (error) return { ok: false, error: dbMessage(error) };
  if (!data || data.length === 0) return { ok: false, error: CONFLICT_MESSAGE, conflict: true };

  invalidateSessionCache();
  refresh();
  return { ok: true };
}

/** Updates customer's display name and CA sharing preference. Customer only. */
export async function updateCustomerProfile(
  displayName: string,
  shareWithCa: boolean,
): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  if (auth.session.isDemo) return { ok: false, error: DEMO_RESTRICTED_ERROR };

  const validName = validateDisplayName(displayName);
  if (!validName.ok) return { ok: false, error: validName.error };

  const { error } = await auth.session.supabase
    .from("customers")
    .update({
      display_name: validName.value,
      share_with_ca: Boolean(shareWithCa),
    })
    .eq("id", auth.session.customerId);

  if (error) return { ok: false, error: dbMessage(error) };

  invalidateSessionCache();
  refresh();
  return { ok: true };
}

/**
 * Checks whether any non-deleted transactions or income records exist for a customer.
 * Used to warn before modifying opening_balance or tracking_start_month.
 */
export async function checkLedgerEntriesExist(
  targetCustomerId?: string,
): Promise<ActionResult<{ hasEntries: boolean; count: number }>> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;

  let customerId: string | null = null;
  if (session.role === "customer") {
    customerId = session.customerId;
  } else if (session.role === "auditor") {
    if (!targetCustomerId || !isUuid(targetCustomerId)) {
      return { ok: false, error: "Invalid customer ID." };
    }
    customerId = targetCustomerId;
  }

  if (!customerId) return { ok: false, error: "Customer not identified." };

  const [{ count: txCount }, { count: incCount }] = await Promise.all([
    session.supabase
      .from("transactions")
      .select("id", { count: "exact", head: true })
      .eq("customer_id", customerId)
      .is("deleted_at", null),
    session.supabase
      .from("income")
      .select("id", { count: "exact", head: true })
      .eq("customer_id", customerId)
      .is("deleted_at", null),
  ]);

  const count = (txCount ?? 0) + (incCount ?? 0);
  return { ok: true, hasEntries: count > 0, count };
}

/**
 * Records privacy notice acknowledgement for the current customer session.
 */
export async function acknowledgePrivacyNotice(): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;

  const now = new Date().toISOString();
  const { error } = await auth.session.supabase
    .from("customers")
    .update({ privacy_ack_at: now })
    .eq("id", auth.session.customerId);

  if (error) return { ok: false, error: dbMessage(error) };

  invalidateSessionCache();
  refresh();
  return { ok: true };
}

/**
 * Clears the first-login temporary password requirement after a password change.
 */
export async function clearMustChangePasswordFlag(): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  if (auth.session.isDemo) return { ok: false, error: DEMO_RESTRICTED_ERROR };

  const { error } = await auth.session.supabase
    .from("customers")
    .update({ must_change_password: false })
    .eq("id", auth.session.customerId);

  if (error) return { ok: false, error: dbMessage(error) };

  invalidateSessionCache();
  refresh();
  return { ok: true };
}

/**
 * Updates the signed-in user's password on the server (rejects demo accounts)
 * and clears customers.must_change_password when applicable.
 */
export async function updateAccountPassword(
  newPassword: string,
  confirmPassword: string,
): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;
  if (session.isDemo) return { ok: false, error: DEMO_RESTRICTED_ERROR };
  if (!session.role) return { ok: false, error: "You do not have permission to do that." };

  if (typeof newPassword !== "string" || newPassword.length < 10) {
    return { ok: false, error: "Password must be at least 10 characters long." };
  }
  if (newPassword.length > 128) {
    return { ok: false, error: "Password must be 128 characters or fewer." };
  }
  if (newPassword !== confirmPassword) {
    return { ok: false, error: "Passwords do not match." };
  }

  const { error: updateError } = await session.supabase.auth.updateUser({
    password: newPassword,
  });

  if (updateError) {
    console.error("password update error", updateError.code);
    return {
      ok: false,
      error: "Could not update your password. Choose a new strong password and try again.",
    };
  }

  if (session.role === "customer" && session.customerId) {
    await session.supabase
      .from("customers")
      .update({ must_change_password: false })
      .eq("id", session.customerId);
  }

  invalidateSessionCache();
  refresh();
  return { ok: true };
}

/**
 * Updates the signed-in customer's password (user-scoped client, AAL2 required by Auth/RLS)
 * and clears customers.must_change_password on success.
 */
export async function completeRequiredPasswordChange(
  newPassword: string,
  confirmPassword: string,
): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  if (auth.session.isDemo) return { ok: false, error: DEMO_RESTRICTED_ERROR };

  if (typeof newPassword !== "string" || newPassword.length < 10) {
    return { ok: false, error: "Password must be at least 10 characters long." };
  }
  if (newPassword.length > 128) {
    return { ok: false, error: "Password must be 128 characters or fewer." };
  }
  if (newPassword !== confirmPassword) {
    return { ok: false, error: "Passwords do not match." };
  }

  const { error: updateError } = await auth.session.supabase.auth.updateUser({
    password: newPassword,
  });

  if (updateError) {
    console.error("password update error", updateError.code);
    return {
      ok: false,
      error: "Could not update your password. Choose a new strong password and try again.",
    };
  }

  const { error: flagError } = await auth.session.supabase
    .from("customers")
    .update({ must_change_password: false })
    .eq("id", auth.session.customerId);

  if (flagError) return { ok: false, error: dbMessage(flagError) };

  invalidateSessionCache();
  refresh();
  return { ok: true };
}

/**
 * Retrieves the recent export log entries for the active customer.
 */
export async function getExportLogs(
  targetCustomerId?: string,
): Promise<ActionResult<{ logs: ExportLogRow[] }>> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;

  let customerId: string | null = null;
  if (session.role === "customer") {
    customerId = session.customerId;
  } else if (session.role === "auditor") {
    if (!targetCustomerId || !isUuid(targetCustomerId)) {
      return { ok: false, error: "Invalid customer ID." };
    }
    customerId = targetCustomerId;
  }

  if (!customerId) return { ok: false, error: "Customer not identified." };

  const { data, error } = await session.supabase
    .from("export_log")
    .select("id, customer_id, exported_by, kind, period_from, period_to, row_counts, created_at")
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) return { ok: false, error: dbMessage(error) };

  const logs = ((data ?? []) as unknown as ExportLogRow[]).map((row) => ({
    ...row,
    row_counts: (row.row_counts ?? null) as Record<string, number> | null,
  }));

  return { ok: true, logs };
}
