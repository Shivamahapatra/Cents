"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { formatRupees } from "@/lib/money";
import { formatDate, monthLabel, msUntilNextMidnightIST, todayIST } from "@/lib/dates";
import {
  buildMonthCalendarData,
  formatCompactRupees,
  type CalendarDay,
} from "@/lib/calendar";
import type { MonthLendingFlowSummary } from "@/lib/lendings";
import { CalendarLendingStrip } from "./CalendarLendingStrip";
import { EmergencyMarker, IncomeMarker } from "./CalendarMarkers";
import { DayDetailPanel } from "./DayDetailPanel";
import { MonthNav } from "./MonthNav";
import { type IncomeRow, type MonthDailySpendRow, type TransactionRow } from "@/lib/types";

interface SpendingCalendarProps {
  dailySpendRows: MonthDailySpendRow[];
  trackingStartMonth: string | null;
  initialToday: string;
  month: string;
  basePath: string; // "" or "/c/[customerId]"
  transactions: TransactionRow[];
  income: IncomeRow[];
  isBeforeTrackingStart?: boolean;
  showDeleted: boolean;
  lendingFlow: MonthLendingFlowSummary;
}

const WEEKDAYS = [
  { short: "M", long: "Mon" },
  { short: "T", long: "Tue" },
  { short: "W", long: "Wed" },
  { short: "T", long: "Thu" },
  { short: "F", long: "Fri" },
  { short: "S", long: "Sat" },
  { short: "S", long: "Sun" },
];

/** One shared heat scale for both the grid cells and the legend swatches. */
const HEAT_LEVELS: { level: 0 | 1 | 2 | 3; label: string; cell: string; swatch: string }[] = [
  { level: 0, label: "None", cell: "bg-surface border-hairline", swatch: "bg-surface border-hairline" },
  { level: 1, label: "Low", cell: "bg-surface-alt border-border-strong", swatch: "bg-surface-alt border-border-strong" },
  { level: 2, label: "Up to avg", cell: "bg-indigo-tint border-accent/45", swatch: "bg-indigo-tint border-accent/45" },
  { level: 3, label: "Above avg", cell: "bg-indigo-ink border-indigo-ink text-on-indigo-ink", swatch: "bg-indigo-ink border-indigo-ink" },
];

const labelClass = "text-[11px] font-semibold uppercase tracking-wider text-muted";

function EyeIcon({ hidden }: { hidden: boolean }) {
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      {hidden ? (
        <>
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
        </>
      ) : (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
      )}
    </svg>
  );
}

