"use client";

import Link from "next/link";
import { monthLabel } from "@/lib/dates";
import type { LendingTotalsSummary, MonthLendingFlowSummary } from "@/lib/lendings";
import { formatRupees } from "@/lib/money";

interface LendingSummaryCardProps {
  month: string;
  totals: LendingTotalsSummary;
  monthFlow: MonthLendingFlowSummary;
  basePath?: string;
  hideFigures?: boolean;
}

export function LendingSummaryCard({
  month,
  totals,
  monthFlow,
  basePath = "",
  hideFigures = false,
}: LendingSummaryCardProps) {
  const money = (paise: number) => (hideFigures ? "••••••" : formatRupees(paise));

  function signedMoney(paise: number): string {
    if (hideFigures) return "••••••";
    if (paise > 0) return `+${formatRupees(paise)}`;
    if (paise < 0) return `−${formatRupees(Math.abs(paise))}`;
    return "₹0";
  }

  return (
    <section className="p-5 sm:p-6 rounded-2xl bg-surface-container-low border border-surface-container-highest/70 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-container-highest/50 pb-3">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-on-surface">
            Lendings &amp; Borrowings (Separate from Spending &amp; Income)
          </h2>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Tracked independently of expenses and income while reflected in your balance.
          </p>
        </div>
        <Link
          href={`${basePath}/lendings`}
          className="text-xs font-semibold text-primary-soft hover:underline shrink-0"
        >
          View all lendings →
        </Link>
      </div>

      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
        <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3.5">
          <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">
            They owe you
          </dt>
          <dd className="mt-1 text-base sm:text-lg font-bold text-secondary-emerald">
            {money(totals.totalOwedToMePaise)}
          </dd>
          <p className="mt-0.5 text-[10px] text-on-surface-variant">Not counted until settled</p>
        </div>

        <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3.5">
          <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">
            I owe them
          </dt>
          <dd className="mt-1 text-base sm:text-lg font-bold text-alert-amber">
            {money(totals.totalIOwePaise)}
          </dd>
          <p className="mt-0.5 text-[10px] text-on-surface-variant">Open payable total</p>
        </div>

        <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3.5">
          <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">
            Open Net Position
          </dt>
          <dd
            className={`mt-1 text-base sm:text-lg font-bold ${
              totals.netPositionPaise > 0
                ? "text-secondary-emerald"
                : totals.netPositionPaise < 0
                ? "text-alert-red"
                : "text-on-surface"
            }`}
          >
            {signedMoney(totals.netPositionPaise)}
          </dd>
          <p className="mt-0.5 text-[10px] text-on-surface-variant">Receivable − Payable</p>
        </div>

        <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3.5">
          <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">
            {monthLabel(month)} Lendings (Net)
          </dt>
          <dd
            className={`mt-1 text-base sm:text-lg font-bold ${
              monthFlow.netCashFlowPaise > 0
                ? "text-secondary-emerald"
                : monthFlow.netCashFlowPaise < 0
                ? "text-amber-300"
                : "text-on-surface"
            }`}
          >
            {signedMoney(monthFlow.netCashFlowPaise)}
          </dd>
          <p className="mt-0.5 text-[10px] text-on-surface-variant">
            {monthFlow.eventCount} {monthFlow.eventCount === 1 ? "cash event" : "cash events"}
          </p>
        </div>
      </dl>
    </section>
  );
}
