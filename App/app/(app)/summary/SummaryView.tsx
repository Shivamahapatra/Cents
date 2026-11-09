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
      const targetMap = r.tax_flag === "business" ? businessSpendByCat : r.tax_flag === "personal" ? personalSpendByCat : null;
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

  // 3. Unsure section
  const unsureIncome = incomeByFlag.get("unsure") ?? { entries: 0, gross_paise: 0, net_paise: 0, tds_paise: 0, flag: "unsure" };
  const unsureSpend = spendByFlag.get("unsure") ?? { entries: 0, amount_paise: 0 };
  const totalUnsureEntries = unsureIncome.entries + unsureSpend.entries;
  const totalUnsurePaise = unsureIncome.gross_paise + unsureSpend.amount_paise;

  const ledgerUnsureLink = isCustom
    ? `${ledgerBasePath}?tax=unsure&from=${startDate}&to=${endDate}`
    : `${ledgerBasePath}?tax=unsure&fy=${selectedFy}`;

  const periodNetPaise = totalIncomeNet - totalSpendAmount;

  return (
    <div className="space-y-6">
      {/* Period Selector Card */}
      <div className="rounded-xl border border-surface-border bg-surface p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="fy-picker" className="text-xs font-semibold text-foreground-muted">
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
              className="min-h-10 rounded-lg border border-surface-border bg-background px-3 text-xs font-semibold text-foreground"
            >
              {fys.map((f) => (
                <option key={f.code} value={f.code}>
                  {f.label} ({formatDate(f.start)} – {formatDate(f.end)})
                </option>
              ))}
              <option value="custom">Custom Date Range…</option>
            </select>
          </div>

          <div className="flex items-center gap-3">
            <a
              href={
                isCustom
                  ? `${basePath.endsWith("/summary") ? basePath.replace(/\/summary$/, "/export") : "/export"}?from=${startDate}&to=${endDate}`
                  : `${basePath.endsWith("/summary") ? basePath.replace(/\/summary$/, "/export") : "/export"}?fy=${selectedFy}`
              }
              className="inline-flex min-h-9 items-center justify-center rounded-lg border border-surface-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-surface-raised"
            >
              Export to Excel (.xlsx)
            </a>

            <button
              type="button"
              onClick={() => setShowCustomRange(!showCustomRange)}
              className="text-xs text-blue-400 hover:underline"
            >
              {showCustomRange ? "Hide custom range ▲" : "Pick custom range ▼"}
            </button>
          </div>
        </div>

        {showCustomRange && (
          <form onSubmit={handleCustomRangeSubmit} className="mt-3 flex flex-wrap items-center gap-2 border-t border-surface-border pt-3">
            <span className="text-xs text-foreground-muted">From:</span>
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="min-h-9 rounded-lg border border-surface-border bg-background px-2 text-xs"
            />
            <span className="text-xs text-foreground-muted">To:</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="min-h-9 rounded-lg border border-surface-border bg-background px-2 text-xs"
            />
            <button
              type="submit"
              className="min-h-9 rounded-lg bg-accent px-3 text-xs font-semibold text-white hover:bg-accent-hover"
            >
              Apply Range
            </button>
          </form>
        )}
      </div>

      {/* Period Notice */}
      <div className="rounded-lg border border-surface-border bg-background p-3 text-xs text-foreground-muted">
        <span className="font-semibold text-foreground">Note: </span>
        These figures represent period ledger totals between{" "}
        <span className="font-medium text-foreground">{formatDate(startDate)}</span> and{" "}
        <span className="font-medium text-foreground">{formatDate(endDate)}</span>. They reflect cumulative cash flow during this interval, not the account balance.
      </div>

      {/* Unsure Items Highlight Banner */}
      {totalUnsureEntries > 0 && (
        <div className="rounded-xl border border-amber-500/60 bg-amber-950/30 p-4 text-amber-200">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <span className="text-xl" aria-hidden="true">⚠</span>
              <div>
                <h3 className="text-sm font-bold">
                  {totalUnsureEntries} {totalUnsureEntries === 1 ? "entry" : "entries"} flagged as Unsure ({formatRupees(totalUnsurePaise)})
                </h3>
                <p className="mt-0.5 text-xs text-amber-300/90">
                  {unsureIncome.entries > 0 && `${unsureIncome.entries} income (${formatRupees(unsureIncome.gross_paise)})`}
                  {unsureIncome.entries > 0 && unsureSpend.entries > 0 && " · "}
                  {unsureSpend.entries > 0 && `${unsureSpend.entries} spend (${formatRupees(unsureSpend.amount_paise)})`}
                  {" requires auditor or owner reclassification into Business or Personal."}
                </p>
              </div>
            </div>

            <Link
              href={ledgerUnsureLink}
              className="shrink-0 rounded-lg border border-amber-500/60 bg-amber-950/60 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-900/60"
            >
              Review in Ledger →
            </Link>
          </div>
        </div>
      )}

      {/* Grand Totals */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-surface-border bg-surface p-4 shadow-sm">
          <p className="text-xs uppercase text-foreground-muted">Total Net Income Received</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-400">
            +{formatRupees(totalIncomeNet)}
          </p>
          <p className="mt-0.5 text-xs text-foreground-muted">
            Gross {formatRupees(totalIncomeGross)} · TDS {formatRupees(totalIncomeTds)}
          </p>
        </div>

        <div className="rounded-xl border border-surface-border bg-surface p-4 shadow-sm">
          <p className="text-xs uppercase text-foreground-muted">Total Period Spending</p>
          <p className="mt-1 text-2xl font-extrabold text-foreground">
            −{formatRupees(totalSpendAmount)}
          </p>
          <p className="mt-0.5 text-xs text-foreground-muted">{totalSpendEntries} vouchers logged</p>
        </div>

        <div className="rounded-xl border border-surface-border bg-surface p-4 shadow-sm">
          <p className="text-xs uppercase text-foreground-muted">Net Cash Flow (Period)</p>
          <p className={`mt-1 text-2xl font-extrabold ${periodNetPaise >= 0 ? "text-emerald-400" : "text-red-400"}`}>
            {formatRupees(periodNetPaise)}
          </p>
          <p className="mt-0.5 text-xs text-foreground-muted">Net Income minus All Spending</p>
        </div>
      </div>

      {/* Income Summary by Tax Flag */}
      <div className="rounded-xl border border-surface-border bg-surface p-5 shadow-sm space-y-3">
        <h2 className="text-base font-bold text-foreground">Income by Tax Classification</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-surface-border text-foreground-muted uppercase">
              <tr>
                <th className="py-2">Classification</th>
                <th className="py-2 text-right">Entries</th>
                <th className="py-2 text-right">Gross Amount</th>
                <th className="py-2 text-right">TDS Withheld</th>
                <th className="py-2 text-right font-bold text-foreground">Net Received</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border">
              {(["business", "personal", "unsure"] as const).map((flag) => {
                const s = incomeByFlag.get(flag) ?? { entries: 0, gross_paise: 0, tds_paise: 0, net_paise: 0 };
                return (
                  <tr key={flag}>
                    <td className="py-2.5 font-semibold capitalize text-foreground">{flag}</td>
                    <td className="py-2.5 text-right text-foreground-muted">{s.entries}</td>
                    <td className="py-2.5 text-right">{formatRupees(s.gross_paise)}</td>
                    <td className="py-2.5 text-right text-foreground-muted">{formatRupees(s.tds_paise)}</td>
                    <td className="py-2.5 text-right font-bold text-emerald-400">
                      {formatRupees(s.net_paise)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t-2 border-surface-border font-bold">
              <tr>
                <td className="py-2.5">Total Income</td>
                <td className="py-2.5 text-right text-foreground-muted">{totalIncomeEntries}</td>
                <td className="py-2.5 text-right">{formatRupees(totalIncomeGross)}</td>
                <td className="py-2.5 text-right text-foreground-muted">{formatRupees(totalIncomeTds)}</td>
                <td className="py-2.5 text-right text-emerald-400">{formatRupees(totalIncomeNet)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Spending Summary by Tax Flag & Category Breakdown */}
      <div className="rounded-xl border border-surface-border bg-surface p-5 shadow-sm space-y-4">
        <h2 className="text-base font-bold text-foreground">Spending by Classification & Category</h2>

        {/* Flag Totals */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(["business", "personal", "unsure"] as const).map((flag) => {
            const s = spendByFlag.get(flag) ?? { entries: 0, amount_paise: 0 };
            return (
              <div key={flag} className="rounded-lg border border-surface-border bg-background p-3">
                <span className="text-xs uppercase font-medium text-foreground-muted capitalize">
                  {flag} Spending
                </span>
                <p className="mt-1 text-lg font-bold text-foreground">
                  {formatRupees(s.amount_paise)}
                </p>
                <p className="text-[11px] text-foreground-muted">{s.entries} vouchers</p>
              </div>
            );
          })}
        </div>

        {/* Category Breakdowns: Business and Personal */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 pt-2">
          {/* Business Categories */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-purple-300">
              Business Spending Breakdown
            </h3>
            {businessCatList.length === 0 ? (
              <p className="text-xs text-foreground-muted">No business spending in this period.</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {businessCatList.map((c) => (
                  <li
                    key={c.category_id}
                    className="flex items-center justify-between rounded-md border border-surface-border bg-background/50 px-2.5 py-1.5"
                  >
                    <span className="font-medium text-foreground break-words pr-2">
                      {c.category_path}
                    </span>
                    <span className="shrink-0 font-bold text-foreground">
                      {formatRupees(c.amount_paise)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Personal Categories */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-blue-300">
              Personal Spending Breakdown
            </h3>
            {personalCatList.length === 0 ? (
              <p className="text-xs text-foreground-muted">No personal spending in this period.</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {personalCatList.map((c) => (
                  <li
                    key={c.category_id}
                    className="flex items-center justify-between rounded-md border border-surface-border bg-background/50 px-2.5 py-1.5"
                  >
                    <span className="font-medium text-foreground break-words pr-2">
                      {c.category_path}
                    </span>
                    <span className="shrink-0 font-bold text-foreground">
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
