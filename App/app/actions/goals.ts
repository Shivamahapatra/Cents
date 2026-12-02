"use server";

import { revalidatePath } from "next/cache";
import { DEMO_RESTRICTED_ERROR } from "@/lib/demo";
import {
  GENERIC_ERROR,
  SIGNED_OUT,
  getSession,
  requireCustomer,
  type ActionResult,
} from "@/lib/session";
import { isCalculatedCategory } from "@/lib/categories";
import { currentMonthIST, shiftMonth } from "@/lib/dates";
import {
  filterVisibleGoals,
  nextGoalMonthIST,
  resolveEffectiveGoalForCategory,
  validateGoalInput,
} from "@/lib/goals";
import {
  CATEGORY_COLUMNS,
  GOAL_COLUMNS,
  type CategoryRow,
  type GoalRow,
  type GoalType,
} from "@/lib/types";
import { isUuid } from "@/lib/validation";

function refresh() {
  revalidatePath("/", "layout");
}

function dbMessage(error: { code?: string; message?: string; details?: string }): string {
  console.error("db error (goals)", error.code, error.message);
  const text = `${error.message ?? ""} ${error.details ?? ""}`;
  if (text.includes("Savings and Emergency Fund are calculated")) {
    return "Savings and Emergency Fund are calculated for you, not logged. Choose a spending or investment bucket.";
  }
  if (text.includes("Past and current month goals are locked") || text.includes("Goals apply from next month onwards")) {
    return "Goals apply from next month onwards. Past and current months cannot be changed.";
  }
  if (error.code === "23505") {
    return "A goal for next month already exists on this bucket. Reload and try again.";
  }
  if (error.code === "42501") return "You do not have permission to do that.";
  return GENERIC_ERROR;
}

/**
 * Sets or updates a bucket's monthly goal effective from next month onwards (Asia/Kolkata).
 * Past and current months are never altered. Customer only.
 */
export async function setNextMonthGoal(input: {
  category_id: string;
  amount: string;
  goal_type: GoalType;
}): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  if (auth.session.isDemo) return { ok: false, error: DEMO_RESTRICTED_ERROR };

  const valid = validateGoalInput(input);
  if (!valid.ok) return { ok: false, error: valid.error };

  const { supabase, user, customerId } = auth.session;
  const { data: catData } = await supabase
    .from("categories")
    .select(CATEGORY_COLUMNS)
    .eq("id", valid.value.category_id)
    .eq("customer_id", customerId)
    .is("deleted_at", null)
    .maybeSingle();

  const cat = catData as CategoryRow | null;
  if (!cat) {
    return { ok: false, error: "That bucket could not be found." };
  }
  if (isCalculatedCategory(cat)) {
    return {
      ok: false,
      error: "Savings and Emergency Fund are calculated for you, not logged. Choose a spending or investment bucket.",
    };
  }

  const nextMonth = nextGoalMonthIST();
  const { data: existing } = await supabase
    .from("goals")
    .select("id")
    .eq("customer_id", customerId)
    .eq("category_id", valid.value.category_id)
    .eq("month", nextMonth)
    .is("deleted_at", null)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("goals")
      .update({
        limit_paise: valid.value.limit_paise,
        goal_type: valid.value.goal_type,
      })
      .eq("id", existing.id)
      .eq("customer_id", customerId)
      .is("deleted_at", null);
    if (error) return { ok: false, error: dbMessage(error) };
  } else {
    const { error } = await supabase
      .from("goals")
      .insert({
        customer_id: customerId,
        category_id: valid.value.category_id,
        month: nextMonth,
        limit_paise: valid.value.limit_paise,
        goal_type: valid.value.goal_type,
        created_by: user.id,
      });
    if (error) return { ok: false, error: dbMessage(error) };
  }

  refresh();
  return { ok: true };
}

/**
 * Clears a bucket's goal starting next month without altering past or current months.
 * If an active goal from this month or earlier carries forward, writes a `limit_paise = 0`
 * tombstone at next month to stop carry-forward; otherwise soft-deletes the next-month row.
 */
export async function clearNextMonthGoal(categoryId: string): Promise<ActionResult> {
  const auth = await requireCustomer();
  if ("fail" in auth) return auth.fail;
  if (auth.session.isDemo) return { ok: false, error: DEMO_RESTRICTED_ERROR };
  if (!isUuid(categoryId)) return { ok: false, error: "Choose a valid bucket." };

  const { supabase, user, customerId } = auth.session;
  const currentMonth = currentMonthIST();
  const nextMonth = shiftMonth(currentMonth, 1);

  const { data, error: fetchErr } = await supabase
    .from("goals")
    .select(GOAL_COLUMNS)
    .eq("customer_id", customerId)
    .eq("category_id", categoryId)
    .is("deleted_at", null);

  if (fetchErr) return { ok: false, error: dbMessage(fetchErr) };

  const rows = (data ?? []) as GoalRow[];
  const currentEffective = resolveEffectiveGoalForCategory(rows, categoryId, currentMonth);
  const nextRow = rows.find((g) => g.month === nextMonth);

  if (currentEffective !== null) {
    // Preserve history <= currentMonth by placing a 0-paise tombstone at nextMonth
    if (nextRow) {
      if (Number(nextRow.limit_paise) !== 0) {
        const { error } = await supabase
          .from("goals")
          .update({ limit_paise: 0 })
          .eq("id", nextRow.id)
          .eq("customer_id", customerId)
          .is("deleted_at", null);
        if (error) return { ok: false, error: dbMessage(error) };
      }
    } else {
      const { error } = await supabase
        .from("goals")
        .insert({
          customer_id: customerId,
          category_id: categoryId,
          month: nextMonth,
          limit_paise: 0,
          goal_type: currentEffective.goal_type,
          created_by: user.id,
        });
      if (error) return { ok: false, error: dbMessage(error) };
    }
  } else if (nextRow) {
    // Only scheduled for nextMonth with no prior carry-forward: soft-delete cleanly
    const { error } = await supabase
      .from("goals")
      .update({ deleted_at: new Date().toISOString(), deleted_by: user.id })
      .eq("id", nextRow.id)
      .eq("customer_id", customerId)
      .is("deleted_at", null);
    if (error) return { ok: false, error: dbMessage(error) };
  }

  refresh();
  return { ok: true };
}

/** Returns visible (non-tombstone, non-deleted) goals for customer or shared auditor inspection. */
export async function getGoals(
  targetCustomerId?: string,
): Promise<ActionResult<{ goals: GoalRow[] }>> {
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
    .from("goals")
    .select(GOAL_COLUMNS)
    .eq("customer_id", customerId)
    .is("deleted_at", null)
    .order("month", { ascending: false });

  if (error) return { ok: false, error: dbMessage(error) };

  const visible = filterVisibleGoals((data ?? []) as GoalRow[]);
  return { ok: true, goals: visible };
}
