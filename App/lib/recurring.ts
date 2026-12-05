import { daysInMonth } from "@/lib/calendar";
import { firstOfMonthIST, shiftMonth, todayIST } from "@/lib/dates";
import { parseRupees } from "@/lib/money";
import { LIMITS, type RecurringRuleRow } from "@/lib/types";
import { cleanText, isUuid, validateDate, type Validated } from "@/lib/validation";

const SHORT_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export interface RecurringRuleInput {
  name: string;
  amount: string;
  category_id: string;
  payment_method: string;
  day_of_month: string | number;
  start_date?: string;
  end_date?: string;
  is_active?: boolean;
}

export interface RecurringRuleValues {
  name: string;
  amount_paise: number;
  category_id: string;
  payment_method: string | null;
  day_of_month: number;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
}

export interface UpcomingBillItem {
  ruleId: string;
  name: string;
  amountPaise: number;
  dueDate: string; // YYYY-MM-DD
  dueLabel: string; // e.g. "4 Dec"
  categoryId: string;
  paymentMethod: string | null;
}

export type MonthRecurringSummary =
  | {
      kind: "closed";
      bills: [];
      totalPaise: 0;
      netSpendablePaise: null;
    }
  | {
      kind: "future";
      bills: UpcomingBillItem[];
      totalPaise: number;
      netSpendablePaise: null;
    }
  | {
      kind: "current";
      bills: UpcomingBillItem[];
      totalPaise: number;
      netSpendablePaise: number;
    };

export interface PostedRecurringOccurrence {
  recurring_rule_id: string;
  recurring_due_date: string; // YYYY-MM-DD
  deleted_at: string | null;
  amount_paise: number;
  entry_date: string;
}

/**
 * Resolves a rule's scheduled due date for a given `YYYY-MM` month, clamping
 * days 29-31 to the actual last day of that month (handling leap years).
 */
export function clampedDueDateForMonth(month: string, dayOfMonth: number): string {
  const maxDay = daysInMonth(month);
  const clampedDay = Math.min(maxDay, Math.max(1, Math.trunc(dayOfMonth)));
  return `${month}-${String(clampedDay).padStart(2, "0")}`;
}

/** Formats "2026-12-04" as "4 Dec". */
export function formatShortDayMonth(dateStr: string): string {
  const [, mStr, dStr] = dateStr.split("-");
  const day = Number(dStr);
  const mon = SHORT_MONTHS[Number(mStr) - 1] ?? "";
  return `${day} ${mon}`;
}

/** Key identifying one rule's slot inside a calendar month: `${ruleId}:${YYYY-MM}`. */
export function ruleMonthKey(ruleId: string, month: string): string {
  return `${ruleId}:${month}`;
}

/**
 * Validates recurring rule form/action input.
 * - `start_date` defaults to `today` when blank.
 * - On create (`requireStartOnOrAfterToday`), `start_date` cannot be earlier than `today`
 *   so a brand-new rule never back-posts past months or earlier days of the current month.
 */
export function validateRecurringRuleInput(
  input: RecurringRuleInput,
  options?: {
    today?: string;
    requireStartOnOrAfterToday?: boolean;
    minStartDate?: string;
  },
): Validated<RecurringRuleValues> {
  const today = options?.today ?? todayIST();

  const name = cleanText(input?.name, LIMITS.recurringName, "Bill name", true);
  if (!name.ok) return name;

  const amount = parseRupees(input?.amount ?? "");
  if (!amount.ok) return { ok: false, error: amount.error };

  if (!isUuid(input?.category_id)) {
    return { ok: false, error: "Choose a spending sub-bucket." };
  }

  const paymentMethod = cleanText(
    input?.payment_method,
    LIMITS.paymentMethod,
    "Payment method",
    false,
  );
  if (!paymentMethod.ok) return paymentMethod;

  const rawDay =
    typeof input?.day_of_month === "number"
      ? input.day_of_month
      : Number(String(input?.day_of_month ?? "").trim());
  if (!Number.isInteger(rawDay) || rawDay < 1 || rawDay > 31) {
    return { ok: false, error: "Due day must be a whole number between 1 and 31." };
  }

  const startRaw = (input?.start_date ?? "").trim();
  const startRes = validateDate(startRaw || today);
  if (!startRes.ok) return { ok: false, error: "Enter a valid start date." };

  if (options?.requireStartOnOrAfterToday && startRes.value < today) {
    return {
      ok: false,
      error: "Start date cannot be in the past. New rules only apply from today onwards.",
    };
  }
  if (options?.minStartDate && startRes.value < options.minStartDate) {
    return {
      ok: false,
      error: `Start date cannot be moved earlier than ${options.minStartDate}.`,
    };
  }

  let endDate: string | null = null;
  const endRaw = (input?.end_date ?? "").trim();
  if (endRaw !== "") {
    const endRes = validateDate(endRaw);
    if (!endRes.ok) return { ok: false, error: "Enter a valid end date." };
    if (endRes.value < startRes.value) {
      return { ok: false, error: "End date cannot be earlier than the start date." };
    }
    endDate = endRes.value;
  }

  return {
    ok: true,
    value: {
      name: name.value as string,
      amount_paise: amount.paise,
      category_id: input.category_id,
      payment_method: paymentMethod.value,
      day_of_month: rawDay,
      start_date: startRes.value,
      end_date: endDate,
      is_active: input?.is_active !== false,
    },
  };
}

