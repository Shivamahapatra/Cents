import { describe, expect, it } from "vitest";
import {
  computeMonthBalanceCarryOver,
  computeSafeToSpendPerDay,
  isCarriedOverMonth,
  resolveMonthOpeningPaise,
} from "./balance";
import type { BalanceSummaryRow } from "./types";

describe("computeMonthBalanceCarryOver", () => {
  it("carries positive closing balance forward across consecutive months without double-counting", () => {
    const income = [
      { entryDate: "2026-10-05", amountPaise: 50_000_00, tdsPaise: 5_000_00 }, // net 45,000
      { entryDate: "2026-11-12", amountPaise: 20_000_00 }, // net 20,000
    ];
    const transactions = [
      { entryDate: "2026-10-18", amountPaise: 15_000_00 },
      { entryDate: "2026-11-04", amountPaise: 8_000_00 },
    ];

    const oct = computeMonthBalanceCarryOver({
      month: "2026-10",
      trackingStartMonth: "2026-10",
      initialOpeningPaise: 10_000_00,
      emergencyTargetPaise: 5_000_00,
      today: "2026-11-20",
      income,
      transactions,
    });

    expect(oct).not.toBeNull();
    expect(oct?.isCarriedOver).toBe(false);
    expect(oct?.monthOpeningPaise).toBe(10_000_00);
    expect(oct?.monthIncomePaise).toBe(45_000_00);
    expect(oct?.monthSpendPaise).toBe(15_000_00);
    // Closing(Oct) = 10,000 + 45,000 - 15,000 = 40,000
    expect(oct?.totalPaise).toBe(40_000_00);

    const nov = computeMonthBalanceCarryOver({
      month: "2026-11",
      trackingStartMonth: "2026-10",
      initialOpeningPaise: 10_000_00,
      emergencyTargetPaise: 5_000_00,
      today: "2026-11-20",
      income,
      transactions,
    });

    expect(nov).not.toBeNull();
    expect(nov?.isCarriedOver).toBe(true);
    // Opening(Nov) === Closing(Oct) = 40,000
    expect(nov?.monthOpeningPaise).toBe(oct?.totalPaise);
    expect(nov?.monthIncomePaise).toBe(20_000_00);
    expect(nov?.monthSpendPaise).toBe(8_000_00);
    // Closing(Nov) = 40,000 + 20,000 - 8,000 = 52,000 (not double-counting Oct)
    expect(nov?.totalPaise).toBe(52_000_00);
    expect(nov?.usablePaise).toBe(47_000_00);
  });

  it("carries negative closing balance into next month opening balance", () => {
    const income = [
      { entryDate: "2026-10-03", amountPaise: 5_000_00 },
      { entryDate: "2026-11-05", amountPaise: 12_000_00 },
    ];
    const transactions = [
      { entryDate: "2026-10-20", amountPaise: 18_000_00 },
      { entryDate: "2026-11-10", amountPaise: 3_000_00 },
    ];

    const oct = computeMonthBalanceCarryOver({
      month: "2026-10",
      trackingStartMonth: "2026-10",
      initialOpeningPaise: 2_000_00,
      emergencyTargetPaise: 500_00,
      today: "2026-11-15",
      income,
      transactions,
    });

    // Closing(Oct) = 2,000 + 5,000 - 18,000 = -11,000
    expect(oct?.totalPaise).toBe(-11_000_00);

    const nov = computeMonthBalanceCarryOver({
      month: "2026-11",
      trackingStartMonth: "2026-10",
      initialOpeningPaise: 2_000_00,
      emergencyTargetPaise: 500_00,
      today: "2026-11-15",
      income,
      transactions,
    });

    expect(nov?.isCarriedOver).toBe(true);
    expect(nov?.monthOpeningPaise).toBe(-11_000_00);
    // Closing(Nov) = -11,000 + 12,000 - 3,000 = -2,000
    expect(nov?.totalPaise).toBe(-2_000_00);
    expect(nov?.usablePaise).toBe(-2_500_00);
  });

  it("carries balance unchanged through a month with no transactions", () => {
    const income = [
      { entryDate: "2026-09-10", amountPaise: 25_000_00 },
      { entryDate: "2026-11-02", amountPaise: 5_000_00 },
    ];
    const transactions = [
      { entryDate: "2026-09-20", amountPaise: 7_000_00 },
    ];

    const sep = computeMonthBalanceCarryOver({
      month: "2026-09",
      trackingStartMonth: "2026-09",
      initialOpeningPaise: 1_000_00,
      emergencyTargetPaise: 500_00,
      today: "2026-11-10",
      income,
      transactions,
    });
    const oct = computeMonthBalanceCarryOver({
      month: "2026-10",
      trackingStartMonth: "2026-09",
      initialOpeningPaise: 1_000_00,
      emergencyTargetPaise: 500_00,
      today: "2026-11-10",
      income,
      transactions,
    });
    const nov = computeMonthBalanceCarryOver({
      month: "2026-11",
      trackingStartMonth: "2026-09",
      initialOpeningPaise: 1_000_00,
      emergencyTargetPaise: 500_00,
      today: "2026-11-10",
      income,
      transactions,
    });

    // Sep closing = 1,000 + 25,000 - 7,000 = 19,000
    expect(sep?.totalPaise).toBe(19_000_00);
    expect(oct?.monthOpeningPaise).toBe(19_000_00);
    expect(oct?.monthIncomePaise).toBe(0);
    expect(oct?.monthSpendPaise).toBe(0);
    expect(oct?.monthEmergencyPaise).toBe(0);
    expect(oct?.totalPaise).toBe(19_000_00);
    expect(nov?.monthOpeningPaise).toBe(19_000_00);
    expect(nov?.totalPaise).toBe(24_000_00);
  });

  it("carries across the year boundary from December to January", () => {
    const income = [
      { entryDate: "2026-12-15", amountPaise: 30_000_00 },
      { entryDate: "2027-01-01", amountPaise: 10_000_00 },
    ];
    const transactions = [
      { entryDate: "2026-12-31", amountPaise: 12_000_00 },
      { entryDate: "2027-01-05", amountPaise: 4_000_00 },
    ];

    const dec = computeMonthBalanceCarryOver({
      month: "2026-12",
      trackingStartMonth: "2026-12",
      initialOpeningPaise: 5_000_00,
      emergencyTargetPaise: 1_000_00,
      today: "2027-01-10",
      income,
      transactions,
    });
    const jan = computeMonthBalanceCarryOver({
      month: "2027-01",
      trackingStartMonth: "2026-12",
      initialOpeningPaise: 5_000_00,
      emergencyTargetPaise: 1_000_00,
      today: "2027-01-10",
      income,
      transactions,
    });

    // Dec closing = 5,000 + 30,000 - 12,000 = 23,000
    expect(dec?.totalPaise).toBe(23_000_00);
    expect(dec?.monthClosed).toBe(true);
    expect(jan?.isCarriedOver).toBe(true);
    expect(jan?.monthOpeningPaise).toBe(23_000_00);
    // Jan closing = 23,000 + 10,000 - 4,000 = 29,000
    expect(jan?.totalPaise).toBe(29_000_00);
  });

  it("handles emergency fund spend and automatic month-end refill without altering closing carry-over", () => {
    const income = [{ entryDate: "2026-11-01", amountPaise: 10_000_00 }];
    const transactions = [
      { entryDate: "2026-11-10", amountPaise: 5_000_00, fromEmergency: false },
      { entryDate: "2026-11-12", amountPaise: 200_00, fromEmergency: true },
    ];

    // During open November
    const novOpen = computeMonthBalanceCarryOver({
      month: "2026-11",
      trackingStartMonth: "2026-11",
      initialOpeningPaise: 10_000_00,
      emergencyTargetPaise: 500_00,
      today: "2026-11-20",
      income,
      transactions,
    });
    expect(novOpen?.totalPaise).toBe(14_800_00);
    expect(novOpen?.reservePaise).toBe(300_00);
    expect(novOpen?.usablePaise).toBe(14_500_00);

    // Closed November (same transactions, viewed in December)
    const novClosed = computeMonthBalanceCarryOver({
      month: "2026-11",
      trackingStartMonth: "2026-11",
      initialOpeningPaise: 10_000_00,
      emergencyTargetPaise: 500_00,
      today: "2026-12-01",
      income,
      transactions,
    });
    expect(novClosed?.monthClosed).toBe(true);
    expect(novClosed?.totalPaise).toBe(14_800_00);
    expect(novClosed?.reservePaise).toBe(500_00);
    expect(novClosed?.usablePaise).toBe(14_300_00);

    // December opens at exact November closing (14,800) with full 500 reserve refilled
    const dec = computeMonthBalanceCarryOver({
      month: "2026-12",
      trackingStartMonth: "2026-11",
      initialOpeningPaise: 10_000_00,
      emergencyTargetPaise: 500_00,
      today: "2026-12-01",
      income,
      transactions,
    });
    expect(dec?.monthOpeningPaise).toBe(14_800_00);
    expect(dec?.totalPaise).toBe(14_800_00);
    expect(dec?.reservePaise).toBe(500_00);
    expect(dec?.usablePaise).toBe(14_300_00);
  });

  it("ignores soft-deleted entries and returns null prior to trackingStartMonth", () => {
    const beforeStart = computeMonthBalanceCarryOver({
      month: "2026-08",
      trackingStartMonth: "2026-09",
      initialOpeningPaise: 5_000_00,
      emergencyTargetPaise: 500_00,
      today: "2026-10-15",
      income: [{ entryDate: "2026-08-10", amountPaise: 9_000_00 }],
      transactions: [],
    });
    expect(beforeStart).toBeNull();

    const oct = computeMonthBalanceCarryOver({
      month: "2026-10",
      trackingStartMonth: "2026-09",
      initialOpeningPaise: 5_000_00,
      emergencyTargetPaise: 500_00,
      today: "2026-10-15",
      income: [
        { entryDate: "2026-09-05", amountPaise: 4_000_00 },
        { entryDate: "2026-09-12", amountPaise: 99_000_00, deleted: true },
      ],
      transactions: [
        { entryDate: "2026-09-15", amountPaise: 1_000_00 },
        { entryDate: "2026-09-16", amountPaise: 50_000_00, deleted: true },
      ],
    });
    // Sep closing = 5,000 + 4,000 - 1,000 = 8,000
    expect(oct?.monthOpeningPaise).toBe(8_000_00);
    expect(oct?.totalPaise).toBe(8_000_00);
  });
});

