import { describe, expect, it } from "vitest";
import {
  computeMonthGoalsProgress,
  filterVisibleGoals,
  getBucketGoalOverview,
  isGoalTombstone,
  nextGoalMonthIST,
  resolveEffectiveGoalForCategory,
  resolveEffectiveGoalsForMonth,
  validateGoalInput,
} from "@/lib/goals";
import type { CategoryRow, GoalRow, MonthCategorySpendRow } from "@/lib/types";

// Pure-function structural test inputs (not real customer ledger data).
const CUST_ID = "11111111-1111-4111-8111-111111111111";
const CAT_EXPENSES = "22222222-2222-4222-8222-222222222222";
const CAT_FOOD = "33333333-3333-4333-8333-333333333333";
const CAT_SWIGGY = "44444444-4444-4444-8444-444444444444";
const CAT_OLD_CAFE = "55555555-5555-4555-8555-555555555555";
const CAT_INVEST = "66666666-6666-4666-8666-666666666666";
const CAT_SAVINGS = "77777777-7777-4777-8777-777777777777";
const CAT_EMERGENCY = "88888888-8888-4888-8888-888888888888";

const categories: CategoryRow[] = [
  { id: CAT_EMERGENCY, customer_id: CUST_ID, parent_id: null, name: "Emergency Fund", kind: "emergency_fund", sort_order: 1, deleted_at: null },
  { id: CAT_SAVINGS, customer_id: CUST_ID, parent_id: null, name: "Savings", kind: "savings", sort_order: 2, deleted_at: null },
  { id: CAT_EXPENSES, customer_id: CUST_ID, parent_id: null, name: "Expenses", kind: "expenses", sort_order: 3, deleted_at: null },
  { id: CAT_FOOD, customer_id: CUST_ID, parent_id: CAT_EXPENSES, name: "Food", kind: "expenses", sort_order: 1, deleted_at: null },
  { id: CAT_SWIGGY, customer_id: CUST_ID, parent_id: CAT_FOOD, name: "Swiggy", kind: "expenses", sort_order: 1, deleted_at: null },
  { id: CAT_OLD_CAFE, customer_id: CUST_ID, parent_id: CAT_FOOD, name: "Old Cafe", kind: "expenses", sort_order: 2, deleted_at: "2026-11-15T00:00:00Z" },
  { id: CAT_INVEST, customer_id: CUST_ID, parent_id: null, name: "Investments", kind: "investments", sort_order: 4, deleted_at: null },
];

const makeGoal = (
  id: string,
  category_id: string,
  month: string,
  limit_paise: number,
  goal_type: GoalRow["goal_type"] = "limit",
  deleted_at: string | null = null,
): GoalRow => ({
  id,
  customer_id: CUST_ID,
  category_id,
  month,
  limit_paise,
  goal_type,
  created_at: "2026-11-01T00:00:00Z",
  created_by: CUST_ID,
  updated_at: "2026-11-01T00:00:00Z",
  deleted_at,
  deleted_by: null,
});

describe("tombstone handling (limit_paise = 0)", () => {
  it("identifies limit_paise = 0 as tombstone and excludes it from filterVisibleGoals", () => {
    const activeGoal = makeGoal("g1", CAT_SWIGGY, "2026-12", 200000);
    const tombstone = makeGoal("g2", CAT_SWIGGY, "2027-02", 0);

    expect(isGoalTombstone(activeGoal)).toBe(false);
    expect(isGoalTombstone(tombstone)).toBe(true);

    const visible = filterVisibleGoals([activeGoal, tombstone]);
    expect(visible).toEqual([activeGoal]);
    expect(visible.some((g) => g.limit_paise === 0)).toBe(false);
  });

  it("stops carry-forward from tombstone month onwards without altering prior months", () => {
    const goals: GoalRow[] = [
      makeGoal("g1", CAT_SWIGGY, "2026-12", 200000, "limit"),
      makeGoal("g2", CAT_SWIGGY, "2027-02", 0, "limit"), // stops from 2027-02
    ];

    expect(resolveEffectiveGoalForCategory(goals, CAT_SWIGGY, "2026-11")).toBeNull();
    expect(resolveEffectiveGoalForCategory(goals, CAT_SWIGGY, "2026-12")?.limit_paise).toBe(200000);
    expect(resolveEffectiveGoalForCategory(goals, CAT_SWIGGY, "2027-01")?.limit_paise).toBe(200000);
    // Tombstone suppresses the goal from 2027-02 onwards and never exposes a ₹0 goal
    expect(resolveEffectiveGoalForCategory(goals, CAT_SWIGGY, "2027-02")).toBeNull();
    expect(resolveEffectiveGoalForCategory(goals, CAT_SWIGGY, "2027-03")).toBeNull();
  });

  it("never exposes a tombstone in CategoryTree overview or dashboard progress", () => {
    const goals: GoalRow[] = [
      makeGoal("g1", CAT_SWIGGY, "2026-12", 200000, "limit"),
      makeGoal("g2", CAT_SWIGGY, "2027-01", 0, "limit"),
    ];

    const overviewInDec = getBucketGoalOverview(goals, CAT_SWIGGY, "2026-12");
    expect(overviewInDec.currentGoal?.limit_paise).toBe(200000);
    expect(overviewInDec.nextMonth).toBe("2027-01");
    expect(overviewInDec.nextMonthGoal).toBeNull();
    expect(overviewInDec.willStopNextMonth).toBe(true);

    const progressInJan = computeMonthGoalsProgress({
      goals,
      categories,
      spendRows: [{ category_id: CAT_SWIGGY, regular_spend_paise: 50000, emergency_spend_paise: 0 }],
      month: "2027-01",
      currentMonth: "2027-01",
    });
    expect(progressInJan).toEqual([]);
  });
});

