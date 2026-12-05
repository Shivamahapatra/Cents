import Link from "next/link";
import { monthLabel } from "@/lib/dates";
import type { MonthLendingFlowSummary } from "@/lib/lendings";
import { formatRupees } from "@/lib/money";

interface CalendarLendingStripProps {
  month: string;
  flow: MonthLendingFlowSummary;
  basePath?: string;
  hideFigures?: boolean;
}

export function CalendarLendingStrip({
  month,
  flow,
  basePath = "",
  hideFigures = false,
}: CalendarLendingStripProps) {
  if (flow.eventCount === 0) return null;

  const isAuditor = basePath !== "";
  const money = (paise: number) => (hideFigures ? "••••••" : formatRupees(paise));

  const signedNet = hideFigures
    ? "••••••"
    : flow.netCashFlowPaise > 0
    ? `+${formatRupees(flow.netCashFlowPaise)}`
    : flow.netCashFlowPaise < 0
    ? `−${formatRupees(Math.abs(flow.netCashFlowPaise))}`
    : "₹0";

  const legs = [
    { label: "Lent out", paise: flow.lentOutPaise },
    { label: "Borrowed in", paise: flow.borrowedInPaise },
    { label: isAuditor ? "Repayments received" : "Repaid to you", paise: flow.lentRepaidPaise },
    { label: isAuditor ? "Repayments made" : "Repaid by you", paise: flow.borrowedRepaidPaise },
  ].filter((leg) => leg.paise > 0);

  return (
    <section
      aria-labelledby="calendar-lendings-heading"
      className="bh-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 tabular-nums"
    >
      <div className="min-w-0 space-y-1">
        <h2 id="calendar-lendings-heading" className="text-base font-semibold text-foreground">
          Lendings in {monthLabel(month)}
        </h2>
        <p className="text-xs text-muted">Kept separate from Net spend and Income.</p>
        {legs.length > 0 && (
          <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-sm text-foreground">
            {legs.map((leg) => (
              <li key={leg.label}>
                <span className="text-muted">{leg.label}</span> {money(leg.paise)}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 border-t border-hairline pt-3 sm:border-t-0 sm:pt-0">
        <div className="sm:text-right">
          <p className="text-[11px] uppercase tracking-wider text-muted font-semibold">
            Lendings (net)
          </p>
          <p
            className={`text-lg font-bold ${
              flow.netCashFlowPaise > 0 ? "text-positive" : "text-foreground"
            }`}
          >
            {signedNet}
          </p>
          {flow.netCashFlowPaise !== 0 && (
            <p className="text-xs text-muted">{flow.netCashFlowPaise > 0 ? "Net inflow" : "Net outflow"}</p>
          )}
        </div>

        <Link href={`${basePath}/lendings`} className="bh-btn-secondary min-h-11 lg:min-h-9 px-3 py-1.5 text-xs">
          Lendings →
        </Link>
      </div>
    </section>
  );
}