describe("resolveMonthOpeningPaise & isCarriedOverMonth", () => {
  const baseSummary: BalanceSummaryRow = {
    month_start: "2026-11-01",
    tracking_start: "2026-10-01",
    month_closed: false,
    total_paise: 52_000_00,
    reserve_paise: 5_000_00,
    usable_paise: 47_000_00,
    month_income_paise: 20_000_00,
    month_spend_paise: 7_500_00,
    month_emergency_paise: 500_00,
    reserve_funding_paise: 0,
    projected_savings_paise: 12_500_00,
    refill_due_paise: 500_00,
    savings_after_refill_paise: 12_000_00,
    floor_paise: 15_000_00,
    floor_basis_used: "total",
    floor_balance_paise: 52_000_00,
    safe_to_spend_paise: 37_000_00,
    floor_status: "ok",
  };

  it("uses month_opening_paise directly when returned by 00014", () => {
    expect(resolveMonthOpeningPaise({ ...baseSummary, month_opening_paise: 40_000_00 })).toBe(
      40_000_00,
    );
  });

  it("falls back algebraically when month_opening_paise is absent (pre-00014)", () => {
    // 52,000 - 20,000 + 7,500 + 500 = 40,000
    expect(resolveMonthOpeningPaise(baseSummary)).toBe(40_000_00);
  });

  it("preserves negative carry-over in fallback calculation", () => {
    expect(
      resolveMonthOpeningPaise({
        ...baseSummary,
        total_paise: -2_000_00,
        month_income_paise: 12_000_00,
        month_spend_paise: 3_000_00,
        month_emergency_paise: 0,
      }),
    ).toBe(-11_000_00);
  });

  it("detects carried-over months vs tracking start month", () => {
    expect(isCarriedOverMonth({ month_start: "2026-10-01", tracking_start: "2026-10-01" })).toBe(false);
    expect(isCarriedOverMonth({ month_start: "2026-11-01", tracking_start: "2026-10-01" })).toBe(true);
    expect(isCarriedOverMonth({ month_start: "2027-01-01", tracking_start: "2026-12-01" })).toBe(true);
  });
});

