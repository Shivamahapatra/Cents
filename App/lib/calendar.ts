// Calendar computation helpers. All dates and month boundaries operate in Asia/Kolkata (IST).
// Monday is day 0 of the week; Sunday is day 6.

import { dateKeyInIST, isMonthBeforeTrackingStart, todayIST } from "@/lib/dates";
import { type MonthDailySpendRow } from "@/lib/types";

export interface CalendarDay {
  date: string; // YYYY-MM-DD
  dayNumber: number; // 1..31
  isCurrentMonth: boolean;
  isToday: boolean;
  isFuture: boolean;
  isBeforeTrackingStart: boolean;
  regularSpendPaise: number;
  emergencySpendPaise: number;
  incomePaise: number;
  spendCount: number;
  incomeCount: number;
  heatLevel: 0 | 1 | 2 | 3; // 0 = none, 1 = low, 2 = medium (<= avg), 3 = high (> avg)
}

export interface MonthCalendarData {
  days: CalendarDay[];
  weeks: CalendarDay[][];
  totalSpentPaise: number;
  totalIncomePaise: number;
  totalEmergencySpendPaise: number;
  totalExpensesPaise: number;
  netSpendPaise: number;
  dailyAveragePaise: number;
  averageLabel: string; // e.g. "avg per day" or "avg per day so far"
  highestDay: { date: string; amountPaise: number } | null;
  noSpendDaysCount: number;
  maxDaySpendPaise: number;
}

/** Formats integer paise to compact rupee text for small calendar cells (e.g. ₹1.2k, ₹45k, ₹1.5L). */
export function formatCompactRupees(paise: number): string {
  if (paise <= 0) return "";
  const rupees = Math.round(paise / 100);
  if (rupees < 1000) return `₹${rupees}`;
  if (rupees < 100000) {
    const k = rupees / 1000;
    const formatted = k >= 10 ? Math.round(k).toString() : (Math.round(k * 10) / 10).toString();
    return `₹${formatted}k`;
  }
  const l = rupees / 100000;
  const formatted = l >= 10 ? Math.round(l).toString() : (Math.round(l * 10) / 10).toString();
  return `₹${formatted}L`;
}

/**
 * Returns the 0-indexed day of the week for a YYYY-MM-DD date where Monday = 0 and Sunday = 6.
 */
export function getWeekdayMondayZero(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  // UTC date avoids local timezone shift
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  // JS getUTCDay: 0 = Sun, 1 = Mon, ..., 6 = Sat
  return (day + 6) % 7;
}

/**
 * Total number of days in month (YYYY-MM).
 */
export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/**
 * Computes calendar data, heat levels, and month statistics.
 *
 * Rules:
 * - "No-spend days" counts only days from tracking start month up to today (current month)
 *   or the whole month for past months; never future days.
 * - For the current month, daily average uses elapsed days and is labelled "avg per day so far".
 * - Emergency-reserve spending is excluded from daily spending total and heat calculation.
 */
