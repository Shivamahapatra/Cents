"use client";

import Link from "next/link";
import { monthLabel } from "@/lib/dates";
import type { MonthBorrowedDuesSummary } from "@/lib/lendings";
import { formatRupees } from "@/lib/money";
import type { MonthRecurringSummary } from "@/lib/recurring";

interface NetSpendableCardProps {
  month: string;
  safeToSpendPaise: number;
  recurringSummary: MonthRecurringSummary;
  borrowedDues?: MonthBorrowedDuesSummary | null;
  hideFigures?: boolean;
  readOnly?: boolean;
  embedded?: boolean;
}

export function NetSpendableCard({
  month,
  safeToSpendPaise,
  recurringSummary,
  borrowedDues = null,
  hideFigures = false,
  readOnly = false,
  embedded = false,
}: NetSpendableCardProps) {
  if (recurringSummary.kind === "closed") {
    return null;
  }

  const money = (paise: number) => (hideFigures ? "••••••" : formatRupees(paise));
  const dueBorrowings = borrowedDues?.dueItems ?? [];
  const dueBorrowingsTotal = borrowedDues?.totalDuePaise ?? 0;
  const undatedBorrowings = borrowedDues?.undatedItems ?? [];
  const undatedBorrowingsTotal = borrowedDues?.undatedTotalPaise ?? 0;

  const containerClass = embedded
    ? "border-t border-hairline pt-4 space-y-3"
    : "bh-card p-4 sm:p-5 space-y-3";

  if (recurringSummary.kind === "future") {
    const projectedTotal = recurringSummary.totalPaise + dueBorrowingsTotal;
    return (
      <section
        aria-label={`Projected bills and dues for ${monthLabel(month)}`}
        className={containerClass}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Projected bills &amp; repayments ({monthLabel(month)})
            </span>
            <p className="mt-0.5 text-xs text-muted">
              From active recurring rules and dated borrowings.
            </p>
          </div>
          <span className="text-base font-bold text-foreground font-sans tabular-nums">
            {money(projectedTotal)}
          </span>
        </div>

        {recurringSummary.bills.length > 0 || dueBorrowings.length > 0 ? (
          <ul className="divide-y divide-hairline border-t border-hairline pt-1 text-xs tabular-nums">
            {recurringSummary.bills.map((bill) => (
              <li key={bill.ruleId} className="flex items-center justify-between gap-3 py-1.5">
                <span className="text-muted truncate">
                  {bill.name} · <span className="text-foreground">{bill.dueLabel}</span>
                </span>
                <span className="font-semibold text-foreground shrink-0">
                  {money(bill.amountPaise)}
                </span>
              </li>
            ))}
            {dueBorrowings.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-1.5">
                <span className="text-muted truncate">
                  Repay {item.personName} ·{" "}
                  <span className="text-foreground">{item.dueLabel}</span>
                </span>
                <span className="font-semibold text-warning shrink-0">
                  {money(item.amountPaise)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted">
            No active recurring bills or dated repayments projected for {monthLabel(month)}.
          </p>
        )}

        {!readOnly && (
          <div className="flex flex-wrap justify-end gap-4 pt-1">
            <Link
              href="/recurring"
              className="min-h-11 lg:min-h-0 inline-flex items-center text-xs font-semibold text-accent hover:underline"
            >
              Manage recurring →
            </Link>
            <Link
              href="/lendings"
              className="min-h-11 lg:min-h-0 inline-flex items-center text-xs font-semibold text-accent hover:underline"
            >
              Manage lendings →
            </Link>
          </div>
        )}
      </section>
    );
  }

  const totalCommitments = recurringSummary.totalPaise + dueBorrowingsTotal;
  const netPaise = safeToSpendPaise - totalCommitments;
  const isAtOrBelowZero = netPaise <= 0;
  const commitmentCount = recurringSummary.bills.length + dueBorrowings.length;
  const hasAnyLine = commitmentCount > 0 || undatedBorrowings.length > 0;

  return (
    <section
      aria-label={`Net spendable for ${monthLabel(month)}`}
      className={
        embedded
          ? "border-t border-hairline pt-4 space-y-3"
          : `rounded-md border p-4 sm:p-5 space-y-3 ${
              isAtOrBelowZero
                ? "border-negative/50 bg-negative-tint"
                : "border-hairline bg-surface"
            }`
      }
    >
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Net spendable
            </span>
            {isAtOrBelowZero && (
              <span className="bh-badge-negative uppercase tracking-wider text-[10px]">
                <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                </svg>
                <span>
                  {safeToSpendPaise > 0 ? "Covered by upcoming dues" : "At or below floor"}
                </span>
              </span>
            )}
          </div>

          <p className="text-xs text-muted">
            {commitmentCount > 0
              ? `After ${commitmentCount} upcoming ${commitmentCount === 1 ? "commitment" : "commitments"} this month`
              : "No upcoming bills or dated repayments due this month"}
          </p>
        </div>

        <div className="shrink-0 sm:text-right">
          {isAtOrBelowZero ? (
            <div>
              <span className="text-xl sm:text-2xl font-bold tracking-tight text-negative font-sans tabular-nums">
                {hideFigures ? "••••••" : "₹0"}
              </span>
              {!hideFigures && netPaise < 0 && (
                <p className="text-xs font-semibold text-negative tabular-nums">
                  {formatRupees(Math.abs(netPaise))} short for bills &amp; dues
                </p>
              )}
            </div>
          ) : (
            <span className="text-xl sm:text-2xl font-bold tracking-tight text-foreground font-sans tabular-nums">
              {money(netPaise)}
            </span>
          )}
        </div>
      </div>

      {/* Exact itemized ledger math (shown cleanly when commitments exist) */}
      {commitmentCount > 0 && (
        <div className="rounded border border-hairline bg-surface-alt px-3.5 py-2.5 divide-y divide-hairline text-xs tabular-nums">
          <div className="flex items-center justify-between gap-3 py-1">
            <span className="text-muted">Safe to spend (above floor)</span>
            <span className="font-semibold text-foreground">{money(safeToSpendPaise)}</span>
          </div>

          {recurringSummary.bills.map((bill) => (
            <div key={bill.ruleId} className="flex items-center justify-between gap-3 py-1">
              <span className="text-muted truncate">
                − {bill.name} <span className="text-foreground/80">({bill.dueLabel})</span>
              </span>
              <span className="font-semibold text-warning shrink-0">
                −{money(bill.amountPaise)}
              </span>
            </div>
          ))}

          {dueBorrowings.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-3 py-1">
              <span className="text-muted flex flex-wrap items-center gap-1.5 min-w-0">
                <span>
                  − Repay {item.personName}{" "}
                  <span className="text-foreground/80">({item.dueLabel})</span>
                </span>
                {item.isOverdue && (
                  <span className="bh-badge-negative uppercase text-[10px]">
                    Overdue
                  </span>
                )}
              </span>
              <span className="font-semibold text-negative shrink-0">
                −{money(item.amountPaise)}
              </span>
            </div>
          ))}

          <div className="flex items-center justify-between gap-3 pt-1.5 font-semibold">
            <span className="text-foreground">
              {netPaise < 0 ? "= Net after commitments (shortfall)" : "= Net spendable"}
            </span>
            <span className={isAtOrBelowZero ? "text-negative" : "text-positive"}>
              {money(netPaise)}
            </span>
          </div>
        </div>
      )}

      {/* Undated borrowings: surfaced as informational note without subtracting */}
      {undatedBorrowings.length > 0 && (
        <div
          role="note"
          className="rounded border border-hairline bg-surface-alt px-3.5 py-2 text-xs text-muted flex flex-wrap items-center justify-between gap-2 tabular-nums"
        >
          <span>
            <strong className="text-foreground font-semibold">Undated borrowings (not subtracted):</strong>{" "}
            {undatedBorrowings.map((u) => `${u.personName} (${money(u.amountPaise)})`).join(", ")}
          </span>
          <span className="font-semibold text-foreground shrink-0">
            Total {money(undatedBorrowingsTotal)}
          </span>
        </div>
      )}

      {!readOnly && hasAnyLine && (
        <div className="flex flex-wrap justify-end gap-4">
          <Link
            href="/recurring"
            className="min-h-11 lg:min-h-0 inline-flex items-center text-xs font-semibold text-accent hover:underline"
          >
            Manage recurring →
          </Link>
          <Link
            href="/lendings"
            className="min-h-11 lg:min-h-0 inline-flex items-center text-xs font-semibold text-accent hover:underline"
          >
            Manage lendings →
          </Link>
        </div>
      )}

      {!readOnly && !hasAnyLine && (
        <div className="flex flex-wrap justify-end gap-4">
          <Link
            href="/recurring"
            className="min-h-11 lg:min-h-0 inline-flex items-center text-xs font-semibold text-accent hover:underline"
          >
            Add recurring bill →
          </Link>
          <Link
            href="/lendings"
            className="min-h-11 lg:min-h-0 inline-flex items-center text-xs font-semibold text-accent hover:underline"
          >
            Track lendings →
          </Link>
        </div>
      )}
    </section>
  );
}
