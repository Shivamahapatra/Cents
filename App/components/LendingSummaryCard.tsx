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
  readOnly?: boolean;
}

export function LendingSummaryCard({
  month,
  totals,
  monthFlow,
  basePath = "",
  hideFigures = false,
  readOnly,
}: LendingSummaryCardProps) {
  const isAuditor = readOnly ?? Boolean(basePath);
  const money = (paise: number) => (hideFigures ? "••••••" : formatRupees(paise));

  function signedMoney(paise: number): string {
    if (hideFigures) return "••••••";
    if (paise > 0) return `+${formatRupees(paise)}`;
    if (paise < 0) return `−${formatRupees(Math.abs(paise))}`;
    return "₹0";
  }

  const allZero =
    totals.totalOwedToMePaise === 0 &&
    totals.totalIOwePaise === 0 &&
    monthFlow.eventCount === 0;

  if (allZero) {
    return (
      <section className="border-t border-hairline pt-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
            Lendings &amp; borrowings
          </h2>
          <p className="text-xs text-muted">
            All settled · No open loans or borrowings
          </p>
        </div>
        <Link
          href={`${basePath}/lendings`}
          className="min-h-11 lg:min-h-0 inline-flex items-center text-xs font-semibold text-accent hover:underline shrink-0"
        >
          View lendings →
        </Link>
      </section>
    );
  }

  return (
    <section className="border-t border-hairline pt-6 space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
            Lendings &amp; borrowings
          </h2>
          <p className="text-xs text-muted mt-0.5">
            {isAuditor
              ? "Tracked separately from spending and income while reflected in the balance."
              : "Tracked separately from spending and income while reflected in your balance."}
          </p>
        </div>
        <Link
          href={`${basePath}/lendings`}
          className="min-h-11 lg:min-h-0 inline-flex items-center text-xs font-semibold text-accent hover:underline shrink-0"
        >
          View all lendings →
        </Link>
      </div>

      <dl className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-hairline border-y border-hairline py-3 font-sans tabular-nums">
        <div className="py-2 sm:py-0 sm:pr-4">
          <dt className="text-muted uppercase text-[10px] font-semibold tracking-wider">
            {isAuditor ? "Owed to client" : "They owe me"}
          </dt>
          <dd className="mt-1 text-base sm:text-lg font-bold text-positive">
            {money(totals.totalOwedToMePaise)}
          </dd>
          <p className="mt-0.5 text-[11px] text-muted">Not counted until settled</p>
        </div>

        <div className="py-2 sm:py-0 sm:px-4">
          <dt className="text-muted uppercase text-[10px] font-semibold tracking-wider">
            {isAuditor ? "Client owes" : "I owe"}
          </dt>
          <dd className="mt-1 text-base sm:text-lg font-bold text-warning">
            {money(totals.totalIOwePaise)}
          </dd>
          <p className="mt-0.5 text-[11px] text-muted">Open payable</p>
        </div>

        <div className="py-2 sm:py-0 sm:px-4">
          <dt className="text-muted uppercase text-[10px] font-semibold tracking-wider">
            Net open
          </dt>
          <dd
            className={`mt-1 text-base sm:text-lg font-bold ${
              totals.netPositionPaise > 0
                ? "text-positive"
                : totals.netPositionPaise < 0
                ? "text-negative"
                : "text-foreground"
            }`}
          >
            {signedMoney(totals.netPositionPaise)}
          </dd>
          <p className="mt-0.5 text-[11px] text-muted">Receivable − payable</p>
        </div>

        <div className="py-2 sm:py-0 sm:pl-4">
          <dt className="text-muted uppercase text-[10px] font-semibold tracking-wider">
            {monthLabel(month)} lendings (net)
          </dt>
          <dd
            className={`mt-1 text-base sm:text-lg font-bold ${
              monthFlow.netCashFlowPaise > 0
                ? "text-positive"
                : monthFlow.netCashFlowPaise < 0
                ? "text-warning"
                : "text-foreground"
            }`}
          >
            {signedMoney(monthFlow.netCashFlowPaise)}
          </dd>
          <p className="mt-0.5 text-[11px] text-muted">
            {monthFlow.eventCount} {monthFlow.eventCount === 1 ? "cash event" : "cash events"}
          </p>
        </div>
      </dl>
    </section>
  );
}
