import { isCalculatedCategory, pickerOptions } from "@/lib/categories";
import { currentMonthIST, shiftMonth } from "@/lib/dates";
import { getCategoryAndDescendantIds } from "@/lib/ledger";
import { parseRupees } from "@/lib/money";
import type {
  CategoryRow,
  GoalRow,
  GoalType,
  MonthCategorySpendRow,
} from "@/lib/types";
import { isUuid, type Validated } from "@/lib/validation";

export type GoalAlertStatus = "ok" | "warning" | "breach";

export interface BucketGoalOverview {
  currentGoal: GoalRow | null;
  nextMonthGoal: GoalRow | null;
  nextMonth: string;
  willStopNextMonth: boolean;
}

export interface GoalProgressItem {
  goal_id: string;
  category_id: string;
  category_name: string;
  category_path: string;
  effective_from_month: string;
  goal_type: GoalType;
  limit_paise: number;
  spent_paise: number;
  emergency_spend_paise: number;
  remaining_paise: number;
  over_by_paise: number;
  shortfall_paise: number;
  percent_used: number;
  bar_percent: number;
  month_closed: boolean;
  status: GoalAlertStatus;
}

/**
 * True for `limit_paise = 0` tombstone rows that terminate an older carry-forward goal
 * from `goal.month` onwards without rewriting prior months.
 */
export function isGoalTombstone(goal: Pick<GoalRow, "limit_paise">): boolean {
  return Number(goal.limit_paise) <= 0;
}

/**
 * Removes `limit_paise = 0` tombstone rows so they never appear in UI lists,
 * alerts, auditor views, or the JSON data export.
 */
export function filterVisibleGoals<T extends Pick<GoalRow, "limit_paise">>(goals: T[]): T[] {
  return goals.filter((g) => !isGoalTombstone(g));
}

/** Returns next month (YYYY-MM) in Asia/Kolkata time — the earliest editable goal month. */
export function nextGoalMonthIST(now: Date = new Date()): string {
  return shiftMonth(currentMonthIST(now), 1);
}

/** Validates user input when creating or updating a next-month goal. */
export function validateGoalInput(input: {
  category_id: unknown;
  amount: unknown;
  goal_type: unknown;
}): Validated<{ category_id: string; limit_paise: number; goal_type: GoalType }> {
  if (!isUuid(input?.category_id)) {
    return { ok: false, error: "Choose a valid bucket." };
  }

  const amountText = typeof input?.amount === "string" ? input.amount : String(input?.amount ?? "");
  const parsed = parseRupees(amountText);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }

  if (input?.goal_type !== "limit" && input?.goal_type !== "target") {
    return { ok: false, error: "Goal type must be either 'limit' or 'target'." };
  }

  return {
    ok: true,
    value: {
      category_id: input.category_id,
      limit_paise: parsed.paise,
      goal_type: input.goal_type,
    },
  };
}

/**
 * Resolves the effective active goal for one bucket in a given month (YYYY-MM).
 * Returns null if no goal applies or if the latest effective row is a tombstone (limit_paise <= 0).
 */
export function resolveEffectiveGoalForCategory(
  goals: GoalRow[],
  categoryId: string,
  month: string,
): GoalRow | null {
  const candidates = goals
    .filter((g) => g.deleted_at === null && g.category_id === categoryId && g.month <= month)
    .sort((a, b) => {
      if (a.month !== b.month) return b.month.localeCompare(a.month);
      return (b.updated_at ?? "").localeCompare(a.updated_at ?? "");
    });

  const latest = candidates[0];
  if (!latest || isGoalTombstone(latest)) {
    return null;
  }

  return {
    ...latest,
    limit_paise: Number(latest.limit_paise),
  };
}

/**
 * Resolves effective goals for all active, goal-eligible (non-calculated) buckets in a month.
 * Tombstone rows and soft-deleted rows are excluded.
 */
export function resolveEffectiveGoalsForMonth(
  goals: GoalRow[],
  categories: CategoryRow[],
  month: string,
): Map<string, GoalRow> {
  const out = new Map<string, GoalRow>();
  for (const cat of categories) {
    if (cat.deleted_at !== null || isCalculatedCategory(cat)) continue;
    const effective = resolveEffectiveGoalForCategory(goals, cat.id, month);
    if (effective) {
      out.set(cat.id, effective);
    }
  }
  return out;
}

