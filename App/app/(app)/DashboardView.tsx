"use client";

import { useState } from "react";
import Link from "next/link";
import { MonthNav } from "@/components/MonthNav";
import { GoalBreachBanner, GoalsProgressSection } from "@/components/GoalsProgressSection";
import { LendingSummaryCard } from "@/components/LendingSummaryCard";
import { NetSpendableCard } from "@/components/NetSpendableCard";
import { SafeToSpendDailyCard } from "@/components/SafeToSpendDailyCard";
import { SpendingBreakdownCard } from "@/components/SpendingBreakdownCard";
import { formatRupees } from "@/lib/money";
import { currentMonthIST, monthLabel, shiftMonth, todayIST } from "@/lib/dates";
import { isCarriedOverMonth, resolveMonthOpeningPaise } from "@/lib/balance";
import type { GoalProgressItem } from "@/lib/goals";
import type {
  LendingTotalsSummary,
  MonthBorrowedDuesSummary,
  MonthLendingFlowSummary,
} from "@/lib/lendings";
import type { MonthRecurringSummary } from "@/lib/recurring";
import type { SpendingBreakdown } from "@/lib/spendingBreakdown";
import { useOptionalEntryUi } from "@/components/EntryProvider";
import type { BalanceSummaryRow, SettingsRow } from "@/lib/types";
import { EmergencyButton } from "./EmergencyButton";

interface DashboardViewProps {
  month: string;
  initialToday?: string;
  summary: BalanceSummaryRow | null;
  settings: SettingsRow | null;
  goalItems?: GoalProgressItem[];
  spendingBreakdown?: SpendingBreakdown | null;
  recurringSummary?: MonthRecurringSummary | null;
  borrowedDues?: MonthBorrowedDuesSummary | null;
  lendingTotals?: LendingTotalsSummary | null;
  monthLendingFlow?: MonthLendingFlowSummary | null;
  nextMonth?: string;
  scheduledNextMonthCount?: number;
}

