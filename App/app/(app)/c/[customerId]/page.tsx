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

  const signedLendingText =
    monthLendingFlow.netCashFlowPaise > 0
      ? `+${formatRupees(monthLendingFlow.netCashFlowPaise)}`
      : monthLendingFlow.netCashFlowPaise < 0
      ? `−${formatRupees(Math.abs(monthLendingFlow.netCashFlowPaise))}`
      : "₹0";

  const showReserveRefillRow = Boolean(
    summary && (summary.month_emergency_paise > 0 || summary.refill_due_paise > 0),
  );

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Client overview
          </h1>
          <p className="text-xs sm:text-sm text-muted">
            Monthly balances, commitments, and cash flow review.
          </p>
        </div>

        <MonthNav
          basePath={basePath}
          month={month}
          showDeleted={false}
          canToggleDeleted={false}
        />
      </div>

      {summary ? (
        <div className="space-y-8">
          {/* Actionable Safety & Goal Alerts (shown ONLY when warning or breached) */}
          {(summary.floor_status === "breach" || summary.floor_status === "warning" || goalItems.some((g) => g.status === "breach")) && (
            <div className="space-y-3">
              {(summary.floor_status === "breach" || summary.floor_status === "warning") && (
                <div
                  role="status"
                  className={`rounded-md border p-4 sm:p-5 ${
                    summary.floor_status === "breach"
                      ? "border-negative/50 bg-negative-tint text-negative"
                      : "border-warning/50 bg-warning-tint text-warning"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 shrink-0" aria-hidden="true">
                      {summary.floor_status === "breach" ? (
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                        </svg>
                      ) : (
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      )}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <h2 className="text-base font-semibold tracking-tight text-foreground">
                        {summary.floor_status === "breach"
                          ? "Balance floor breached"
                          : "Approaching balance floor"}
                      </h2>
                      <p className="text-xs sm:text-sm text-foreground leading-relaxed font-sans tabular-nums">
                        {summary.floor_status === "breach" ? (
                          <>
                            Balance is{" "}
                            <span className="font-bold text-negative">
                              {formatRupees(Math.abs(summary.safe_to_spend_paise))}
                            </span>{" "}
                            below safety floor of{" "}
                            <span className="font-semibold">{formatRupees(summary.floor_paise)}</span>.
                          </>
                        ) : (
                          <>
                            Within warning buffer.{" "}
                            <span className="font-bold text-warning">
                              {formatRupees(summary.safe_to_spend_paise)}
                            </span>{" "}
                            safe to spend before reaching the{" "}
                            <span className="font-semibold">{formatRupees(summary.floor_paise)}</span> floor.
                          </>
                        )}
                      </p>
                      <p className="text-xs text-muted font-sans tabular-nums">
                        Assessed against{" "}
                        {summary.floor_basis_used === "usable"
                          ? `usable balance (${formatRupees(summary.usable_paise)})`
                          : `total balance (${formatRupees(summary.total_paise)})`}
                        .
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <GoalBreachBanner items={goalItems} />
            </div>
          )}

          {/* UNIFIED TOP LEDGER FOLIO */}
          <section
            aria-label="Daily spendable and account balances"
            className="bh-card p-5 sm:p-6 space-y-5"
          >
            {/* Band 1: Daily Spendable */}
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
              embedded={true}
              readOnly={true}
              floorPaise={summary.floor_paise}
              floorBasisUsed={summary.floor_basis_used}
            />

            {/* Band 2: Net Spendable */}
            {recurringSummary && (
              <NetSpendableCard
                month={month}
                safeToSpendPaise={summary.safe_to_spend_paise}
                recurringSummary={recurringSummary}
                borrowedDues={borrowedDues}
                readOnly={true}
                embedded={true}
              />
            )}

            {/* Band 3: Account Balances & Identity */}
            <div className="border-t border-hairline pt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Usable balance
                    </span>
                    {summary.usable_paise < 0 && (
                      <span className="bh-badge-negative text-[10px]">
                        Negative usable
                      </span>
                    )}
                  </div>
                  <p
                    className={`mt-1 text-2xl sm:text-3xl font-bold tracking-tight font-sans tabular-nums ${
                      summary.usable_paise < 0 ? "text-negative" : "text-accent"
                    }`}
                  >
                    {formatRupees(summary.usable_paise)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted font-sans tabular-nums">
                    Total − {formatRupees(summary.reserve_paise)} emergency reserve
                  </p>
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Total balance
                    </span>
                    {summary.total_paise < 0 && (
                      <span className="bh-badge-negative text-[10px]">
                        Negative balance
                      </span>
                    )}
                  </div>
                  <p
                    className={`mt-1 text-2xl sm:text-3xl font-bold tracking-tight font-sans tabular-nums ${
                      summary.total_paise < 0 ? "text-negative" : "text-foreground"
                    }`}
                  >
                    {formatRupees(summary.total_paise)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    Across ledger &amp; emergency reserve
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-hairline flex flex-col gap-1.5 text-xs text-muted font-sans tabular-nums">
                <p>
                  <span className="font-medium text-foreground">Equation:</span>{" "}
                  Opening {formatRupees(monthOpeningPaise)} + Income{" "}
                  {formatRupees(summary.month_income_paise)} − Spending{" "}
                  {formatRupees(summary.month_spend_paise + summary.month_emergency_paise)} + Lendings (net){" "}
                  <span className="font-semibold text-foreground">{signedLendingText}</span> ={" "}
                  <span
                    className={`font-semibold ${
                      summary.total_paise < 0 ? "text-negative" : "text-foreground"
                    }`}
                  >
                    {formatRupees(summary.total_paise)}
                  </span>
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Opening balance:{" "}
                    {carriedOver
                      ? `carried over from ${monthLabel(prevMonth)} closing balance`
                      : `initial opening balance (${monthLabel(month)} tracking start)`}
                  </span>
                  <div className="flex items-center gap-2">
                    {isNegativeCarry && (
                      <span className="bh-badge-negative uppercase tracking-wider text-[10px]">
                        Negative carry-over
                      </span>
                    )}
                    <span
                      className={`font-semibold ${
                        isNegativeCarry ? "text-negative" : "text-foreground"
                      }`}
                    >
                      {formatRupees(monthOpeningPaise)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* RULED SECTION 1: THIS MONTH CASH FLOW */}
          <section className="border-t border-hairline pt-6 space-y-4">
            <h2 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
              This month
            </h2>

            <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-4 border-y border-hairline py-4 font-sans tabular-nums">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Income received
                </dt>
                <dd className="mt-1 text-lg sm:text-xl font-bold text-positive">
                  +{formatRupees(summary.month_income_paise)}
                </dd>
                <p className="mt-0.5 text-[11px] text-muted">Net of TDS withheld</p>
              </div>

              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Regular spending
                </dt>
                <dd className="mt-1 text-lg sm:text-xl font-bold text-foreground">
                  −{formatRupees(summary.month_spend_paise)}
                </dd>
                <p className="mt-0.5 text-[11px] text-muted">Standard outflows</p>
              </div>

              {summary.month_emergency_paise > 0 && (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-warning">
                    Emergency spending
                  </dt>
                  <dd className="mt-1 text-lg sm:text-xl font-bold text-warning">
                    −{formatRupees(summary.month_emergency_paise)}
                  </dd>
                  <p className="mt-0.5 text-[11px] text-muted">From emergency reserve</p>
                </div>
              )}

              {summary.reserve_funding_paise > 0 && (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-accent">
                    Initial reserve funding
                  </dt>
                  <dd className="mt-1 text-lg sm:text-xl font-bold text-accent">
                    −{formatRupees(summary.reserve_funding_paise)}
                  </dd>
                  <p className="mt-0.5 text-[11px] text-muted">Funded at tracking start</p>
                </div>
              )}

              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Projected savings
                </dt>
                <dd
                  className={`mt-1 text-lg sm:text-xl font-bold ${
                    summary.projected_savings_paise >= 0 ? "text-positive" : "text-negative"
                  }`}
                >
                  {formatRupees(summary.projected_savings_paise)}
                </dd>
                <p className="mt-0.5 text-[11px] text-muted">Income − regular spending</p>
              </div>

              {showReserveRefillRow && (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Savings after refill
                  </dt>
                  <dd
                    className={`mt-1 text-lg sm:text-xl font-bold ${
                      summary.savings_after_refill_paise >= 0 ? "text-positive" : "text-negative"
                    }`}
                  >
                    {formatRupees(summary.savings_after_refill_paise)}
                  </dd>
                  <p className="mt-0.5 text-[11px] text-muted">After month-end reserve refill</p>
                </div>
              )}
            </dl>
          </section>

          {/* RULED SECTION 2: SPENDING BREAKDOWN & CALENDAR LINK */}
          {spendingBreakdown && (
            <SpendingBreakdownCard
              month={month}
              breakdown={spendingBreakdown}
              readOnly={true}
              calendarHref={`${basePath}/calendar?month=${month}`}
            />
          )}

          {/* RULED SECTION 3: BUCKET GOALS */}
          <GoalsProgressSection
            month={month}
            items={goalItems}
            scheduledNextMonthCount={scheduledNextMonthCount}
            nextMonth={nextMonth}
            basePath={basePath}
            canEdit={false}
            showBanner={false}
          />

          {/* RULED SECTION 4: LENDINGS & BORROWINGS */}
          <LendingSummaryCard
            month={month}
            totals={lendingTotals}
            monthFlow={monthLendingFlow}
            basePath={basePath}
            readOnly={true}
          />

          {/* RULED SECTION 5: EMERGENCY FUND RESERVE */}
          <section className="border-t border-hairline pt-6 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
                Emergency fund reserve
              </h2>
              <p className="text-xs text-muted font-sans tabular-nums">
                {formatRupees(summary.reserve_paise)} available of{" "}
                {formatRupees(settings?.emergency_target_paise ?? 50000)} target
              </p>
            </div>

            {(() => {
              const target = settings?.emergency_target_paise || 50000;
              const pct = Math.min(100, Math.max(0, Math.round((summary.reserve_paise / target) * 100)));
              return (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-muted font-sans tabular-nums">
                    <span>Reserve status</span>
                    <span className="font-semibold text-foreground">{pct}% funded</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-[2px] bg-surface-alt border border-hairline">
                    <div
                      className={`h-full transition-all duration-300 ${
                        pct === 100
                          ? "bg-positive"
                          : pct > 40
                          ? "bg-accent"
                          : "bg-warning"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })()}

            <div className="text-xs sm:text-sm font-sans tabular-nums">
              {summary.month_emergency_paise > 0 ? (
                summary.month_closed ? (
                  <p className="text-positive flex items-center gap-1.5 font-medium">
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <span>
                      Month closed: {formatRupees(summary.month_emergency_paise)} spent from emergency fund was topped back up from main balance.
                    </span>
                  </p>
                ) : (
                  <p className="text-warning flex items-center gap-1.5 font-medium">
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                    </svg>
                    <span>
                      {formatRupees(summary.month_emergency_paise)} spent from emergency fund this month. Refill of {formatRupees(summary.refill_due_paise)} is due at month end from main balance.
                    </span>
                  </p>
                )
              ) : (
                <p className="text-muted text-xs">
                  No emergency fund spending logged in {monthLabel(month)}.
                </p>
              )}
            </div>
          </section>
        </div>
      ) : (
        /* Empty State */
        <div className="bh-card mx-auto mt-6 w-full max-w-md p-8 text-center">
          {!settings?.tracking_start_month ? (
            <>
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded border border-hairline bg-surface-alt text-muted" aria-hidden="true">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
              <h2 className="mb-1 text-base font-semibold text-foreground">Tracking not configured</h2>
              <p className="mx-auto mb-5 max-w-xs text-xs text-muted leading-relaxed">
                This customer has not yet configured their tracking start month in Settings.
              </p>
              <Link href={`${basePath}/settings`} className="bh-btn-primary text-xs">
                View Client Settings
              </Link>
            </>
          ) : (
            <>
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded border border-hairline bg-surface-alt text-muted" aria-hidden="true">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <h2 className="mb-1 text-base font-semibold text-foreground">Before tracking began</h2>
              <p className="mx-auto mb-5 max-w-xs text-xs text-muted leading-relaxed">
                Tracking started in {monthLabel(settings.tracking_start_month.slice(0, 7))}. No balance summary is available for {monthLabel(month)}.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <Link
                  href={`${basePath}?month=${settings.tracking_start_month.slice(0, 7)}`}
                  className="bh-btn-secondary text-xs"
                >
                  Go to {monthLabel(settings.tracking_start_month.slice(0, 7))}
                </Link>
                {month !== currentMonthIST() && (
                  <Link
                    href={`${basePath}?month=${currentMonthIST()}`}
                    className="bh-btn-primary text-xs"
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
