import { describe, expect, it } from "vitest";
import { computeSafeToSpendPerDay } from "./balance";
import {
  clampedDueDateForMonth,
  computeCatchUpDueDates,
  computeMonthRecurringSummary,
  getNextDueDate,
  ruleMonthKey,
  simulateCatchUpPost,
  validateRecurringRuleInput,
  type PostedRecurringOccurrence,
} from "./recurring";
import type { RecurringRuleRow } from "./types";

const CAT_RENT = "11111111-1111-1111-1111-111111111111";
const CAT_SUBS = "22222222-2222-2222-2222-222222222222";
const CUST_ID = "33333333-3333-3333-3333-333333333333";

function makeRule(overrides: Partial<RecurringRuleRow> & { id: string; name: string }): RecurringRuleRow {
  return {
    customer_id: CUST_ID,
    amount_paise: 100000,
    category_id: CAT_RENT,
    payment_method: "UPI",
    day_of_month: 5,
    start_date: "2026-10-01",
    end_date: null,
    is_active: true,
    created_at: "2026-10-01T00:00:00Z",
    updated_at: "2026-10-01T00:00:00Z",
    deleted_at: null,
    ...overrides,
  };
}

describe("clampedDueDateForMonth (day-31 clamping & leap year)", () => {
  it("clamps day 31 to 30 in April/June and 28 in non-leap February", () => {
    expect(clampedDueDateForMonth("2026-01", 31)).toBe("2026-01-31");
    expect(clampedDueDateForMonth("2026-04", 31)).toBe("2026-04-30");
    expect(clampedDueDateForMonth("2026-06", 31)).toBe("2026-06-30");
    expect(clampedDueDateForMonth("2026-02", 31)).toBe("2026-02-28");
    expect(clampedDueDateForMonth("2025-02", 29)).toBe("2025-02-28");
  });

  it("handles leap year February 29 properly for day 29, 30, and 31", () => {
    expect(clampedDueDateForMonth("2024-02", 29)).toBe("2024-02-29");
    expect(clampedDueDateForMonth("2024-02", 30)).toBe("2024-02-29");
    expect(clampedDueDateForMonth("2024-02", 31)).toBe("2024-02-29");
    expect(clampedDueDateForMonth("2028-02", 31)).toBe("2028-02-29");
  });
});

describe("validateRecurringRuleInput (default start_date & no back-posting)", () => {
  it("defaults blank start_date to today and rejects start_date before today on create", () => {
    const today = "2026-12-05";
    const okRes = validateRecurringRuleInput(
      {
        name: "Rent",
        amount: "15000",
        category_id: CAT_RENT,
        payment_method: "Bank",
        day_of_month: "5",
        start_date: "",
      },
      { today, requireStartOnOrAfterToday: true },
    );
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.value.start_date).toBe("2026-12-05");
    }

    const backdatedRes = validateRecurringRuleInput(
      {
        name: "Rent",
        amount: "15000",
        category_id: CAT_RENT,
        payment_method: "Bank",
        day_of_month: "1",
        start_date: "2026-12-01",
      },
      { today, requireStartOnOrAfterToday: true },
    );
    expect(backdatedRes.ok).toBe(false);
  });
});

