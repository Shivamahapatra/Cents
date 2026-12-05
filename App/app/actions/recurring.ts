"use server";

import { revalidatePath } from "next/cache";
import { isCalculatedCategory } from "@/lib/categories";
import { todayIST } from "@/lib/dates";
import {
  validateRecurringRuleInput,
  type RecurringRuleInput,
} from "@/lib/recurring";
import {
  isMissingRecurringSchemaError,
  postDueRecurringBillsSafe,
} from "@/lib/recurringServer";
import { GENERIC_ERROR, requireCustomer, type ActionResult } from "@/lib/session";
import { isUuid } from "@/lib/validation";

const CONFLICT_MESSAGE =
  "This recurring rule was changed or deleted. Reload the page before saving.";
const SCHEMA_PENDING_ERROR =
  "Recurring bills are not enabled in the database yet (run migration 00018 first).";

function refresh() {
  revalidatePath("/", "layout");
}

async function isEligibleExpenseCategory(
  supabase: Extract<Awaited<ReturnType<typeof requireCustomer>>, { session: unknown }>["session"]["supabase"],
  categoryId: string,
  customerId: string,
): Promise<boolean> {
  const { data } = await supabase
    .from("categories")
    .select("id, kind, deleted_at")
    .eq("id", categoryId)
    .eq("customer_id", customerId)
    .maybeSingle();
  if (!data || data.deleted_at !== null) return false;
  return !isCalculatedCategory({ kind: data.kind });
}

function mapRecurringDbError(error: { code?: string; message?: string; details?: string }): string {
  if (isMissingRecurringSchemaError(error)) {
    return SCHEMA_PENDING_ERROR;
  }
  console.error("recurring db error", error.code, error.message);
  const text = `${error.message ?? ""} ${error.details ?? ""}`;
  if (text.includes("Savings and Emergency Fund")) {
    return "Savings and Emergency Fund are calculated automatically. Choose a spending sub-bucket.";
  }
  if (text.includes("archived or does not exist")) {
    return "That sub-bucket is archived or does not exist. Choose another.";
  }
  if (error.code === "42501") {
    return "You do not have permission to do that.";
  }
  return GENERIC_ERROR;
}

export async function createRecurringRule(
  input: RecurringRuleInput,
): Promise<ActionResult<{ id: string }>> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;

  const today = todayIST();
  const validated = validateRecurringRuleInput(input, {
    today,
    requireStartOnOrAfterToday: true,
  });
  if (!validated.ok) return { ok: false, error: validated.error };

  const eligible = await isEligibleExpenseCategory(
    auth.session.supabase,
    validated.value.category_id,
    auth.session.customerId,
  );
  if (!eligible) {
    return {
      ok: false,
      error: "Choose an active spending sub-bucket (not Savings, Emergency Fund, or archived).",
    };
  }

  const { data, error } = await auth.session.supabase
    .from("recurring_rules")
    .insert({
      ...validated.value,
      customer_id: auth.session.customerId,
      created_by: auth.session.user.id,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, error: error ? mapRecurringDbError(error) : GENERIC_ERROR };
  }

  if (validated.value.is_active) {
    await postDueRecurringBillsSafe(auth.session.supabase);
  }

  refresh();
  return { ok: true, id: data.id as string };
}

export async function updateRecurringRule(
  id: string,
  loadedUpdatedAt: string,
  input: RecurringRuleInput,
): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  if (!isUuid(id) || typeof loadedUpdatedAt !== "string") {
    return { ok: false, error: GENERIC_ERROR };
  }

  const { data: existing, error: fetchErr } = await auth.session.supabase
    .from("recurring_rules")
    .select("id, category_id, start_date")
    .eq("id", id)
    .eq("customer_id", auth.session.customerId)
    .is("deleted_at", null)
    .maybeSingle();

  if (fetchErr) {
    return { ok: false, error: mapRecurringDbError(fetchErr) };
  }
  if (!existing) {
    return { ok: false, error: CONFLICT_MESSAGE, conflict: true };
  }

  const today = todayIST();
  const existingStart = String(existing.start_date);
  const minStartDate = existingStart < today ? existingStart : today;

  const validated = validateRecurringRuleInput(input, {
    today,
    minStartDate,
  });
  if (!validated.ok) return { ok: false, error: validated.error };

  if (existing.category_id !== validated.value.category_id) {
    const eligible = await isEligibleExpenseCategory(
      auth.session.supabase,
      validated.value.category_id,
      auth.session.customerId,
    );
    if (!eligible) {
      return {
        ok: false,
        error: "Choose an active spending sub-bucket (not Savings, Emergency Fund, or archived).",
      };
    }
  }

  const { data, error } = await auth.session.supabase
    .from("recurring_rules")
    .update(validated.value)
    .eq("id", id)
    .eq("customer_id", auth.session.customerId)
    .eq("updated_at", loadedUpdatedAt)
    .is("deleted_at", null)
    .select("id");

  if (error) return { ok: false, error: mapRecurringDbError(error) };
  if (!data || data.length === 0) {
    return { ok: false, error: CONFLICT_MESSAGE, conflict: true };
  }

  if (validated.value.is_active) {
    await postDueRecurringBillsSafe(auth.session.supabase);
  }

  refresh();
  return { ok: true };
}

export async function toggleRecurringRuleActive(
  id: string,
  isActive: boolean,
): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  if (!isUuid(id)) return { ok: false, error: GENERIC_ERROR };

  const { data, error } = await auth.session.supabase
    .from("recurring_rules")
    .update({ is_active: Boolean(isActive) })
    .eq("id", id)
    .eq("customer_id", auth.session.customerId)
    .is("deleted_at", null)
    .select("id");

  if (error) return { ok: false, error: mapRecurringDbError(error) };
  if (!data || data.length === 0) {
    return { ok: false, error: CONFLICT_MESSAGE, conflict: true };
  }

  if (isActive) {
    await postDueRecurringBillsSafe(auth.session.supabase);
  }

  refresh();
  return { ok: true };
}

export async function deleteRecurringRule(id: string): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  if (!isUuid(id)) return { ok: false, error: GENERIC_ERROR };

  const { data, error } = await auth.session.supabase
    .from("recurring_rules")
    .update({
      is_active: false,
      deleted_at: new Date().toISOString(),
      deleted_by: auth.session.user.id,
    })
    .eq("id", id)
    .eq("customer_id", auth.session.customerId)
    .is("deleted_at", null)
    .select("id");

  if (error) return { ok: false, error: mapRecurringDbError(error) };
  if (!data || data.length === 0) {
    return { ok: false, error: "This recurring rule is already deleted." };
  }

  refresh();
  return { ok: true };
}