describe("next-month carry-forward & history preservation", () => {
  it("carries forward latest goal without rewriting past months", () => {
    const goals: GoalRow[] = [
      makeGoal("g1", CAT_FOOD, "2026-12", 500000, "limit"),
      makeGoal("g2", CAT_FOOD, "2027-02", 650000, "limit"),
    ];

    expect(resolveEffectiveGoalForCategory(goals, CAT_FOOD, "2026-11")).toBeNull();
    expect(resolveEffectiveGoalForCategory(goals, CAT_FOOD, "2026-12")?.limit_paise).toBe(500000);
    expect(resolveEffectiveGoalForCategory(goals, CAT_FOOD, "2027-01")?.limit_paise).toBe(500000);
    expect(resolveEffectiveGoalForCategory(goals, CAT_FOOD, "2027-02")?.limit_paise).toBe(650000);
    expect(resolveEffectiveGoalForCategory(goals, CAT_FOOD, "2027-05")?.limit_paise).toBe(650000);
  });

  it("ignores soft-deleted goal rows and calculated buckets", () => {
    const goals: GoalRow[] = [
      makeGoal("g1", CAT_SWIGGY, "2026-12", 200000, "limit", "2026-11-20T00:00:00Z"),
      makeGoal("g2", CAT_SAVINGS, "2026-12", 100000, "target"),
      makeGoal("g3", CAT_EMERGENCY, "2026-12", 50000, "target"),
    ];

    const resolved = resolveEffectiveGoalsForMonth(goals, categories, "2026-12");
    expect(resolved.size).toBe(0);
  });

  it("computes nextGoalMonthIST in Asia/Kolkata timezone across UTC midnight", () => {
    // 2026-11-30T19:00:00Z is 2026-12-01T00:30:00+05:30 (already December in IST)
    const dt = new Date("2026-11-30T19:00:00.000Z");
    expect(nextGoalMonthIST(dt)).toBe("2027-01");
  });
});

