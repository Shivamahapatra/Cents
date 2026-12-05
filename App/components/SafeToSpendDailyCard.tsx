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
  embedded?: boolean;
  readOnly?: boolean;
  floorPaise?: number;
  floorBasisUsed?: "usable" | "total";
}

export function SafeToSpendDailyCard({
  month,
  safeToSpendPaise,
  upcomingBillsTotalPaise = 0,
  upcomingBorrowedDuesPaise = 0,
  initialToday,
  floorStatus = "ok",
  hideFigures = false,
  embedded = false,
  readOnly = false,
  floorPaise,
  floorBasisUsed,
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

  const floorOwnerPhrase = readOnly ? "safety floor" : "your safety floor";

  const wrapperClass = embedded
    ? "flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3"
    : `rounded-md border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
        isBreach
          ? "border-negative/50 bg-negative-tint"
          : isWarning
          ? "border-warning/50 bg-warning-tint"
          : "border-hairline bg-surface"
      }`;

  return (
    <div className={wrapperClass}>
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Safe to spend today
          </span>

          {isBreach && (
            <span className="bh-badge-negative uppercase tracking-wider text-[10px]">
              <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              </svg>
              <span>
                {coveredByCommitments ? `Covered by ${commitmentLabel}` : "At or below floor"}
              </span>
            </span>
          )}

          {isWarning && (
            <span className="bh-badge-warning uppercase tracking-wider text-[10px]">
              <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>Warning buffer</span>
            </span>
          )}
        </div>

        <p className="text-xs sm:text-sm text-muted tabular-nums">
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
                : `At or below ${floorOwnerPhrase}`}{" "}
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

        {floorStatus === "ok" && floorPaise !== undefined && (
          <p className="text-xs text-muted tabular-nums">
            <span className="font-semibold text-positive">{money(safeToSpendPaise)}</span> above{" "}
            {money(floorPaise)} safety floor
            {floorBasisUsed ? ` (${floorBasisUsed} balance)` : ""}
          </p>
        )}
      </div>

      <div className="shrink-0 sm:text-right">
        {result.kind === "active" && (
          <span
            className={`text-3xl sm:text-4xl font-bold tracking-tight font-sans tabular-nums ${
              isWarning ? "text-warning" : "text-positive"
            }`}
          >
            {money(result.perDayPaise)}
            <span className="text-sm font-medium text-muted"> / day</span>
          </span>
        )}

        {result.kind === "at_or_below_floor" && (
          <span className="text-3xl sm:text-4xl font-bold tracking-tight text-negative font-sans tabular-nums">
            {hideFigures ? "••••••" : "₹0"}
            <span className="text-sm font-medium text-negative/80"> / day</span>
          </span>
        )}

        {result.kind === "closed" && (
          <span className="bh-badge font-semibold">Month closed</span>
        )}

        {result.kind === "future" && (
          <span className="bh-badge font-semibold">Future month</span>
        )}
      </div>
    </div>
  );
}
