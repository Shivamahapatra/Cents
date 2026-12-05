import Link from "next/link";
import { monthLabel } from "@/lib/dates";
import type { MonthLendingFlowSummary } from "@/lib/lendings";
import { formatRupees } from "@/lib/money";

interface CalendarLendingStripProps {
  month: string;
  flow: MonthLendingFlowSummary;
  basePath?: string;
}

export function CalendarLendingStrip({
  month,
  flow,
  basePath = "",
}: CalendarLendingStripProps) {
  if (flow.eventCount === 0) return null;

  const signedNet =
    flow.netCashFlowPaise > 0
      ? `+${formatRupees(flow.netCashFlowPaise)}`
      : flow.netCashFlowPaise < 0
      ? `−${formatRupees(Math.abs(flow.netCashFlowPaise))}`
      : "₹0";

  return (
    <section
      aria-label={`Lending cash flows for ${monthLabel(month)}`}
      className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs tabular-nums"
    >
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-on-surface uppercase tracking-wider text-[11px]">
            Lending cash flows ({monthLabel(month)})
          </span>
          <span className="bh-badge">
            Not counted in Net Spend or Income
          </span>
        </div>
        <p className="text-muted">
          Lent out: {formatRupees(flow.lentOutPaise)} · Borrowed in:{" "}
          {formatRupees(flow.borrowedInPaise)} · Repaid to you:{" "}
          {formatRupees(flow.lentRepaidPaise)} · Repaid by you:{" "}
          {formatRupees(flow.borrowedRepaidPaise)}
        </p>
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
        <div className="sm:text-right">
          <p className="text-[10px] uppercase tracking-wider text-muted font-semibold">
            Lendings (net)
          </p>
          <p
            className={`text-base font-bold ${
              flow.netCashFlowPaise > 0
                ? "text-positive"
                : flow.netCashFlowPaise < 0
                ? "text-warning"
                : "text-foreground"
            }`}
          >
            {signedNet}
          </p>
        </div>

        <Link
          href={`${basePath}/lendings`}
          className="bh-btn-secondary min-h-9 px-3 py-1.5 text-xs"
        >
          Lendings →
        </Link>
      </div>
    </section>
  );
}
