"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { categoryPath } from "@/lib/categories";
import { formatDate } from "@/lib/dates";
import { fyLabel, type FinancialYearInfo } from "@/lib/financialYear";
import { formatRupees } from "@/lib/money";
import type { CategoryRow, PeriodTotalRow, TaxFlag } from "@/lib/types";

interface Props {
  rows: PeriodTotalRow[];
  startDate: string;
  endDate: string;
  selectedFy: string;
  fys: FinancialYearInfo[];
  categories: CategoryRow[];
  basePath?: string;
  ledgerBasePath?: string;
}

interface TaxFlagSummary {
  flag: TaxFlag;
  entries: number;
  gross_paise: number;
  tds_paise: number;
  net_paise: number;
}

interface CategorySpendSummary {
  category_id: string;
  category_path: string;
  entries: number;
  amount_paise: number;
}

export function SummaryView({
  rows,
  startDate,
  endDate,
  selectedFy,
  fys,
  categories,
  basePath = "/summary",
  ledgerBasePath = "/ledger",
}: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const isCustom = Boolean(searchParams.get("from") && searchParams.get("to"));
  const [customFrom, setCustomFrom] = useState(searchParams.get("from") || startDate);
  const [customTo, setCustomTo] = useState(searchParams.get("to") || endDate);
  const [showCustomRange, setShowCustomRange] = useState(isCustom);

  function handleFyChange(code: string) {
    setShowCustomRange(false);
    router.push(`${basePath}?fy=${code}`);
  }

  function handleCustomRangeSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (customFrom && customTo) {
      router.push(`${basePath}?from=${customFrom}&to=${customTo}`);
    }
  }

  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  // 1. Process Income
  const incomeRows = rows.filter((r) => r.entry_kind === "income");
  const incomeByFlag = new Map<TaxFlag, TaxFlagSummary>();
  let totalIncomeGross = 0;
  let totalIncomeTds = 0;
  let totalIncomeNet = 0;
  let totalIncomeEntries = 0;

  for (const r of incomeRows) {
    const prev = incomeByFlag.get(r.tax_flag) ?? {
      flag: r.tax_flag,
      entries: 0,
      gross_paise: 0,
      tds_paise: 0,
      net_paise: 0,
    };
    prev.entries += Number(r.entries);
    prev.gross_paise += Number(r.gross_paise);
    prev.tds_paise += Number(r.tds_paise);
    prev.net_paise += Number(r.net_paise);
    incomeByFlag.set(r.tax_flag, prev);

    totalIncomeGross += Number(r.gross_paise);
    totalIncomeTds += Number(r.tds_paise);
    totalIncomeNet += Number(r.net_paise);
    totalIncomeEntries += Number(r.entries);
  }

  // 2. Process Spending
  const spendRows = rows.filter((r) => r.entry_kind === "spend");
  const spendByFlag = new Map<TaxFlag, { entries: number; amount_paise: number }>();
  const businessSpendByCat = new Map<string, CategorySpendSummary>();
  const personalSpendByCat = new Map<string, CategorySpendSummary>();
  let totalSpendAmount = 0;
  let totalSpendEntries = 0;

  for (const r of spendRows) {
    const amt = Number(r.gross_paise);
    const count = Number(r.entries);
    totalSpendAmount += amt;
    totalSpendEntries += count;

    const prevFlag = spendByFlag.get(r.tax_flag) ?? { entries: 0, amount_paise: 0 };
    prevFlag.entries += count;
    prevFlag.amount_paise += amt;
    spendByFlag.set(r.tax_flag, prevFlag);

    if (r.category_id) {
      const catPath = categoryPath(r.category_id, categoryMap);
      const targetMap =
        r.tax_flag === "business"
          ? businessSpendByCat
          : r.tax_flag === "personal"
          ? personalSpendByCat
          : null;
      if (targetMap) {
        const prevCat = targetMap.get(r.category_id) ?? {
          category_id: r.category_id,
          category_path: catPath,
          entries: 0,
          amount_paise: 0,
        };
        prevCat.entries += count;
        prevCat.amount_paise += amt;
        targetMap.set(r.category_id, prevCat);
      }
    }
  }

  const businessCatList = Array.from(businessSpendByCat.values()).sort(
    (a, b) => b.amount_paise - a.amount_paise,
  );
  const personalCatList = Array.from(personalSpendByCat.values()).sort(
    (a, b) => b.amount_paise - a.amount_paise,
  );

  // 3. Unsure warning metrics
  const unsureIncome = incomeByFlag.get("unsure") ?? {
    flag: "unsure" as TaxFlag,
    entries: 0,
    gross_paise: 0,
    tds_paise: 0,
    net_paise: 0,
  };
  const unsureSpend = spendByFlag.get("unsure") ?? { entries: 0, amount_paise: 0 };
  const totalUnsureEntries = unsureIncome.entries + unsureSpend.entries;
  const totalUnsurePaise = unsureIncome.gross_paise + unsureSpend.amount_paise;

  const ledgerUnsureLink = isCustom
    ? `${ledgerBasePath}?tax=unsure&from=${startDate}&to=${endDate}`
    : `${ledgerBasePath}?tax=unsure&fy=${selectedFy}`;

  const periodNetPaise = totalIncomeNet - totalSpendAmount;

  const exportHref = isCustom
    ? `${basePath.endsWith("/summary") ? basePath.replace(/\/summary$/, "/export") : "/export"}?from=${startDate}&to=${endDate}`
    : `${basePath.endsWith("/summary") ? basePath.replace(/\/summary$/, "/export") : "/export"}?fy=${selectedFy}`;

  return (
    <div className="space-y-6">
      {/* Period Selector Card */}
      <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="fy-picker" className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">
              Period:
            </label>
            <select
              id="fy-picker"
              value={isCustom ? "custom" : selectedFy}
              onChange={(e) => {
                if (e.target.value === "custom") {
                  setShowCustomRange(true);
                } else {
                  handleFyChange(e.target.value);
                }
              }}
              className="min-h-10 rounded-xl border border-surface-container-highest bg-surface-container px-3 text-xs font-semibold text-on-surface outline-none cursor-pointer"
            >
              {fys.map((f) => (
                <option key={f.code} value={f.code}>
                  {f.label} ({formatDate(f.start)} – {formatDate(f.end)})
                </option>
              ))}
              <option value="custom">Custom Date Range…</option>
            </select>
          </div>

          <div className="flex items-center gap-2.5">
            <a
              href={exportHref}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-surface-container-highest bg-surface-container hover:bg-surface-container-high px-3.5 text-xs font-semibold text-on-surface transition-colors cursor-pointer"
              title="Download Excel workbook"
            >
              <svg className="w-4 h-4 text-secondary-emerald" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <span>Export Excel</span>
            </a>

            <button
              type="button"
              onClick={() => setShowCustomRange(!showCustomRange)}
              className="text-xs text-primary-soft hover:underline font-medium cursor-pointer"
            >
              {showCustomRange ? "Hide custom range ▲" : "Custom range ▼"}
            </button>
          </div>
        </div>

        {showCustomRange && (
          <form onSubmit={handleCustomRangeSubmit} className="flex flex-wrap items-center gap-2 border-t border-surface-container-highest/60 pt-3">
            <span className="text-xs text-on-surface-variant font-medium">From:</span>
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="min-h-9 rounded-xl border border-surface-container-highest bg-surface-container px-2.5 text-xs text-on-surface"
            />
            <span className="text-xs text-on-surface-variant font-medium">To:</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="min-h-9 rounded-xl border border-surface-container-highest bg-surface-container px-2.5 text-xs text-on-surface"
            />
            <button
              type="submit"
              className="min-h-9 rounded-xl bg-primary-container px-3.5 text-xs font-bold text-on-primary-container hover:brightness-110 active:scale-95 transition-all cursor-pointer"
            >
              Apply Range
            </button>
          </form>
        )}
      </div>

      {/* Period Notice */}
      <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3 text-xs text-on-surface-variant">
        <span className="font-semibold text-on-surface">Note: </span>
        These figures represent period ledger totals between{" "}
        <span className="font-medium text-on-surface">{formatDate(startDate)}</span> and{" "}
        <span className="font-medium text-on-surface">{formatDate(endDate)}</span>. They reflect cumulative cash flow during this interval, not the current account balance.
      </div>

      {/* Unsure Items Highlight Banner */}
      {totalUnsureEntries > 0 && (
        <div className="bh-toast-warning p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <svg className="w-4 h-4 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              </svg>
              <div>
                <h3 className="text-sm font-semibold text-warning">
                  {totalUnsureEntries} {totalUnsureEntries === 1 ? "entry" : "entries"} flagged as Unsure ({formatRupees(totalUnsurePaise)})
                </h3>
                <p className="mt-0.5 text-xs text-muted leading-relaxed">
                  {unsureIncome.entries > 0 && `${unsureIncome.entries} income (${formatRupees(unsureIncome.gross_paise)})`}
                  {unsureIncome.entries > 0 && unsureSpend.entries > 0 && " · "}
                  {unsureSpend.entries > 0 && `${unsureSpend.entries} spend (${formatRupees(unsureSpend.amount_paise)})`}
                  {" requires auditor or owner reclassification into Business or Personal."}
                </p>
              </div>
            </div>

            <Link
              href={ledgerUnsureLink}
              className="bh-btn-secondary shrink-0 self-start sm:self-auto text-xs"
            >
              Review in Ledger →
            </Link>
          </div>
        </div>
      )}

      {/* Grand Totals */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 tabular-nums">
        <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">Total Net Income Received</p>
          <p className="mt-1.5 text-2xl font-extrabold text-secondary-emerald">
            +{formatRupees(totalIncomeNet)}
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">
            Gross {formatRupees(totalIncomeGross)} · TDS {formatRupees(totalIncomeTds)}
          </p>
        </div>

        <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">Total Period Spending</p>
          <p className="mt-1.5 text-2xl font-extrabold text-on-surface">
            −{formatRupees(totalSpendAmount)}
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">{totalSpendEntries} vouchers logged</p>
        </div>

        <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">Net Cash Flow (Period)</p>
          <p className={`mt-1.5 text-2xl font-extrabold ${periodNetPaise >= 0 ? "text-secondary-emerald" : "text-alert-red"}`}>
            {formatRupees(periodNetPaise)}
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">Net Income minus All Spending</p>
        </div>
      </div>

      {/* Income Summary by Tax Flag */}
      <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 sm:p-6 shadow-sm space-y-4">
        <h2 className="text-sm sm:text-base font-bold text-on-surface border-b border-surface-container-highest/60 pb-3">Income by Tax Classification</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse tabular-nums">
            <thead className="border-b border-surface-container-highest text-on-surface-variant uppercase text-[10px] font-semibold tracking-wider">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Classification</th>
                <th className="py-2.5 px-3 text-right font-semibold">Entries</th>
                <th className="py-2.5 px-3 text-right font-semibold">Gross Amount</th>
                <th className="py-2.5 px-3 text-right font-semibold">TDS Withheld</th>
                <th className="py-2.5 px-3 text-right font-bold text-on-surface">Net Received</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-highest/40">
              {(["business", "personal", "unsure"] as const).map((flag) => {
                const s = incomeByFlag.get(flag) ?? { entries: 0, gross_paise: 0, tds_paise: 0, net_paise: 0 };
                return (
                  <tr key={flag} className="hover:bg-surface-container/50 transition-colors">
                    <td className="py-3 px-3 font-semibold capitalize text-on-surface">{flag}</td>
                    <td className="py-3 px-3 text-right text-on-surface-variant">{s.entries}</td>
                    <td className="py-3 px-3 text-right text-on-surface">{formatRupees(s.gross_paise)}</td>
                    <td className="py-3 px-3 text-right text-on-surface-variant">{formatRupees(s.tds_paise)}</td>
                    <td className="py-3 px-3 text-right font-bold text-secondary-emerald">
                      {formatRupees(s.net_paise)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t-2 border-surface-container-highest/80 font-bold text-xs">
              <tr>
                <td className="py-3 px-3 text-on-surface">Total Income</td>
                <td className="py-3 px-3 text-right text-on-surface-variant">{totalIncomeEntries}</td>
                <td className="py-3 px-3 text-right text-on-surface">{formatRupees(totalIncomeGross)}</td>
                <td className="py-3 px-3 text-right text-on-surface-variant">{formatRupees(totalIncomeTds)}</td>
                <td className="py-3 px-3 text-right text-secondary-emerald">{formatRupees(totalIncomeNet)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Spending Summary by Tax Flag & Category Breakdown */}
      <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 sm:p-6 shadow-sm space-y-5">
        <h2 className="text-sm sm:text-base font-bold text-on-surface border-b border-surface-container-highest/60 pb-3">Spending by Classification & Category</h2>

        {/* Flag Totals */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 tabular-nums">
          {(["business", "personal", "unsure"] as const).map((flag) => {
            const s = spendByFlag.get(flag) ?? { entries: 0, amount_paise: 0 };
            return (
              <div key={flag} className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3.5">
                <span className="text-[10px] uppercase font-bold tracking-wider text-on-surface-variant capitalize">
                  {flag} Spending
                </span>
                <p className="mt-1 text-base sm:text-lg font-bold text-on-surface">
                  {formatRupees(s.amount_paise)}
                </p>
                <p className="text-[11px] text-on-surface-variant">{s.entries} vouchers</p>
              </div>
            );
          })}
        </div>

        {/* Category Breakdowns: Business and Personal */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 pt-2">
          {/* Business Categories */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-accent">
              Business Spending Breakdown
            </h3>
            {businessCatList.length === 0 ? (
              <p className="text-xs text-on-surface-variant">No business spending in this period.</p>
            ) : (
              <ul className="space-y-2 text-xs tabular-nums">
                {businessCatList.map((c) => (
                  <li
                    key={c.category_id}
                    className="flex items-center justify-between rounded-xl border border-surface-container-highest/60 bg-surface-container px-3 py-2"
                  >
                    <span className="font-medium text-on-surface break-words pr-2">
                      {c.category_path}
                    </span>
                    <span className="shrink-0 font-bold text-on-surface">
                      {formatRupees(c.amount_paise)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Personal Categories */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-primary-soft">
              Personal Spending Breakdown
            </h3>
            {personalCatList.length === 0 ? (
              <p className="text-xs text-on-surface-variant">No personal spending in this period.</p>
            ) : (
              <ul className="space-y-2 text-xs tabular-nums">
                {personalCatList.map((c) => (
                  <li
                    key={c.category_id}
                    className="flex items-center justify-between rounded-xl border border-surface-container-highest/60 bg-surface-container px-3 py-2"
                  >
                    <span className="font-medium text-on-surface break-words pr-2">
                      {c.category_path}
                    </span>
                    <span className="shrink-0 font-bold text-on-surface">
                      {formatRupees(c.amount_paise)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
