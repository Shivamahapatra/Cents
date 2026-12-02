import Link from "next/link";
import { currentMonthIST, monthLabel, shiftMonth } from "@/lib/dates";

/** Month selector (prev / next / this month) and, for the owner, the "show deleted" toggle. */
export function MonthNav({
  basePath,
  month,
  showDeleted,
  canToggleDeleted,
}: {
  basePath: string;
  month: string;
  showDeleted: boolean;
  canToggleDeleted: boolean;
}) {
  const href = (m: string, deleted = showDeleted) =>
    `${basePath}?month=${m}${deleted ? "&deleted=1" : ""}`;

  const navBtn =
    "inline-flex min-h-11 sm:min-h-0 items-center justify-center px-3 py-1.5 rounded-lg text-xs font-semibold text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container";

  return (
    <nav
      aria-label="Month navigation"
      className="flex flex-wrap items-center justify-between gap-2 p-1.5 rounded-xl bg-surface-container-low border border-surface-container-highest/60 shadow-sm"
    >
      <div className="flex items-center gap-1">
        <Link
          href={href(shiftMonth(month, -1))}
          className={navBtn}
          aria-label="Previous month"
        >
          <span className="flex items-center gap-1">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            <span>Prev</span>
          </span>
        </Link>

        <span className="min-w-32 text-center text-sm font-bold text-on-surface tracking-tight">
          {monthLabel(month)}
        </span>

        <Link
          href={href(shiftMonth(month, 1))}
          className={navBtn}
          aria-label="Next month"
        >
          <span className="flex items-center gap-1">
            <span>Next</span>
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </span>
        </Link>
      </div>

      <div className="flex items-center gap-2">
        {month !== currentMonthIST() && (
          <Link
            href={href(currentMonthIST())}
            className="min-h-11 sm:min-h-0 inline-flex items-center px-2.5 py-1 rounded-lg bg-surface-container text-xs font-medium text-primary-soft hover:bg-surface-container-high transition-colors"
          >
            This month
          </Link>
        )}

        {canToggleDeleted && (
          <Link
            href={href(month, !showDeleted)}
            className={`min-h-11 sm:min-h-0 inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
              showDeleted
                ? "bg-alert-amber/20 text-alert-amber border border-alert-amber/40"
                : "text-on-surface-variant hover:text-on-surface bg-surface-container"
            }`}
            aria-pressed={showDeleted}
          >
            {showDeleted ? "Hide deleted" : "Show deleted"}
          </Link>
        )}
      </div>
    </nav>
  );
}