/** Summarises current-month and next-month goal state for a bucket in the CategoryTree UI. */
export function getBucketGoalOverview(
  goals: GoalRow[],
  categoryId: string,
  currentMonth: string = currentMonthIST(),
): BucketGoalOverview {
  const nextMonth = shiftMonth(currentMonth, 1);
  const currentGoal = resolveEffectiveGoalForCategory(goals, categoryId, currentMonth);
  const nextMonthGoal = resolveEffectiveGoalForCategory(goals, categoryId, nextMonth);

  return {
    currentGoal,
    nextMonthGoal,
    nextMonth,
    willStopNextMonth: currentGoal !== null && nextMonthGoal === null,
  };
}

/**
 * Computes monthly progress and alert states for all buckets with an active goal in `month`.
 * Regular spending (`from_emergency = false`) is rolled up across sub-buckets; emergency-fund
 * spending (`from_emergency = true`) is excluded from goal evaluation and surfaced as a separate count.
 */
export function computeMonthGoalsProgress(params: {
  goals: GoalRow[];
  categories: CategoryRow[];
  spendRows: MonthCategorySpendRow[];
  month: string;
  currentMonth?: string;
}): GoalProgressItem[] {
  const currentMonth = params.currentMonth ?? currentMonthIST();
  const monthClosed = params.month < currentMonth;
  const byId = new Map(params.categories.map((c) => [c.id, c]));

  const regularByCat = new Map<string, number>();
  const emergencyByCat = new Map<string, number>();
  for (const row of params.spendRows) {
    regularByCat.set(
      row.category_id,
      (regularByCat.get(row.category_id) ?? 0) + Number(row.regular_spend_paise ?? 0),
    );
    emergencyByCat.set(
      row.category_id,
      (emergencyByCat.get(row.category_id) ?? 0) + Number(row.emergency_spend_paise ?? 0),
    );
  }

  const effectiveByCat = resolveEffectiveGoalsForMonth(
    params.goals,
    params.categories,
    params.month,
  );
  if (effectiveByCat.size === 0) return [];

  const orderedOptions = pickerOptions(params.categories);
  const items: GoalProgressItem[] = [];

  for (const opt of orderedOptions) {
    const goal = effectiveByCat.get(opt.id);
    if (!goal || isGoalTombstone(goal)) continue;

    const cat = byId.get(opt.id);
    if (!cat) continue;

    const descendantIds = getCategoryAndDescendantIds(opt.id, params.categories);
    let spentPaise = 0;
    let emergencySpendPaise = 0;
    for (const id of descendantIds) {
      spentPaise += regularByCat.get(id) ?? 0;
      emergencySpendPaise += emergencyByCat.get(id) ?? 0;
    }

    const limitPaise = Number(goal.limit_paise);
    const overByPaise = Math.max(0, spentPaise - limitPaise);
    const shortfallPaise = Math.max(0, limitPaise - spentPaise);
    const remainingPaise = limitPaise - spentPaise;

    let status: GoalAlertStatus = "ok";
    if (goal.goal_type === "limit") {
      if (spentPaise > limitPaise) {
        status = "breach";
      } else if (BigInt(spentPaise) * BigInt(100) >= BigInt(limitPaise) * BigInt(80)) {
        status = "warning";
      }
    } else if (monthClosed && spentPaise < limitPaise) {
      status = "breach";
    }

    const percentUsed = limitPaise > 0 ? Math.round((spentPaise * 100) / limitPaise) : 0;
    const barPercent = Math.min(100, Math.max(0, percentUsed));

    items.push({
      goal_id: goal.id,
      category_id: opt.id,
      category_name: cat.name,
      category_path: opt.label,
      effective_from_month: goal.month,
      goal_type: goal.goal_type,
      limit_paise: limitPaise,
      spent_paise: spentPaise,
      emergency_spend_paise: emergencySpendPaise,
      remaining_paise: remainingPaise,
      over_by_paise: overByPaise,
      shortfall_paise: shortfallPaise,
      percent_used: percentUsed,
      bar_percent: barPercent,
      month_closed: monthClosed,
      status,
    });
  }

  return items;
}
