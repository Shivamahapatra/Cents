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
          <span className="px-2 py-0.5 rounded-full bg-surface-container border border-surface-container-highest text-[10px] font-semibold text-on-surface-variant">
            Not counted in Net Spend or Income
          </span>
        </div>
        <p className="text-on-surface-variant">
          Lent out: {formatRupees(flow.lentOutPaise)} · Borrowed in:{" "}
          {formatRupees(flow.borrowedInPaise)} · Repaid to you:{" "}
          {formatRupees(flow.lentRepaidPaise)} · Repaid by you:{" "}
          {formatRupees(flow.borrowedRepaidPaise)}
        </p>
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
        <div className="sm:text-right">
          <p className="text-[10px] uppercase tracking-wider text-on-surface-variant font-semibold">
            Lendings (net)
          </p>
          <p
            className={`text-base font-extrabold ${
              flow.netCashFlowPaise > 0
                ? "text-secondary-emerald"
                : flow.netCashFlowPaise < 0
                ? "text-amber-300"
                : "text-on-surface"
            }`}
          >
            {signedNet}
          </p>
        </div>

        <Link
          href={`${basePath}/lendings`}
          className="px-3 py-1.5 rounded-lg border border-surface-container-highest bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-primary-soft transition-colors"
        >
          Lendings →
        </Link>
      </div>
    </section>
  );
}
