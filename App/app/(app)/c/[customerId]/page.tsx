import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { GoalBreachBanner, GoalsProgressSection } from "@/components/GoalsProgressSection";
import { MonthNav } from "@/components/MonthNav";
import { LendingSummaryCard } from "@/components/LendingSummaryCard";
import { NetSpendableCard } from "@/components/NetSpendableCard";
import { SafeToSpendDailyCard } from "@/components/SafeToSpendDailyCard";
import { SpendingBreakdownCard } from "@/components/SpendingBreakdownCard";
import { currentMonthIST, monthLabel, shiftMonth, todayIST } from "@/lib/dates";
import { isCarriedOverMonth, resolveMonthOpeningPaise } from "@/lib/balance";
import { computeMonthGoalsProgress, resolveEffectiveGoalsForMonth } from "@/lib/goals";
import {
  computeLendingTotalsAndPeople,
  computeMonthBorrowedDues,
  computeMonthLendingFlow,
} from "@/lib/lendings";
import { loadCustomerLendings } from "@/lib/lendingsServer";
import { computeMonthRecurringSummary } from "@/lib/recurring";
import { loadMonthRecurringData } from "@/lib/recurringServer";
import { buildSpendingBreakdown } from "@/lib/spendingBreakdown";
import { formatRupees } from "@/lib/money";
import {
  CATEGORY_COLUMNS,
  GOAL_COLUMNS,
  SETTINGS_COLUMNS,
  type BalanceSummaryRow,
  type CategoryRow,
  type GoalRow,
  type MonthCategorySpendRow,
  type SettingsRow,
} from "@/lib/types";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ customerId: string }>;
  searchParams: Promise<{ month?: string }>;
}