describe("computeSafeToSpendPerDay", () => {
  it("computes remaining days inclusive of today and rounds down to whole rupees", () => {
    // Nov 2026 has 30 days. On Nov 21, daysLeft = 30 - 21 + 1 = 10.
    // ₹10,009.90 (1,000,990 paise) / 10 = 100,099 paise -> ₹1,000.99 -> rounds DOWN to ₹1,000 (100,000 paise)
    const res = computeSafeToSpendPerDay({
      month: "2026-11",
      safeToSpendPaise: 10_009_90,
      today: "2026-11-21",
    });
    expect(res).toEqual({
      kind: "active",
      daysLeft: 10,
      safeToSpendPaise: 10_009_90,
      perDayPaise: 1_000_00,
    });
  });

  it("handles the last day of the month (daysLeft = 1)", () => {
    const res = computeSafeToSpendPerDay({
      month: "2026-11",
      safeToSpendPaise: 4_567_89,
      today: "2026-11-30",
    });
    expect(res).toEqual({
      kind: "active",
      daysLeft: 1,
      safeToSpendPaise: 4_567_89,
      perDayPaise: 4_567_00,
    });
  });

  it("returns ₹0/day at_or_below_floor when safeToSpendPaise is zero or negative", () => {
    expect(
      computeSafeToSpendPerDay({
        month: "2026-11",
        safeToSpendPaise: 0,
        today: "2026-11-15",
      }),
    ).toEqual({
      kind: "at_or_below_floor",
      daysLeft: 16,
      safeToSpendPaise: 0,
      perDayPaise: 0,
    });

    expect(
      computeSafeToSpendPerDay({
        month: "2026-11",
        safeToSpendPaise: -2_500_00,
        today: "2026-11-15",
      }),
    ).toEqual({
      kind: "at_or_below_floor",
      daysLeft: 16,
      safeToSpendPaise: -2_500_00,
      perDayPaise: 0,
    });
  });

  it("returns closed for past months and future for upcoming months", () => {
    expect(
      computeSafeToSpendPerDay({
        month: "2026-11",
        safeToSpendPaise: 10_000_00,
        today: "2026-12-01",
      }),
    ).toEqual({ kind: "closed" });

    expect(
      computeSafeToSpendPerDay({
        month: "2027-01",
        safeToSpendPaise: 10_000_00,
        today: "2026-12-31",
      }),
    ).toEqual({ kind: "future" });
  });

  it("handles month/year boundaries and leap-year February accurately", () => {
    // Dec 31 -> Jan 1 year boundary
    expect(
      computeSafeToSpendPerDay({
        month: "2026-12",
        safeToSpendPaise: 3_100_00,
        today: "2026-12-31",
      }),
    ).toEqual({
      kind: "active",
      daysLeft: 1,
      safeToSpendPaise: 3_100_00,
      perDayPaise: 3_100_00,
    });

    // Jan 1 has 31 days
    expect(
      computeSafeToSpendPerDay({
        month: "2027-01",
        safeToSpendPaise: 31_000_00,
        today: "2027-01-01",
      }),
    ).toEqual({
      kind: "active",
      daysLeft: 31,
      safeToSpendPaise: 31_000_00,
      perDayPaise: 1_000_00,
    });

    // Leap Feb 2024 on Feb 28 -> 2 days left (28, 29)
    expect(
      computeSafeToSpendPerDay({
        month: "2024-02",
        safeToSpendPaise: 5_000_00,
        today: "2024-02-28",
      }),
    ).toEqual({
      kind: "active",
      daysLeft: 2,
      safeToSpendPaise: 5_000_00,
      perDayPaise: 2_500_00,
    });
  });
});
