import type { CategoryRow, MonthCategorySpendRow, TransactionRow } from "@/lib/types";

export const MAX_TOP_SLICES = 6;

export const REGULAR_SLICE_COLORS = [
  "#2B3A67", // Ink Indigo
  "#1B6345", // Ledger Leaf Green
  "#6D4C7D", // Plum Ink
  "#2E6F7E", // Teal Slate
  "#8C4F06", // Ochre Sepia
  "#4A6572", // Blue-Grey Slate
] as const;

export const OTHER_SLICE_COLOR = "#736B62"; // Warm Umber Slate
export const EMERGENCY_SLICE_COLOR = "#C47A1C"; // Warm Ochre Amber

export type SpendingSliceKind = "category" | "other" | "emergency";

export interface SpendingSlice {
  key: string;
  label: string;
  kind: SpendingSliceKind;
  amountPaise: number;
  percent: number;
  color: string;
  groupedCount?: number;
}

export interface SpendingBreakdown {
  totalPaise: number;
  regularTotalPaise: number;
  emergencyTotalPaise: number;
  emergencyPercent: number;
  slices: SpendingSlice[];
}

/**
 * Aggregates live (non-deleted) TransactionRow items already loaded for a page
 * into the same MonthCategorySpendRow shape returned by month_category_spend().
 */
export function aggregateTransactionsToCategorySpend(
  rows: Pick<TransactionRow, "category_id" | "amount_paise" | "from_emergency" | "deleted_at">[],
): MonthCategorySpendRow[] {
  const byCat = new Map<string, { regular: number; emergency: number }>();

  for (const row of rows) {
    if (row.deleted_at !== null) continue;
    const amount = Number(row.amount_paise ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) continue;

    const current = byCat.get(row.category_id) ?? { regular: 0, emergency: 0 };
    if (row.from_emergency) {
      current.emergency += amount;
    } else {
      current.regular += amount;
    }
    byCat.set(row.category_id, current);
  }

  return Array.from(byCat.entries()).map(([category_id, sums]) => ({
    category_id,
    regular_spend_paise: sums.regular,
    emergency_spend_paise: sums.emergency,
  }));
}

/**
 * Allocates integer percentages summing to 100 using the largest-remainder
 * (Hamilton) method. Returns [] when empty or when total <= 0.
 */
export function allocateRoundedPercentages(amounts: number[]): number[] {
  if (amounts.length === 0) return [];
  const total = amounts.reduce((sum, v) => sum + Math.max(0, v), 0);
  if (total <= 0) return amounts.map(() => 0);

  const items = amounts.map((amt, index) => {
    const clean = Math.max(0, amt);
    const exact = (clean * 100) / total;
    const floored = Math.floor(exact);
    return {
      index,
      amount: clean,
      floored,
      remainder: exact - floored,
    };
  });

  const baseSum = items.reduce((sum, item) => sum + item.floored, 0);
  const deficit = 100 - baseSum;

  const ranked = [...items].sort((a, b) => {
    if (Math.abs(b.remainder - a.remainder) > 1e-12) {
      return b.remainder - a.remainder;
    }
    if (b.amount !== a.amount) return b.amount - a.amount;
    return a.index - b.index;
  });

  const out = items.map((item) => item.floored);
  for (let i = 0; i < deficit && i < ranked.length; i++) {
    out[ranked[i].index] += 1;
  }
  return out;
}

function resolveSubBucketTarget(
  categoryId: string,
  byId: Map<string, CategoryRow>,
): { key: string; label: string } | null {
  const chain: CategoryRow[] = [];
  const seen = new Set<string>();
  let current = byId.get(categoryId);

  while (current && !seen.has(current.id)) {
    if (current.deleted_at !== null) return null;
    seen.add(current.id);
    chain.unshift(current);
    current = current.parent_id ? byId.get(current.parent_id) : undefined;
  }

  // Missing category or broken ancestor link -> exclude safely.
  if (chain.length === 0 || chain[0].parent_id !== null) {
    return null;
  }

  const root = chain[0];
  if (root.kind === "expenses") {
    if (chain.length === 1) {
      return { key: root.id, label: "Expenses (General)" };
    }
    const subBucket = chain[1];
    return { key: subBucket.id, label: subBucket.name };
  }

  if (chain.length === 1) {
    return { key: root.id, label: root.name };
  }
  const child = chain[1];
  return { key: child.id, label: `${root.name} › ${child.name}` };
}

