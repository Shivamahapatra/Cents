import { describe, expect, it } from "vitest";
import {
  aggregateTransactionsToCategorySpend,
  allocateRoundedPercentages,
  buildSpendingBreakdown,
  MAX_TOP_SLICES,
} from "./spendingBreakdown";
import type { CategoryRow, MonthCategorySpendRow, TransactionRow } from "./types";

const CUST_ID = "11111111-1111-1111-1111-111111111111";

function makeCategory(overrides: Partial<CategoryRow> & { id: string; name: string }): CategoryRow {
  return {
    customer_id: CUST_ID,
    parent_id: null,
    kind: "expenses",
    sort_order: 0,
    deleted_at: null,
    ...overrides,
  };
}

describe("allocateRoundedPercentages", () => {
  it("returns empty array for empty or zero-total input", () => {
    expect(allocateRoundedPercentages([])).toEqual([]);
    expect(allocateRoundedPercentages([0, 0])).toEqual([0, 0]);
  });

  it("allocates 100% for a single category", () => {
    expect(allocateRoundedPercentages([42500])).toEqual([100]);
  });

  it("uses largest-remainder rounding so equal thirds sum to 100", () => {
    const pcts = allocateRoundedPercentages([100, 100, 100]);
    expect(pcts).toEqual([34, 33, 33]);
    expect(pcts.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it("always sums to 100 across uneven splits and tiny fractions", () => {
    const cases = [
      [1, 1, 1, 1, 1, 1, 1],
      [999, 1, 1, 1, 1, 1],
      [45123, 22345, 18901, 7654, 4321, 2109, 987, 543],
    ];
    for (const amounts of cases) {
      const pcts = allocateRoundedPercentages(amounts);
      expect(pcts.reduce((a, b) => a + b, 0)).toBe(100);
      expect(pcts.every((p) => Number.isInteger(p) && p >= 0)).toBe(true);
    }
  });
});

describe("aggregateTransactionsToCategorySpend", () => {
  function makeTx(
    overrides: Partial<TransactionRow> & { category_id: string; amount_paise: number },
  ): Pick<TransactionRow, "category_id" | "amount_paise" | "from_emergency" | "deleted_at"> {
    return {
      from_emergency: false,
      deleted_at: null,
      ...overrides,
    };
  }

  it("groups regular and emergency spending per category and excludes soft-deleted transactions", () => {
    const rows = [
      makeTx({ category_id: "cat-1", amount_paise: 15000 }),
      makeTx({ category_id: "cat-1", amount_paise: 5000 }),
      makeTx({ category_id: "cat-1", amount_paise: 8000, from_emergency: true }),
      // Soft-deleted entries must disappear from aggregation immediately
      makeTx({ category_id: "cat-1", amount_paise: 99900, deleted_at: "2026-12-03T10:00:00Z" }),
      makeTx({ category_id: "cat-2", amount_paise: 12000, deleted_at: "2026-12-04T10:00:00Z" }),
    ];

    const result = aggregateTransactionsToCategorySpend(rows);
    expect(result).toEqual([
      {
        category_id: "cat-1",
        regular_spend_paise: 20000,
        emergency_spend_paise: 8000,
      },
    ]);
  });
});

describe("buildSpendingBreakdown", () => {
  const expensesRoot = makeCategory({ id: "exp-root", name: "Expenses", kind: "expenses" });
  const customRoot = makeCategory({ id: "custom-root", name: "Travel", kind: "custom" });
  const archivedRoot = makeCategory({
    id: "arch-root",
    name: "Old Bucket",
    kind: "custom",
    deleted_at: "2026-11-01T00:00:00Z",
  });

  const subIds = ["food", "rent", "util", "subs", "health", "shop", "fun", "gift"];
  const subCats = subIds.map((id, idx) =>
    makeCategory({
      id,
      parent_id: expensesRoot.id,
      name: id.charAt(0).toUpperCase() + id.slice(1),
      sort_order: idx,
    }),
  );
  const diningL3 = makeCategory({
    id: "dining",
    parent_id: "food",
    name: "Dining Out",
  });
  const deletedSub = makeCategory({
    id: "deleted-sub",
    parent_id: expensesRoot.id,
    name: "Archived Sub",
    deleted_at: "2026-12-01T00:00:00Z",
  });
  const childOfDeletedRoot = makeCategory({
    id: "arch-child",
    parent_id: archivedRoot.id,
    name: "Orphaned Child",
  });

  const categories: CategoryRow[] = [
    expensesRoot,
    customRoot,
    archivedRoot,
    ...subCats,
    diningL3,
    deletedSub,
    childOfDeletedRoot,
  ];

  it("returns empty breakdown for zero-spend months", () => {
    const empty = buildSpendingBreakdown([], categories);
    expect(empty).toEqual({
      totalPaise: 0,
      regularTotalPaise: 0,
      emergencyTotalPaise: 0,
      emergencyPercent: 0,
      slices: [],
    });

    const zeroRows: MonthCategorySpendRow[] = [
      { category_id: "food", regular_spend_paise: 0, emergency_spend_paise: 0 },
    ];
    expect(buildSpendingBreakdown(zeroRows, categories).slices).toEqual([]);
  });

  it("handles a single category at 100%", () => {
    const res = buildSpendingBreakdown(
      [{ category_id: "food", regular_spend_paise: 50000, emergency_spend_paise: 0 }],
      categories,
    );
    expect(res.totalPaise).toBe(50000);
    expect(res.slices).toHaveLength(1);
    expect(res.slices[0]).toMatchObject({
      key: "food",
      label: "Food",
      kind: "category",
      amountPaise: 50000,
      percent: 100,
    });
  });

  it("rolls level-3 categories into level-2 Expenses sub-bucket and labels direct Expenses spend as Expenses (General)", () => {
    const res = buildSpendingBreakdown(
      [
        { category_id: "food", regular_spend_paise: 10000, emergency_spend_paise: 0 },
        { category_id: "dining", regular_spend_paise: 20000, emergency_spend_paise: 0 },
        { category_id: expensesRoot.id, regular_spend_paise: 10000, emergency_spend_paise: 0 },
      ],
      categories,
    );

    expect(res.slices.map((s) => ({ label: s.label, amountPaise: s.amountPaise }))).toEqual([
      { label: "Food", amountPaise: 30000 },
      { label: "Expenses (General)", amountPaise: 10000 },
    ]);
    expect(res.slices.reduce((sum, s) => sum + s.percent, 0)).toBe(100);
  });

  it("keeps top 6 sub-buckets, groups the rest into Other, and isolates Emergency Fund as its own slice", () => {
    const spendRows: MonthCategorySpendRow[] = [
      { category_id: "rent", regular_spend_paise: 80000, emergency_spend_paise: 0 },
      { category_id: "food", regular_spend_paise: 60000, emergency_spend_paise: 0 },
      { category_id: "util", regular_spend_paise: 50000, emergency_spend_paise: 0 },
      { category_id: "subs", regular_spend_paise: 40000, emergency_spend_paise: 0 },
      { category_id: "health", regular_spend_paise: 30000, emergency_spend_paise: 15000 },
      { category_id: "shop", regular_spend_paise: 20000, emergency_spend_paise: 0 },
      { category_id: "fun", regular_spend_paise: 10000, emergency_spend_paise: 0 },
      { category_id: "gift", regular_spend_paise: 5000, emergency_spend_paise: 5000 },
    ];

    const res = buildSpendingBreakdown(spendRows, categories);
    const regularSlices = res.slices.filter((s) => s.kind === "category");
    const otherSlice = res.slices.find((s) => s.kind === "other");
    const emergencySlice = res.slices.find((s) => s.kind === "emergency");

    expect(regularSlices).toHaveLength(MAX_TOP_SLICES);
    expect(regularSlices.map((s) => s.label)).toEqual([
      "Rent",
      "Food",
      "Util",
      "Subs",
      "Health",
      "Shop",
    ]);

    expect(otherSlice).toMatchObject({
      label: "Other",
      amountPaise: 15000,
      groupedCount: 2,
    });
    expect(emergencySlice).toMatchObject({
      label: "Emergency Fund",
      amountPaise: 20000,
    });
    expect(res.regularTotalPaise).toBe(295000);
    expect(res.emergencyTotalPaise).toBe(20000);
    expect(res.totalPaise).toBe(315000);
    expect(res.emergencyPercent).toBe(emergencySlice?.percent);
    expect(res.slices.reduce((sum, s) => sum + s.percent, 0)).toBe(100);
  });

  it("omits Other slice when there are 6 or fewer regular sub-buckets", () => {
    const spendRows: MonthCategorySpendRow[] = subIds.slice(0, 6).map((id, idx) => ({
      category_id: id,
      regular_spend_paise: (6 - idx) * 10000,
      emergency_spend_paise: 0,
    }));

    const res = buildSpendingBreakdown(spendRows, categories);
    expect(res.slices).toHaveLength(6);
    expect(res.slices.some((s) => s.kind === "other")).toBe(false);
    expect(res.slices.reduce((sum, s) => sum + s.percent, 0)).toBe(100);
  });

  it("excludes deleted categories, children of deleted categories, and unknown category ids", () => {
    const spendRows: MonthCategorySpendRow[] = [
      { category_id: "food", regular_spend_paise: 25000, emergency_spend_paise: 0 },
      { category_id: "deleted-sub", regular_spend_paise: 50000, emergency_spend_paise: 10000 },
      { category_id: "arch-child", regular_spend_paise: 30000, emergency_spend_paise: 0 },
      { category_id: "missing-cat-id", regular_spend_paise: 40000, emergency_spend_paise: 0 },
    ];

    const res = buildSpendingBreakdown(spendRows, categories);
    expect(res.totalPaise).toBe(25000);
    expect(res.emergencyTotalPaise).toBe(0);
    expect(res.slices).toHaveLength(1);
    expect(res.slices[0]?.label).toBe("Food");
    expect(res.slices[0]?.percent).toBe(100);
  });
});
