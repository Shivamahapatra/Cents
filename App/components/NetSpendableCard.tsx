"use client";

import Link from "next/link";
import { monthLabel } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import type { MonthRecurringSummary } from "@/lib/recurring";

interface NetSpendableCardProps {
  month: string;
  safeToSpendPaise: number;
  recurringSummary: MonthRecurringSummary;
  hideFigures?: boolean;
  readOnly?: boolean;
}

export function NetSpendableCard({
  month,
  safeToSpendPaise,
  recurringSummary,
  hideFigures = false,
  readOnly = false,
}: NetSpendableCardProps) {
  if (recurringSummary.kind === "closed") {
    return null;
  }

  const money = (paise: number) => (hideFigures ? "••••••" : formatRupees(paise));

  if (recurringSummary.kind === "future") {
    return (
      <section
        aria-label={`Projected recurring bills for ${monthLabel(month)}`}
        className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-4 sm:p-5 shadow-sm space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
              Projected Recurring Bills ({monthLabel(month)})
            </span>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              Future month projection from active rules — nothing has posted yet.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-surface-container border border-surface-container-highest text-xs font-bold text-on-surface tabular-nums">
            {money(recurringSummary.totalPaise)} projected
          </span>
        </div>

        {recurringSummary.bills.length > 0 ? (
          <ul className="space-y-1.5 text-xs tabular-nums border-t border-surface-container-highest/50 pt-3">
            {recurringSummary.bills.map((bill) => (
              <li key={bill.ruleId} className="flex items-center justify-between gap-3">
                <span className="text-on-surface-variant truncate">
                  {bill.name} · <span className="text-on-surface">{bill.dueLabel}</span>
                </span>
                <span className="font-semibold text-on-surface shrink-0">
                  {money(bill.amountPaise)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-on-surface-variant">
            No active recurring bills projected for {monthLabel(month)}.
          </p>
        )}
      </section>
    );
  }

  const netPaise = recurringSummary.netSpendablePaise;
  const isAtOrBelowZero = netPaise <= 0;
  const upcomingSummaryText =
    recurringSummary.bills.length > 0
      ? `Upcoming bills: ${money(recurringSummary.totalPaise)}: ${recurringSummary.bills
          .map((b) => `${b.name} ${b.dueLabel}`)
          .join(", ")}`
      : "No upcoming recurring bills left this month.";

  return (
    <section
      aria-label={`Net spendable for ${monthLabel(month)}`}
      className={`rounded-2xl border p-4 sm:p-5 shadow-sm space-y-3 ${
        isAtOrBelowZero
          ? "border-alert-red/60 bg-red-950/30"
          : "border-surface-container-highest/70 bg-surface-container-low"
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
              Net spendable
            </span>
            {isAtOrBelowZero ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-alert-red/20 text-alert-red text-[10px] font-bold uppercase tracking-wider">
                <span aria-hidden="true">⚠</span>
                <span>
                  {safeToSpendPaise > 0
                    ? "Covered by upcoming bills"
                    : "At or below floor"}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-container/20 text-primary-soft text-[10px] font-bold uppercase tracking-wider">
                <span aria-hidden="true">✓</span>
                <span>After upcoming bills</span>
              </span>
            )}
          </div>

          <p className="text-xs text-on-surface-variant tabular-nums">
            {upcomingSummaryText}
          </p>
        </div>

        <div className="shrink-0 sm:text-right">
          {isAtOrBelowZero ? (
            <div>
              <span className="text-2xl sm:text-3xl font-extrabold tracking-tight text-alert-red font-mono tabular-nums">
                {hideFigures ? "••••••" : "₹0"}
              </span>
              {!hideFigures && netPaise < 0 && (
                <p className="text-[11px] font-semibold text-red-200 tabular-nums">
                  {formatRupees(Math.abs(netPaise))} short for upcoming bills
                </p>
              )}
            </div>
          ) : (
            <span className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface font-mono tabular-nums">
              {money(netPaise)}
            </span>
          )}
        </div>
      </div>

      {/* Exact itemized math breakdown */}
      <div className="rounded-xl border border-surface-container-highest/50 bg-surface-container/60 px-3.5 py-2.5 space-y-1.5 text-xs tabular-nums">
        <div className="flex items-center justify-between gap-3">
          <span className="text-on-surface-variant">Safe to spend (above floor)</span>
          <span className="font-semibold text-on-surface">{money(safeToSpendPaise)}</span>
        </div>

        {recurringSummary.bills.map((bill) => (
          <div key={bill.ruleId} className="flex items-center justify-between gap-3">
            <span className="text-on-surface-variant truncate">
              − {bill.name} <span className="text-on-surface/80">({bill.dueLabel})</span>
            </span>
            <span className="font-semibold text-amber-300 shrink-0">
              −{money(bill.amountPaise)}
            </span>
          </div>
        ))}

        <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-surface-container-highest/60">
          <span className="font-bold text-on-surface">= Net spendable</span>
          <span
            className={`font-extrabold ${
              isAtOrBelowZero ? "text-alert-red" : "text-secondary-emerald"
            }`}
          >
            {money(netPaise)}
          </span>
        </div>
      </div>

      {!readOnly && (
        <div className="flex justify-end">
          <Link
            href="/recurring"
            className="text-[11px] font-semibold text-primary-soft hover:underline"
          >
            Manage recurring bills →
          </Link>
        </div>
      )}
    </section>
  );
}