export default async function AuditorDashboardPage({ params, searchParams }: Props) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "auditor") redirect("/");

  const { customerId } = await params;
  const sParams = await searchParams;
  const currentMonth = currentMonthIST();
  const month =
    typeof sParams?.month === "string" && /^\d{4}-\d{2}$/.test(sParams.month)
      ? sParams.month
      : currentMonth;

  const today = todayIST();
  const [summaryRes, settingsRes, catsRes, goalsRes, spendRes, recurringData, lendingsData] =
    await Promise.all([
      session.supabase.rpc("balance_summary", {
        p_month: `${month}-01`,
        p_customer_id: customerId,
      }),
      session.supabase
        .from("settings")
        .select(SETTINGS_COLUMNS)
        .eq("customer_id", customerId)
        .maybeSingle(),
      session.supabase
        .from("categories")
        .select(CATEGORY_COLUMNS)
        .eq("customer_id", customerId),
      session.supabase
        .from("goals")
        .select(GOAL_COLUMNS)
        .eq("customer_id", customerId)
        .is("deleted_at", null),
      session.supabase.rpc("month_category_spend", {
        p_month: `${month}-01`,
        p_customer_id: customerId,
      }),
      loadMonthRecurringData(session.supabase, customerId, month),
      loadCustomerLendings(session.supabase, customerId),
    ]);

  const summary = (summaryRes.data?.[0] as BalanceSummaryRow | undefined) ?? null;
  const settings = (settingsRes.data as unknown as SettingsRow | null) ?? null;
  const categories = (catsRes.data ?? []) as CategoryRow[];
  const goals = (goalsRes.data ?? []) as GoalRow[];
  const spendRows = (spendRes.data ?? []) as MonthCategorySpendRow[];

  const nextMonth = shiftMonth(currentMonth, 1);
  const goalItems = summary
    ? computeMonthGoalsProgress({
        goals,
        categories,
        spendRows,
        month,
        currentMonth,
      })
    : [];
  const scheduledNextMonthCount = resolveEffectiveGoalsForMonth(
    goals,
    categories,
    nextMonth,
  ).size;
  const spendingBreakdown = summary ? buildSpendingBreakdown(spendRows, categories) : null;
  const recurringSummary = summary
    ? computeMonthRecurringSummary({
        month,
        today,
        trackingStartMonth: settings?.tracking_start_month ?? null,
        safeToSpendPaise: summary.safe_to_spend_paise,
        rules: recurringData.rules,
        postedRuleMonthKeys: recurringData.postedRuleMonthKeys,
        includeDueTodayIfUnposted: true,
      })
    : null;
  const lendingTotals = computeLendingTotalsAndPeople(lendingsData.rows);
  const monthLendingFlow = computeMonthLendingFlow(lendingsData.rows, month);
  const borrowedDues = computeMonthBorrowedDues({
    rows: lendingsData.rows,
    month,
    today,
  });

  const basePath = `/c/${customerId}`;
  const monthOpeningPaise = summary ? resolveMonthOpeningPaise(summary) : 0;
  const carriedOver = summary ? isCarriedOverMonth(summary) : false;
  const prevMonth = shiftMonth(month, -1);
  const isNegativeCarry = monthOpeningPaise < 0;

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-on-surface">Client Overview</h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Monthly balance floor, emergency reserve, and savings review.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container border border-surface-container-highest text-xs text-secondary-emerald font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-secondary-emerald" />
            <span>Auditor (Read-Only)</span>
          </span>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex-1 max-w-lg">
          <MonthNav
            basePath={basePath}
            month={month}
            showDeleted={false}
            canToggleDeleted={false}
          />
        </div>
      </div>

      {summary ? (
        <div className="space-y-6">
          {/* Safety Floor Runway Alert Banner */}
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
                <h2 className="text-sm sm:text-base font-semibold text-foreground">
                  {summary.floor_status === "breach"
                    ? "Balance Floor Breached"
                    : summary.floor_status === "warning"
                    ? "Approaching Balance Floor"
                    : "Balance Floor Protected"}
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-muted leading-relaxed tabular-nums">
                  {summary.floor_status === "breach" && (
                    <>
                      Balance is{" "}
                      <span className="font-semibold text-negative">
                        {formatRupees(Math.abs(summary.safe_to_spend_paise))}
                      </span>{" "}
                      below safety floor of{" "}
                      <span className="font-semibold text-foreground">{formatRupees(summary.floor_paise)}</span>.
                    </>
                  )}
                  {summary.floor_status === "warning" && (
                    <>
                      Within warning buffer.{" "}
                      <span className="font-semibold text-warning">
                        {formatRupees(summary.safe_to_spend_paise)}
                      </span>{" "}
                      safe to spend before reaching the{" "}
                      <span className="font-semibold text-foreground">{formatRupees(summary.floor_paise)}</span> floor.
                    </>
                  )}
                  {summary.floor_status === "ok" && (
                    <>
                      Healthy safety margin.{" "}
                      <span className="font-bold text-secondary-emerald">
                        {formatRupees(summary.safe_to_spend_paise)}
                      </span>{" "}
                      safe to spend above the{" "}
                      <span className="font-semibold text-on-surface">{formatRupees(summary.floor_paise)}</span> floor.
                    </>
                  )}
                </p>
                <p className="mt-1.5 text-[11px] text-on-surface-variant tabular-nums">
                  Assessed against{" "}
                  {summary.floor_basis_used === "usable"
                    ? `usable balance (${formatRupees(summary.usable_paise)})`
                    : `total balance (${formatRupees(summary.total_paise)})`}
                  .
                </p>
              </div>
            </div>
          </div>

          <GoalBreachBanner items={goalItems} />

          {recurringSummary && (
            <NetSpendableCard
              month={month}
              safeToSpendPaise={summary.safe_to_spend_paise}
              recurringSummary={recurringSummary}
              borrowedDues={borrowedDues}
              readOnly={true}
            />
          )}

          <SafeToSpendDailyCard
            month={month}
            safeToSpendPaise={summary.safe_to_spend_paise}
            upcomingBillsTotalPaise={
              recurringSummary?.kind === "current" ? recurringSummary.totalPaise : 0
            }
            upcomingBorrowedDuesPaise={
              recurringSummary?.kind === "current" ? borrowedDues.totalDuePaise : 0
            }
            initialToday={today}
            floorStatus={summary.floor_status}
          />

          {/* Balance Hero Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 sm:p-6 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                  Total Balance
                </p>
                {summary.total_paise < 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-alert-red/20 text-alert-red text-[10px] font-bold">
                    <span aria-hidden="true">⚠</span>
                    <span>Negative balance</span>
                  </span>
                )}
              </div>
              <p
                className={`mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums ${
                  summary.total_paise < 0 ? "text-alert-red" : "text-on-surface"
                }`}
              >
                {formatRupees(summary.total_paise)}
              </p>
              <p className="mt-1 text-xs text-on-surface-variant">
                Opening + Income − Spending + Lendings (net)
              </p>
              <p className="mt-1 text-[11px] text-on-surface-variant tabular-nums">
                {formatRupees(monthOpeningPaise)} + {formatRupees(summary.month_income_paise)} −{" "}
                {formatRupees(summary.month_spend_paise + summary.month_emergency_paise)} +{" "}
                <span className="font-semibold text-on-surface">
                  Lendings (net){" "}
                  {monthLendingFlow.netCashFlowPaise > 0
                    ? `+${formatRupees(monthLendingFlow.netCashFlowPaise)}`
                    : monthLendingFlow.netCashFlowPaise < 0
                    ? `−${formatRupees(Math.abs(monthLendingFlow.netCashFlowPaise))}`
                    : "₹0"}
                </span>{" "}
                = {formatRupees(summary.total_paise)}
              </p>
            </div>

            <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 sm:p-6 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                  Usable Balance
                </p>
                {summary.usable_paise < 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-alert-red/20 text-alert-red text-[10px] font-bold">
                    <span aria-hidden="true">⚠</span>
                    <span>Negative usable</span>
                  </span>
                )}
              </div>
              <p
                className={`mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums ${
                  summary.usable_paise < 0 ? "text-alert-red" : "text-primary-soft"
                }`}
              >
                {formatRupees(summary.usable_paise)}
              </p>
              <p className="mt-1 text-xs text-on-surface-variant">
                Total balance − Emergency reserve (<span className="tabular-nums">{formatRupees(summary.reserve_paise)}</span>)
              </p>
            </div>
          </div>

          {/* Opening Balance (Carried Over) */}
          <div
            className={`rounded-md border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
              isNegativeCarry
                ? "border-negative/50 bg-negative-tint"
                : "border-hairline bg-surface"
            }`}
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs sm:text-sm font-semibold text-foreground">
                  Opening balance (carried over)
                </span>
                {isNegativeCarry && (
                  <span className="bh-badge-negative uppercase tracking-wider">
                    <span aria-hidden="true">!</span>
                    <span>Negative carry-over</span>
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                {carriedOver
                  ? `Carried over from ${monthLabel(prevMonth)} closing balance`
                  : `Initial opening balance from Settings (${monthLabel(month)} tracking start)`}
              </p>
            </div>
            <span
              className={`text-lg sm:text-xl font-extrabold tracking-tight tabular-nums shrink-0 ${
                isNegativeCarry ? "text-alert-red" : "text-on-surface"
              }`}
            >
              {formatRupees(monthOpeningPaise)}
            </span>
          </div>

          {/* Emergency Fund Card */}
          <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-container-highest/60 pb-3">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-on-surface">Emergency Fund Reserve</h2>
                <p className="text-xs text-on-surface-variant tabular-nums">
                  Target: {formatRupees(settings?.emergency_target_paise ?? 50000)}
                </p>
              </div>
              <span className="rounded-xl border border-surface-container-highest bg-surface-container px-3 py-1 text-xs font-bold text-on-surface tabular-nums">
                {formatRupees(summary.reserve_paise)} available
              </span>
            </div>

            {/* Progress bar */}
            <div>
              {(() => {
                const target = settings?.emergency_target_paise || 50000;
                const pct = Math.min(100, Math.max(0, Math.round((summary.reserve_paise / target) * 100)));
                return (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-on-surface-variant">
                      <span>Reserve Status</span>
                      <span className="font-semibold text-on-surface">{pct}% available</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-container border border-surface-container-highest">
                      <div
                        className={`h-full transition-all duration-300 ${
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
            </div>

            {/* Spending & Refill info */}
            <div className="text-xs sm:text-sm">
              {summary.month_emergency_paise > 0 ? (
                summary.month_closed ? (
                  <p className="text-secondary-emerald flex items-center gap-1.5">
                    <span aria-hidden="true">✓</span>
                    <span>
                      Month closed: {formatRupees(summary.month_emergency_paise)} spent from emergency fund was topped back up from the main balance.
                    </span>
                  </p>
                ) : (
                  <p className="text-warning flex items-center gap-1.5">
                    <span aria-hidden="true">!</span>
                    <span>
                      {formatRupees(summary.month_emergency_paise)} spent from emergency fund this month. Refill of {formatRupees(summary.refill_due_paise)} is due at month end from main balance.
                    </span>
                  </p>
                )
              ) : (
                <p className="text-on-surface-variant">
                  No emergency fund spending logged in {monthLabel(month)}.
                </p>
              )}
            </div>
          </div>

          {/* Monthly Flow & Savings */}
          <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 sm:p-6 shadow-sm space-y-4">
            <h2 className="text-sm sm:text-base font-bold text-on-surface border-b border-surface-container-highest/60 pb-3">
              Monthly Flow & Savings ({monthLabel(month)})
            </h2>

            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 text-xs tabular-nums">
              <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3.5">
                <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Income (Received)</dt>
                <dd className="mt-1 text-base sm:text-lg font-bold text-secondary-emerald">
                  +{formatRupees(summary.month_income_paise)}
                </dd>
                <p className="mt-0.5 text-[10px] text-on-surface-variant">Gross minus TDS withheld</p>
              </div>

              <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3.5">
                <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Regular Spending</dt>
                <dd className="mt-1 text-base sm:text-lg font-bold text-on-surface">
                  −{formatRupees(summary.month_spend_paise)}
                </dd>
                <p className="mt-0.5 text-[10px] text-on-surface-variant">Standard outflows</p>
              </div>

              <div className="rounded-md border border-hairline bg-surface-alt p-3.5">
                <dt className="text-muted uppercase text-[10px] font-semibold">Emergency Spending</dt>
                <dd className="mt-1 text-base sm:text-lg font-semibold text-warning">
                  {summary.month_emergency_paise > 0 ? `−${formatRupees(summary.month_emergency_paise)}` : "₹0"}
                </dd>
                <p className="mt-0.5 text-[10px] text-muted">From emergency reserve</p>
              </div>

              {summary.reserve_funding_paise > 0 && (
                <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3.5">
                  <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Initial Reserve Funding</dt>
                  <dd className="mt-1 text-base sm:text-lg font-bold text-primary-soft">
                    −{formatRupees(summary.reserve_funding_paise)}
                  </dd>
                  <p className="mt-0.5 text-[10px] text-on-surface-variant">Funded at tracking start</p>
                </div>
              )}

              <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3.5">
                <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Projected Savings</dt>
                <dd
                  className={`mt-1 text-base sm:text-lg font-bold ${
                    summary.projected_savings_paise >= 0 ? "text-secondary-emerald" : "text-alert-red"
                  }`}
                >
                  {formatRupees(summary.projected_savings_paise)}
                </dd>
                <p className="mt-0.5 text-[10px] text-on-surface-variant">Income − Regular spending</p>
              </div>

              <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3.5">
                <dt className="text-on-surface-variant uppercase text-[10px] font-semibold">Savings After Refill</dt>
                <dd
                  className={`mt-1 text-base sm:text-lg font-bold ${
                    summary.savings_after_refill_paise >= 0 ? "text-secondary-emerald" : "text-alert-red"
                  }`}
                >
                  {formatRupees(summary.savings_after_refill_paise)}
                </dd>
                <p className="mt-0.5 text-[10px] text-on-surface-variant">After month-end refill</p>
              </div>
            </dl>
          </div>

          {/* Monthly Spending Breakdown (Read-Only) */}
          {spendingBreakdown && (
            <SpendingBreakdownCard
              month={month}
              breakdown={spendingBreakdown}
              readOnly={true}
            />
          )}

          {/* Separate Lendings & Borrowings Summary (Read-Only) */}
          <LendingSummaryCard
            month={month}
            totals={lendingTotals}
            monthFlow={monthLendingFlow}
            basePath={basePath}
          />

          {/* Monthly Bucket Goals & Limits (Read-Only) */}
          <GoalsProgressSection
            month={month}
            items={goalItems}
            scheduledNextMonthCount={scheduledNextMonthCount}
            nextMonth={nextMonth}
            basePath={basePath}
            canEdit={false}
            showBanner={false}
          />

          {/* Quick Shortcuts */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2">
            <Link
              href={`${basePath}/ledger`}
              className="p-3.5 rounded-xl border border-surface-container-highest/70 bg-surface-container-low hover:bg-surface-container hover:border-primary-soft/50 transition-all text-xs font-semibold text-on-surface flex flex-col justify-between"
            >
              <span className="text-[10px] uppercase tracking-wider text-on-surface-variant">Vouchers</span>
              <span className="mt-1 font-bold">Ledger & Audit Log →</span>
            </Link>
            <Link
              href={`${basePath}/calendar?month=${month}`}
              className="p-3.5 rounded-xl border border-surface-container-highest/70 bg-surface-container-low hover:bg-surface-container hover:border-primary-soft/50 transition-all text-xs font-semibold text-on-surface flex flex-col justify-between"
            >
              <span className="text-[10px] uppercase tracking-wider text-on-surface-variant">Daily</span>
              <span className="mt-1 font-bold">Calendar & Heatmap →</span>
            </Link>
            <Link
              href={`${basePath}/summary`}
              className="p-3.5 rounded-xl border border-surface-container-highest/70 bg-surface-container-low hover:bg-surface-container hover:border-primary-soft/50 transition-all text-xs font-semibold text-on-surface flex flex-col justify-between"
            >
              <span className="text-[10px] uppercase tracking-wider text-on-surface-variant">Annual</span>
              <span className="mt-1 font-bold">FY Summary & Tax →</span>
            </Link>
            <Link
              href={`${basePath}/notes`}
              className="p-3.5 rounded-xl border border-surface-container-highest/70 bg-surface-container-low hover:bg-surface-container hover:border-primary-soft/50 transition-all text-xs font-semibold text-on-surface flex flex-col justify-between"
            >
              <span className="text-[10px] uppercase tracking-wider text-on-surface-variant">Remarks</span>
              <span className="mt-1 font-bold">Audit Notes Inbox →</span>
            </Link>
            <Link
              href={`${basePath}/categories`}
              className="p-3.5 rounded-xl border border-surface-container-highest/70 bg-surface-container-low hover:bg-surface-container hover:border-primary-soft/50 transition-all text-xs font-semibold text-on-surface flex flex-col justify-between"
            >
              <span className="text-[10px] uppercase tracking-wider text-on-surface-variant">Buckets</span>
              <span className="mt-1 font-bold">Categories Tree →</span>
            </Link>
          </div>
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
                This customer has not yet configured their tracking start month in Settings.
              </p>
              <Link
                href={`${basePath}/settings`}
                className="px-4 py-2 rounded-xl bg-primary-container text-on-primary-container text-xs font-semibold hover:brightness-110 transition-all inline-block"
              >
                View Client Settings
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
                  href={`${basePath}?month=${settings.tracking_start_month.slice(0, 7)}`}
                  className="px-4 py-2 rounded-xl border border-surface-container-highest bg-surface-container text-xs font-semibold text-on-surface hover:bg-surface-container-high transition-colors"
                >
                  Go to {monthLabel(settings.tracking_start_month.slice(0, 7))}
                </Link>
                {month !== currentMonthIST() && (
                  <Link
                    href={`${basePath}?month=${currentMonthIST()}`}
                    className="px-4 py-2 rounded-xl bg-primary-container text-on-primary-container text-xs font-semibold hover:brightness-110 transition-all"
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