export function DashboardView({
  month,
  initialToday,
  summary,
  settings,
  goalItems = [],
  spendingBreakdown = null,
  recurringSummary = null,
  borrowedDues = null,
  lendingTotals = null,
  monthLendingFlow = null,
  nextMonth,
  scheduledNextMonthCount = 0,
}: DashboardViewProps) {
  const [hideFigures, setHideFigures] = useState(false);
  const entryUi = useOptionalEntryUi();

  const monthOpeningPaise = summary ? resolveMonthOpeningPaise(summary) : 0;
  const carriedOver = summary ? isCarriedOverMonth(summary) : false;
  const prevMonth = shiftMonth(month, -1);
  const isNegativeCarry = monthOpeningPaise < 0;

  function money(paise: number): string {
    if (hideFigures) return "••••••";
    return formatRupees(paise);
  }

  const linkCardClass =
    "p-3 sm:p-4 rounded-xl bg-surface-container-low border border-surface-container-highest/60 hover:bg-surface-container hover:border-surface-container-highest transition-all flex flex-col justify-between group shadow-sm";

  return (
    <div className="flex flex-col gap-6">
      {/* Page Heading & Top Controls */}
      <div className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-on-surface">
            Dashboard
          </h1>
          <span className="text-xs text-on-surface-variant font-medium">{monthLabel(month)}</span>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex-1 max-w-lg">
            <MonthNav
              basePath="/"
              month={month}
              showDeleted={false}
              canToggleDeleted={false}
            />
          </div>
          <div className="flex items-center gap-2 self-end sm:self-center">
            <EmergencyButton />
          </div>
        </div>
      </div>

      {summary ? (
        <div className="flex flex-col gap-6">
          {/* Safety Floor Status Banner */}
          <div
            role="status"
            className={`rounded-md border p-4 sm:p-5 transition-colors ${
              summary.floor_status === "breach"
                ? "border-negative/50 bg-negative-tint text-negative"
                : summary.floor_status === "warning"
                ? "border-warning/50 bg-warning-tint text-warning"
                : "border-hairline bg-surface text-foreground"
            }`}
          >
            <div className="flex items-start gap-3">
              <span className="mt-0.5 shrink-0" aria-hidden="true">
                {summary.floor_status === "breach" ? (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                  </svg>
                ) : summary.floor_status === "warning" ? (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5 text-positive" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold tracking-tight text-foreground">
                    {summary.floor_status === "breach"
                      ? "Balance Floor Breached!"
                      : summary.floor_status === "warning"
                      ? "Approaching Balance Floor"
                      : "Above Balance Floor"}
                  </h2>
                  <span
                    className={`rounded text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 border ${
                      summary.floor_status === "breach"
                        ? "bg-negative text-on-indigo-ink border-negative"
                        : summary.floor_status === "warning"
                        ? "bg-warning-tint text-warning border-warning/40"
                        : "bg-positive-tint text-positive border-positive/30"
                    }`}
                  >
                    {summary.floor_status === "breach"
                      ? "Critical"
                      : summary.floor_status === "warning"
                      ? "Warning"
                      : "Protected"}
                  </span>
                </div>

                <p className="mt-1 text-xs sm:text-sm leading-relaxed tabular-nums">
                  {summary.floor_status === "breach" && (
                    <>
                      Balance is{" "}
                      <span className="font-bold">{money(Math.abs(summary.safe_to_spend_paise))}</span>{" "}
                      below your safety floor of{" "}
                      <span className="font-semibold">{money(summary.floor_paise)}</span>.
                    </>
                  )}
                  {summary.floor_status === "warning" && (
                    <>
                      Within your warning buffer.{" "}
                      <span className="font-bold">{money(summary.safe_to_spend_paise)}</span> safe to spend
                      before reaching the{" "}
                      <span className="font-semibold">{money(summary.floor_paise)}</span> floor.
                    </>
                  )}
                  {summary.floor_status === "ok" && (
                    <>
                      Healthy safety margin.{" "}
                      <span className="font-bold">{money(summary.safe_to_spend_paise)}</span> safe to spend
                      above your{" "}
                      <span className="font-semibold">{money(summary.floor_paise)}</span> floor.
                    </>
                  )}
                </p>

                <p className="mt-1.5 text-[11px] text-on-surface-variant/80 tabular-nums">
                  Assessed against{" "}
                  {summary.floor_basis_used === "usable"
                    ? `usable balance (${money(summary.usable_paise)})`
                    : `total balance (${money(summary.total_paise)})`}
                  .
                </p>
              </div>
            </div>
          </div>

          <GoalBreachBanner items={goalItems} hideFigures={hideFigures} />

          {recurringSummary && (
            <NetSpendableCard
              month={month}
              safeToSpendPaise={summary.safe_to_spend_paise}
              recurringSummary={recurringSummary}
              borrowedDues={borrowedDues}
              hideFigures={hideFigures}
            />
          )}

          <SafeToSpendDailyCard
            month={month}
            safeToSpendPaise={summary.safe_to_spend_paise}
            upcomingBillsTotalPaise={
              recurringSummary?.kind === "current" ? recurringSummary.totalPaise : 0
            }
            upcomingBorrowedDuesPaise={
              recurringSummary?.kind === "current" ? borrowedDues?.totalDuePaise ?? 0 : 0
            }
            initialToday={initialToday ?? todayIST()}
            floorStatus={summary.floor_status}
            hideFigures={hideFigures}
          />

          {/* Hero Balance Widget (Stitch Architecture) */}
          <section className="relative overflow-hidden rounded-2xl bg-surface-container-low border border-surface-container-highest/70 p-5 sm:p-7 shadow-xl">
            {/* Ambient Glow */}
            <div className="absolute -top-20 -right-20 w-80 h-80 rounded-full bg-primary-container/10 blur-3xl pointer-events-none -z-0" />
            <div className="absolute bottom-0 left-1/3 w-64 h-64 rounded-full bg-secondary-container/5 blur-2xl pointer-events-none -z-0" />

            <div className="relative z-10 flex flex-col gap-6">
              {/* Top Meta Row */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-surface-container border border-surface-container-highest/60 text-secondary-emerald text-xs font-semibold uppercase tracking-wider">
                    Consolidated Accounts
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-1 text-xs text-on-surface-variant font-medium">
                    <span className="w-1.5 h-1.5 rounded-full bg-secondary-emerald" />
                    <span>Private ledger</span>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setHideFigures(!hideFigures)}
                  className="flex min-h-11 sm:min-h-0 items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-container border border-surface-container-highest/60 hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface transition-all text-xs font-medium cursor-pointer"
                  title="Toggle sensitive balance visibility"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    {hideFigures ? (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    ) : (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                    )}
                  </svg>
                  <span>{hideFigures ? "Show Figures" : "Hide Figures"}</span>
                </button>
              </div>

              {/* Main Balances Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
                {/* Total Balance */}
                <div className="flex flex-col">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold text-outline-border uppercase tracking-wider">
                      Total Consolidated Balance
                    </span>
                    {summary.total_paise < 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-alert-red/20 text-alert-red text-[10px] font-bold">
                        <span aria-hidden="true">⚠</span>
                        <span>Negative balance</span>
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span
                      className={`text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums ${
                        summary.total_paise < 0 ? "text-alert-red" : "text-on-surface"
                      }`}
                    >
                      {money(summary.total_paise)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    Opening + Income − Spending + Lendings (net)
                  </p>
                  <p className="mt-1 text-[11px] text-on-surface-variant tabular-nums">
                    {money(monthOpeningPaise)} + {money(summary.month_income_paise)} −{" "}
                    {money(summary.month_spend_paise + summary.month_emergency_paise)} +{" "}
                    <span className="font-semibold text-on-surface">
                      Lendings (net){" "}
                      {hideFigures
                        ? "••••••"
                        : (monthLendingFlow?.netCashFlowPaise ?? 0) > 0
                        ? `+${formatRupees(monthLendingFlow!.netCashFlowPaise)}`
                        : (monthLendingFlow?.netCashFlowPaise ?? 0) < 0
                        ? `−${formatRupees(Math.abs(monthLendingFlow!.netCashFlowPaise))}`
                        : "₹0"}
                    </span>{" "}
                    = {money(summary.total_paise)}
                  </p>
                </div>

                {/* Usable Balance */}
                <div className="flex flex-col">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-primary-soft uppercase tracking-wider">
                      Usable Balance (Safe Liquidity)
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-primary-soft" />
                    {summary.usable_paise < 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-alert-red/20 text-alert-red text-[10px] font-bold">
                        <span aria-hidden="true">⚠</span>
                        <span>Negative usable</span>
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span
                      className={`text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums ${
                        summary.usable_paise < 0 ? "text-alert-red" : "text-primary-soft"
                      }`}
                    >
                      {money(summary.usable_paise)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    Total balance − Emergency reserve (<span className="tabular-nums">{money(summary.reserve_paise)}</span>)
                  </p>
                </div>
              </div>

              {/* Opening Balance (Carried Over) */}
              <div
                className={`p-4 rounded-md border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
                  isNegativeCarry
                    ? "border-negative/50 bg-negative-tint"
                    : "border-hairline bg-surface-alt"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      Opening balance (carried over)
                    </span>
                    {isNegativeCarry && (
                      <span className="bh-badge-negative uppercase tracking-wider">
                        <span aria-hidden="true">!</span>
                        <span>Negative carry-over</span>
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-on-surface-variant">
                    {carriedOver
                      ? `Carried over from ${monthLabel(prevMonth)} closing balance`
                      : `Initial opening balance from Settings (${monthLabel(month)} tracking start)`}
                  </p>
                </div>
                <span
                  className={`text-lg sm:text-xl font-bold tracking-tight tabular-nums shrink-0 ${
                    isNegativeCarry ? "text-alert-red" : "text-on-surface"
                  }`}
                >
                  {money(monthOpeningPaise)}
                </span>
              </div>

              {/* Safety Floor Gauge */}
              <div className="mt-2 p-4 rounded-xl bg-surface-container border border-surface-container-highest/60 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs font-medium">
                  <div className="flex items-center gap-2">
                    <span className="text-on-surface font-semibold tabular-nums">
                      Safety Floor: {money(summary.floor_paise)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        summary.floor_status === "breach"
                          ? "bg-alert-red/20 text-alert-red"
                          : summary.floor_status === "warning"
                          ? "bg-alert-amber/20 text-alert-amber"
                          : "bg-secondary-emerald/20 text-secondary-emerald"
                      }`}
                    >
                      {summary.floor_status === "breach"
                        ? "Breach"
                        : summary.floor_status === "warning"
                        ? "Warning"
                        : "Safe Margin"}
                    </span>
                  </div>
                  <span className="text-secondary-emerald font-semibold tabular-nums">
                    {summary.safe_to_spend_paise >= 0
                      ? `+${money(summary.safe_to_spend_paise)} buffer`
                      : `−${money(Math.abs(summary.safe_to_spend_paise))} breach`}
                  </span>
                </div>

                {/* Progress bar */}
                <div className="w-full bg-hairline h-2.5 rounded overflow-hidden flex">
                  {summary.floor_status === "breach" ? (
                    <div className="bg-negative h-full w-full rounded" />
                  ) : (
                    <div
                      className={`h-full rounded transition-all duration-300 ${
                        summary.floor_status === "warning"
                          ? "bg-warning"
                          : "bg-positive"
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            8,
                            summary.floor_paise > 0
                              ? Math.round(
                                  ((summary.floor_basis_used === "usable"
                                    ? summary.usable_paise
                                    : summary.total_paise) /
                                    (summary.floor_paise * 1.5)) *
                                    100
                                )
                              : 100
                          )
                        )}%`,
                      }}
                    />
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] text-outline-border pt-0.5">
                  <span>Floor base: {summary.floor_basis_used === "usable" ? "Usable" : "Total"} balance</span>
                  <span>Safety reserve: {money(summary.reserve_paise)}</span>
                </div>
              </div>

              {/* Quick Action Buttons for Entries */}
              {entryUi?.canEdit && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => entryUi.openCreate("spend")}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary-container text-on-primary-container text-xs font-semibold shadow-md hover:brightness-110 active:scale-95 transition-all cursor-pointer"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                    </svg>
                    <span>Record Expense</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => entryUi.openCreate("income")}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-surface-container border border-surface-container-highest hover:bg-surface-container-high text-on-surface text-xs font-semibold transition-all cursor-pointer"
                  >
                    <svg className="w-4 h-4 text-secondary-emerald" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 11l5-5m0 0l5 5m-5-5v12" />
                    </svg>
                    <span>Add Income</span>
                  </button>

                  <Link
                    href="/ledger"
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-surface-container border border-surface-container-highest hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface text-xs font-medium transition-all ml-auto"
                  >
                    <span>View Full Ledger</span>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </Link>
                </div>
              )}
            </div>
          </section>

          {/* Monthly Flow Telemetry Cards */}
          <section className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-on-surface uppercase tracking-wider">
              Monthly Flow & Savings ({monthLabel(month)})
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Income Inflow */}
              <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container-highest/60 flex flex-col justify-between shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-on-surface-variant">Income Received</span>
                  <span className="w-7 h-7 rounded-lg bg-secondary-emerald/15 text-secondary-emerald flex items-center justify-center">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 11l5-5m0 0l5 5m-5-5v12" />
                    </svg>
                  </span>
                </div>
                <div className="mt-3">
                  <span className="text-2xl font-bold text-secondary-emerald tracking-tight tabular-nums">
                    +{money(summary.month_income_paise)}
                  </span>
                  <p className="mt-1 text-[11px] text-on-surface-variant">Amount minus TDS withheld</p>
                </div>
              </div>

              {/* Regular Spending */}
              <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container-highest/60 flex flex-col justify-between shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-on-surface-variant">Regular Spending</span>
                  <span className="w-7 h-7 rounded-lg bg-surface-container-high text-on-surface-variant flex items-center justify-center">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 13l-5 5m0 0l-5-5m5 5V6" />
                    </svg>
                  </span>
                </div>
                <div className="mt-3">
                  <span className="text-2xl font-bold text-on-surface tracking-tight tabular-nums">
                    −{money(summary.month_spend_paise)}
                  </span>
                  <p className="mt-1 text-[11px] text-on-surface-variant">Standard regular outflows</p>
                </div>
              </div>

              {/* Emergency Spending (if any) or Projected Savings */}
              {summary.month_emergency_paise > 0 ? (
                <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container-highest/60 flex flex-col justify-between shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-alert-amber">Emergency Spending</span>
                    <span className="w-7 h-7 rounded-lg bg-alert-amber/20 text-alert-amber flex items-center justify-center">
                      <span className="text-sm">🚨</span>
                    </span>
                  </div>
                  <div className="mt-3">
                    <span className="text-2xl font-bold text-alert-amber tracking-tight tabular-nums">
                      −{money(summary.month_emergency_paise)}
                    </span>
                    <p className="mt-1 text-[11px] text-on-surface-variant">Spent from emergency reserve</p>
                  </div>
                </div>
              ) : null}

              {summary.reserve_funding_paise > 0 ? (
                <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container-highest/60 flex flex-col justify-between shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-primary-soft">Initial Reserve Funding</span>
                    <span className="w-7 h-7 rounded-lg bg-surface-container text-primary-soft flex items-center justify-center">
                      <span className="text-sm">🛡</span>
                    </span>
                  </div>
                  <div className="mt-3">
                    <span className="text-2xl font-bold text-primary-soft tracking-tight tabular-nums">
                      −{money(summary.reserve_funding_paise)}
                    </span>
                    <p className="mt-1 text-[11px] text-on-surface-variant">Funded on tracking start</p>
                  </div>
                </div>
              ) : null}

              {/* Projected Savings */}
              <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container-highest/60 flex flex-col justify-between shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-on-surface-variant">Projected Savings</span>
                  <span className="w-7 h-7 rounded-lg bg-surface-container text-primary-soft flex items-center justify-center">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </span>
                </div>
                <div className="mt-3">
                  <span
                    className={`text-2xl font-bold tracking-tight tabular-nums ${
                      summary.projected_savings_paise >= 0 ? "text-secondary-emerald" : "text-alert-red"
                    }`}
                  >
                    {money(summary.projected_savings_paise)}
                  </span>
                  <p className="mt-1 text-[11px] text-on-surface-variant">Income − Regular spending</p>
                </div>
              </div>

              {/* Savings After Refill */}
              <div className="p-4 rounded-2xl bg-surface-container-low border border-surface-container-highest/60 flex flex-col justify-between shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-on-surface-variant">Savings After Refill</span>
                  <span className="w-7 h-7 rounded-lg bg-surface-container text-secondary-emerald flex items-center justify-center">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </span>
                </div>
                <div className="mt-3">
                  <span
                    className={`text-2xl font-bold tracking-tight tabular-nums ${
                      summary.savings_after_refill_paise >= 0 ? "text-secondary-emerald" : "text-alert-red"
                    }`}
                  >
                    {money(summary.savings_after_refill_paise)}
                  </span>
                  <p className="mt-1 text-[11px] text-on-surface-variant">After month-end reserve refill</p>
                </div>
              </div>
            </div>
          </section>

          {/* Monthly Spending Breakdown */}
          {spendingBreakdown && (
            <SpendingBreakdownCard
              month={month}
              breakdown={spendingBreakdown}
              hideFigures={hideFigures}
            />
          )}

          {/* Separate Lendings & Borrowings Summary */}
          {lendingTotals && monthLendingFlow && (
            <LendingSummaryCard
              month={month}
              totals={lendingTotals}
              monthFlow={monthLendingFlow}
              hideFigures={hideFigures}
            />
          )}

          {/* Monthly Bucket Goals & Limits */}
          <GoalsProgressSection
            month={month}
            items={goalItems}
            scheduledNextMonthCount={scheduledNextMonthCount}
            nextMonth={nextMonth}
            basePath=""
            canEdit={true}
            hideFigures={hideFigures}
            showBanner={false}
          />

          {/* Spending Calendar Link Card */}
          <section className="p-4 sm:p-5 rounded-2xl bg-surface-container-low border border-surface-container-highest/70 flex items-center justify-between gap-4 shadow-sm">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-primary-container/20 border border-primary-container/30 flex items-center justify-center text-primary-soft shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-bold text-on-surface truncate">Spending Calendar</span>
                <span className="text-xs text-on-surface-variant truncate">
                  View daily spending heatmap, income markers, and entry drill-downs for {monthLabel(month)}
                </span>
              </div>
            </div>

            <Link
              href={`/calendar?month=${month}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high border border-surface-container-highest/60 text-xs font-semibold text-primary-soft shrink-0 transition-colors"
            >
              <span>View calendar</span>
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </Link>
          </section>

          {/* Emergency Fund Reserve Section */}
          <section className="p-5 sm:p-6 rounded-2xl bg-surface-container-low border border-surface-container-highest/70 flex flex-col gap-4 shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-container-highest/50 pb-3">
              <div>
                <h3 className="text-base font-bold text-on-surface">Emergency Fund Reserve</h3>
                <p className="text-xs text-on-surface-variant tabular-nums">
                  Configured target: {money(settings?.emergency_target_paise ?? 50000)}
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-surface-container border border-surface-container-highest/60 text-xs font-bold text-on-surface tabular-nums">
                {money(summary.reserve_paise)} available
              </span>
            </div>

            {/* Progress Gauge */}
            {(() => {
              const target = settings?.emergency_target_paise || 50000;
              const pct = Math.min(100, Math.max(0, Math.round((summary.reserve_paise / target) * 100)));
              return (
                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs font-medium text-on-surface-variant">
                    <span>Reserve status</span>
                    <span className="font-semibold text-on-surface">{pct}% funded</span>
                  </div>
                  <div className="h-3 w-full bg-surface-container rounded-full overflow-hidden border border-surface-container-highest/40">
                    <div
                      className={`h-full transition-all duration-500 rounded-full ${
                        pct === 100
                          ? "bg-secondary-emerald"
                          : pct > 40
                          ? "bg-primary-container"
                          : "bg-alert-amber"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })()}

            {/* Spending & Refill info */}
            <div className="text-xs sm:text-sm pt-1">
              {summary.month_emergency_paise > 0 ? (
                summary.month_closed ? (
                  <p className="text-secondary-emerald flex items-center gap-1.5 font-medium">
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <span>
                      Month closed: {money(summary.month_emergency_paise)} spent from emergency fund was topped back up from the main balance.
                    </span>
                  </p>
                ) : (
                  <p className="text-alert-amber flex items-center gap-1.5 font-medium">
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                    <span>
                      {money(summary.month_emergency_paise)} spent from emergency fund this month. Refill of {money(summary.refill_due_paise)} is due at month end from main balance.
                    </span>
                  </p>
                )
              ) : (
                <p className="text-on-surface-variant text-xs">
                  No emergency fund spending logged in {monthLabel(month)}.
                </p>
              )}
            </div>
          </section>

          {/* Quick Shortcuts Grid */}
          <section className="flex flex-col gap-3 pt-2">
            <h3 className="text-sm font-semibold text-on-surface uppercase tracking-wider">
              Quick Shortcuts
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Link href="/ledger" className={linkCardClass}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-on-surface">Ledger</span>
                  <svg className="w-4 h-4 text-on-surface-variant group-hover:text-primary-soft transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                </div>
                <span className="text-[11px] text-on-surface-variant">View all transactions</span>
              </Link>

              <Link href="/summary" className={linkCardClass}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-on-surface">FY Summary</span>
                  <svg className="w-4 h-4 text-on-surface-variant group-hover:text-primary-soft transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </div>
                <span className="text-[11px] text-on-surface-variant">Annual reports</span>
              </Link>

              <Link href="/notes" className={linkCardClass}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-on-surface">Audit Notes</span>
                  <svg className="w-4 h-4 text-on-surface-variant group-hover:text-primary-soft transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
                  </svg>
                </div>
                <span className="text-[11px] text-on-surface-variant">Auditor conversations</span>
              </Link>

              <Link href="/categories" className={linkCardClass}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-on-surface">Buckets</span>
                  <svg className="w-4 h-4 text-on-surface-variant group-hover:text-primary-soft transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" />
                  </svg>
                </div>
                <span className="text-[11px] text-on-surface-variant">Category hierarchy</span>
              </Link>

              <Link href={`/income?month=${month}`} className={linkCardClass}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-on-surface">Income</span>
                  <svg className="w-4 h-4 text-secondary-emerald" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 11l5-5m0 0l5 5m-5-5v12" />
                  </svg>
                </div>
                <span className="text-[11px] text-on-surface-variant">Monthly inflow details</span>
              </Link>

              <Link href={`/transactions?month=${month}`} className={linkCardClass}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-on-surface">Spending</span>
                  <svg className="w-4 h-4 text-on-surface-variant" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 13l-5 5m0 0l-5-5m5 5V6" />
                  </svg>
                </div>
                <span className="text-[11px] text-on-surface-variant">Monthly spending details</span>
              </Link>

              <Link href="/settings" className={linkCardClass}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-on-surface">Settings</span>
                  <svg className="w-4 h-4 text-on-surface-variant group-hover:text-primary-soft transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  </svg>
                </div>
                <span className="text-[11px] text-on-surface-variant">Preferences & sharing</span>
              </Link>
            </div>
          </section>
        </div>
      ) : (
        /* Empty State */
        <div className="mx-auto mt-6 w-full max-w-md rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-8 text-center shadow-lg">
          {!settings?.tracking_start_month ? (
            <>
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-surface-container-highest bg-surface-container text-2xl" aria-hidden="true">
                ⚙
              </div>
              <h2 className="mb-1 text-base font-bold text-on-surface">Tracking Not Configured</h2>
              <p className="mx-auto mb-5 max-w-xs text-xs text-on-surface-variant leading-relaxed">
                To begin seeing your balance, emergency fund, and savings summaries, please configure your tracking start month in Settings.
              </p>
              <Link
                href="/settings"
                className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-primary-container text-on-primary-container text-xs font-semibold shadow-md hover:brightness-110 transition-all"
              >
                Configure Settings
              </Link>
            </>
          ) : (
            <>
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-surface-container-highest bg-surface-container text-2xl" aria-hidden="true">
                📅
              </div>
              <h2 className="mb-1 text-base font-bold text-on-surface">Before Tracking Began</h2>
              <p className="mx-auto mb-5 max-w-xs text-xs text-on-surface-variant leading-relaxed">
                Tracking started in {monthLabel(settings.tracking_start_month.slice(0, 7))}. No balance summary is available for {monthLabel(month)}.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <Link
                  href={`/?month=${settings.tracking_start_month.slice(0, 7)}`}
                  className="px-3.5 py-2 rounded-xl bg-primary-container text-on-primary-container text-xs font-semibold shadow-sm hover:brightness-110 transition-all"
                >
                  Go to {monthLabel(settings.tracking_start_month.slice(0, 7))}
                </Link>
                {month !== currentMonthIST() && (
                  <Link
                    href={`/?month=${currentMonthIST()}`}
                    className="px-3.5 py-2 rounded-xl bg-surface-container border border-surface-container-highest text-on-surface text-xs font-medium hover:bg-surface-container-high transition-all"
                  >
                    Go to This Month
                  </Link>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
