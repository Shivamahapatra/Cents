"use client";

import { useEffect, useMemo, useState } from "react";
import { computeSafeToSpendPerDay } from "@/lib/balance";
import { monthLabel, msUntilNextMidnightIST, todayIST } from "@/lib/dates";
import { formatRupees } from "@/lib/money";

interface SafeToSpendDailyCardProps {
  month: string; // YYYY-MM
  safeToSpendPaise: number;
  upcomingBillsTotalPaise?: number;
  upcomingBorrowedDuesPaise?: number;
  initialToday: string; // YYYY-MM-DD (Asia/Kolkata)
  floorStatus?: "ok" | "warning" | "breach";
  hideFigures?: boolean;
}

export function SafeToSpendDailyCard({
  month,
  safeToSpendPaise,
  upcomingBillsTotalPaise = 0,
  upcomingBorrowedDuesPaise = 0,
  initialToday,
  floorStatus = "ok",
  hideFigures = false,
}: SafeToSpendDailyCardProps) {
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

  const totalUpcomingPaise = upcomingBillsTotalPaise + upcomingBorrowedDuesPaise;
  const netSpendablePaise = safeToSpendPaise - totalUpcomingPaise;

  const result = useMemo(
    () =>
      computeSafeToSpendPerDay({
        month,
        safeToSpendPaise: netSpendablePaise,
        today,
      }),
    [month, netSpendablePaise, today],
  );

  const money = (paise: number) => (hideFigures ? "••••••" : formatRupees(paise));
  const dayUnit = (days: number) => (days === 1 ? "day" : "days");

  const isBreach = result.kind === "at_or_below_floor";
  const coveredByCommitments = isBreach && totalUpcomingPaise > 0 && safeToSpendPaise > 0;
  const isWarning = result.kind === "active" && floorStatus === "warning";

  const commitmentLabel =
    upcomingBillsTotalPaise > 0 && upcomingBorrowedDuesPaise > 0
      ? "upcoming bills & dues"
      : upcomingBorrowedDuesPaise > 0
      ? "borrowed dues"
      : "upcoming bills";

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
        isBreach
          ? "border-alert-red/60 bg-red-950/30"
          : isWarning
          ? "border-alert-amber/50 bg-amber-950/20"
          : "border-surface-container-highest/70 bg-surface-container-low"
      }`}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
            Safe to spend per day
          </span>

          {isBreach && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-alert-red/20 text-alert-red text-[10px] font-bold uppercase tracking-wider">
              <span aria-hidden="true">⚠</span>
              <span>
                {coveredByCommitments ? `Covered by ${commitmentLabel}` : "At or below your floor"}
              </span>
            </span>
          )}

          {isWarning && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-alert-amber/20 text-alert-amber text-[10px] font-bold uppercase tracking-wider">
              <span aria-hidden="true">⚠</span>
              <span>Warning buffer</span>
            </span>
          )}

          {result.kind === "active" && !isWarning && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondary-emerald/15 text-secondary-emerald text-[10px] font-bold uppercase tracking-wider">
              <span aria-hidden="true">✓</span>
              <span>Daily pace</span>
            </span>
          )}
        </div>

        <p className="mt-1 text-xs text-on-surface-variant tabular-nums">
          {result.kind === "active" && (
            <>
              {money(result.safeToSpendPaise)} net spendable
              {totalUpcomingPaise > 0
                ? ` (after ${money(totalUpcomingPaise)} ${commitmentLabel})`
                : " this month"}{" "}
              ÷ {result.daysLeft} {dayUnit(result.daysLeft)} left
            </>
          )}
          {result.kind === "at_or_below_floor" && (
            <>
              {coveredByCommitments
                ? `₹0 net spendable after ${money(totalUpcomingPaise)} ${commitmentLabel}`
                : "At or below your safety floor"}{" "}
              · {result.daysLeft} {dayUnit(result.daysLeft)} left in {monthLabel(month)}
            </>
          )}
          {result.kind === "closed" && (
            <>This month has ended ({monthLabel(month)}).</>
          )}
          {result.kind === "future" && (
            <>Upcoming month ({monthLabel(month)}).</>
          )}
        </p>
      </div>

      <div className="shrink-0 sm:text-right">
        {result.kind === "active" && (
          <span className="text-2xl sm:text-3xl font-extrabold tracking-tight text-secondary-emerald font-mono tabular-nums">
            {money(result.perDayPaise)}{" "}
            <span className="text-sm font-semibold text-on-surface-variant">/ day</span>
          </span>
        )}

        {result.kind === "at_or_below_floor" && (
          <span className="text-2xl sm:text-3xl font-extrabold tracking-tight text-alert-red font-mono tabular-nums">
            {hideFigures ? "••••••" : "₹0"}{" "}
            <span className="text-sm font-semibold text-red-200/80">/ day</span>
          </span>
        )}

        {result.kind === "closed" && (
          <span className="inline-flex items-center px-3 py-1 rounded-full bg-surface-container border border-surface-container-highest text-xs font-bold text-on-surface-variant">
            Month closed
          </span>
        )}

        {result.kind === "future" && (
          <span className="inline-flex items-center px-3 py-1 rounded-full bg-surface-container border border-surface-container-highest text-xs font-bold text-on-surface-variant">
            Future month
          </span>
        )}
      </div>
    </div>
  );
}
