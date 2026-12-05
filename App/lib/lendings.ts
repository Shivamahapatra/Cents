import { firstOfMonthIST, monthBounds, monthLabel, todayIST } from "@/lib/dates";
import { formatRupees, parseRupees } from "@/lib/money";
import { LIMITS, type BalanceSummaryRow, type LendingDirection, type LendingRow } from "@/lib/types";
import { cleanText, validateDate, type Validated } from "@/lib/validation";

const SHORT_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const DAY_MS = 24 * 60 * 60 * 1000;

export interface LendingInput {
  direction: string;
  person_name: string;
  amount: string;
  entry_date: string;
  due_date?: string;
  note?: string;
}

export interface LendingValues {
  direction: LendingDirection;
  person_name: string;
  amount_paise: number;
  entry_date: string;
  due_date: string | null;
  note: string | null;
}

export interface PersonLendingSummary {
  key: string;
  displayName: string;
  owedToMePaise: number;
  iOwePaise: number;
  netPaise: number; // positive = owes you; negative = you owe them
  summaryLabel: string;
}

export interface LendingTotalsSummary {
  totalOwedToMePaise: number;
  totalIOwePaise: number;
  netPositionPaise: number;
  openLent: LendingRow[];
  openBorrowed: LendingRow[];
  settled: LendingRow[];
  byPerson: PersonLendingSummary[];
}

export interface MonthLendingFlowSummary {
  month: string;
  lentOutPaise: number;
  borrowedInPaise: number;
  lentRepaidPaise: number;
  borrowedRepaidPaise: number;
  netCashFlowPaise: number;
  eventCount: number;
}

export interface BorrowedDueItem {
  id: string;
  personName: string;
  amountPaise: number;
  dueDate: string | null;
  dueLabel: string;
  isOverdue: boolean;
  overdueDays: number;
}

export interface MonthBorrowedDuesSummary {
  dueItems: BorrowedDueItem[];
  totalDuePaise: number;
  undatedItems: BorrowedDueItem[];
  undatedTotalPaise: number;
}

function formatShortDayMon(dateStr: string): string {
  const [, mStr, dStr] = dateStr.split("-");
  const day = Number(dStr);
  const mon = SHORT_MONTHS[Number(mStr) - 1] ?? "";
  return `${day} ${mon}`;
}

