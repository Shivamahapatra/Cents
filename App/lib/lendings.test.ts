import { describe, expect, it } from "vitest";
import { computeMonthBalanceCarryOver, type BalanceLendingEntry } from "./balance";
import {
  computeLendingTotalsAndPeople,
  computeMonthBorrowedDues,
  computeMonthLendingFlow,
  getOverdueDays,
  validateLendingInput,
  wouldLentBreachFloor,
} from "./lendings";
import type { LendingRow } from "./types";

const CUST_ID = "11111111-1111-1111-1111-111111111111";

function makeLending(
  overrides: Partial<LendingRow> & { id: string; direction: "lent" | "borrowed"; person_name: string; amount_paise: number; entry_date: string },
): LendingRow {
  return {
    customer_id: CUST_ID,
    due_date: null,
    note: null,
    status: "open",
    settled_at: null,
    settled_date: null,
    created_at: "2026-10-01T00:00:00Z",
    updated_at: "2026-10-01T00:00:00Z",
    deleted_at: null,
    ...overrides,
  };
}

describe("validateLendingInput (tracking_start_month & validation)", () => {
  it("rejects dates before tracking_start_month with a friendly message", () => {
    const res = validateLendingInput(
      {
        direction: "lent",
        person_name: "Rahul",
        amount: "500",
        entry_date: "2026-09-30",
      },
      { trackingStartMonth: "2026-10-01", today: "2026-12-05" },
    );

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain("October 2026");
    }

    const okRes = validateLendingInput(
      {
        direction: "borrowed",
        person_name: "Priya",
        amount: "1200",
        entry_date: "2026-10-01",
        due_date: "2026-12-10",
      },
      { trackingStartMonth: "2026-10-01", today: "2026-12-05" },
    );
    expect(okRes.ok).toBe(true);
  });

  it("rejects due_date earlier than entry_date", () => {
    const res = validateLendingInput(
      {
        direction: "borrowed",
        person_name: "Rahul",
        amount: "500",
        entry_date: "2026-12-05",
        due_date: "2026-12-01",
      },
      { trackingStartMonth: "2026-10-01", today: "2026-12-05" },
    );
    expect(res.ok).toBe(false);
  });
});

