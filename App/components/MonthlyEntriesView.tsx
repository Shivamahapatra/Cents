"use client";

import { useState } from "react";
import { EntryList } from "@/components/EntryList";
import { useOptionalEntryUi } from "@/components/EntryProvider";
import { MonthNav } from "@/components/MonthNav";
import { SpendingBreakdownCard } from "@/components/SpendingBreakdownCard";
import { monthLabel } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import type { SpendingBreakdown } from "@/lib/spendingBreakdown";
import type { CategoryRow, IncomeRow, TransactionRow } from "@/lib/types";

type Props =
  | {
      kind: "spend";
      month: string;
      basePath: string;
      showDeleted: boolean;
      canToggleDeleted: boolean;
      canEdit: boolean;
      error?: boolean;
      rows: TransactionRow[];
      categories: CategoryRow[];
      breakdown: SpendingBreakdown;
    }
  | {
      kind: "income";
      month: string;
      basePath: string;
      showDeleted: boolean;
      canToggleDeleted: boolean;
      canEdit: boolean;
      error?: boolean;
      rows: IncomeRow[];
    };

export function MonthlyEntriesView(props: Props) {
  const [hideFigures, setHideFigures] = useState(false);
  const entryUi = useOptionalEntryUi();
  const isIncome = props.kind === "income";
  const headingId = isIncome ? "income-heading" : "spend-heading";

  const money = (paise: number) => (hideFigures ? "••••••" : formatRupees(paise));

  const liveRows = props.rows.filter((r) => r.deleted_at === null);
  const totalGross = liveRows.reduce((sum, r) => sum + r.amount_paise, 0);
  const totalTds = isIncome
    ? props.rows
        .filter((r): r is IncomeRow => r.deleted_at === null)
        .reduce((sum, r) => sum + r.tds_paise, 0)
    : 0;
  const totalEmergency = !isIncome
    ? props.rows
        .filter((r): r is TransactionRow => r.deleted_at === null && r.from_emergency)
        .reduce((sum, r) => sum + r.amount_paise, 0)
    : 0;
  const totalNetReceived = totalGross - totalTds;

  return (
    <section aria-labelledby={headingId} className="space-y-6">
      {/* Unified Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 id={headingId} className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          {isIncome ? "Income" : "Spending"}
        </h1>

        <div className="flex flex-wrap items-center gap-2.5">
          {props.canEdit && (
            <button
              type="button"
              onClick={() => setHideFigures((v) => !v)}
              aria-pressed={hideFigures}
              className="min-h-11 lg:min-h-9 inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-hairline bg-surface hover:bg-surface-hover text-xs font-semibold text-muted hover:text-foreground transition-colors cursor-pointer"
              title="Toggle rupee visibility"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                {hideFigures ? (
                  <>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </>
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                )}
              </svg>
              <span>{hideFigures ? "Show figures" : "Hide figures"}</span>
            </button>
          )}

          <MonthNav
            basePath={props.basePath}
            month={props.month}
            showDeleted={props.showDeleted}
            canToggleDeleted={props.canToggleDeleted}
          />
        </div>
      </div>

      {props.error && (
        <p role="alert" className="bh-toast-error">
          Could not load {isIncome ? "income" : "spending"}. Please refresh.
        </p>
      )}

      {/* Bahi Khata Monthly Totals Strip */}
      {!props.error && liveRows.length > 0 && (
        <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-3 border-y border-hairline py-4 font-sans tabular-nums">
          {isIncome ? (
            <>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Net received
                </dt>
                <dd className="mt-1 text-xl sm:text-2xl font-bold text-positive">
                  +{money(totalNetReceived)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Gross income
                </dt>
                <dd className="mt-1 text-lg sm:text-xl font-semibold text-foreground">
                  {money(totalGross)}
                </dd>
              </div>
              {totalTds > 0 && (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    TDS withheld
                  </dt>
                  <dd className="mt-1 text-lg sm:text-xl font-semibold text-foreground">
                    {money(totalTds)}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Entries
                </dt>
                <dd className="mt-1 text-lg sm:text-xl font-semibold text-foreground">
                  {liveRows.length}
                </dd>
              </div>
            </>
          ) : (
            <>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Total spent
                </dt>
                <dd className="mt-1 text-xl sm:text-2xl font-bold text-foreground">
                  {money(totalGross)}
                </dd>
              </div>
              {totalEmergency > 0 && (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-warning">
                    From emergency fund
                  </dt>
                  <dd className="mt-1 text-lg sm:text-xl font-semibold text-warning">
                    {money(totalEmergency)}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Entries
                </dt>
                <dd className="mt-1 text-lg sm:text-xl font-semibold text-foreground">
                  {liveRows.length}
                </dd>
              </div>
            </>
          )}
        </dl>
      )}

      {/* Breakdown Chart for Non-Empty Spending Months */}
      {!props.error && props.kind === "spend" && liveRows.length > 0 && (
        <SpendingBreakdownCard
          month={props.month}
          breakdown={props.breakdown}
          hideFigures={hideFigures}
          readOnly={!props.canEdit}
        />
      )}

      {/* Single Calm Empty State or Ruled Ledger List */}
      {props.rows.length === 0 && !props.error ? (
        <div className="bh-card p-8 text-center space-y-3">
          <p className="text-sm font-medium text-foreground">
            No {isIncome ? "income" : "spending"} logged for {monthLabel(props.month)}.
          </p>
          {props.canEdit && entryUi?.canEdit && (
            <button
              type="button"
              onClick={() => entryUi.openCreate(isIncome ? "income" : "spend")}
              className="bh-btn-primary text-xs sm:text-sm"
            >
              {isIncome ? "Record income" : "Record expense"}
            </button>
          )}
        </div>
      ) : props.kind === "income" ? (
        <EntryList kind="income" rows={props.rows} hideFigures={hideFigures} />
      ) : (
        <EntryList
          kind="spend"
          rows={props.rows}
          categories={props.categories}
          hideFigures={hideFigures}
        />
      )}
    </section>
  );
}
