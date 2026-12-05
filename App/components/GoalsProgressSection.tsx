import Link from "next/link";
import { monthLabel } from "@/lib/dates";
import type { GoalProgressItem } from "@/lib/goals";
import { formatRupees } from "@/lib/money";

function displayMoney(paise: number, hideFigures = false): string {
  if (hideFigures) return "••••••";
  return formatRupees(paise);
}

interface GoalBreachBannerProps {
  items: GoalProgressItem[];
  hideFigures?: boolean;
}

/**
 * Top-of-dashboard glowing red alert banner shown whenever one or more bucket
 * goals are breached in the selected month. Uses icon + explicit rupee amounts, never colour alone.
 */
export function GoalBreachBanner({ items, hideFigures = false }: GoalBreachBannerProps) {
  const breached = items.filter((item) => item.status === "breach");
  if (breached.length === 0) return null;

  return (
    <div
      role="alert"
      className="rounded-md border border-negative/50 bg-negative-tint p-4 sm:p-5 text-negative transition-colors"
    >
      <div className="flex items-start gap-3">
        <svg className="w-5 h-5 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
        </svg>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight text-foreground">
              {breached.length === 1
                ? "1 Bucket Goal Breached"
                : `${breached.length} Bucket Goals Breached`}
            </h2>
            <span className="rounded px-2 py-0.5 bg-negative text-on-indigo-ink text-[10px] font-semibold uppercase tracking-wider">
              Red Alert
            </span>
          </div>

          <ul className="mt-2 space-y-1 text-xs sm:text-sm leading-relaxed tabular-nums">
            {breached.map((item) => (
              <li key={item.goal_id}>
                <span className="font-semibold text-foreground">{item.category_path}:</span>{" "}
                {item.goal_type === "limit" ? (
                  <>
                    {displayMoney(item.spent_paise, hideFigures)} spent (
                    <span className="font-semibold text-negative">
                      {displayMoney(item.over_by_paise, hideFigures)} over
                    </span>{" "}
                    {displayMoney(item.limit_paise, hideFigures)} limit)
                  </>
                ) : (
                  <>
                    {displayMoney(item.spent_paise, hideFigures)} logged (ended{" "}
                    <span className="font-semibold text-negative">
                      {displayMoney(item.shortfall_paise, hideFigures)} below
                    </span>{" "}
                    {displayMoney(item.limit_paise, hideFigures)} target)
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

interface GoalsProgressSectionProps {
  month: string;
  items: GoalProgressItem[];
  scheduledNextMonthCount?: number;
  nextMonth?: string;
  basePath: string; // "" for customer, "/c/<customerId>" for auditor
  canEdit: boolean;
  hideFigures?: boolean;
  showBanner?: boolean;
}

export function GoalsProgressSection({
  month,
  items,
  scheduledNextMonthCount = 0,
  nextMonth,
  basePath,
  canEdit,
  hideFigures = false,
  showBanner = true,
}: GoalsProgressSectionProps) {
  const categoriesHref = `${basePath}/categories`;
  const previewMonthHref = nextMonth ? `${basePath || "/"}?month=${nextMonth}` : null;

  return (
    <section aria-labelledby="bucket-goals-heading" className="flex flex-col gap-3">
      {showBanner && <GoalBreachBanner items={items} hideFigures={hideFigures} />}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          id="bucket-goals-heading"
          className="text-sm font-semibold text-on-surface uppercase tracking-wider"
        >
          Bucket Goals & Limits ({monthLabel(month)})
        </h3>

        <Link
          href={categoriesHref}
          className="text-xs font-semibold text-primary-soft hover:underline"
        >
          {canEdit ? "Manage Goals →" : "View Buckets →"}
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-on-surface">
              No active bucket goals for {monthLabel(month)}
            </p>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              {scheduledNextMonthCount > 0 && nextMonth
                ? `${scheduledNextMonthCount} bucket ${
                    scheduledNextMonthCount === 1 ? "goal is" : "goals are"
                  } scheduled starting ${monthLabel(nextMonth)}.`
                : canEdit
                ? "Set monthly spending limits or targets on your buckets to see live progress and alerts here."
                : "This client has not configured bucket goals for this month."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {scheduledNextMonthCount > 0 && previewMonthHref && nextMonth && (
              <Link
                href={previewMonthHref}
                className="px-3.5 py-2 rounded-xl border border-secondary-emerald/40 bg-secondary-emerald/15 text-xs font-semibold text-secondary-emerald hover:bg-secondary-emerald/25 transition-all"
              >
                Preview {monthLabel(nextMonth)} →
              </Link>
            )}
            {canEdit && (
              <Link
                href={categoriesHref}
                className="px-3.5 py-2 rounded-xl bg-surface-container border border-surface-container-highest text-xs font-semibold text-on-surface hover:bg-surface-container-high transition-all"
              >
                Set Bucket Goals
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((item) => {
            const cardTone =
              item.status === "breach"
                ? "border-negative/50 bg-negative-tint"
                : item.status === "warning"
                ? "border-warning/50 bg-warning-tint"
                : "border-hairline bg-surface";

            const badgeTone =
              item.status === "breach"
                ? "bg-negative text-on-indigo-ink"
                : item.status === "warning"
                ? "bg-warning-tint text-warning border border-warning/40"
                : "bg-positive-tint text-positive border border-positive/30";

            const barTone =
              item.status === "breach"
                ? "bg-negative"
                : item.status === "warning"
                ? "bg-warning"
                : item.goal_type === "target"
                ? "bg-positive"
                : "bg-accent";

            return (
              <div
                key={item.goal_id}
                className={`rounded-2xl border p-4 sm:p-5 flex flex-col gap-3 transition-all ${cardTone}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-on-surface break-words">
                      {item.category_path}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-on-surface-variant">
                      {item.goal_type === "limit" ? "Spending Limit" : "Monthly Target"}
                    </p>
                  </div>

                  <span
                    className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${badgeTone}`}
                  >
                    {item.status === "breach" && (
                      <>
                        <span aria-hidden="true">🚨</span>
                        <span>
                          {item.goal_type === "limit"
                            ? `${displayMoney(item.over_by_paise, hideFigures)} over`
                            : `${displayMoney(item.shortfall_paise, hideFigures)} below`}
                        </span>
                      </>
                    )}
                    {item.status === "warning" && (
                      <>
                        <span aria-hidden="true">⚠</span>
                        <span>{item.percent_used}% used</span>
                      </>
                    )}
                    {item.status === "ok" && (
                      <>
                        <span aria-hidden="true">✓</span>
                        <span>
                          {item.goal_type === "target"
                            ? item.spent_paise >= item.limit_paise
                              ? "Target met"
                              : `${item.percent_used}% of target`
                            : `${item.percent_used}% used`}
                        </span>
                      </>
                    )}
                  </span>
                </div>

                {/* Amounts row */}
                <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
                  <span className="font-extrabold text-base text-on-surface">
                    {displayMoney(item.spent_paise, hideFigures)}
                  </span>
                  <span className="text-on-surface-variant">
                    of <span className="font-semibold text-on-surface">{displayMoney(item.limit_paise, hideFigures)}</span>{" "}
                    {item.goal_type === "limit" ? "limit" : "target"}
                  </span>
                </div>

                {/* Progress bar */}
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-container border border-surface-container-highest/50">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${barTone}`}
                    style={{ width: `${item.bar_percent}%` }}
                  />
                </div>

                {/* Distance / status text & emergency footnote */}
                <div className="text-xs tabular-nums">
                  {item.goal_type === "limit" ? (
                    <p
                      className={
                        item.status === "breach"
                          ? "font-semibold text-negative"
                          : item.status === "warning"
                          ? "font-semibold text-warning"
                          : "text-muted"
                      }
                    >
                      {item.status === "breach"
                        ? `Exceeded limit by ${displayMoney(item.over_by_paise, hideFigures)}`
                        : `${displayMoney(item.remaining_paise, hideFigures)} remaining before limit`}
                    </p>
                  ) : (
                    <p
                      className={
                        item.status === "breach"
                          ? "font-semibold text-negative"
                          : item.spent_paise >= item.limit_paise
                          ? "font-semibold text-positive"
                          : "text-muted"
                      }
                    >
                      {item.spent_paise >= item.limit_paise
                        ? `Target achieved (+${displayMoney(item.over_by_paise, hideFigures)})`
                        : item.month_closed
                        ? `Month ended ${displayMoney(item.shortfall_paise, hideFigures)} below target`
                        : `${displayMoney(item.shortfall_paise, hideFigures)} remaining to reach target`}
                    </p>
                  )}

                  {item.emergency_spend_paise > 0 && (
                    <p className="mt-1.5 text-[11px] text-alert-amber/90">
                      + {displayMoney(item.emergency_spend_paise, hideFigures)} spent from emergency reserve (excluded from bucket goal)
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
