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
    "inline-flex min-h-11 lg:min-h-9 items-center justify-center px-3 py-1.5 rounded text-xs font-semibold text-muted hover:text-foreground hover:bg-surface-hover transition-colors";

  return (
    <nav
      aria-label="Month navigation"
      className="inline-flex flex-wrap items-center justify-between gap-1 rounded-md border border-hairline bg-surface p-1"
    >
      <div className="flex items-center gap-0.5">
        <Link
          href={href(shiftMonth(month, -1))}
          className={navBtn}
          aria-label="Previous month"
        >
          <span className="flex items-center gap-1">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 19l-7-7 7-7" />
            </svg>
            <span>Prev</span>
          </span>
        </Link>

        <span className="min-w-28 px-2 text-center text-sm font-semibold text-foreground tabular-nums">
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
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 5l7 7-7 7" />
            </svg>
          </span>
        </Link>
      </div>

      {(month !== currentMonthIST() || canToggleDeleted) && (
        <div className="flex items-center gap-1.5 pl-1">
          {month !== currentMonthIST() && (
            <Link
              href={href(currentMonthIST())}
              className="min-h-11 lg:min-h-9 inline-flex items-center px-2.5 rounded bg-indigo-tint text-xs font-semibold text-accent hover:bg-surface-hover transition-colors"
            >
              This month
            </Link>
          )}

          {canToggleDeleted && (
            <Link
              href={href(month, !showDeleted)}
              className={`min-h-11 lg:min-h-9 inline-flex items-center px-2.5 rounded text-xs font-semibold transition-colors ${
                showDeleted
                  ? "bg-warning-tint text-warning border border-warning/40"
                  : "text-muted hover:text-foreground hover:bg-surface-hover"
              }`}
              aria-pressed={showDeleted}
            >
              {showDeleted ? "Hide deleted" : "Show deleted"}
            </Link>
          )}
        </div>
      )}
    </nav>
  );
}