/** Adds n days to a YYYY-MM-DD string (UTC math, no timezone drift). */
function shiftDate(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function SpendingCalendar({
  dailySpendRows,
  trackingStartMonth,
  initialToday,
  month,
  basePath,
  transactions,
  income,
  isBeforeTrackingStart = false,
  showDeleted,
  lendingFlow,
}: SpendingCalendarProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [hideFigures, setHideFigures] = useState(false);
  const [today, setToday] = useState(initialToday);
  const isAuditor = basePath !== "";

  useEffect(() => {
    const syncToday = () => {
      const latest = todayIST();
      setToday((prev) => (prev === latest ? prev : latest));
    };

    const immediateTimer = setTimeout(syncToday, 0);
    const midnightTimer = setTimeout(syncToday, msUntilNextMidnightIST() + 50);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") syncToday();
    };
    window.addEventListener("focus", syncToday);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      clearTimeout(immediateTimer);
      clearTimeout(midnightTimer);
      window.removeEventListener("focus", syncToday);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [today]);

  const data = useMemo(
    () =>
      buildMonthCalendarData({
        month,
        dailySpendRows,
        trackingStartMonth,
        today,
      }),
    [month, dailySpendRows, trackingStartMonth, today],
  );

  // A selection from a previously viewed month never leaks into the newly loaded month.
  const activeSelectedDate = selectedDate && selectedDate.startsWith(`${month}-`) ? selectedDate : null;

  const displayMoney = (paise: number) => (hideFigures ? "••••••" : formatRupees(paise));

  const header = (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <h1 id="calendar-heading" className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
        Calendar
      </h1>
      <div className="flex flex-wrap items-center gap-2.5">
        {!isAuditor && (
          <button
            type="button"
            onClick={() => setHideFigures((v) => !v)}
            aria-pressed={hideFigures}
            className="min-h-11 lg:min-h-9 inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-hairline bg-surface hover:bg-surface-hover text-xs font-semibold text-muted hover:text-foreground transition-colors cursor-pointer"
            title="Toggle rupee visibility"
          >
            <EyeIcon hidden={hideFigures} />
            <span>{hideFigures ? "Show figures" : "Hide figures"}</span>
          </button>
        )}
        <MonthNav
          basePath={`${basePath}/calendar`}
          month={month}
          showDeleted={showDeleted}
          canToggleDeleted={true}
        />
      </div>
    </div>
  );

  if (isBeforeTrackingStart) {
    return (
      <section aria-labelledby="calendar-heading" className="space-y-6">
        {header}
        <div className="bh-card p-8 sm:p-10 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-md border border-hairline bg-surface-alt text-muted" aria-hidden="true">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          </div>
          <h2 className="text-lg font-semibold text-foreground">Before tracking start</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted leading-relaxed">
            {monthLabel(month)} is earlier than {isAuditor ? "this client's" : "your"} tracking start
            {trackingStartMonth ? ` (${monthLabel(trackingStartMonth)})` : ""}. No records exist for this period.
          </p>
          {trackingStartMonth && (
            <div className="mt-4">
              <Link
                href={`${basePath}/calendar?month=${trackingStartMonth}${showDeleted ? "&deleted=1" : ""}`}
                className="bh-btn-secondary"
              >
                Go to {monthLabel(trackingStartMonth)}
              </Link>
            </div>
          )}
        </div>
      </section>
    );
  }

  const netIsSurplus = data.netSpendPaise < 0;
  const netDisplayPaise = Math.abs(data.netSpendPaise);
  const hasEmergency = data.totalEmergencySpendPaise > 0;

  function dayAriaLabel(day: CalendarDay): string {
    const parts = [formatDate(day.date)];
    if (day.isToday) parts.push("today");
    if (!hideFigures) {
      parts.push(
        day.regularSpendPaise > 0 ? `spent ${formatRupees(day.regularSpendPaise)}` : day.isFuture ? "upcoming" : "no regular spending",
      );
    } else if (day.regularSpendPaise > 0) {
      parts.push("spending recorded");
    }
    if (day.incomeCount > 0) parts.push("income received");
    if (day.emergencySpendPaise > 0) parts.push("emergency-fund spend");
    return parts.join(", ");
  }

  function handleGridKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const deltas: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const delta = deltas[e.key];
    const current = (e.target as HTMLElement).closest<HTMLElement>("[data-date]")?.dataset.date;
    if (delta === undefined || !current) return;
    const target = shiftDate(current, delta);
    if (!target.startsWith(`${month}-`)) return;
    const el = e.currentTarget.querySelector<HTMLButtonElement>(`[data-date="${target}"]`);
    if (el) {
      e.preventDefault();
      el.focus();
    }
  }

  return (
    <section aria-labelledby="calendar-heading" className="space-y-6">
      {header}

      {/* Month totals: ruled strip, Net spend leads */}
      <dl
        aria-label={`Monthly summary for ${monthLabel(month)}`}
        className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 border-y border-hairline py-4 tabular-nums"
      >
        <div className="col-span-2 sm:col-span-1">
          <dt className={labelClass}>{netIsSurplus ? "Net surplus" : "Net spend"}</dt>
          <dd className={`mt-1 text-2xl sm:text-3xl font-bold tracking-tight ${netIsSurplus ? "text-positive" : "text-foreground"}`}>
            {netIsSurplus && !hideFigures ? "+" : ""}
            {displayMoney(netDisplayPaise)}
          </dd>
          <dd className="mt-0.5 text-xs text-muted">
            {netIsSurplus
              ? "Income exceeded expenses"
              : data.netSpendPaise === 0
              ? "Expenses equal net income"
              : "Expenses minus net income"}
          </dd>
        </div>
        <div>
          <dt className={labelClass}>Total expenses</dt>
          <dd className="mt-1 text-lg sm:text-2xl font-semibold tracking-tight text-foreground">
            {displayMoney(data.totalExpensesPaise)}
          </dd>
          <dd className="mt-0.5 text-xs text-muted">
            {hasEmergency ? (
              <span className="inline-flex flex-wrap items-center gap-1">
                <EmergencyMarker />
                <span>{displayMoney(data.totalEmergencySpendPaise)} from emergency</span>
              </span>
            ) : (
              "All regular spending"
            )}
          </dd>
        </div>
        <div>
          <dt className={labelClass}>Net income</dt>
          <dd className="mt-1 text-lg sm:text-2xl font-semibold tracking-tight text-positive">
            {hideFigures ? "••••••" : `+${formatRupees(data.totalIncomePaise)}`}
          </dd>
          <dd className="mt-0.5 text-xs text-muted">Received after TDS</dd>
        </div>
      </dl>

      {/* Heatmap */}
      <div className="bh-card p-1 sm:p-5">
        <div className="flex items-baseline justify-between gap-3 px-2 pt-2 pb-3 sm:px-1 sm:pt-0 sm:pb-4">
          <h2 className="text-lg font-semibold text-foreground">{monthLabel(month)}</h2>
          <p className="text-xs text-muted">Tap a day for its entries</p>
        </div>

        <div role="grid" aria-label={`Spending by day, ${monthLabel(month)}`} onKeyDown={handleGridKeyDown}>
          <div role="row" className="grid grid-cols-7 gap-0.5 sm:gap-2 mb-1.5">
            {WEEKDAYS.map((wd, i) => (
              <div
                key={i}
                role="columnheader"
                aria-label={wd.long}
                className="text-center text-[11px] font-semibold text-muted uppercase tracking-wider py-1"
              >
                <span className="sm:hidden" aria-hidden="true">{wd.short}</span>
                <span className="hidden sm:inline" aria-hidden="true">{wd.long}</span>
              </div>
            ))}
          </div>

          <div className="space-y-0.5 sm:space-y-2">
            {data.weeks.map((week, wIdx) => (
              <div key={wIdx} role="row" className="grid grid-cols-7 gap-0.5 sm:gap-2">
                {week.map((day) => {
                  if (!day.isCurrentMonth) {
                    return <div key={day.date} role="gridcell" aria-hidden="true" className="min-h-14 sm:min-h-20" />;
                  }

                  const isSelected = activeSelectedDate === day.date;
                  const isToday = day.isToday;
                  const heat = HEAT_LEVELS[day.regularSpendPaise > 0 ? day.heatLevel : 0];
                  const isInk = heat.level === 3;
                  const cellClass = day.isFuture && day.regularSpendPaise === 0
                    ? "bg-transparent border-dashed border-hairline text-muted"
                    : heat.cell;

                  return (
                    <div key={day.date} role="gridcell">
                      <button
                        type="button"
                        data-date={day.date}
                        aria-current={isToday ? "date" : undefined}
                        aria-pressed={isSelected}
                        aria-label={dayAriaLabel(day)}
                        onClick={() => setSelectedDate(day.date)}
                        className={`relative w-full min-h-14 sm:min-h-20 p-1 sm:p-2 rounded border text-left flex flex-col justify-between gap-0.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${cellClass} ${
                          isInk ? "hover:bg-indigo-ink-hover" : "hover:bg-surface-hover"
                        } ${isToday ? "z-10 ring-2 ring-accent ring-offset-1 sm:ring-offset-2 ring-offset-surface" : ""} ${
                          isSelected ? "z-10 outline outline-2 outline-foreground outline-offset-1" : ""
                        }`}
                      >
                        <span className="flex items-center gap-1">
                          <span
                            className={`inline-flex h-5 min-w-5 items-center justify-center rounded-[3px] px-0.5 text-[11px] sm:text-xs font-semibold tabular-nums ${
                              isToday
                                ? isInk
                                  ? "bg-surface text-foreground font-bold"
                                  : "bg-indigo-ink text-on-indigo-ink font-bold"
                                : isInk
                                ? "text-on-indigo-ink"
                                : day.isFuture
                                ? "text-muted"
                                : "text-foreground"
                            }`}
                          >
                            {day.dayNumber}
                          </span>
                          {isToday && (
                            <span
                              className={`hidden sm:inline text-[10px] font-semibold uppercase tracking-wider ${
                                isInk ? "text-on-indigo-ink" : "text-accent"
                              }`}
                              aria-hidden="true"
                            >
                              Today
                            </span>
                          )}
                        </span>

                        {(day.incomeCount > 0 || day.emergencySpendPaise > 0) && (
                          <span className="flex items-center gap-0.5" aria-hidden="true">
                            {day.incomeCount > 0 && <IncomeMarker />}
                            {day.emergencySpendPaise > 0 && <EmergencyMarker />}
                          </span>
                        )}

                        <span className="block w-full text-right truncate tabular-nums text-[10px] sm:text-xs font-semibold tracking-tight min-h-[1em]">
                          {day.regularSpendPaise > 0
                            ? hideFigures
                              ? "•••"
                              : formatCompactRupees(day.regularSpendPaise)
                            : ""}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Legend */}
        <div className="mt-4 pt-3 border-t border-hairline flex flex-wrap items-center gap-x-5 gap-y-2.5 px-1 text-xs text-muted">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <span className="font-medium text-foreground">Spend</span>
            {HEAT_LEVELS.map((h) => (
              <span key={h.level} className="inline-flex items-center gap-1">
                <span className={`h-3.5 w-3.5 rounded-[3px] border ${h.swatch}`} aria-hidden="true" />
                <span>{h.label}</span>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
            <span className="inline-flex items-center gap-1">
              <span className="inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-[3px] bg-indigo-ink text-on-indigo-ink text-[9px] font-bold" aria-hidden="true">
                {Number(today.slice(8, 10))}
              </span>
              <span>Today (boxed date)</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <IncomeMarker />
              <span>Income</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <EmergencyMarker />
              <span>Emergency fund</span>
            </span>
          </div>
        </div>
      </div>

      {/* Spending pace: one ruled row */}
      <div className="bh-card grid grid-cols-3 divide-x divide-hairline tabular-nums">
        <div className="p-3 sm:p-4 min-w-0">
          <p className={`${labelClass} truncate`}>
            {data.averageLabel === "avg per day so far" ? "Daily avg so far" : "Daily average"}
          </p>
          <p className="mt-1 text-base sm:text-xl font-semibold text-foreground truncate">
            {displayMoney(data.dailyAveragePaise)}
          </p>
        </div>
        <div className="min-w-0">
          {data.highestDay ? (
            <button
              type="button"
              onClick={() => setSelectedDate(data.highestDay!.date)}
              className="w-full h-full min-h-11 p-3 sm:p-4 text-left hover:bg-surface-hover transition-colors cursor-pointer"
              aria-label={`Highest day, ${formatDate(data.highestDay.date)}${hideFigures ? "" : `, ${formatRupees(data.highestDay.amountPaise)}`}. Open day.`}
            >
              <span className={`${labelClass} block truncate`}>Highest day</span>
              <span className="mt-1 block text-base sm:text-xl font-semibold text-foreground truncate">
                {displayMoney(data.highestDay.amountPaise)}
              </span>
              <span className="mt-0.5 block text-xs text-accent truncate">{formatDate(data.highestDay.date)} →</span>
            </button>
          ) : (
            <div className="p-3 sm:p-4">
              <p className={`${labelClass} truncate`}>Highest day</p>
              <p className="mt-1 text-base sm:text-xl font-semibold text-muted">—</p>
            </div>
          )}
        </div>
        <div className="p-3 sm:p-4 min-w-0">
          <p className={`${labelClass} truncate`}>No-spend days</p>
          <p className="mt-1 text-base sm:text-xl font-semibold text-foreground">{data.noSpendDaysCount}</p>
        </div>
      </div>

      <CalendarLendingStrip month={month} flow={lendingFlow} basePath={basePath} hideFigures={hideFigures} />

      <DayDetailPanel
        date={activeSelectedDate}
        basePath={basePath}
        onClose={() => setSelectedDate(null)}
        transactions={transactions}
        income={income}
        hideFigures={hideFigures}
      />
    </section>
  );
}
