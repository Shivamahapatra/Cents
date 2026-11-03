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
  const link =
    "inline-flex min-h-11 items-center rounded-lg border border-surface-border px-3 text-sm font-medium hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

  return (
    <nav aria-label="Month" className="mb-4 flex flex-wrap items-center gap-2">
      <Link href={href(shiftMonth(month, -1))} className={link} aria-label="Previous month">← Prev</Link>
      <h2 className="min-w-36 text-center text-base font-semibold">{monthLabel(month)}</h2>
      <Link href={href(shiftMonth(month, 1))} className={link} aria-label="Next month">Next →</Link>
      {month !== currentMonthIST() && (
        <Link href={href(currentMonthIST())} className={link}>This month</Link>
      )}
      {canToggleDeleted && (
        <Link href={href(month, !showDeleted)} className={`${link} ml-auto`} aria-pressed={showDeleted}>
          {showDeleted ? "Hide deleted" : "Show deleted"}
        </Link>
      )}
    </nav>
  );
}

