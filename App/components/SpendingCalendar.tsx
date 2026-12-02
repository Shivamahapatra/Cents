"use client";

import { useEffect, useMemo, useState } from "react";
import { formatRupees } from "@/lib/money";
import { monthLabel, msUntilNextMidnightIST, todayIST } from "@/lib/dates";
import {
  buildMonthCalendarData,
  formatCompactRupees,
  type CalendarDay,
} from "@/lib/calendar";
import { DayDetailPanel } from "./DayDetailPanel";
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
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function SpendingCalendar({
  dailySpendRows,
  trackingStartMonth,
  initialToday,
  month,
  basePath,
  transactions,
  income,
  isBeforeTrackingStart = false,
}: SpendingCalendarProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [hideFigures, setHideFigures] = useState(false);
  const [today, setToday] = useState(initialToday);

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

  const displayMoney = (paise: number) => (hideFigures ? "••••••" : formatRupees(paise));

  // If month is before customer tracking start, show the standard empty placeholder
  if (isBeforeTrackingStart) {
    return (
      <div className="rounded-2xl border border-surface-container-highest bg-surface-container p-12 text-center text-on-surface-variant">
        <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant/60">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
        </div>
        <p className="text-sm font-semibold text-on-surface">Before tracking start</p>
        <p className="text-xs text-on-surface-variant/80 mt-1 max-w-sm mx-auto">
          This month is earlier than your configured tracking start month. No records exist for this period.
        </p>
      </div>
    );
  }

  // Heat shading background and border classes
  const getHeatClass = (day: CalendarDay) => {
    if (!day.isCurrentMonth) return "opacity-25 pointer-events-none bg-surface-container-lowest/30 border-surface-container-highest/20";
    if (day.regularSpendPaise === 0) return "bg-surface-container-lowest/60 border-surface-container-highest/40 hover:border-surface-container-highest";

    switch (day.heatLevel) {
      case 3:
        // Stronger shade for days over average
        return "bg-primary-container/70 border-primary-container text-on-primary-container shadow-[0_0_12px_rgba(37,99,235,0.3)] hover:brightness-110";
      case 2:
        return "bg-primary-container/40 border-primary-container/60 text-on-surface hover:bg-primary-container/50";
      case 1:
        return "bg-primary-container/20 border-primary-container/30 text-on-surface hover:bg-primary-container/30";
      default:
        return "bg-surface-container-lowest/60 border-surface-container-highest/40";
    }
  };

  const netIsSurplus = data.netSpendPaise < 0;
  const netDisplayPaise = Math.abs(data.netSpendPaise);

  return (
    <div className="space-y-6">
      {/* Visible Month Net Spend & Cash Flow Strip */}
      <div
        aria-label={`Monthly summary for ${monthLabel(month)}`}
        className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4"
      >
        <div
          className={`p-4 rounded-2xl border flex flex-col gap-1 shadow-sm ${
            netIsSurplus
              ? "bg-surface-container-low border-secondary-emerald/40"
              : "bg-surface-container-low border-surface-container-highest/60"
          }`}
        >
          <span
            className={`text-[10px] sm:text-xs font-semibold uppercase tracking-wider ${
              netIsSurplus ? "text-secondary-emerald" : "text-on-surface-variant"
            }`}
          >
            {netIsSurplus ? "Net surplus" : "Net spend"}
          </span>
          <span
            className={`text-lg sm:text-2xl font-bold font-mono tabular-nums tracking-tight ${
              netIsSurplus ? "text-secondary-emerald" : "text-on-surface"
            }`}
          >
            {displayMoney(netDisplayPaise)}
          </span>
          <span className="text-[11px] text-on-surface-variant">
            {netIsSurplus
              ? `Income exceeded expenses (${monthLabel(month)})`
              : data.netSpendPaise === 0
              ? `Expenses equal net income (${monthLabel(month)})`
              : `Total expenses minus net income (${monthLabel(month)})`}
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container-highest/60 flex flex-col gap-1 shadow-sm">
          <span className="text-[10px] sm:text-xs font-semibold text-on-surface-variant uppercase tracking-wider">
            Total expenses
          </span>
          <span className="text-lg sm:text-2xl font-bold font-mono tabular-nums tracking-tight text-on-surface">
            {displayMoney(data.totalExpensesPaise)}
          </span>
          <span className="text-[11px] text-on-surface-variant">
            {data.totalEmergencySpendPaise > 0
              ? `Includes ${displayMoney(data.totalEmergencySpendPaise)} emergency`
              : "Regular outflows"}
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container-highest/60 flex flex-col gap-1 shadow-sm">
          <span className="text-[10px] sm:text-xs font-semibold text-on-surface-variant uppercase tracking-wider">
            Net income
          </span>
          <span className="text-lg sm:text-2xl font-bold font-mono tabular-nums tracking-tight text-secondary-emerald">
            {hideFigures ? "••••••" : `+${formatRupees(data.totalIncomePaise)}`}
          </span>
          <span className="text-[11px] text-on-surface-variant">Received after TDS</span>
        </div>
      </div>

      {/* Calendar Card */}
      <div className="rounded-2xl border border-surface-container-highest/60 bg-surface-container-low p-4 sm:p-6 shadow-xl backdrop-blur-md relative overflow-hidden">
        {/* Card Header & Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-on-surface tracking-tight">Spending Heatmap</h2>
            <span className="text-[11px] text-on-surface-variant font-medium px-2 py-0.5 rounded-full bg-surface-container">
              Weeks start Monday
            </span>
          </div>

          <div className="flex items-center gap-3">
            {/* Hide figures toggle */}
            <button
              type="button"
              onClick={() => setHideFigures(!hideFigures)}
              className="inline-flex min-h-11 sm:min-h-0 items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-surface-container text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
            >
              {hideFigures ? (
                <>
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                  <span>Show Figures</span>
                </>
              ) : (
                <>
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                  </svg>
                  <span>Hide Figures</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Calendar Grid */}
        <div className="w-full overflow-x-auto">
          <div className="min-w-[320px]">
            {/* Weekday headers */}
            <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-2">
              {WEEKDAYS.map((wd) => (
                <div
                  key={wd}
                  className="text-center text-[11px] font-bold text-on-surface-variant uppercase tracking-wider py-1"
                >
                  {wd}
                </div>
              ))}
            </div>

            {/* Weeks */}
            <div className="space-y-1 sm:space-y-2">
              {data.weeks.map((week, wIdx) => (
                <div key={wIdx} className="grid grid-cols-7 gap-1 sm:gap-2">
                  {week.map((day) => {
                    const isSelected = selectedDate === day.date;
                    const heatClass = getHeatClass(day);

                    return (
                      <button
                        key={day.date}
                        type="button"
                        disabled={!day.isCurrentMonth}
                        aria-current={day.isToday ? "date" : undefined}
                        onClick={() => setSelectedDate(day.date)}
                        className={`relative p-1 sm:p-2.5 rounded-xl border transition-all text-left flex flex-col justify-between h-14 sm:h-20 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary-container ${heatClass} ${
                          day.isToday
                            ? "ring-2 ring-primary-soft/80 border-primary-soft shadow-[0_0_12px_rgba(180,197,255,0.28)]"
                            : ""
                        } ${
                          isSelected ? "ring-2 ring-white shadow-lg scale-[1.02] z-10" : ""
                        }`}
                      >
                        {/* Day number & Markers */}
                        <div className="flex items-center justify-between w-full gap-1">
                          <div className="flex items-center gap-1 min-w-0">
                            <span
                              className={`text-[10px] sm:text-xs font-bold shrink-0 ${
                                day.isToday
                                  ? "w-5 h-5 rounded-full bg-primary-soft text-black flex items-center justify-center font-black"
                                  : "text-on-surface"
                              }`}
                            >
                              {day.dayNumber}
                            </span>
                            {day.isToday && (
                              <span className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-primary-soft/20 text-[9px] font-bold uppercase tracking-wider text-primary-soft">
                                Today
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            {/* Income marker */}
                            {day.incomeCount > 0 && (
                              <span
                                title="Income received"
                                className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-secondary-emerald shadow-[0_0_6px_rgba(78,222,163,0.7)]"
                              />
                            )}
                            {/* Emergency spend marker */}
                            {day.emergencySpendPaise > 0 && (
                              <span
                                title="Emergency-fund spend"
                                className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-alert-amber shadow-[0_0_6px_rgba(245,158,11,0.7)]"
                              />
                            )}
                          </div>
                        </div>

                        {/* Compact Spend Amount */}
                        <div className="w-full text-right truncate">
                          {day.isCurrentMonth && day.regularSpendPaise > 0 ? (
                            <span className="font-mono tabular-nums text-[10px] sm:text-xs font-bold tracking-tight">
                              {hideFigures ? "•••" : formatCompactRupees(day.regularSpendPaise)}
                            </span>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Legend */}
        <div className="mt-6 pt-4 border-t border-surface-container-highest/40 flex flex-wrap items-center justify-between gap-4 text-xs text-on-surface-variant">
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-medium">Heat:</span>
            <div className="flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-surface-container-lowest border border-surface-container-highest/60" />
              <span className="text-[10px]">None</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-primary-container/20 border border-primary-container/30" />
              <span className="text-[10px]">Low</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-primary-container/40 border border-primary-container/60" />
              <span className="text-[10px]">≤ Avg</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-primary-container/70 border border-primary-container" />
              <span className="text-[10px]">&gt; Avg</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-secondary-emerald" />
              <span className="text-[11px]">Income</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-alert-amber" />
              <span className="text-[11px]">Emergency Reserve</span>
            </div>
          </div>
        </div>
      </div>

      {/* Month Summary Under Calendar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Spent */}
        <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container-highest/60 flex flex-col gap-1 shadow-sm">
          <span className="text-[10px] sm:text-xs font-semibold text-on-surface-variant uppercase tracking-wider">
            Total Spent
          </span>
          <span className="text-base sm:text-xl font-bold font-mono tabular-nums text-on-surface">
            {displayMoney(data.totalSpentPaise)}
          </span>
          <span className="text-[10px] text-on-surface-variant">Regular spending</span>
        </div>

        {/* Daily Average */}
        <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container-highest/60 flex flex-col gap-1 shadow-sm">
          <span className="text-[10px] sm:text-xs font-semibold text-on-surface-variant uppercase tracking-wider truncate">
            {data.averageLabel}
          </span>
          <span className="text-base sm:text-xl font-bold font-mono tabular-nums text-primary-soft">
            {displayMoney(data.dailyAveragePaise)}
          </span>
          <span className="text-[10px] text-on-surface-variant">Per calendar day</span>
        </div>

        {/* Highest Day */}
        <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container-highest/60 flex flex-col gap-1 shadow-sm">
          <span className="text-[10px] sm:text-xs font-semibold text-on-surface-variant uppercase tracking-wider">
            Highest Day
          </span>
          <span className="text-base sm:text-xl font-bold font-mono tabular-nums text-on-surface truncate">
            {data.highestDay ? displayMoney(data.highestDay.amountPaise) : "₹0"}
          </span>
          <span className="text-[10px] text-on-surface-variant truncate">
            {data.highestDay ? data.highestDay.date : "None"}
          </span>
        </div>

        {/* No-Spend Days */}
        <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container-highest/60 flex flex-col gap-1 shadow-sm">
          <span className="text-[10px] sm:text-xs font-semibold text-on-surface-variant uppercase tracking-wider">
            No-Spend Days
          </span>
          <span className="text-base sm:text-xl font-bold font-mono text-secondary-emerald">
            {data.noSpendDaysCount}
          </span>
          <span className="text-[10px] text-on-surface-variant">Days with ₹0 spending</span>
        </div>
      </div>

      {/* Day Detail Side Panel / Bottom Sheet */}
      <DayDetailPanel
        date={selectedDate}
        basePath={basePath}
        onClose={() => setSelectedDate(null)}
        transactions={transactions}
        income={income}
        hideFigures={hideFigures}
      />
    </div>
  );
}