/**
 * Pure reference computation of which missed/due occurrences up to `today`
 * would be auto-posted by `public.post_due_recurring_bills(p_today)`.
 */
export function computeCatchUpDueDates(params: {
  rules: readonly Pick<
    RecurringRuleRow,
    | "id"
    | "name"
    | "amount_paise"
    | "category_id"
    | "payment_method"
    | "day_of_month"
    | "start_date"
    | "end_date"
    | "is_active"
    | "deleted_at"
  >[];
  trackingStartMonth: string | null | undefined;
  today: string; // YYYY-MM-DD (Asia/Kolkata)
  existingOccurrences: readonly Pick<
    PostedRecurringOccurrence,
    "recurring_rule_id" | "recurring_due_date"
  >[];
  eligibleCategoryIds?: ReadonlySet<string>;
}): { ruleId: string; dueDate: string; name: string; amountPaise: number; categoryId: string; paymentMethod: string | null }[] {
  const trackingStart = firstOfMonthIST(params.trackingStartMonth);
  if (!trackingStart) return [];

  // Track exact (rule_id, due_date) pairs AND calendar months per rule,
  // including soft-deleted posted bills so deleted entries never repost.
  const exactKeys = new Set<string>();
  const ruleMonthKeys = new Set<string>();
  for (const occ of params.existingOccurrences) {
    exactKeys.add(`${occ.recurring_rule_id}:${occ.recurring_due_date}`);
    ruleMonthKeys.add(ruleMonthKey(occ.recurring_rule_id, occ.recurring_due_date.slice(0, 7)));
  }

  const toPost: {
    ruleId: string;
    dueDate: string;
    name: string;
    amountPaise: number;
    categoryId: string;
    paymentMethod: string | null;
  }[] = [];

  for (const rule of params.rules) {
    if (!rule.is_active || rule.deleted_at !== null) continue;
    if (params.eligibleCategoryIds && !params.eligibleCategoryIds.has(rule.category_id)) continue;

    const lastDate =
      rule.end_date && rule.end_date < params.today ? rule.end_date : params.today;
    if (lastDate < rule.start_date || lastDate < trackingStart) continue;

    const startMonth = rule.start_date.slice(0, 7);
    const trackMonth = trackingStart.slice(0, 7);
    let cursorMonth = startMonth > trackMonth ? startMonth : trackMonth;
    const lastMonth = lastDate.slice(0, 7);

    while (cursorMonth <= lastMonth) {
      const dueDate = clampedDueDateForMonth(cursorMonth, rule.day_of_month);
      if (dueDate >= trackingStart && dueDate >= rule.start_date && dueDate <= lastDate) {
        const rmKey = ruleMonthKey(rule.id, cursorMonth);
        const exactKey = `${rule.id}:${dueDate}`;
        if (!ruleMonthKeys.has(rmKey) && !exactKeys.has(exactKey)) {
          ruleMonthKeys.add(rmKey);
          exactKeys.add(exactKey);
          toPost.push({
            ruleId: rule.id,
            dueDate,
            name: rule.name,
            amountPaise: rule.amount_paise,
            categoryId: rule.category_id,
            paymentMethod: rule.payment_method,
          });
        }
      }
      cursorMonth = shiftMonth(cursorMonth, 1);
    }
  }

  return toPost;
}

/**
 * Stateful pure simulator for testing idempotency and soft-delete non-reposting
 * across repeated calls.
 */
export function simulateCatchUpPost(
  params: Omit<Parameters<typeof computeCatchUpDueDates>[0], "existingOccurrences"> & {
    ledger: PostedRecurringOccurrence[];
  },
): { inserted: PostedRecurringOccurrence[]; skipped: number } {
  const due = computeCatchUpDueDates({
    rules: params.rules,
    trackingStartMonth: params.trackingStartMonth,
    today: params.today,
    existingOccurrences: params.ledger,
    eligibleCategoryIds: params.eligibleCategoryIds,
  });

  const existingPairs = new Set(
    params.ledger.map((occ) => `${occ.recurring_rule_id}:${occ.recurring_due_date}`),
  );

  const inserted: PostedRecurringOccurrence[] = [];
  let skipped = 0;
  for (const item of due) {
    const pairKey = `${item.ruleId}:${item.dueDate}`;
    if (existingPairs.has(pairKey)) {
      skipped++;
      continue;
    }
    existingPairs.add(pairKey);
    const row: PostedRecurringOccurrence = {
      recurring_rule_id: item.ruleId,
      recurring_due_date: item.dueDate,
      deleted_at: null,
      amount_paise: item.amountPaise,
      entry_date: item.dueDate,
    };
    params.ledger.push(row);
    inserted.push(row);
  }
  return { inserted, skipped };
}

