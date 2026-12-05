import type { SupabaseClient } from "@supabase/supabase-js";
import { monthBounds } from "@/lib/dates";
import { ruleMonthKey } from "@/lib/recurring";
import { RECURRING_RULE_COLUMNS, type RecurringRuleRow } from "@/lib/types";

interface DbErrorLike {
  code?: string;
  message?: string;
}

/**
 * True when Supabase/Postgres indicates migration 00018 (recurring_rules, recurring columns,
 * or post_due_recurring_bills RPC) has not been applied yet. Keeps pre-00018 deploys working.
 */
export function isMissingRecurringSchemaError(error: DbErrorLike | null | undefined): boolean {
  if (!error) return false;
  if (
    error.code === "42P01" ||
    error.code === "42703" ||
    error.code === "42883" ||
    error.code === "PGRST202" ||
    error.code === "PGRST204" ||
    error.code === "PGRST205"
  ) {
    return true;
  }
  const msg = (error.message ?? "").toLowerCase();
  return (
    msg.includes("recurring_rules") ||
    msg.includes("post_due_recurring_bills") ||
    msg.includes("recurring_rule_id") ||
    msg.includes("does not exist")
  );
}

/**
 * Triggers lazy, idempotent server-side auto-posting of any due recurring bills for the
 * signed-in customer up to today (Asia/Kolkata). No-ops cleanly before migration 00018.
 */
export async function postDueRecurringBillsSafe(supabase: SupabaseClient): Promise<number> {
  const { data, error } = await supabase.rpc("post_due_recurring_bills");
  if (error) {
    if (!isMissingRecurringSchemaError(error)) {
      console.error("post_due_recurring_bills error", error.code ?? error.message);
    }
    return 0;
  }
  return typeof data === "number" ? data : 0;
}

/**
 * Loads non-deleted recurring rules for a customer plus posted recurring markers in `month`
 * (including soft-deleted posted occurrences so they are never subtracted twice or reposted).
 */
export async function loadMonthRecurringData(
  supabase: SupabaseClient,
  customerId: string,
  month: string,
): Promise<{
  supported: boolean;
  rules: RecurringRuleRow[];
  postedRuleMonthKeys: string[];
}> {
  const { start, end } = monthBounds(month);

  const [rulesRes, postedRes] = await Promise.all([
    supabase
      .from("recurring_rules")
      .select(RECURRING_RULE_COLUMNS)
      .eq("customer_id", customerId)
      .is("deleted_at", null)
      .order("day_of_month", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("transactions")
      .select("recurring_rule_id, recurring_due_date")
      .eq("customer_id", customerId)
      .not("recurring_rule_id", "is", null)
      .gte("recurring_due_date", start)
      .lt("recurring_due_date", end),
  ]);

  if (rulesRes.error || postedRes.error) {
    if (
      isMissingRecurringSchemaError(rulesRes.error) ||
      isMissingRecurringSchemaError(postedRes.error)
    ) {
      return { supported: false, rules: [], postedRuleMonthKeys: [] };
    }
    console.error(
      "loadMonthRecurringData error",
      rulesRes.error?.code ?? null,
      postedRes.error?.code ?? null,
    );
    return { supported: true, rules: [], postedRuleMonthKeys: [] };
  }

  const keys = new Set<string>();
  for (const row of postedRes.data ?? []) {
    const rId = row.recurring_rule_id as string | null;
    const due = row.recurring_due_date as string | null;
    if (rId && due) {
      keys.add(ruleMonthKey(rId, due.slice(0, 7)));
    }
  }

  return {
    supported: true,
    rules: (rulesRes.data ?? []) as RecurringRuleRow[],
    postedRuleMonthKeys: Array.from(keys),
  };
}

/**
 * Loads `recurring_rule_id` and `recurring_due_date` metadata for a list of transaction IDs
 * without touching `TRANSACTION_COLUMNS` (keeping all queries safe before 00018 runs).
 */
export async function loadRecurringLinksForTxIds(
  supabase: SupabaseClient,
  customerId: string,
  txIds: readonly string[],
): Promise<Map<string, { recurring_rule_id: string; recurring_due_date: string }>> {
  const map = new Map<string, { recurring_rule_id: string; recurring_due_date: string }>();
  if (txIds.length === 0) return map;

  const { data, error } = await supabase
    .from("transactions")
    .select("id, recurring_rule_id, recurring_due_date")
    .eq("customer_id", customerId)
    .in("id", [...txIds])
    .not("recurring_rule_id", "is", null);

  if (error) {
    if (!isMissingRecurringSchemaError(error)) {
      console.error("loadRecurringLinksForTxIds error", error.code ?? error.message);
    }
    return map;
  }

  for (const row of data ?? []) {
    const id = row.id as string | null;
    const recurring_rule_id = row.recurring_rule_id as string | null;
    const recurring_due_date = row.recurring_due_date as string | null;
    if (id && recurring_rule_id && recurring_due_date) {
      map.set(id, { recurring_rule_id, recurring_due_date });
    }
  }

  return map;
}