describe("catch-up posting, idempotency, soft-deletes & edits", () => {
  it("catches up missed occurrences across months dated on their real due date, never in the future", () => {
    const rent = makeRule({
      id: "rule-rent",
      name: "Rent",
      day_of_month: 31,
      start_date: "2026-10-01",
    });

    const ledger: PostedRecurringOccurrence[] = [];
    const first = simulateCatchUpPost({
      rules: [rent],
      trackingStartMonth: "2026-10-01",
      today: "2026-12-10",
      ledger,
    });

    expect(first.inserted.map((r) => r.entry_date)).toEqual([
      "2026-10-31",
      "2026-11-30", // Clamped day 31 -> 30 Nov
    ]);
    // Dec 31 is > 2026-12-10, so never posted in the future
    expect(ledger).toHaveLength(2);
  });

  it("is strictly idempotent: second call on same day posts nothing", () => {
    const netflix = makeRule({
      id: "rule-netflix",
      name: "Netflix",
      day_of_month: 4,
      start_date: "2026-12-01",
    });

    const ledger: PostedRecurringOccurrence[] = [];
    const first = simulateCatchUpPost({
      rules: [netflix],
      trackingStartMonth: "2026-10-01",
      today: "2026-12-05",
      ledger,
    });
    expect(first.inserted).toHaveLength(1);
    expect(first.inserted[0]?.entry_date).toBe("2026-12-04");

    const second = simulateCatchUpPost({
      rules: [netflix],
      trackingStartMonth: "2026-10-01",
      today: "2026-12-05",
      ledger,
    });
    expect(second.inserted).toHaveLength(0);
    expect(ledger).toHaveLength(1);
  });

  it("never re-posts a soft-deleted posted bill on subsequent loads", () => {
    const gym = makeRule({
      id: "rule-gym",
      name: "Gym",
      day_of_month: 3,
      start_date: "2026-12-01",
    });

    const ledger: PostedRecurringOccurrence[] = [];
    simulateCatchUpPost({
      rules: [gym],
      trackingStartMonth: "2026-10-01",
      today: "2026-12-05",
      ledger,
    });
    expect(ledger).toHaveLength(1);

    // User soft-deletes the posted Dec 3 transaction
    ledger[0]!.deleted_at = "2026-12-05T08:00:00Z";

    // Subsequent catch-up must post 0 rows
    const retry = simulateCatchUpPost({
      rules: [gym],
      trackingStartMonth: "2026-10-01",
      today: "2026-12-06",
      ledger,
    });
    expect(retry.inserted).toHaveLength(0);
    expect(ledger).toHaveLength(1);
    expect(ledger[0]?.deleted_at).not.toBeNull();
  });

  it("never posts before tracking_start_month or for inactive/deleted rules", () => {
    const activeEarly = makeRule({
      id: "r1",
      name: "Rent",
      day_of_month: 5,
      start_date: "2026-08-01",
    });
    const paused = makeRule({
      id: "r2",
      name: "Paused",
      day_of_month: 5,
      start_date: "2026-11-01",
      is_active: false,
    });
    const deleted = makeRule({
      id: "r3",
      name: "Deleted",
      day_of_month: 5,
      start_date: "2026-11-01",
      deleted_at: "2026-11-15T00:00:00Z",
    });

    const due = computeCatchUpDueDates({
      rules: [activeEarly, paused, deleted],
      trackingStartMonth: "2026-11-01",
      today: "2026-12-05",
      existingOccurrences: [],
    });

    // Only Nov & Dec for r1 (never Aug/Sep/Oct before tracking_start_month, never paused/deleted)
    expect(due.map((d) => `${d.ruleId}:${d.dueDate}`)).toEqual([
      "r1:2026-11-05",
      "r1:2026-12-05",
    ]);
  });

  it("edits to amount or day apply only to future unposted months and do not duplicate current month", () => {
    const rule = makeRule({
      id: "r-edit",
      name: "Internet",
      amount_paise: 100000,
      day_of_month: 4,
      start_date: "2026-12-01",
    });

    const ledger: PostedRecurringOccurrence[] = [];
    simulateCatchUpPost({
      rules: [rule],
      trackingStartMonth: "2026-10-01",
      today: "2026-12-05",
      ledger,
    });
    expect(ledger).toHaveLength(1);
    expect(ledger[0]?.amount_paise).toBe(100000);

    // Edit day from 4 -> 5 and amount from ₹1,000 -> ₹1,200 on Dec 5
    const editedRule: RecurringRuleRow = {
      ...rule,
      day_of_month: 5,
      amount_paise: 120000,
    };

    const sameMonthRetry = simulateCatchUpPost({
      rules: [editedRule],
      trackingStartMonth: "2026-10-01",
      today: "2026-12-06",
      ledger,
    });
    expect(sameMonthRetry.inserted).toHaveLength(0);
    // Old December entry keeps original amount
    expect(ledger[0]?.amount_paise).toBe(100000);

    // Next month (January) uses new day & new amount
    const nextMonthPost = simulateCatchUpPost({
      rules: [editedRule],
      trackingStartMonth: "2026-10-01",
      today: "2027-01-05",
      ledger,
    });
    expect(nextMonthPost.inserted).toHaveLength(1);
    expect(nextMonthPost.inserted[0]?.entry_date).toBe("2027-01-05");
    expect(nextMonthPost.inserted[0]?.amount_paise).toBe(120000);
  });
});