/**
 * Returns the next upcoming due date (YYYY-MM-DD) for displaying in the Recurring rules list,
 * or null if the rule is paused, deleted, or ended.
 */
export function getNextDueDate(
  rule: Pick<RecurringRuleRow, "id" | "day_of_month" | "start_date" | "end_date" | "is_active" | "deleted_at">,
  today: string = todayIST(),
  postedRuleMonthKeys: ReadonlySet<string> = new Set(),
): string | null {
  if (!rule.is_active || rule.deleted_at !== null) return null;

  const anchor = rule.start_date > today ? rule.start_date : today;
  if (rule.end_date && anchor > rule.end_date) return null;

  let month = anchor.slice(0, 7);
  // Check current anchor month and up to 13 months ahead to skip posted/already-clamped months cleanly.
  for (let i = 0; i < 14; i++) {
    const candidate = clampedDueDateForMonth(month, rule.day_of_month);
    if (rule.end_date && candidate > rule.end_date) return null;
    if (
      candidate >= anchor &&
      candidate >= rule.start_date &&
      !postedRuleMonthKeys.has(ruleMonthKey(rule.id, month))
    ) {
      return candidate;
    }
    month = shiftMonth(month, 1);
  }
  return null;
}

/**
 * Computes upcoming (unposted) recurring bills for `month` and Net Spendable
 * (`safeToSpendPaise - upcomingBillsTotalPaise`) without double-counting already-posted bills.
 */
export function computeMonthRecurringSummary(params: {
  month: string; // YYYY-MM
  today?: string; // YYYY-MM-DD
  trackingStartMonth: string | null | undefined;
  safeToSpendPaise: number;
  rules: readonly Pick<
    RecurringRuleRow,
    | "id"
    | "name"
    | "amount_paise"
    | "category_id"
    | "payment_method"
    | "day_of_month"
    | "start_date"
    | "end_date"
    | "is_active"
    | "deleted_at"
  >[];
  postedRuleMonthKeys: ReadonlySet<string> | readonly string[];
  includeDueTodayIfUnposted?: boolean;
}): MonthRecurringSummary {
  const today = params.today ?? todayIST();
  const currentMonth = today.slice(0, 7);

  if (params.month < currentMonth) {
    return { kind: "closed", bills: [], totalPaise: 0, netSpendablePaise: null };
  }

  const postedSet =
    params.postedRuleMonthKeys instanceof Set
      ? params.postedRuleMonthKeys
      : new Set(params.postedRuleMonthKeys);

  const trackingFirst = firstOfMonthIST(params.trackingStartMonth);
  const isFutureMonth = params.month > currentMonth;

  const bills: UpcomingBillItem[] = [];
  for (const rule of params.rules) {
    if (!rule.is_active || rule.deleted_at !== null) continue;

    const dueDate = clampedDueDateForMonth(params.month, rule.day_of_month);
    if (dueDate < rule.start_date) continue;
    if (rule.end_date && dueDate > rule.end_date) continue;
    if (trackingFirst && dueDate < trackingFirst) continue;

    if (!isFutureMonth) {
      // Never double-count bills already posted in this calendar month (including soft-deleted ones).
      if (postedSet.has(ruleMonthKey(rule.id, params.month))) continue;

      // For current month after catch-up, only bills strictly after today remain unposted.
      // Read-only auditor view may pass includeDueTodayIfUnposted=true in case customer hasn't loaded yet today.
      const stillUpcoming = params.includeDueTodayIfUnposted
        ? dueDate >= today
        : dueDate > today;
      if (!stillUpcoming) continue;
    }

    bills.push({
      ruleId: rule.id,
      name: rule.name,
      amountPaise: Number(rule.amount_paise),
      dueDate,
      dueLabel: formatShortDayMonth(dueDate),
      categoryId: rule.category_id,
      paymentMethod: rule.payment_method,
    });
  }

  bills.sort((a, b) => {
    if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    return a.name.localeCompare(b.name);
  });

  const totalPaise = bills.reduce((sum, b) => sum + b.amountPaise, 0);

  if (isFutureMonth) {
    return {
      kind: "future",
      bills,
      totalPaise,
      netSpendablePaise: null,
    };
  }

  return {
    kind: "current",
    bills,
    totalPaise,
    netSpendablePaise: params.safeToSpendPaise - totalPaise,
  };
}
