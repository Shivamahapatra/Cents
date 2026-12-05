"use server";

import { revalidatePath } from "next/cache";
import { todayIST } from "@/lib/dates";
import { validateLendingInput, type LendingInput } from "@/lib/lendings";
import { isMissingLendingsSchemaError } from "@/lib/lendingsServer";
import { GENERIC_ERROR, requireCustomer, type ActionResult } from "@/lib/session";
import { isUuid } from "@/lib/validation";

const CONFLICT_MESSAGE =
  "This record was changed somewhere else (or deleted). Reload the page before saving.";
const SCHEMA_PENDING_ERROR =
  "Lendings are not enabled in the database yet (run migration 00019 first).";

function refresh() {
  revalidatePath("/", "layout");
}

function mapLendingDbError(error: { code?: string; message?: string }): string {
  if (isMissingLendingsSchemaError(error)) {
    return SCHEMA_PENDING_ERROR;
  }
  console.error("lendings db error", error.code, error.message);
  if (error.code === "42501") {
    return "You do not have permission to do that.";
  }
  return GENERIC_ERROR;
}

async function getTrackingStartMonth(
  supabase: Extract<Awaited<ReturnType<typeof requireCustomer>>, { session: unknown }>["session"]["supabase"],
  customerId: string,
): Promise<string | null> {
  const { data } = await supabase
    .from("settings")
    .select("tracking_start_month")
    .eq("customer_id", customerId)
    .maybeSingle();
  return (data?.tracking_start_month as string | null) ?? null;
}

export async function createLending(
  input: LendingInput,
): Promise<ActionResult<{ id: string }>> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;

  const today = todayIST();
  const trackingStartMonth = await getTrackingStartMonth(
    auth.session.supabase,
    auth.session.customerId,
  );

  const validated = validateLendingInput(input, { trackingStartMonth, today });
  if (!validated.ok) return { ok: false, error: validated.error };

  const { data, error } = await auth.session.supabase
    .from("lendings")
    .insert({
      ...validated.value,
      status: "open",
      settled_at: null,
      settled_date: null,
      customer_id: auth.session.customerId,
      created_by: auth.session.user.id,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, error: error ? mapLendingDbError(error) : GENERIC_ERROR };
  }

  refresh();
  return { ok: true, id: data.id as string };
}

export async function updateLending(
  id: string,
  loadedUpdatedAt: string,
  input: LendingInput,
): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  if (!isUuid(id) || typeof loadedUpdatedAt !== "string") {
    return { ok: false, error: GENERIC_ERROR };
  }

  const today = todayIST();
  const trackingStartMonth = await getTrackingStartMonth(
    auth.session.supabase,
    auth.session.customerId,
  );

  const validated = validateLendingInput(input, { trackingStartMonth, today });
  if (!validated.ok) return { ok: false, error: validated.error };

  const { data: existing, error: fetchErr } = await auth.session.supabase
    .from("lendings")
    .select("id, status, settled_date")
    .eq("id", id)
    .eq("customer_id", auth.session.customerId)
    .is("deleted_at", null)
    .maybeSingle();

  if (fetchErr) return { ok: false, error: mapLendingDbError(fetchErr) };
  if (!existing) return { ok: false, error: CONFLICT_MESSAGE, conflict: true };

  if (
    existing.status === "settled" &&
    existing.settled_date &&
    validated.value.entry_date > String(existing.settled_date)
  ) {
    return {
      ok: false,
      error: `Entry date cannot be after settled date (${String(existing.settled_date)}). Reopen the item first.`,
    };
  }

  const { data, error } = await auth.session.supabase
    .from("lendings")
    .update(validated.value)
    .eq("id", id)
    .eq("customer_id", auth.session.customerId)
    .eq("updated_at", loadedUpdatedAt)
    .is("deleted_at", null)
    .select("id");

  if (error) return { ok: false, error: mapLendingDbError(error) };
  if (!data || data.length === 0) {
    return { ok: false, error: CONFLICT_MESSAGE, conflict: true };
  }

  refresh();
  return { ok: true };
}

export async function setLendingStatus(
  id: string,
  status: "open" | "settled",
): Promise<ActionResult<{ settledDate: string | null }>> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  if (!isUuid(id) || (status !== "open" && status !== "settled")) {
    return { ok: false, error: GENERIC_ERROR };
  }

  const { data: existing, error: fetchErr } = await auth.session.supabase
    .from("lendings")
    .select("id, entry_date, status")
    .eq("id", id)
    .eq("customer_id", auth.session.customerId)
    .is("deleted_at", null)
    .maybeSingle();

  if (fetchErr) return { ok: false, error: mapLendingDbError(fetchErr) };
  if (!existing) return { ok: false, error: CONFLICT_MESSAGE, conflict: true };

  const today = todayIST();
  if (status === "settled" && String(existing.entry_date) > today) {
    return {
      ok: false,
      error: `Cannot settle before the entry date (${String(existing.entry_date)}).`,
    };
  }

  const patch =
    status === "settled"
      ? {
          status: "settled" as const,
          settled_at: new Date().toISOString(),
          settled_date: today,
        }
      : {
          status: "open" as const,
          settled_at: null,
          settled_date: null,
        };

  const { data, error } = await auth.session.supabase
    .from("lendings")
    .update(patch)
    .eq("id", id)
    .eq("customer_id", auth.session.customerId)
    .is("deleted_at", null)
    .select("id");

  if (error) return { ok: false, error: mapLendingDbError(error) };
  if (!data || data.length === 0) {
    return { ok: false, error: CONFLICT_MESSAGE, conflict: true };
  }

  refresh();
  return { ok: true, settledDate: status === "settled" ? today : null };
}

export async function setLendingDeleted(
  id: string,
  deleted: boolean,
): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  if (!isUuid(id)) return { ok: false, error: GENERIC_ERROR };

  const patch = deleted
    ? { deleted_at: new Date().toISOString(), deleted_by: auth.session.user.id }
    : { deleted_at: null, deleted_by: null };

  let query = auth.session.supabase
    .from("lendings")
    .update(patch)
    .eq("id", id)
    .eq("customer_id", auth.session.customerId);
  query = deleted ? query.is("deleted_at", null) : query.not("deleted_at", "is", null);

  const { data, error } = await query.select("id");
  if (error) return { ok: false, error: mapLendingDbError(error) };
  if (!data || data.length === 0) {
    return {
      ok: false,
      error: deleted ? "This record is already deleted." : "This record is not deleted.",
      conflict: true,
    };
  }

  refresh();
  return { ok: true };
}
