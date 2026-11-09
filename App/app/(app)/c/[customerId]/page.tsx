import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { MonthNav } from "@/components/MonthNav";
import { currentMonthIST, monthLabel } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { SETTINGS_COLUMNS, type BalanceSummaryRow, type SettingsRow } from "@/lib/types";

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
  const month =
    typeof sParams?.month === "string" && /^\d{4}-\d{2}$/.test(sParams.month)
      ? sParams.month
      : currentMonthIST();

  const [summaryRes, settingsRes] = await Promise.all([
    session.supabase.rpc("balance_summary", {
      p_month: `${month}-01`,
      p_customer_id: customerId,
    }),
    session.supabase
      .from("settings")
      .select(SETTINGS_COLUMNS)
      .eq("customer_id", customerId)
      .maybeSingle(),
  ]);

  const summary = (summaryRes.data?.[0] as BalanceSummaryRow | undefined) ?? null;
  const settings = (settingsRes.data as unknown as SettingsRow | null) ?? null;

  const basePath = `/c/${customerId}`;
  const link =
    "inline-flex min-h-11 items-center justify-center rounded-lg border border-surface-border px-4 text-sm font-medium hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-xs text-foreground-muted sm:text-sm">
            Balance floor, emergency reserve, and savings summary.
          </p>
        </div>
        <span className="rounded border border-surface-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground-muted">
          Read-only
        </span>
      </div>

      <MonthNav
        basePath={basePath}
        month={month}
        showDeleted={false}
        canToggleDeleted={false}
      />

      {summary ? (
        <div className="space-y-6">
          {/* Floor Alert Banner */}
          <div
            role="status"
            className={`rounded-xl border p-4 shadow-sm sm:p-5 ${
              summary.floor_status === "breach"
                ? "border-alert-red/70 bg-red-950/40 text-red-200"
                : summary.floor_status === "warning"
                ? "border-alert-amber/70 bg-amber-950/40 text-amber-200"
                : "border-surface-border bg-surface text-foreground"
            }`}
          >
            <div className="flex items-start gap-3">
              <span className="text-2xl" aria-hidden="true">
                {summary.floor_status === "breach"
                  ? "🚨"
                  : summary.floor_status === "warning"
                  ? "⚠"
                  : "🛡"}
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold">
                  {summary.floor_status === "breach"
                    ? "Balance Floor Breached!"
                    : summary.floor_status === "warning"
                    ? "Approaching Balance Floor"
                    : "Above Balance Floor"}
                </h2>
                <p className="mt-0.5 text-sm">
                  {summary.floor_status === "breach" && (
                    <>
                      Balance is{" "}
                      <span className="font-bold">
                        {formatRupees(Math.abs(summary.safe_to_spend_paise))}
                      </span>{" "}
                      below safety floor of{" "}
                      <span className="font-semibold">{formatRupees(summary.floor_paise)}</span>.
                    </>
                  )}
                  {summary.floor_status === "warning" && (
                    <>
                      Within warning buffer.{" "}
                      <span className="font-bold">
                        {formatRupees(summary.safe_to_spend_paise)}
                      </span>{" "}
                      safe to spend before reaching the{" "}
                      <span className="font-semibold">{formatRupees(summary.floor_paise)}</span> floor.
                    </>
                  )}
                  {summary.floor_status === "ok" && (
                    <>
                      Healthy safety margin.{" "}
                      <span className="font-bold">
                        {formatRupees(summary.safe_to_spend_paise)}
                      </span>{" "}
                      safe to spend above the{" "}
                      <span className="font-semibold">{formatRupees(summary.floor_paise)}</span> floor.
                    </>
                  )}
                </p>
                <p className="mt-1 text-xs opacity-75">
                  Assessed against{" "}
                  {summary.floor_basis_used === "usable"
                    ? `usable balance (${formatRupees(summary.usable_paise)})`
                    : `total balance (${formatRupees(summary.total_paise)})`}
                  .
                </p>
              </div>
            </div>
          </div>

          {/* Balance Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-surface-border bg-surface p-5 shadow-sm">
              <p className="text-xs font-medium uppercase tracking-wider text-foreground-muted">
                Total Balance
              </p>
              <p className="mt-2 text-3xl font-extrabold tracking-tight">
                {formatRupees(summary.total_paise)}
              </p>
              <p className="mt-1 text-xs text-foreground-muted">
                Opening + Income received − All spending to date
              </p>
            </div>

            <div className="rounded-xl border border-surface-border bg-surface p-5 shadow-sm">
              <p className="text-xs font-medium uppercase tracking-wider text-foreground-muted">
                Usable Balance
              </p>
              <p className="mt-2 text-3xl font-extrabold tracking-tight text-blue-400">
                {formatRupees(summary.usable_paise)}
              </p>
              <p className="mt-1 text-xs text-foreground-muted">
                Total balance − Emergency reserve ({formatRupees(summary.reserve_paise)})
              </p>
            </div>
          </div>

          {/* Emergency Fund Card */}
          <div className="rounded-xl border border-surface-border bg-surface p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-border pb-3">
              <div>
                <h2 className="text-base font-semibold">Emergency Fund Reserve</h2>
                <p className="text-xs text-foreground-muted">
                  Reserve target: {formatRupees(settings?.emergency_target_paise ?? 50000)}
                </p>
              </div>
              <span className="rounded-md border border-surface-border bg-background px-2.5 py-1 text-xs font-semibold">
                {formatRupees(summary.reserve_paise)} available
              </span>
            </div>

            {/* Progress bar */}
            <div className="mt-4">
              {(() => {
                const target = settings?.emergency_target_paise || 50000;
                const pct = Math.min(100, Math.max(0, Math.round((summary.reserve_paise / target) * 100)));
                return (
                  <div>
                    <div className="flex justify-between text-xs text-foreground-muted">
                      <span>Reserve status</span>
                      <span>{pct}% available</span>
                    </div>
                    <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-background border border-surface-border">
                      <div
                        className={`h-full transition-all duration-300 ${
                          pct === 100
                            ? "bg-emerald-500"
                            : pct > 40
                            ? "bg-blue-500"
                            : "bg-amber-500"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Spending & Refill info */}
            <div className="mt-4 space-y-2 text-xs sm:text-sm">
              {summary.month_emergency_paise > 0 ? (
                summary.month_closed ? (
                  <p className="text-emerald-300">
                    <span aria-hidden="true">✓ </span>
                    Month closed: {formatRupees(summary.month_emergency_paise)} spent from emergency fund
                    was topped back up from the main balance.
                  </p>
                ) : (
                  <p className="text-amber-300">
                    <span aria-hidden="true">⚠ </span>
                    {formatRupees(summary.month_emergency_paise)} spent from emergency fund this month.
                    Refill of {formatRupees(summary.refill_due_paise)} is due at month end from main balance.
                  </p>
                )
              ) : (
                <p className="text-foreground-muted">
                  No emergency fund spending logged in {monthLabel(month)}.
                </p>
              )}
            </div>
          </div>

          {/* Monthly Flow & Savings */}
          <div className="rounded-xl border border-surface-border bg-surface p-5 shadow-sm">
            <h2 className="mb-4 text-base font-semibold">
              Monthly Flow & Savings ({monthLabel(month)})
            </h2>

            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-surface-border bg-background p-3">
                <dt className="text-xs text-foreground-muted">Income (Received)</dt>
                <dd className="mt-1 text-lg font-bold text-emerald-400">
                  +{formatRupees(summary.month_income_paise)}
                </dd>
                <p className="mt-0.5 text-[11px] text-foreground-muted">Amount minus TDS withheld</p>
              </div>

              <div className="rounded-lg border border-surface-border bg-background p-3">
                <dt className="text-xs text-foreground-muted">Regular Spending</dt>
                <dd className="mt-1 text-lg font-bold text-foreground">
                  −{formatRupees(summary.month_spend_paise)}
                </dd>
                <p className="mt-0.5 text-[11px] text-foreground-muted">Standard outflows</p>
              </div>

              <div className="rounded-lg border border-surface-border bg-background p-3">
                <dt className="text-xs text-foreground-muted">Emergency Spending</dt>
                <dd className="mt-1 text-lg font-bold text-amber-300">
                  {summary.month_emergency_paise > 0 ? `−${formatRupees(summary.month_emergency_paise)}` : "₹0"}
                </dd>
                <p className="mt-0.5 text-[11px] text-foreground-muted">From emergency reserve</p>
              </div>

              {summary.reserve_funding_paise > 0 && (
                <div className="rounded-lg border border-surface-border bg-background p-3">
                  <dt className="text-xs text-foreground-muted">Initial Reserve Funding</dt>
                  <dd className="mt-1 text-lg font-bold text-blue-300">
                    −{formatRupees(summary.reserve_funding_paise)}
                  </dd>
                  <p className="mt-0.5 text-[11px] text-foreground-muted">Funded on tracking start</p>
                </div>
              )}

              <div className="rounded-lg border border-surface-border bg-background p-3">
                <dt className="text-xs text-foreground-muted">Projected Savings</dt>
                <dd
                  className={`mt-1 text-lg font-bold ${
                    summary.projected_savings_paise >= 0 ? "text-emerald-400" : "text-red-400"
                  }`}
                >
                  {formatRupees(summary.projected_savings_paise)}
                </dd>
                <p className="mt-0.5 text-[11px] text-foreground-muted">Income − Regular spending</p>
              </div>

              <div className="rounded-lg border border-surface-border bg-background p-3">
                <dt className="text-xs text-foreground-muted">Savings After Refill</dt>
                <dd
                  className={`mt-1 text-lg font-bold ${
                    summary.savings_after_refill_paise >= 0 ? "text-emerald-400" : "text-red-400"
                  }`}
                >
                  {formatRupees(summary.savings_after_refill_paise)}
                </dd>
                <p className="mt-0.5 text-[11px] text-foreground-muted">After month-end refill</p>
              </div>
            </dl>
          </div>

          {/* Quick Shortcuts */}
          <div className="flex flex-wrap gap-2 pt-2">
            <Link href={`${basePath}/ledger`} className={link}>
              Ledger
            </Link>
            <Link href={`${basePath}/summary`} className={link}>
              FY Summary
            </Link>
            <Link href={`${basePath}/notes`} className={link}>
              Audit Notes
            </Link>
            <Link href={`${basePath}/income?month=${month}`} className={link}>
              Income
            </Link>
            <Link href={`${basePath}/transactions?month=${month}`} className={link}>
              Spending
            </Link>
            <Link href={`${basePath}/categories`} className={link}>
              Buckets
            </Link>
            <Link href={`${basePath}/settings`} className={link}>
              Settings
            </Link>
          </div>
        </div>
      ) : (
        /* Empty State */
        <div className="mx-auto mt-6 w-full max-w-md rounded-xl border border-surface-border bg-surface p-8 text-center shadow-lg">
          {!settings?.tracking_start_month ? (
            <>
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-surface-border bg-background text-2xl" aria-hidden="true">
                ⚙
              </div>
              <h2 className="mb-1 text-base font-semibold">Tracking Not Configured</h2>
              <p className="mx-auto mb-5 max-w-xs text-xs text-foreground-muted">
                This customer has not yet configured their tracking start month in Settings.
              </p>
              <Link href={`${basePath}/settings`} className={link}>
                View Settings
              </Link>
            </>
          ) : (
            <>
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-surface-border bg-background text-2xl" aria-hidden="true">
                📅
              </div>
              <h2 className="mb-1 text-base font-semibold">Before Tracking Began</h2>
              <p className="mx-auto mb-5 max-w-xs text-xs text-foreground-muted">
                Tracking started in {monthLabel(settings.tracking_start_month.slice(0, 7))}. No balance summary is available for {monthLabel(month)}.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <Link
                  href={`${basePath}?month=${settings.tracking_start_month.slice(0, 7)}`}
                  className={link}
                >
                  Go to {monthLabel(settings.tracking_start_month.slice(0, 7))}
                </Link>
                {month !== currentMonthIST() && (
                  <Link href={`${basePath}?month=${currentMonthIST()}`} className={link}>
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