export function buildMonthCalendarData(params: {
  month: string; // YYYY-MM
  dailySpendRows: MonthDailySpendRow[];
  trackingStartMonth: string | null; // YYYY-MM
  today?: string; // YYYY-MM-DD (defaults to todayIST())
}): MonthCalendarData {
  const { month, dailySpendRows, trackingStartMonth } = params;
  const today = params.today ?? todayIST();
  const currentMonth = today.slice(0, 7);
  const numDays = daysInMonth(month);

  const rowMap = new Map<string, MonthDailySpendRow>();
  for (const r of dailySpendRows) {
    const dStr = typeof r.day_date === "string" ? dateKeyInIST(r.day_date) : "";
    if (dStr) rowMap.set(dStr, r);
  }

  // 1. Gather all calendar days of the month
  const isBeforeTracking = isMonthBeforeTrackingStart(month, trackingStartMonth);
  const monthDays: CalendarDay[] = [];
  let totalSpentPaise = 0;
  let totalIncomePaise = 0;
  let totalEmergencySpendPaise = 0;
  let maxDaySpendPaise = 0;
  let highestDay: { date: string; amountPaise: number } | null = null;

  for (let d = 1; d <= numDays; d++) {
    const dayStr = `${month}-${String(d).padStart(2, "0")}`;
    const row = rowMap.get(dayStr);

    const regularSpend = row ? Number(row.regular_spend_paise || 0) : 0;
    const emergencySpend = row ? Number(row.emergency_spend_paise || 0) : 0;
    const income = row ? Number(row.income_paise || 0) : 0;
    const spendCount = row ? Number(row.spend_count || 0) : 0;
    const incomeCount = row ? Number(row.income_count || 0) : 0;

    const isToday = dayStr === today;
    const isFuture = dayStr > today;

    totalSpentPaise += regularSpend;
    totalIncomePaise += income;
    totalEmergencySpendPaise += emergencySpend;

    if (regularSpend > maxDaySpendPaise) {
      maxDaySpendPaise = regularSpend;
      highestDay = { date: dayStr, amountPaise: regularSpend };
    }

    monthDays.push({
      date: dayStr,
      dayNumber: d,
      isCurrentMonth: true,
      isToday,
      isFuture,
      isBeforeTrackingStart: isBeforeTracking,
      regularSpendPaise: regularSpend,
      emergencySpendPaise: emergencySpend,
      incomePaise: income,
      spendCount,
      incomeCount,
      heatLevel: 0, // computed below
    });
  }

  // 2. Compute elapsed days for average & no-spend calculations
  const isViewingCurrentMonth = month === currentMonth;
  const isViewingFutureMonth = month > currentMonth;

  let daysForAverage: number;
  let averageLabel = "avg per day";

  if (isViewingFutureMonth) {
    daysForAverage = 0;
  } else if (isViewingCurrentMonth) {
    const todayDayNum = Math.min(numDays, Math.max(1, Number(today.slice(8, 10))));
    daysForAverage = todayDayNum;
    averageLabel = "avg per day so far";
  } else {
    daysForAverage = numDays;
    averageLabel = "avg per day";
  }

  const dailyAveragePaise = daysForAverage > 0 ? Math.round(totalSpentPaise / daysForAverage) : 0;

  // 3. Calculate heat levels and no-spend count
  let noSpendDaysCount = 0;

  for (const day of monthDays) {
    if (day.regularSpendPaise > 0) {
      if (maxDaySpendPaise > 0) {
        if (day.regularSpendPaise > dailyAveragePaise) {
          day.heatLevel = 3; // Prominent / high heat
        } else if (day.regularSpendPaise > Math.round(dailyAveragePaise * 0.5)) {
          day.heatLevel = 2; // Medium heat
        } else {
          day.heatLevel = 1; // Low heat
        }
      }
    } else {
      day.heatLevel = 0;
    }

    // No-spend days: count only days from tracking start month up to today (current month) or full month for past months; never future days.
    if (!day.isBeforeTrackingStart && !day.isFuture && day.regularSpendPaise === 0) {
      noSpendDaysCount++;
    }
  }

  // 4. Construct complete grid with Monday start padding
  const firstDayStr = `${month}-01`;
  const leadingPaddingCount = getWeekdayMondayZero(firstDayStr); // 0..6
  const gridDays: CalendarDay[] = [];

  // Leading padding (blank days prior to 1st)
  for (let i = leadingPaddingCount - 1; i >= 0; i--) {
    // Generate dates for previous month
    const prevDate = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1 - (i + 1)));
    const pDateStr = prevDate.toISOString().slice(0, 10);
    gridDays.push({
      date: pDateStr,
      dayNumber: prevDate.getUTCDate(),
      isCurrentMonth: false,
      isToday: pDateStr === today,
      isFuture: pDateStr > today,
      isBeforeTrackingStart: false,
      regularSpendPaise: 0,
      emergencySpendPaise: 0,
      incomePaise: 0,
      spendCount: 0,
      incomeCount: 0,
      heatLevel: 0,
    });
  }

  // Active month days
  gridDays.push(...monthDays);

  // Trailing padding to fill last week up to Sunday
  const remainder = gridDays.length % 7;
  if (remainder !== 0) {
    const trailingCount = 7 - remainder;
    for (let i = 1; i <= trailingCount; i++) {
      const nextDate = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), i));
      const nDateStr = nextDate.toISOString().slice(0, 10);
      gridDays.push({
        date: nDateStr,
        dayNumber: nextDate.getUTCDate(),
        isCurrentMonth: false,
        isToday: nDateStr === today,
        isFuture: nDateStr > today,
        isBeforeTrackingStart: false,
        regularSpendPaise: 0,
        emergencySpendPaise: 0,
        incomePaise: 0,
        spendCount: 0,
        incomeCount: 0,
        heatLevel: 0,
      });
    }
  }

  // Chunk into 7-day weeks
  const weeks: CalendarDay[][] = [];
  for (let i = 0; i < gridDays.length; i += 7) {
    weeks.push(gridDays.slice(i, i + 7));
  }

  const totalExpensesPaise = totalSpentPaise + totalEmergencySpendPaise;
  const netSpendPaise = totalExpensesPaise - totalIncomePaise;

  return {
    days: monthDays,
    weeks,
    totalSpentPaise,
    totalIncomePaise,
    totalEmergencySpendPaise,
    totalExpensesPaise,
    netSpendPaise,
    dailyAveragePaise,
    averageLabel,
    highestDay,
    noSpendDaysCount,
    maxDaySpendPaise,
  };
}