describe("lent/borrowed cash flows, balance carry-over, settle & reopen, soft-delete", () => {
  const baseIncome = [{ entryDate: "2026-10-05", amountPaise: 5000000 }]; // ₹50,000
  const baseSpend = [{ entryDate: "2026-10-12", amountPaise: 1000000 }]; // ₹10,000

  it("handles lent then settled without altering spending/income totals", () => {
    const lendings: BalanceLendingEntry[] = [
      {
        direction: "lent",
        amountPaise: 500000, // ₹5,000 lent in Oct
        entryDate: "2026-10-15",
        status: "settled",
        settledDate: "2026-11-10",
      },
    ];

    const oct = computeMonthBalanceCarryOver({
      month: "2026-10",
      trackingStartMonth: "2026-10",
      initialOpeningPaise: 1000000, // ₹10,000
      emergencyTargetPaise: 500000,
      today: "2026-12-05",
      income: baseIncome,
      transactions: baseSpend,
      lendings,
    })!;

    // Oct: 10k + 50k - 10k - 5k = 45k; spending/income unchanged
    expect(oct.monthIncomePaise).toBe(5000000);
    expect(oct.monthSpendPaise).toBe(1000000);
    expect(oct.monthLendingNetPaise).toBe(-500000);
    expect(oct.totalPaise).toBe(4500000);

    const nov = computeMonthBalanceCarryOver({
      month: "2026-11",
      trackingStartMonth: "2026-10",
      initialOpeningPaise: 1000000,
      emergencyTargetPaise: 500000,
      today: "2026-12-05",
      income: baseIncome,
      transactions: baseSpend,
      lendings,
    })!;

    // Carry-over continuity + settlement returns ₹5,000 in Nov
    expect(nov.monthOpeningPaise).toBe(oct.totalPaise);
    expect(nov.monthIncomePaise).toBe(0);
    expect(nov.monthSpendPaise).toBe(0);
    expect(nov.monthLendingNetPaise).toBe(500000);
    expect(nov.totalPaise).toBe(5000000);
  });

  it("handles borrowed then settled cleanly", () => {
    const lendings: BalanceLendingEntry[] = [
      {
        direction: "borrowed",
        amountPaise: 800000, // +₹8,000 in Oct
        entryDate: "2026-10-20",
        status: "settled",
        settledDate: "2026-11-05", // -₹8,000 in Nov
      },
    ];

    const oct = computeMonthBalanceCarryOver({
      month: "2026-10",
      trackingStartMonth: "2026-10",
      initialOpeningPaise: 0,
      emergencyTargetPaise: 0,
      today: "2026-12-05",
      income: baseIncome,
      transactions: baseSpend,
      lendings,
    })!;

    expect(oct.monthLendingNetPaise).toBe(800000);
    expect(oct.totalPaise).toBe(4800000);

    const nov = computeMonthBalanceCarryOver({
      month: "2026-11",
      trackingStartMonth: "2026-10",
      initialOpeningPaise: 0,
      emergencyTargetPaise: 0,
      today: "2026-12-05",
      income: baseIncome,
      transactions: baseSpend,
      lendings,
    })!;

    expect(nov.monthOpeningPaise).toBe(oct.totalPaise);
    expect(nov.monthLendingNetPaise).toBe(-800000);
    expect(nov.totalPaise).toBe(4000000);
  });

  it("keeps closing(N) === opening(N+1) when settling and then reopening across different months", () => {
    // 1. Lent ₹6,000 in Oct, settled in Nov
    const settledState: BalanceLendingEntry[] = [
      {
        direction: "lent",
        amountPaise: 600000,
        entryDate: "2026-10-10",
        status: "settled",
        settledDate: "2026-11-15",
      },
    ];

    const novSettled = computeMonthBalanceCarryOver({
      month: "2026-11",
      trackingStartMonth: "2026-10",
      initialOpeningPaise: 1000000,
      emergencyTargetPaise: 0,
      today: "2026-12-05",
      income: baseIncome,
      transactions: baseSpend,
      lendings: settledState,
    })!;
    const decSettled = computeMonthBalanceCarryOver({
      month: "2026-12",
      trackingStartMonth: "2026-10",
      initialOpeningPaise: 1000000,
      emergencyTargetPaise: 0,
      today: "2026-12-05",
      income: baseIncome,
      transactions: baseSpend,
      lendings: settledState,
    })!;
    expect(decSettled.monthOpeningPaise).toBe(novSettled.totalPaise);
    expect(decSettled.monthOpeningPaise).toBe(5000000);

    // 2. Reopen the item (clears settled status & reversing flow)
    const reopenedState: BalanceLendingEntry[] = [
      {
        direction: "lent",
        amountPaise: 600000,
        entryDate: "2026-10-10",
        status: "open",
        settledDate: null,
      },
    ];

    const octReopened = computeMonthBalanceCarryOver({
      month: "2026-10",
      trackingStartMonth: "2026-10",
      initialOpeningPaise: 1000000,
      emergencyTargetPaise: 0,
      today: "2026-12-05",
      income: baseIncome,
      transactions: baseSpend,
      lendings: reopenedState,
    })!;
    const novReopened = computeMonthBalanceCarryOver({
      month: "2026-11",
      trackingStartMonth: "2026-10",
      initialOpeningPaise: 1000000,
      emergencyTargetPaise: 0,
      today: "2026-12-05",
      income: baseIncome,
      transactions: baseSpend,
      lendings: reopenedState,
    })!;
    const decReopened = computeMonthBalanceCarryOver({
      month: "2026-12",
      trackingStartMonth: "2026-10",
      initialOpeningPaise: 1000000,
      emergencyTargetPaise: 0,
      today: "2026-12-05",
      income: baseIncome,
      transactions: baseSpend,
      lendings: reopenedState,
    })!;

    expect(novReopened.monthOpeningPaise).toBe(octReopened.totalPaise);
    expect(novReopened.monthLendingNetPaise).toBe(0);
    expect(decReopened.monthOpeningPaise).toBe(novReopened.totalPaise);
    expect(decReopened.monthOpeningPaise).toBe(4400000);
  });

  it("removes both cash flows on soft-delete of a settled lending and restores both on undo", () => {
    const item: BalanceLendingEntry = {
      direction: "lent",
      amountPaise: 400000,
      entryDate: "2026-10-05",
      status: "settled",
      settledDate: "2026-11-10",
      deleted: true,
    };

    const octDeleted = computeMonthBalanceCarryOver({
      month: "2026-10",
      trackingStartMonth: "2026-10",
      initialOpeningPaise: 1000000,
      emergencyTargetPaise: 0,
      today: "2026-12-05",
      income: baseIncome,
      transactions: baseSpend,
      lendings: [item],
    })!;
    const novDeleted = computeMonthBalanceCarryOver({
      month: "2026-11",
      trackingStartMonth: "2026-10",
      initialOpeningPaise: 1000000,
      emergencyTargetPaise: 0,
      today: "2026-12-05",
      income: baseIncome,
      transactions: baseSpend,
      lendings: [item],
    })!;

    expect(octDeleted.monthLendingNetPaise).toBe(0);
    expect(novDeleted.monthLendingNetPaise).toBe(0);
    expect(novDeleted.totalPaise).toBe(5000000);

    // Undo delete restores both cash flows consistently
    const restored = [{ ...item, deleted: false }];
    const octRestored = computeMonthBalanceCarryOver({
      month: "2026-10",
      trackingStartMonth: "2026-10",
      initialOpeningPaise: 1000000,
      emergencyTargetPaise: 0,
      today: "2026-12-05",
      income: baseIncome,
      transactions: baseSpend,
      lendings: restored,
    })!;
    const novRestored = computeMonthBalanceCarryOver({
      month: "2026-11",
      trackingStartMonth: "2026-10",
      initialOpeningPaise: 1000000,
      emergencyTargetPaise: 0,
      today: "2026-12-05",
      income: baseIncome,
      transactions: baseSpend,
      lendings: restored,
    })!;

    expect(octRestored.monthLendingNetPaise).toBe(-400000);
    expect(novRestored.monthLendingNetPaise).toBe(400000);
    expect(novRestored.monthOpeningPaise).toBe(octRestored.totalPaise);
  });
});

