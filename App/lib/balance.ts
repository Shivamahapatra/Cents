import { daysInMonth } from "@/lib/calendar";
import { monthBounds, todayIST } from "@/lib/dates";
import type { BalanceSummaryRow } from "@/lib/types";

export interface BalanceIncomeEntry {
  entryDate: string; // YYYY-MM-DD
  amountPaise: number;
  tdsPaise?: number;
  deleted?: boolean;
}

export interface BalanceTransactionEntry {
  entryDate: string; // YYYY-MM-DD
  amountPaise: number;
  fromEmergency?: boolean;
  deleted?: boolean;
}

export interface BalanceLendingEntry {
  direction: "lent" | "borrowed";
  amountPaise: number;
  entryDate: string; // YYYY-MM-DD
  status: "open" | "settled";
  settledDate?: string | null;
  deleted?: boolean;
}

export interface ComputeMonthBalanceInput {
  month: string; // YYYY-MM
  trackingStartMonth: string; // YYYY-MM
  initialOpeningPaise: number;
  emergencyTargetPaise: number;
  today: string; // YYYY-MM-DD (Asia/Kolkata)
  income: readonly BalanceIncomeEntry[];
  transactions: readonly BalanceTransactionEntry[];
  lendings?: readonly BalanceLendingEntry[];
}

export interface ComputedMonthBalance {
  month: string;
  monthStart: string;
  trackingStart: string;
  monthClosed: boolean;
  isCarriedOver: boolean;
  monthOpeningPaise: number;
  monthIncomePaise: number;
  monthSpendPaise: number;
  monthEmergencyPaise: number;
  monthLendingNetPaise: number;
  totalPaise: number;
  reservePaise: number;
  usablePaise: number;
}

/**
 * Returns the viewed month's opening balance in paise.
 * Uses `summary.month_opening_paise` from migration 00014 when present, and
 * falls back to the exact algebraic identity before 00014 is applied.
 */
export function resolveMonthOpeningPaise(
  summary: Pick<
    BalanceSummaryRow,
    | "month_opening_paise"
    | "total_paise"
    | "month_income_paise"
    | "month_spend_paise"
    | "month_emergency_paise"
  >,
): number {
  if (typeof summary.month_opening_paise === "number" && Number.isFinite(summary.month_opening_paise)) {
    return summary.month_opening_paise;
  }
  return (
    summary.total_paise -
    summary.month_income_paise +
    summary.month_spend_paise +
    summary.month_emergency_paise
  );
}

/** True when the viewed month is strictly after the customer's tracking start month. */
export function isCarriedOverMonth(
  summary: Pick<BalanceSummaryRow, "month_start" | "tracking_start">,
): boolean {
  return summary.month_start.slice(0, 7) > summary.tracking_start.slice(0, 7);
}

/**
 * Pure reference computation matching `public.balance_summary` carry-over and
 * automatic month-end emergency reserve refill semantics.
 */
export function computeMonthBalanceCarryOver(
  input: ComputeMonthBalanceInput,
): ComputedMonthBalance | null {
  if (input.month < input.trackingStartMonth) {
    return null;
  }

  const trackingStartDate = `${input.trackingStartMonth}-01`;
  const { start: monthStart, end: monthEnd } = monthBounds(input.month);

  let incAll = 0;
  let incM = 0;
  for (const row of input.income) {
    if (row.deleted) continue;
    if (row.entryDate < trackingStartDate || row.entryDate >= monthEnd) continue;
    const net = row.amountPaise - (row.tdsPaise ?? 0);
    incAll += net;
    if (row.entryDate >= monthStart) {
      incM += net;
    }
  }

  let spendAll = 0;
  let spendM = 0;
  let emgM = 0;
  for (const row of input.transactions) {
    if (row.deleted) continue;
    if (row.entryDate < trackingStartDate || row.entryDate >= monthEnd) continue;
    spendAll += row.amountPaise;
    if (row.entryDate >= monthStart) {
      if (row.fromEmergency) {
        emgM += row.amountPaise;
      } else {
        spendM += row.amountPaise;
      }
    }
  }

  let lendAll = 0;
  let lendM = 0;
  for (const row of input.lendings ?? []) {
    if (row.deleted) continue;
    if (row.entryDate >= trackingStartDate && row.entryDate < monthEnd) {
      const flow = row.direction === "borrowed" ? row.amountPaise : -row.amountPaise;
      lendAll += flow;
      if (row.entryDate >= monthStart) {
        lendM += flow;
      }
    }
    if (
      row.status === "settled" &&
      row.settledDate &&
      row.settledDate >= trackingStartDate &&
      row.settledDate < monthEnd
    ) {
      const settleFlow = row.direction === "lent" ? row.amountPaise : -row.amountPaise;
      lendAll += settleFlow;
      if (row.settledDate >= monthStart) {
        lendM += settleFlow;
      }
    }
  }

  const monthOpeningPaise =
    input.initialOpeningPaise + (incAll - incM) - (spendAll - (spendM + emgM)) + (lendAll - lendM);
  const totalPaise = input.initialOpeningPaise + incAll - spendAll + lendAll;
  const monthClosed = monthEnd <= input.today;
  const reservePaise = monthClosed
    ? input.emergencyTargetPaise
    : Math.max(input.emergencyTargetPaise - emgM, 0);
  const usablePaise = totalPaise - reservePaise;

  return {
    month: input.month,
    monthStart,
    trackingStart: trackingStartDate,
    monthClosed,
    isCarriedOver: input.month > input.trackingStartMonth,
    monthOpeningPaise,
    monthIncomePaise: incM,
    monthSpendPaise: spendM,
    monthEmergencyPaise: emgM,
    monthLendingNetPaise: lendM,
    totalPaise,
    reservePaise,
    usablePaise,
  };
}

export type SafeToSpendDailyResult =
  | {
      kind: "active";
      daysLeft: number;
      safeToSpendPaise: number;
      perDayPaise: number;
    }
  | {
      kind: "at_or_below_floor";
      daysLeft: number;
      safeToSpendPaise: number;
      perDayPaise: 0;
    }
  | { kind: "closed" }
  | { kind: "future" };

/**
 * Computes daily safe-to-spend allowance for the viewed month using Asia/Kolkata dates.
 * Rounds DOWN to whole rupees so the daily number is never optimistic.
 */
export function computeSafeToSpendPerDay(params: {
  month: string; // YYYY-MM
  safeToSpendPaise: number;
  today?: string; // YYYY-MM-DD (defaults to todayIST())
}): SafeToSpendDailyResult {
  const today = params.today ?? todayIST();
  const currentMonth = today.slice(0, 7);

  if (params.month < currentMonth) {
    return { kind: "closed" };
  }
  if (params.month > currentMonth) {
    return { kind: "future" };
  }

  const totalDays = daysInMonth(params.month);
  const todayDay = Math.min(totalDays, Math.max(1, Number(today.slice(8, 10))));
  const daysLeft = Math.max(1, totalDays - todayDay + 1);

  if (params.safeToSpendPaise <= 0) {
    return {
      kind: "at_or_below_floor",
      daysLeft,
      safeToSpendPaise: params.safeToSpendPaise,
      perDayPaise: 0,
    };
  }

  const perDayPaise = Math.floor(params.safeToSpendPaise / daysLeft / 100) * 100;
  return {
    kind: "active",
    daysLeft,
    safeToSpendPaise: params.safeToSpendPaise,
    perDayPaise,
  };
}
