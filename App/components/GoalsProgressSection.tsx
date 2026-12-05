"use client";

import Link from "next/link";
import { monthLabel } from "@/lib/dates";
import type { GoalProgressItem } from "@/lib/goals";
import { formatRupees } from "@/lib/money";

function displayMoney(paise: number, hideFigures: boolean): string {
  return hideFigures ? "••••••" : formatRupees(paise);
}

interface GoalBreachBannerProps {
  items: GoalProgressItem[];
  hideFigures?: boolean;
}

/**
 * Top-of-dashboard alert banner shown whenever one or more bucket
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
                ? "1 bucket goal over limit"
                : `${breached.length} bucket goals over limit`}
            </h2>
            <span className="rounded px-2 py-0.5 bg-negative text-on-indigo-ink text-[10px] font-semibold uppercase tracking-wider">
              Over limit
            </span>
          </div>

          <ul className="mt-2 space-y-1 text-xs sm:text-sm font-sans tabular-nums leading-relaxed">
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
    <section
      aria-labelledby="bucket-goals-heading"
      className="border-t border-hairline pt-6 flex flex-col gap-4"
    >
      {showBanner && <GoalBreachBanner items={items} hideFigures={hideFigures} />}

      {items.length === 0 ? (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2
              id="bucket-goals-heading"
              className="text-base sm:text-lg font-semibold text-foreground tracking-tight"
            >
              Bucket goals
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              {scheduledNextMonthCount > 0 && nextMonth
                ? `${scheduledNextMonthCount} bucket ${
                    scheduledNextMonthCount === 1 ? "goal is" : "goals are"
                  } scheduled starting ${monthLabel(nextMonth)}.`
                : canEdit
                ? `No limits or targets active for ${monthLabel(month)}.`
                : `No active bucket goals for ${monthLabel(month)}.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {scheduledNextMonthCount > 0 && previewMonthHref && nextMonth && (
              <Link
                href={previewMonthHref}
                className="min-h-11 lg:min-h-9 inline-flex items-center px-3 py-1.5 rounded border border-positive/40 bg-positive-tint text-xs font-semibold text-positive hover:bg-surface-hover transition-colors"
              >
                Preview {monthLabel(nextMonth)} →
              </Link>
            )}
            <Link
              href={categoriesHref}
              className="min-h-11 lg:min-h-0 inline-flex items-center text-xs font-semibold text-accent hover:underline"
            >
              {canEdit ? "Set bucket goals →" : "View buckets →"}
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="bucket-goals-heading"
              className="text-base sm:text-lg font-semibold text-foreground tracking-tight"
            >
              Bucket goals
            </h2>

            <Link
              href={categoriesHref}
              className="min-h-11 lg:min-h-0 inline-flex items-center text-xs font-semibold text-accent hover:underline"
            >
              {canEdit ? "Manage goals →" : "View buckets →"}
            </Link>
          </div>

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
                  className={`rounded-md border p-4 sm:p-5 flex flex-col gap-3 ${cardTone}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground break-words">
                        {item.category_path}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {item.goal_type === "limit" ? "Spending limit" : "Monthly target"}
                      </p>
                    </div>

                    <span
                      className={`shrink-0 inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold font-sans tabular-nums ${badgeTone}`}
                    >
                      {item.status === "breach" && (
                        <>
                          <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                          </svg>
                          <span>{item.goal_type === "limit" ? "Over limit" : "Missed"}</span>
                        </>
                      )}
                      {item.status === "warning" && (
                        <>
                          <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          <span>{item.percent_used}% used</span>
                        </>
                      )}
                      {item.status === "ok" && (
                        <span>
                          {item.goal_type === "target"
                            ? item.spent_paise >= item.limit_paise
                              ? "Target met"
                              : `${item.percent_used}% of target`
                            : `${item.percent_used}% used`}
                        </span>
                      )}
                    </span>
                  </div>

                  {/* Amounts row */}
                  <div className="flex items-baseline justify-between gap-2 text-xs font-sans tabular-nums">
                    <span className="font-bold text-base text-foreground">
                      {displayMoney(item.spent_paise, hideFigures)}
                    </span>
                    <span className="text-muted">
                      of <span className="font-semibold text-foreground">{displayMoney(item.limit_paise, hideFigures)}</span>{" "}
                      {item.goal_type === "limit" ? "limit" : "target"}
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-surface-alt border border-hairline">
                    <div
                      className={`h-full transition-all duration-300 ${barTone}`}
                      style={{ width: `${item.bar_percent}%` }}
                    />
                  </div>

                  {/* Distance / status text & emergency footnote */}
                  <div className="text-xs font-sans tabular-nums">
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
                      <p className="mt-1.5 text-[11px] text-warning">
                        + {displayMoney(item.emergency_spend_paise, hideFigures)} spent from emergency reserve (excluded from bucket goal)
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
