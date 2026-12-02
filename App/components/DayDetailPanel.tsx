"use client";

import Link from "next/link";
import { formatRupees } from "@/lib/money";
import { dateKeyInIST, formatDate } from "@/lib/dates";
import { type IncomeRow, type TransactionRow } from "@/lib/types";

interface DayDetailPanelProps {
  date: string | null;
  basePath: string; // "" or "/c/[customerId]"
  onClose: () => void;
  transactions: TransactionRow[];
  income: IncomeRow[];
  hideFigures?: boolean;
}

export function DayDetailPanel({
  date,
  basePath,
  onClose,
  transactions,
  income,
  hideFigures = false,
}: DayDetailPanelProps) {
  if (!date) return null;

  const displayMoney = (paise: number) => (hideFigures ? "••••••" : formatRupees(paise));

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

  // Link to existing ledger with exact date bounds filter
  const ledgerHref = `${basePath}/ledger?from=${date}&to=${date}`;

  return (
    <>
      {/* Mobile Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Container: Slide-over on Desktop, Bottom Sheet on Mobile */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Details for ${formatDate(date)}`}
        className="fixed z-50 transition-all duration-300 ease-out bg-surface-container border-surface-container-highest shadow-2xl flex flex-col
          bottom-0 left-0 right-0 max-h-[85vh] rounded-t-2xl border-t
          lg:bottom-auto lg:top-0 lg:right-0 lg:left-auto lg:h-full lg:w-96 lg:max-h-none lg:rounded-none lg:border-l lg:border-t-0"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-surface-container-highest/60 shrink-0">
          <div>
            <h2 className="text-base font-bold text-on-surface tracking-tight">
              {formatDate(date)}
            </h2>
            <p className="text-xs text-on-surface-variant">Daily Activity</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 inline-flex items-center justify-center p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
            aria-label="Close day detail"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Totals Summary */}
        <div className="p-4 grid grid-cols-2 gap-2 border-b border-surface-container-highest/60 bg-surface-container-low shrink-0">
          <div className="p-2.5 rounded-xl bg-surface-container border border-surface-container-highest/40 flex flex-col">
            <span className="text-[10px] font-semibold text-on-surface-variant uppercase tracking-wider">
              Spent
            </span>
            <span className="text-sm font-bold text-on-surface font-mono tabular-nums">
              {displayMoney(regularSpendPaise)}
            </span>
          </div>

          <div className="p-2.5 rounded-xl bg-surface-container border border-surface-container-highest/40 flex flex-col">
            <span className="text-[10px] font-semibold text-on-surface-variant uppercase tracking-wider">
              Income
            </span>
            <span className="text-sm font-bold text-secondary-emerald font-mono tabular-nums">
              {displayMoney(incomePaise)}
            </span>
          </div>

          {emergencySpendPaise > 0 && (
            <div className="col-span-2 p-2.5 rounded-xl bg-alert-amber/10 border border-alert-amber/30 flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 text-alert-amber font-semibold">
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <span>Paid from emergency reserve</span>
              </div>
              <span className="font-mono tabular-nums font-bold text-alert-amber">
                {displayMoney(emergencySpendPaise)}
              </span>
            </div>
          )}
        </div>

        {/* Entries List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {dayTransactions.length === 0 && dayIncome.length === 0 ? (
            <div className="py-12 text-center text-sm text-on-surface-variant">
              No transactions or income on this day.
            </div>
          ) : (
            <>
              {/* Transactions list */}
              {dayTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="p-3 rounded-xl bg-surface-container border border-surface-container-highest/40 flex flex-col gap-1 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-on-surface truncate max-w-[180px]">
                      {tx.note || "Expense"}
                    </span>
                    <span className="font-mono tabular-nums font-bold text-on-surface">
                      -{displayMoney(tx.amount_paise)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
                    <span>{tx.payment_method || "Payment"}</span>
                    {tx.from_emergency && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-alert-amber/20 text-alert-amber border border-alert-amber/30">
                        Emergency
                      </span>
                    )}
                  </div>
                </div>
              ))}

              {/* Income list */}
              {dayIncome.map((inc) => {
                const netIncome = inc.amount_paise - (inc.tds_paise ?? 0);
                return (
                  <div
                    key={inc.id}
                    className="p-3 rounded-xl bg-surface-container border border-secondary-emerald/30 flex flex-col gap-1 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-on-surface truncate max-w-[180px]">
                        {inc.source || "Income"}
                      </span>
                      <span className="font-mono tabular-nums font-bold text-secondary-emerald">
                        +{displayMoney(netIncome)}
                      </span>
                    </div>
                    {inc.tds_paise > 0 && (
                      <div className="text-[11px] text-on-surface-variant tabular-nums">
                        Gross {displayMoney(inc.amount_paise)} − TDS {displayMoney(inc.tds_paise)}
                      </div>
                    )}
                    {inc.client && (
                      <div className="text-[11px] text-on-surface-variant truncate">
                        Client: {inc.client}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>

        {/* Footer with Open in Ledger */}
        <div className="p-4 border-t border-surface-container-highest/60 shrink-0 bg-surface-container">
          <Link
            href={ledgerHref}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary-container text-on-primary-container font-semibold text-xs shadow-[0_0_16px_rgba(37,99,235,0.35)] hover:brightness-110 active:scale-[0.99] transition-all"
          >
            <span>Open in ledger</span>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
            </svg>
          </Link>
        </div>
      </aside>
    </>
  );
}