function dateDiffDays(earlierDate: string, laterDate: string): number {
  const [y1, m1, d1] = earlierDate.split("-").map(Number);
  const [y2, m2, d2] = laterDate.split("-").map(Number);
  return Math.max(
    0,
    Math.floor((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / DAY_MS),
  );
}

/**
 * Validates lending/borrowing input and rejects entry dates before the customer's
 * tracking_start_month with a friendly message.
 */
export function validateLendingInput(
  input: LendingInput,
  options?: {
    trackingStartMonth?: string | null;
    today?: string;
  },
): Validated<LendingValues> {
  if (input?.direction !== "lent" && input?.direction !== "borrowed") {
    return { ok: false, error: "Choose whether you lent or borrowed." };
  }

  const person = cleanText(input?.person_name, LIMITS.personName, "Person name", true);
  if (!person.ok) return person;

  const amount = parseRupees(input?.amount ?? "");
  if (!amount.ok) return { ok: false, error: amount.error };

  const today = options?.today ?? todayIST();
  const entryRaw = (input?.entry_date ?? "").trim() || today;
  const entryDate = validateDate(entryRaw);
  if (!entryDate.ok) return entryDate;

  const trackingFirst = firstOfMonthIST(options?.trackingStartMonth);
  if (trackingFirst && entryDate.value < trackingFirst) {
    return {
      ok: false,
      error: `Date cannot be before your tracking start month (${monthLabel(trackingFirst.slice(0, 7))}).`,
    };
  }

  let dueDate: string | null = null;
  const dueRaw = (input?.due_date ?? "").trim();
  if (dueRaw !== "") {
    const dueRes = validateDate(dueRaw);
    if (!dueRes.ok) return { ok: false, error: "Enter a valid due date." };
    if (dueRes.value < entryDate.value) {
      return { ok: false, error: "Due date cannot be earlier than the entry date." };
    }
    dueDate = dueRes.value;
  }

  const note = cleanText(input?.note, LIMITS.note, "Note", false);
  if (!note.ok) return note;

  return {
    ok: true,
    value: {
      direction: input.direction,
      person_name: person.value as string,
      amount_paise: amount.paise,
      entry_date: entryDate.value,
      due_date: dueDate,
      note: note.value,
    },
  };
}

/**
 * Returns positive elapsed days past `due_date` when an item is open and overdue
 * as of `today` (YYYY-MM-DD in Asia/Kolkata). Returns 0 otherwise.
 */
export function getOverdueDays(
  row: Pick<LendingRow, "status" | "due_date" | "deleted_at">,
  today: string = todayIST(),
): number {
  if (row.deleted_at !== null || row.status !== "open" || !row.due_date) {
    return 0;
  }
  if (row.due_date >= today) return 0;
  return dateDiffDays(row.due_date, today);
}

/**
 * Summarizes totals ("They owe me", "I owe them", net position), splits open/settled lists,
 * and groups open loans by person name (case-insensitive) with clear net phrasing.
 */
export function computeLendingTotalsAndPeople(
  rows: readonly LendingRow[],
): LendingTotalsSummary {
  const active = rows.filter((r) => r.deleted_at === null);
  const openLent: LendingRow[] = [];
  const openBorrowed: LendingRow[] = [];
  const settled: LendingRow[] = [];

  let totalOwedToMePaise = 0;
  let totalIOwePaise = 0;

  const peopleMap = new Map<
    string,
    { displayName: string; owedToMePaise: number; iOwePaise: number }
  >();

  for (const row of active) {
    if (row.status === "settled") {
      settled.push(row);
      continue;
    }

    const amt = Number(row.amount_paise);
    const key = row.person_name.trim().toLowerCase();
    const person = peopleMap.get(key) ?? {
      displayName: row.person_name.trim(),
      owedToMePaise: 0,
      iOwePaise: 0,
    };

    if (row.direction === "lent") {
      openLent.push(row);
      totalOwedToMePaise += amt;
      person.owedToMePaise += amt;
    } else {
      openBorrowed.push(row);
      totalIOwePaise += amt;
      person.iOwePaise += amt;
    }
    peopleMap.set(key, person);
  }

  const byPerson: PersonLendingSummary[] = Array.from(peopleMap.entries())
    .map(([key, p]) => {
      const netPaise = p.owedToMePaise - p.iOwePaise;
      const summaryLabel =
        netPaise > 0
          ? `${p.displayName} owes you ${formatRupees(netPaise)}`
          : netPaise < 0
          ? `You owe ${p.displayName} ${formatRupees(Math.abs(netPaise))}`
          : `${p.displayName}: settled even`;
      return {
        key,
        displayName: p.displayName,
        owedToMePaise: p.owedToMePaise,
        iOwePaise: p.iOwePaise,
        netPaise,
        summaryLabel,
      };
    })
    .sort((a, b) => Math.abs(b.netPaise) - Math.abs(a.netPaise) || a.displayName.localeCompare(b.displayName));

  return {
    totalOwedToMePaise,
    totalIOwePaise,
    netPositionPaise: totalOwedToMePaise - totalIOwePaise,
    openLent,
    openBorrowed,
    settled,
    byPerson,
  };
}

/**
 * Computes monthly lending cash flows matching `balance_summary`:
 *   - lent on entry_date: money leaves balance (-amount)
 *   - borrowed on entry_date: money enters balance (+amount)
 *   - settled lent on settled_date: money returns (+amount)
 *   - settled borrowed on settled_date: money leaves (-amount)
 */
export function computeMonthLendingFlow(
  rows: readonly Pick<
    LendingRow,
    "direction" | "amount_paise" | "entry_date" | "status" | "settled_date" | "deleted_at"
  >[],
  month: string,
): MonthLendingFlowSummary {
  const { start, end } = monthBounds(month);
  let lentOutPaise = 0;
  let borrowedInPaise = 0;
  let lentRepaidPaise = 0;
  let borrowedRepaidPaise = 0;
  let eventCount = 0;

  for (const row of rows) {
    if (row.deleted_at !== null) continue;
    const amt = Number(row.amount_paise);

    if (row.entry_date >= start && row.entry_date < end) {
      eventCount++;
      if (row.direction === "lent") lentOutPaise += amt;
      else borrowedInPaise += amt;
    }

    if (
      row.status === "settled" &&
      row.settled_date &&
      row.settled_date >= start &&
      row.settled_date < end
    ) {
      eventCount++;
      if (row.direction === "lent") lentRepaidPaise += amt;
      else borrowedRepaidPaise += amt;
    }
  }

  return {
    month,
    lentOutPaise,
    borrowedInPaise,
    lentRepaidPaise,
    borrowedRepaidPaise,
    netCashFlowPaise: borrowedInPaise + lentRepaidPaise - lentOutPaise - borrowedRepaidPaise,
    eventCount,
  };
}

/**
 * Computes open borrowed commitments to subtract in Net Spendable:
 * - Current month: includes open 'borrowed' due in the remainder of this month AND any open
 *   overdue 'borrowed' items (already past due, still owed). Open 'borrowed' items without a
 *   due_date go into `undatedItems` (displayed as a note, NOT subtracted).
 * - Open 'lent' items (money owed to me) are NEVER counted as spendable until settled.
 * - Closed months return empty; future months project open borrowed items with due dates in that month.
 */
export function computeMonthBorrowedDues(params: {
  rows: readonly LendingRow[];
  month: string; // YYYY-MM
  today?: string; // YYYY-MM-DD (Asia/Kolkata)
}): MonthBorrowedDuesSummary {
  const today = params.today ?? todayIST();
  const currentMonth = today.slice(0, 7);

  if (params.month < currentMonth) {
    return { dueItems: [], totalDuePaise: 0, undatedItems: [], undatedTotalPaise: 0 };
  }

  const { start: monthStart, end: monthEnd } = monthBounds(params.month);
  const isFuture = params.month > currentMonth;

  const dueItems: BorrowedDueItem[] = [];
  const undatedItems: BorrowedDueItem[] = [];

  for (const row of params.rows) {
    if (row.deleted_at !== null || row.status !== "open" || row.direction !== "borrowed") {
      continue;
    }

    const amt = Number(row.amount_paise);

    if (!row.due_date) {
      if (!isFuture) {
        undatedItems.push({
          id: row.id,
          personName: row.person_name,
          amountPaise: amt,
          dueDate: null,
          dueLabel: "Undated",
          isOverdue: false,
          overdueDays: 0,
        });
      }
      continue;
    }

    if (isFuture) {
      if (row.due_date >= monthStart && row.due_date < monthEnd) {
        dueItems.push({
          id: row.id,
          personName: row.person_name,
          amountPaise: amt,
          dueDate: row.due_date,
          dueLabel: formatShortDayMon(row.due_date),
          isOverdue: false,
          overdueDays: 0,
        });
      }
      continue;
    }

    // Current month: overdue (< today) OR remaining in current month ([today, monthEnd))
    if (row.due_date < monthEnd) {
      const overdueDays = row.due_date < today ? dateDiffDays(row.due_date, today) : 0;
      const isOverdue = overdueDays > 0;
      dueItems.push({
        id: row.id,
        personName: row.person_name,
        amountPaise: amt,
        dueDate: row.due_date,
        dueLabel: formatShortDayMon(row.due_date),
        isOverdue,
        overdueDays,
      });
    }
  }

  dueItems.sort((a, b) => {
    if ((a.dueDate ?? "") !== (b.dueDate ?? "")) {
      return (a.dueDate ?? "").localeCompare(b.dueDate ?? "");
    }
    return a.personName.localeCompare(b.personName);
  });
  undatedItems.sort((a, b) => b.amountPaise - a.amountPaise || a.personName.localeCompare(b.personName));

  return {
    dueItems,
    totalDuePaise: dueItems.reduce((sum, item) => sum + item.amountPaise, 0),
    undatedItems,
    undatedTotalPaise: undatedItems.reduce((sum, item) => sum + item.amountPaise, 0),
  };
}

/**
 * Warns (without blocking) when saving a "lent" entry would reduce total or usable balance
 * below the user's configured safety floor.
 */
export function wouldLentBreachFloor(params: {
  direction: LendingDirection;
  amountPaise: number;
  netBalanceDeltaPaise?: number;
  summary: Pick<BalanceSummaryRow, "total_paise" | "usable_paise" | "floor_paise"> | null;
}): {
  warns: boolean;
  projectedTotalPaise: number;
  projectedUsablePaise: number;
  floorPaise: number;
} {
  if (!params.summary || params.direction !== "lent" || params.amountPaise <= 0) {
    return {
      warns: false,
      projectedTotalPaise: params.summary?.total_paise ?? 0,
      projectedUsablePaise: params.summary?.usable_paise ?? 0,
      floorPaise: params.summary?.floor_paise ?? 0,
    };
  }

  const outflow = params.netBalanceDeltaPaise ?? params.amountPaise;
  if (outflow <= 0) {
    return {
      warns: false,
      projectedTotalPaise: params.summary.total_paise,
      projectedUsablePaise: params.summary.usable_paise,
      floorPaise: params.summary.floor_paise,
    };
  }

  const projectedTotalPaise = params.summary.total_paise - outflow;
  const projectedUsablePaise = params.summary.usable_paise - outflow;
  const warns =
    projectedTotalPaise < params.summary.floor_paise ||
    projectedUsablePaise < params.summary.floor_paise;

  return {
    warns,
    projectedTotalPaise,
    projectedUsablePaise,
    floorPaise: params.summary.floor_paise,
  };
}
