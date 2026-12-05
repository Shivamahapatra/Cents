"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { formatRupees } from "@/lib/money";
import { dateKeyInIST, formatDate } from "@/lib/dates";
import { type IncomeRow, type TransactionRow } from "@/lib/types";
import { EmergencyMarker, IncomeMarker } from "./CalendarMarkers";

interface DayDetailPanelProps {
  date: string | null;
  basePath: string; // "" or "/c/[customerId]"
  onClose: () => void;
  transactions: TransactionRow[];
  income: IncomeRow[];
  hideFigures?: boolean;
}

const labelClass = "text-[11px] font-semibold uppercase tracking-wider text-muted";

export function DayDetailPanel({
  date,
  basePath,
  onClose,
  transactions,
  income,
  hideFigures = false,
}: DayDetailPanelProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Dialog behaviour: Escape closes, focus moves in and is restored, background scroll is locked.
  useEffect(() => {
    if (!date) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onCloseRef.current();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [date]);

  if (!date || typeof document === "undefined") return null;

  const displayMoney = (paise: number) => (hideFigures ? "••••••" : formatRupees(paise));
  const signed = (sign: "+" | "−", paise: number) => (hideFigures ? "••••••" : `${sign}${formatRupees(paise)}`);

  // Filter entries for this specific date in Asia/Kolkata
  const dayTransactions = transactions.filter((t) => dateKeyInIST(t.entry_date) === date);
  const dayIncome = income.filter((i) => dateKeyInIST(i.entry_date) === date);

  // Totals match month_daily_spend: active rows only, net income after TDS
  const activeTransactions = dayTransactions.filter((t) => !t.deleted_at);
  const activeIncome = dayIncome.filter((i) => !i.deleted_at);

  const regularSpendPaise = activeTransactions
    .filter((t) => !t.from_emergency)
    .reduce((sum, t) => sum + t.amount_paise, 0);

  const emergencySpendPaise = activeTransactions
    .filter((t) => t.from_emergency)
    .reduce((sum, t) => sum + t.amount_paise, 0);

  const incomePaise = activeIncome.reduce(
    (sum, i) => sum + (i.amount_paise - (i.tds_paise ?? 0)),
    0,
  );

  const isEmpty = dayTransactions.length === 0 && dayIncome.length === 0;
  const hasDeleted =
    dayTransactions.some((t) => t.deleted_at) || dayIncome.some((i) => i.deleted_at);

  // Link to existing ledger with exact date bounds filter
  const ledgerHref = `${basePath}/ledger?from=${date}&to=${date}`;

  return createPortal(
    <>
      <div className="fixed inset-0 z-[55] bg-foreground/50 lg:bg-foreground/20" onClick={onClose} aria-hidden="true" />

      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="day-detail-title"
        className="fixed z-[60] flex flex-col bg-surface text-foreground border-hairline shadow-sheet lg:shadow-dialog
          bottom-0 left-0 right-0 max-h-[85dvh] rounded-t-md border-t
          lg:bottom-auto lg:top-0 lg:right-0 lg:left-auto lg:h-full lg:w-96 lg:max-h-none lg:rounded-none lg:border-l lg:border-t-0"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3 border-b border-hairline shrink-0">
          <div>
            <h2 id="day-detail-title" className="text-lg font-semibold text-foreground tabular-nums">
              {formatDate(date)}
            </h2>
            <p className="text-xs text-muted">
              {isEmpty
                ? "No entries"
                : `${dayTransactions.length + dayIncome.length} ${
                    dayTransactions.length + dayIncome.length === 1 ? "entry" : "entries"
                  }`}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="min-h-11 min-w-11 lg:min-h-9 lg:min-w-9 inline-flex items-center justify-center rounded border border-hairline text-muted hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
            aria-label="Close day detail"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Day totals */}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 px-4 py-3 border-b border-hairline bg-surface-alt shrink-0 tabular-nums">
          <div>
            <dt className={labelClass}>Spent</dt>
            <dd className="mt-0.5 text-lg font-bold text-foreground">{displayMoney(regularSpendPaise)}</dd>
          </div>
          <div>
            <dt className={labelClass}>Net income</dt>
            <dd className="mt-0.5 text-lg font-bold text-positive">{displayMoney(incomePaise)}</dd>
          </div>
          {emergencySpendPaise > 0 && (
            <div className="col-span-2 flex items-center justify-between gap-2 border-t border-hairline pt-2 text-xs">
              <dt className="inline-flex items-center gap-1.5 font-semibold text-warning">
                <EmergencyMarker />
                From emergency fund
              </dt>
              <dd className="font-bold text-warning">{displayMoney(emergencySpendPaise)}</dd>
            </div>
          )}
        </dl>

        {/* Entries */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          {isEmpty ? (
            <p className="px-4 py-10 text-center text-sm text-muted">Nothing recorded on this day.</p>
          ) : (
            <>
              <ul className="divide-y divide-hairline">
                {dayTransactions.map((tx) => {
                  const isDeleted = Boolean(tx.deleted_at);
                  const meta = [tx.payment_method, tx.tax_flag !== "unsure" ? tx.tax_flag : null].filter(Boolean);
                  return (
                    <li key={tx.id} className={`px-4 py-3 text-sm ${isDeleted ? "opacity-65" : ""}`}>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className={`min-w-0 flex-1 truncate font-medium ${isDeleted ? "line-through text-muted" : "text-foreground"}`}>
                          {tx.note || "Expense"}
                        </span>
                        <span className={`shrink-0 tabular-nums font-semibold ${isDeleted ? "line-through text-muted" : "text-foreground"}`}>
                          {signed("−", tx.amount_paise)}
                        </span>
                      </div>
                      {(meta.length > 0 || tx.from_emergency || tx.recurring_rule_id || isDeleted) && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                          {meta.length > 0 && <span className="capitalize">{meta.join(" · ")}</span>}
                          {tx.from_emergency && (
                            <span className="bh-badge-warning">
                              <EmergencyMarker className="-ml-0.5 border-0 bg-transparent" />
                              Emergency
                            </span>
                          )}
                          {tx.recurring_rule_id && <span className="bh-badge-indigo">Recurring</span>}
                          {isDeleted && <span className="bh-badge-negative">Deleted</span>}
                        </div>
                      )}
                    </li>
                  );
                })}

                {dayIncome.map((inc) => {
                  const isDeleted = Boolean(inc.deleted_at);
                  const netIncome = inc.amount_paise - (inc.tds_paise ?? 0);
                  const meta = [
                    inc.client ? `Client: ${inc.client}` : null,
                    inc.invoice_number ? `Invoice ${inc.invoice_number}` : null,
                    inc.tax_flag !== "unsure" ? inc.tax_flag : null,
                  ].filter(Boolean);
                  return (
                    <li key={inc.id} className={`px-4 py-3 text-sm ${isDeleted ? "opacity-65" : ""}`}>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 flex-1 inline-flex items-center gap-1.5">
                          <IncomeMarker />
                          <span className={`truncate font-medium ${isDeleted ? "line-through text-muted" : "text-foreground"}`}>
                            {inc.source || "Income"}
                          </span>
                        </span>
                        <span className={`shrink-0 tabular-nums font-semibold ${isDeleted ? "line-through text-muted" : "text-positive"}`}>
                          {signed("+", netIncome)}
                        </span>
                      </div>
                      {(inc.tds_paise > 0 || meta.length > 0 || isDeleted) && (
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                          {inc.tds_paise > 0 && (
                            <span className="tabular-nums">
                              Gross {displayMoney(inc.amount_paise)} − TDS {displayMoney(inc.tds_paise)}
                            </span>
                          )}
                          {meta.length > 0 && <span className="truncate">{meta.join(" · ")}</span>}
                          {isDeleted && <span className="bh-badge-negative">Deleted</span>}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              {hasDeleted && (
                <p className="px-4 py-3 text-xs text-muted border-t border-hairline">
                  Deleted entries are shown struck through and are not counted in the day&apos;s totals.
                </p>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] border-t border-hairline shrink-0">
          <Link
            href={ledgerHref}
            className={`${isEmpty ? "bh-btn-secondary" : "bh-btn-primary"} w-full text-sm`}
          >
            <span>Open this day in ledger</span>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
            </svg>
          </Link>
        </div>
      </aside>
    </>,
    document.body,
  );
}