describe("computeMonthRecurringSummary & Net spendable (no double counting)", () => {
  const billAlreadyPosted = makeRule({
    id: "b1",
    name: "Broadband",
    amount_paise: 100000, // ₹1,000 due on 2nd (already posted)
    category_id: CAT_SUBS,
    day_of_month: 2,
    start_date: "2026-12-01",
  });
  const billLater = makeRule({
    id: "b2",
    name: "Netflix",
    amount_paise: 64900, // ₹649 due on 9th
    category_id: CAT_SUBS,
    day_of_month: 9,
    start_date: "2026-12-01",
  });
  const billEndMonth = makeRule({
    id: "b3",
    name: "Rent",
    amount_paise: 2000000, // ₹20,000 due on 20th
    category_id: CAT_RENT,
    day_of_month: 20,
    start_date: "2026-12-01",
  });
  const pausedRule = makeRule({
    id: "b4",
    name: "Paused",
    amount_paise: 500000,
    day_of_month: 15,
    start_date: "2026-12-01",
    is_active: false,
  });

  it("subtracts only unposted bills due later this month and never double-counts posted bills", () => {
    // Today is 2026-12-05; b1 posted on 2026-12-02, so its ₹1,000 is already inside safeToSpendPaise.
    const summary = computeMonthRecurringSummary({
      month: "2026-12",
      today: "2026-12-05",
      trackingStartMonth: "2026-11-01",
      safeToSpendPaise: 5000000, // ₹50,000
      rules: [billAlreadyPosted, billLater, billEndMonth, pausedRule],
      postedRuleMonthKeys: [ruleMonthKey("b1", "2026-12")],
    });

    expect(summary.kind).toBe("current");
    if (summary.kind === "current") {
      expect(summary.bills.map((b) => `${b.name} ${b.dueLabel}`)).toEqual([
        "Netflix 9 Dec",
        "Rent 20 Dec",
      ]);
      expect(summary.totalPaise).toBe(2064900);
      expect(summary.netSpendablePaise).toBe(5000000 - 2064900);
    }
  });

  it("never double-counts a bill due today if already posted, and drives daily safe-to-spend to ₹0 when <= 0", () => {
    const dueToday = makeRule({
      id: "b-today",
      name: "EMI",
      amount_paise: 1500000,
      day_of_month: 5,
      start_date: "2026-12-01",
    });

    // Even in auditor mode (includeDueTodayIfUnposted=true), once posted it must NOT be subtracted again.
    const alreadyPostedAuditor = computeMonthRecurringSummary({
      month: "2026-12",
      today: "2026-12-05",
      trackingStartMonth: "2026-11-01",
      safeToSpendPaise: 1000000, // ₹10,000
      rules: [dueToday, billLater],
      postedRuleMonthKeys: [ruleMonthKey("b-today", "2026-12")],
      includeDueTodayIfUnposted: true,
    });
    expect(alreadyPostedAuditor.kind).toBe("current");
    if (alreadyPostedAuditor.kind === "current") {
      expect(alreadyPostedAuditor.bills.map((b) => b.ruleId)).toEqual(["b2"]);
      expect(alreadyPostedAuditor.netSpendablePaise).toBe(1000000 - 64900);
    }

    // When upcoming bills exceed safe-to-spend, netSpendable is negative and daily allowance clamps to ₹0 / day.
    const shortfall = computeMonthRecurringSummary({
      month: "2026-12",
      today: "2026-12-05",
      trackingStartMonth: "2026-11-01",
      safeToSpendPaise: 1000000, // ₹10,000
      rules: [billLater, billEndMonth], // ₹20,649 upcoming
      postedRuleMonthKeys: [],
    });
    expect(shortfall.kind).toBe("current");
    if (shortfall.kind === "current") {
      expect(shortfall.netSpendablePaise).toBe(-1064900);
      const daily = computeSafeToSpendPerDay({
        month: "2026-12",
        safeToSpendPaise: shortfall.netSpendablePaise,
        today: "2026-12-05",
      });
      expect(daily.kind).toBe("at_or_below_floor");
      if (daily.kind === "at_or_below_floor") {
        expect(daily.perDayPaise).toBe(0);
      }
    }
  });

  it("hides net spendable for closed months and shows projected bills for future months", () => {
    const closed = computeMonthRecurringSummary({
      month: "2026-11",
      today: "2026-12-05",
      trackingStartMonth: "2026-11-01",
      safeToSpendPaise: 5000000,
      rules: [billLater, billEndMonth],
      postedRuleMonthKeys: [],
    });
    expect(closed).toEqual({
      kind: "closed",
      bills: [],
      totalPaise: 0,
      netSpendablePaise: null,
    });

    const future = computeMonthRecurringSummary({
      month: "2027-01",
      today: "2026-12-05",
      trackingStartMonth: "2026-11-01",
      safeToSpendPaise: 5000000,
      rules: [billLater, billEndMonth, pausedRule],
      postedRuleMonthKeys: [],
    });
    expect(future.kind).toBe("future");
    if (future.kind === "future") {
      expect(future.netSpendablePaise).toBeNull();
      expect(future.totalPaise).toBe(2064900);
      expect(future.bills.map((b) => `${b.name} ${b.dueLabel}`)).toEqual([
        "Netflix 9 Jan",
        "Rent 20 Jan",
      ]);
    }
  });

  it("computes next due date for Recurring rules directory", () => {
    const dueDec9 = getNextDueDate(billLater, "2026-12-05");
    expect(dueDec9).toBe("2026-12-09");

    // If Dec occurrence already posted, next due moves to January
    const afterPosted = getNextDueDate(
      billAlreadyPosted,
      "2026-12-05",
      new Set([ruleMonthKey("b1", "2026-12")]),
    );
    expect(afterPosted).toBe("2027-01-02");

    expect(getNextDueDate(pausedRule, "2026-12-05")).toBeNull();
  });
});
