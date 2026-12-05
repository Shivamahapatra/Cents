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
}

export function NetSpendableCard({
  month,
  safeToSpendPaise,
  recurringSummary,
  borrowedDues = null,
  hideFigures = false,
  readOnly = false,
}: NetSpendableCardProps) {
  if (recurringSummary.kind === "closed") {
    return null;
  }

  const money = (paise: number) => (hideFigures ? "••••••" : formatRupees(paise));
  const dueBorrowings = borrowedDues?.dueItems ?? [];
  const dueBorrowingsTotal = borrowedDues?.totalDuePaise ?? 0;
  const undatedBorrowings = borrowedDues?.undatedItems ?? [];
  const undatedBorrowingsTotal = borrowedDues?.undatedTotalPaise ?? 0;

  if (recurringSummary.kind === "future") {
    const projectedTotal = recurringSummary.totalPaise + dueBorrowingsTotal;
    return (
      <section
        aria-label={`Projected bills and dues for ${monthLabel(month)}`}
        className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-4 sm:p-5 shadow-sm space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
              Projected Bills &amp; Repayments ({monthLabel(month)})
            </span>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              Future month projection from active recurring rules and dated borrowings.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-surface-container border border-surface-container-highest text-xs font-bold text-on-surface tabular-nums">
            {money(projectedTotal)} projected
          </span>
        </div>

        {recurringSummary.bills.length > 0 || dueBorrowings.length > 0 ? (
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
            {dueBorrowings.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3">
                <span className="text-on-surface-variant truncate">
                  Repay {item.personName} ·{" "}
                  <span className="text-on-surface">{item.dueLabel}</span>
                </span>
                <span className="font-semibold text-warning shrink-0">
                  {money(item.amountPaise)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-on-surface-variant">
            No active recurring bills or dated repayments projected for {monthLabel(month)}.
          </p>
        )}
      </section>
    );
  }

  const totalCommitments = recurringSummary.totalPaise + dueBorrowingsTotal;
  const netPaise = safeToSpendPaise - totalCommitments;
  const isAtOrBelowZero = netPaise <= 0;

  const billParts = recurringSummary.bills.map((b) => `${b.name} ${b.dueLabel}`);
  const dueParts = dueBorrowings.map(
    (d) => `Repay ${d.personName} (${d.isOverdue ? "Overdue" : d.dueLabel})`,
  );
  const allParts = [...billParts, ...dueParts];

  const summaryParts: string[] = [];
  if (recurringSummary.totalPaise > 0) {
    summaryParts.push(`Upcoming bills: ${money(recurringSummary.totalPaise)}`);
  }
  if (dueBorrowingsTotal > 0) {
    summaryParts.push(`Borrowed dues: ${money(dueBorrowingsTotal)}`);
  }

  const upcomingSummaryText =
    allParts.length > 0
      ? `${summaryParts.join(" + ")}: ${allParts.join(", ")}`
      : "No upcoming recurring bills or dated repayments due this month.";

  return (
    <section
      aria-label={`Net spendable for ${monthLabel(month)}`}
      className={`rounded-md border p-4 sm:p-5 space-y-3 ${
        isAtOrBelowZero
          ? "border-negative/50 bg-negative-tint"
          : "border-hairline bg-surface"
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Net spendable
            </span>
            {isAtOrBelowZero ? (
              <span className="bh-badge-negative uppercase tracking-wider text-[10px]">
                <span aria-hidden="true">!</span>
                <span>
                  {safeToSpendPaise > 0
                    ? "Covered by upcoming commitments"
                    : "At or below floor"}
                </span>
              </span>
            ) : (
              <span className="bh-badge-indigo uppercase tracking-wider text-[10px]">
                <span aria-hidden="true">✓</span>
                <span>After bills &amp; dues</span>
              </span>
            )}
          </div>

          <p className="text-xs text-muted tabular-nums">
            {upcomingSummaryText}
          </p>
        </div>

        <div className="shrink-0 sm:text-right">
          {isAtOrBelowZero ? (
            <div>
              <span className="text-2xl sm:text-3xl font-bold tracking-tight text-negative font-sans tabular-nums">
                {hideFigures ? "••••••" : "₹0"}
              </span>
              {!hideFigures && netPaise < 0 && (
                <p className="text-[11px] font-semibold text-negative tabular-nums">
                  {formatRupees(Math.abs(netPaise))} short for bills &amp; dues
                </p>
              )}
            </div>
          ) : (
            <span className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground font-sans tabular-nums">
              {money(netPaise)}
            </span>
          )}
        </div>
      </div>

      {/* Exact itemized math breakdown */}
      <div className="rounded-md border border-hairline bg-surface-alt px-3.5 py-2.5 space-y-1.5 text-xs tabular-nums">
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted">Safe to spend (above floor)</span>
          <span className="font-semibold text-foreground">{money(safeToSpendPaise)}</span>
        </div>

        {recurringSummary.bills.map((bill) => (
          <div key={bill.ruleId} className="flex items-center justify-between gap-3">
            <span className="text-muted truncate">
              − {bill.name} <span className="text-foreground/80">({bill.dueLabel})</span>
            </span>
            <span className="font-semibold text-warning shrink-0">
              −{money(bill.amountPaise)}
            </span>
          </div>
        ))}

        {dueBorrowings.map((item) => (
          <div key={item.id} className="flex items-center justify-between gap-3">
            <span className="text-muted flex flex-wrap items-center gap-1.5 min-w-0">
              <span>
                − Repay {item.personName}{" "}
                <span className="text-foreground/80">({item.dueLabel})</span>
              </span>
              {item.isOverdue && (
                <span className="bh-badge-negative uppercase text-[10px]">
                  <span aria-hidden="true">!</span> Overdue
                </span>
              )}
            </span>
            <span className="font-semibold text-negative shrink-0">
              −{money(item.amountPaise)}
            </span>
          </div>
        ))}

        <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-hairline">
          <span className="font-semibold text-foreground">= Net spendable</span>
          <span
            className={`font-bold ${
              isAtOrBelowZero ? "text-negative" : "text-positive"
            }`}
          >
            {money(netPaise)}
          </span>
        </div>
      </div>

      {/* Undated borrowings: surfaced as informational note without subtracting */}
      {undatedBorrowings.length > 0 && (
        <div
          role="note"
          className="rounded-xl border border-surface-container-highest/60 bg-surface-container/50 px-3.5 py-2 text-[11px] text-on-surface-variant flex flex-wrap items-center justify-between gap-2 tabular-nums"
        >
          <span>
            <strong className="text-on-surface">Undated borrowings (not subtracted):</strong>{" "}
            {undatedBorrowings.map((u) => `${u.personName} (${money(u.amountPaise)})`).join(", ")}
          </span>
          <span className="font-semibold text-on-surface shrink-0">
            Total {money(undatedBorrowingsTotal)}
          </span>
        </div>
      )}

      {!readOnly && (
        <div className="flex flex-wrap justify-end gap-4">
          <Link
            href="/recurring"
            className="text-[11px] font-semibold text-primary-soft hover:underline"
          >
            Manage recurring →
          </Link>
          <Link
            href="/lendings"
            className="text-[11px] font-semibold text-primary-soft hover:underline"
          >
            Manage lendings →
          </Link>
        </div>
      )}
    </section>
  );
}