describe("totals, person grouping, overdue logic, net spendable dues & floor warning", () => {
  const rows: LendingRow[] = [
    makeLending({
      id: "l1",
      direction: "lent",
      person_name: "Rahul",
      amount_paise: 100000, // ₹1,000 lent
      entry_date: "2026-11-20",
      due_date: "2026-12-01", // overdue by 4 days on 2026-12-05
    }),
    makeLending({
      id: "l2",
      direction: "borrowed",
      person_name: "rahul", // same person different case -> net Rahul owes ₹500
      amount_paise: 50000, // ₹500 borrowed due Dec 12
      entry_date: "2026-12-02",
      due_date: "2026-12-12",
    }),
    makeLending({
      id: "l3",
      direction: "borrowed",
      person_name: "Priya",
      amount_paise: 120000, // ₹1,200 overdue borrowed (Nov 28)
      entry_date: "2026-11-10",
      due_date: "2026-11-28",
    }),
    makeLending({
      id: "l4",
      direction: "borrowed",
      person_name: "Amit",
      amount_paise: 70000, // ₹700 undated open borrowed
      entry_date: "2026-12-01",
      due_date: null,
    }),
    makeLending({
      id: "l5",
      direction: "borrowed",
      person_name: "FutureDue",
      amount_paise: 90000, // ₹900 due next month (Jan 10) -> not in Dec net spendable
      entry_date: "2026-12-03",
      due_date: "2027-01-10",
    }),
    makeLending({
      id: "l6",
      direction: "borrowed",
      person_name: "AlreadySettled",
      amount_paise: 40000,
      entry_date: "2026-12-01",
      due_date: "2026-12-15",
      status: "settled",
      settled_at: "2026-12-04T10:00:00Z",
      settled_date: "2026-12-04",
    }),
  ];

  it("computes totals and case-insensitive per-person net summaries", () => {
    const totals = computeLendingTotalsAndPeople(rows);
    expect(totals.totalOwedToMePaise).toBe(100000);
    expect(totals.totalIOwePaise).toBe(50000 + 120000 + 70000 + 90000);
    expect(totals.netPositionPaise).toBe(100000 - 330000);
    expect(totals.settled).toHaveLength(1);

    const rahul = totals.byPerson.find((p) => p.key === "rahul");
    expect(rahul?.netPaise).toBe(50000);
    expect(rahul?.summaryLabel).toBe("Rahul owes you ₹500");

    const priya = totals.byPerson.find((p) => p.key === "priya");
    expect(priya?.summaryLabel).toBe("You owe Priya ₹1,200");
  });

  it("detects overdue open items and excludes settled items", () => {
    expect(getOverdueDays(rows[0]!, "2026-12-05")).toBe(4);
    expect(getOverdueDays(rows[1]!, "2026-12-05")).toBe(0);
    expect(getOverdueDays(rows[2]!, "2026-12-05")).toBe(7);
    expect(getOverdueDays(rows[5]!, "2026-12-20")).toBe(0); // settled
  });

  it("subtracts overdue + current-month borrowed dues in Net Spendable, notes undated without subtracting, and excludes lent money", () => {
    const dues = computeMonthBorrowedDues({
      rows,
      month: "2026-12",
      today: "2026-12-05",
    });

    // Should include l3 (Priya, overdue ₹1,200) and l2 (rahul, Dec 12 ₹500).
    // Should NOT subtract l1 (lent ₹1,000), l4 (Amit undated ₹700), l5 (Jan 10), or l6 (settled).
    expect(dues.dueItems.map((i) => ({ id: i.id, isOverdue: i.isOverdue }))).toEqual([
      { id: "l3", isOverdue: true },
      { id: "l2", isOverdue: false },
    ]);
    expect(dues.totalDuePaise).toBe(170000);

    expect(dues.undatedItems.map((i) => i.id)).toEqual(["l4"]);
    expect(dues.undatedTotalPaise).toBe(70000);

    // Closed month is empty
    expect(
      computeMonthBorrowedDues({ rows, month: "2026-11", today: "2026-12-05" }),
    ).toEqual({
      dueItems: [],
      totalDuePaise: 0,
      undatedItems: [],
      undatedTotalPaise: 0,
    });

    // Future month (Jan 2027) projects l5 only
    const janFuture = computeMonthBorrowedDues({
      rows,
      month: "2027-01",
      today: "2026-12-05",
    });
    expect(janFuture.dueItems.map((i) => i.id)).toEqual(["l5"]);
    expect(janFuture.totalDuePaise).toBe(90000);
  });

  it("computes monthly lending cash flows without mixing into spending/income", () => {
    const decFlow = computeMonthLendingFlow(rows, "2026-12");
    // In Dec: borrowed l2 (+50k), l4 (+70k), l5 (+90k), l6 (+40k) = +250k; l6 settled (-40k) -> net +210k
    expect(decFlow.borrowedInPaise).toBe(250000);
    expect(decFlow.borrowedRepaidPaise).toBe(40000);
    expect(decFlow.lentOutPaise).toBe(0);
    expect(decFlow.netCashFlowPaise).toBe(210000);
  });

  it("warns without blocking when a lent entry drops total or usable balance below floor", () => {
    const warn = wouldLentBreachFloor({
      direction: "lent",
      amountPaise: 1000000,
      summary: {
        total_paise: 2500000,
        usable_paise: 2000000,
        floor_paise: 1500000,
      },
    });
    expect(warn.warns).toBe(true);
    expect(warn.projectedUsablePaise).toBe(1000000);

    const safe = wouldLentBreachFloor({
      direction: "lent",
      amountPaise: 200000,
      summary: {
        total_paise: 2500000,
        usable_paise: 2000000,
        floor_paise: 1500000,
      },
    });
    expect(safe.warns).toBe(false);
  });
});