describe("computeMonthGoalsProgress & edge cases", () => {
  it("rolls up spending from child, grandchild, and archived child sub-buckets", () => {
    const goals: GoalRow[] = [makeGoal("g1", CAT_EXPENSES, "2026-12", 1000000, "limit")];
    const spendRows: MonthCategorySpendRow[] = [
      { category_id: CAT_EXPENSES, regular_spend_paise: 100000, emergency_spend_paise: 0 },
      { category_id: CAT_FOOD, regular_spend_paise: 250000, emergency_spend_paise: 0 },
      { category_id: CAT_SWIGGY, regular_spend_paise: 300000, emergency_spend_paise: 0 },
      { category_id: CAT_OLD_CAFE, regular_spend_paise: 150000, emergency_spend_paise: 0 }, // archived child
    ];

    const items = computeMonthGoalsProgress({
      goals,
      categories,
      spendRows,
      month: "2026-12",
      currentMonth: "2026-12",
    });

    expect(items).toHaveLength(1);
    expect(items[0].spent_paise).toBe(800000); // ₹8,000 of ₹10,000 = 80%
    expect(items[0].percent_used).toBe(80);
    expect(items[0].status).toBe("warning");
  });

  it("evaluates limit status: <80% ok, 80..100% warning, >100% breach", () => {
    const goals: GoalRow[] = [makeGoal("g1", CAT_SWIGGY, "2026-12", 200000, "limit")];

    const ok = computeMonthGoalsProgress({
      goals,
      categories,
      spendRows: [{ category_id: CAT_SWIGGY, regular_spend_paise: 159900, emergency_spend_paise: 0 }],
      month: "2026-12",
      currentMonth: "2026-12",
    });
    expect(ok[0].status).toBe("ok");

    const warn = computeMonthGoalsProgress({
      goals,
      categories,
      spendRows: [{ category_id: CAT_SWIGGY, regular_spend_paise: 160000, emergency_spend_paise: 0 }],
      month: "2026-12",
      currentMonth: "2026-12",
    });
    expect(warn[0].status).toBe("warning");

    const exact = computeMonthGoalsProgress({
      goals,
      categories,
      spendRows: [{ category_id: CAT_SWIGGY, regular_spend_paise: 200000, emergency_spend_paise: 0 }],
      month: "2026-12",
      currentMonth: "2026-12",
    });
    expect(exact[0].status).toBe("warning");
    expect(exact[0].over_by_paise).toBe(0);

    const breach = computeMonthGoalsProgress({
      goals,
      categories,
      spendRows: [{ category_id: CAT_SWIGGY, regular_spend_paise: 210000, emergency_spend_paise: 0 }],
      month: "2026-12",
      currentMonth: "2026-12",
    });
    expect(breach[0].status).toBe("breach");
    expect(breach[0].over_by_paise).toBe(10000);
  });

  it("evaluates target status: open month never breaches early; closed month below target breaches", () => {
    const goals: GoalRow[] = [makeGoal("g1", CAT_INVEST, "2026-12", 500000, "target")];
    const partialSpend: MonthCategorySpendRow[] = [
      { category_id: CAT_INVEST, regular_spend_paise: 300000, emergency_spend_paise: 0 },
    ];

    const openMonth = computeMonthGoalsProgress({
      goals,
      categories,
      spendRows: partialSpend,
      month: "2026-12",
      currentMonth: "2026-12",
    });
    expect(openMonth[0].month_closed).toBe(false);
    expect(openMonth[0].status).toBe("ok");
    expect(openMonth[0].shortfall_paise).toBe(200000);

    const closedBelow = computeMonthGoalsProgress({
      goals,
      categories,
      spendRows: partialSpend,
      month: "2026-12",
      currentMonth: "2027-01",
    });
    expect(closedBelow[0].month_closed).toBe(true);
    expect(closedBelow[0].status).toBe("breach");
    expect(closedBelow[0].shortfall_paise).toBe(200000);

    const closedMet = computeMonthGoalsProgress({
      goals,
      categories,
      spendRows: [{ category_id: CAT_INVEST, regular_spend_paise: 500000, emergency_spend_paise: 0 }],
      month: "2026-12",
      currentMonth: "2027-01",
    });
    expect(closedMet[0].status).toBe("ok");
    expect(closedMet[0].shortfall_paise).toBe(0);
  });

  it("excludes emergency-fund spending from bucket goal progress and surfaces footnote total", () => {
    const goals: GoalRow[] = [makeGoal("g1", CAT_FOOD, "2026-12", 200000, "limit")];
    const spendRows: MonthCategorySpendRow[] = [
      { category_id: CAT_FOOD, regular_spend_paise: 120000, emergency_spend_paise: 50000 },
      { category_id: CAT_SWIGGY, regular_spend_paise: 30000, emergency_spend_paise: 100000 },
    ];

    const items = computeMonthGoalsProgress({
      goals,
      categories,
      spendRows,
      month: "2026-12",
      currentMonth: "2026-12",
    });

    // Regular total is ₹1,500 (75% of ₹2,000 -> ok), even though total with emergency is ₹3,000!
    expect(items[0].spent_paise).toBe(150000);
    expect(items[0].emergency_spend_paise).toBe(150000);
    expect(items[0].status).toBe("ok");
  });

  it("handles zero-spend months cleanly", () => {
    const goals: GoalRow[] = [makeGoal("g1", CAT_SWIGGY, "2026-12", 200000, "limit")];
    const items = computeMonthGoalsProgress({
      goals,
      categories,
      spendRows: [],
      month: "2026-12",
      currentMonth: "2026-12",
    });

    expect(items).toHaveLength(1);
    expect(items[0].spent_paise).toBe(0);
    expect(items[0].percent_used).toBe(0);
    expect(items[0].status).toBe("ok");
  });
});

describe("validateGoalInput", () => {
  it("accepts valid inputs and rejects zero, negative, or non-UUID inputs", () => {
    const ok = validateGoalInput({
      category_id: CAT_SWIGGY,
      amount: "2,500.50",
      goal_type: "limit",
    });
    expect(ok).toEqual({
      ok: true,
      value: { category_id: CAT_SWIGGY, limit_paise: 250050, goal_type: "limit" },
    });

    expect(validateGoalInput({ category_id: CAT_SWIGGY, amount: "0", goal_type: "limit" }).ok).toBe(false);
    expect(validateGoalInput({ category_id: CAT_SWIGGY, amount: "-100", goal_type: "limit" }).ok).toBe(false);
    expect(validateGoalInput({ category_id: "not-a-uuid", amount: "1000", goal_type: "limit" }).ok).toBe(false);
    expect(validateGoalInput({ category_id: CAT_SWIGGY, amount: "1000", goal_type: "max" }).ok).toBe(false);
  });
});
