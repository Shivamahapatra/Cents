"use server";

import { revalidatePath } from "next/cache";
import { GENERIC_ERROR, SIGNED_OUT, getSession, requireAdmin, type ActionResult } from "@/lib/session";
import { SETTINGS_COLUMNS, type SettingsRow } from "@/lib/types";
import { validateSettings, type SettingsInput } from "@/lib/validation";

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

/** Returns the singleton settings row (id=1). Both admin and auditor can read. */
export async function getSettings(): Promise<ActionResult<{ settings: SettingsRow | null }>> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;

  const { data, error } = await session.supabase
    .from("settings")
    .select(SETTINGS_COLUMNS)
    .eq("id", 1)
    .maybeSingle();

  if (error) return { ok: false, error: dbMessage(error) };
  return { ok: true, settings: (data as unknown as SettingsRow) ?? null };
}

/** Updates singleton settings with optimistic locking. Admin only. */
export async function updateSettings(
  loadedUpdatedAt: string,
  input: SettingsInput,
): Promise<ActionResult> {
  const auth = await requireAdmin();
  if ("fail" in auth) return auth.fail;
  if (typeof loadedUpdatedAt !== "string") return { ok: false, error: GENERIC_ERROR };

  const v = validateSettings(input);
  if (!v.ok) return { ok: false, error: v.error };

  const { data, error } = await auth.session.supabase
    .from("settings")
    .update({
      ...v.value,
      updated_by: auth.session.user.id,
    })
    .eq("id", 1)
    .eq("updated_at", loadedUpdatedAt)
    .select("id");

  if (error) return { ok: false, error: dbMessage(error) };
  if (!data || data.length === 0) return { ok: false, error: CONFLICT_MESSAGE, conflict: true };

  refresh();
  return { ok: true };
}

/**
 * Checks whether any non-deleted transactions or income records exist.
 * Used to warn before modifying opening_balance or tracking_start_month.
 */
export async function checkLedgerEntriesExist(): Promise<ActionResult<{ hasEntries: boolean; count: number }>> {
  const session = await getSession();
  if (!session) return SIGNED_OUT;

  const [{ count: txCount }, { count: incCount }] = await Promise.all([
    session.supabase
      .from("transactions")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null),
    session.supabase
      .from("income")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null),
  ]);

  const count = (txCount ?? 0) + (incCount ?? 0);
  return { ok: true, hasEntries: count > 0, count };
}