/**
 * Builds the monthly spending breakdown across Expenses sub-buckets:
 * - Excludes soft-deleted/missing categories (and children of deleted parents).
 * - Keeps top 6 regular sub-buckets by amount and groups the rest into "Other".
 * - Separates emergency-fund spending into its own "Emergency Fund" slice.
 * - Guarantees displayed integer percentages add up to 100%.
 */
export function buildSpendingBreakdown(
  spendRows: MonthCategorySpendRow[],
  categories: CategoryRow[],
): SpendingBreakdown {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const regularMap = new Map<string, { key: string; label: string; amountPaise: number }>();
  let emergencyTotalPaise = 0;

  for (const row of spendRows) {
    const target = resolveSubBucketTarget(row.category_id, byId);
    if (!target) continue;

    const regular = Math.max(0, Number(row.regular_spend_paise ?? 0));
    const emergency = Math.max(0, Number(row.emergency_spend_paise ?? 0));

    if (regular > 0) {
      const prev = regularMap.get(target.key);
      if (prev) {
        prev.amountPaise += regular;
      } else {
        regularMap.set(target.key, {
          key: target.key,
          label: target.label,
          amountPaise: regular,
        });
      }
    }

    if (emergency > 0) {
      emergencyTotalPaise += emergency;
    }
  }

  const sortedRegular = Array.from(regularMap.values()).sort((a, b) => {
    if (b.amountPaise !== a.amountPaise) return b.amountPaise - a.amountPaise;
    return a.label.localeCompare(b.label);
  });

  const regularTotalPaise = sortedRegular.reduce((sum, item) => sum + item.amountPaise, 0);
  const totalPaise = regularTotalPaise + emergencyTotalPaise;

  if (totalPaise <= 0) {
    return {
      totalPaise: 0,
      regularTotalPaise: 0,
      emergencyTotalPaise: 0,
      emergencyPercent: 0,
      slices: [],
    };
  }

  const topRegular = sortedRegular.slice(0, MAX_TOP_SLICES);
  const overflowRegular = sortedRegular.slice(MAX_TOP_SLICES);

  const rawSlices: Omit<SpendingSlice, "percent">[] = topRegular.map((item, idx) => ({
    key: item.key,
    label: item.label,
    kind: "category",
    amountPaise: item.amountPaise,
    color: REGULAR_SLICE_COLORS[idx % REGULAR_SLICE_COLORS.length],
  }));

  if (overflowRegular.length > 0) {
    const otherAmount = overflowRegular.reduce((sum, item) => sum + item.amountPaise, 0);
    rawSlices.push({
      key: "__other__",
      label: "Other",
      kind: "other",
      amountPaise: otherAmount,
      color: OTHER_SLICE_COLOR,
      groupedCount: overflowRegular.length,
    });
  }

  if (emergencyTotalPaise > 0) {
    rawSlices.push({
      key: "__emergency__",
      label: "Emergency Fund",
      kind: "emergency",
      amountPaise: emergencyTotalPaise,
      color: EMERGENCY_SLICE_COLOR,
    });
  }

  const percentages = allocateRoundedPercentages(rawSlices.map((s) => s.amountPaise));
  const slices: SpendingSlice[] = rawSlices.map((slice, idx) => ({
    ...slice,
    percent: percentages[idx] ?? 0,
  }));

  const emergencySlice = slices.find((s) => s.kind === "emergency");

  return {
    totalPaise,
    regularTotalPaise,
    emergencyTotalPaise,
    emergencyPercent: emergencySlice?.percent ?? 0,
    slices,
  };
}
