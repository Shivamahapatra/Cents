"use client";

import { useState, type KeyboardEvent } from "react";
import { monthLabel } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import type { SpendingBreakdown, SpendingSlice } from "@/lib/spendingBreakdown";

interface SpendingBreakdownCardProps {
  month: string;
  breakdown: SpendingBreakdown;
  hideFigures?: boolean;
  readOnly?: boolean;
  className?: string;
}

const RADIUS = 72;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

interface SliceGeometry {
  slice: SpendingSlice;
  dashLength: number;
  dashOffset: number;
}

function computeSliceGeometry(
  slices: SpendingSlice[],
  totalPaise: number,
): SliceGeometry[] {
  const singleSlice = slices.length === 1;
  let offset = 0;
  return slices.map((slice) => {
    const rawLength = (slice.amountPaise / totalPaise) * CIRCUMFERENCE;
    const gap = singleSlice ? 0 : Math.min(2.2, rawLength * 0.25);
    const dashLength = singleSlice ? CIRCUMFERENCE : Math.max(1.5, rawLength - gap);
    const dashOffset = singleSlice ? 0 : -offset;
    offset += rawLength;
    return { slice, dashLength, dashOffset };
  });
}

export function SpendingBreakdownCard({
  month,
  breakdown,
  hideFigures = false,
  readOnly = false,
  className = "",
}: SpendingBreakdownCardProps) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const activeSlice =
    selectedKey !== null
      ? breakdown.slices.find((slice) => slice.key === selectedKey) ?? null
      : null;

  function money(paise: number): string {
    return hideFigures ? "••••••" : formatRupees(paise);
  }

  function toggleSlice(key: string) {
    setSelectedKey((prev) => (prev === key ? null : key));
  }

  function handleSliceKeyDown(e: KeyboardEvent<SVGCircleElement>, key: string) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggleSlice(key);
    }
  }

  // Empty month state
  if (breakdown.totalPaise <= 0 || breakdown.slices.length === 0) {
    return (
      <section
        aria-label={`Spending breakdown for ${monthLabel(month)}`}
        className={`rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 sm:p-6 shadow-sm ${className}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-on-surface tracking-tight">
              Spending Breakdown
            </h2>
            <p className="text-xs text-on-surface-variant">
              {monthLabel(month)} · By sub-bucket
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-surface-container border border-surface-container-highest text-[11px] font-semibold text-on-surface-variant tabular-nums">
            {money(0)}
          </span>
        </div>

        <div className="rounded-xl border border-surface-container-highest/50 bg-surface-container/60 px-4 py-6 text-center">
          <p className="text-xs sm:text-sm font-medium text-on-surface">
            No spending logged for {monthLabel(month)}.
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">
            {readOnly
              ? "Once regular or emergency expenses are recorded, sub-bucket splits will appear here."
              : "Use the + button to log an expense and see where your money goes."}
          </p>
        </div>
      </section>
    );
  }

  const sliceGeometry = computeSliceGeometry(breakdown.slices, breakdown.totalPaise);

  return (
    <section
      aria-label={`Spending breakdown for ${monthLabel(month)}`}
      className={`rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 sm:p-6 shadow-sm space-y-5 ${className}`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-container-highest/60 pb-3">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-on-surface tracking-tight">
            Spending Breakdown
          </h2>
          <p className="text-xs text-on-surface-variant">
            {monthLabel(month)} · Top sub-buckets · Tap a slice or row to highlight
          </p>
        </div>
        <span className="px-3 py-1 rounded-full bg-surface-container border border-surface-container-highest text-xs font-bold text-on-surface tabular-nums">
          Total: {money(breakdown.totalPaise)}
        </span>
      </div>

      {/* Chart + Text Legend */}
      <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-6 items-center">
        {/* Inline SVG Donut */}
        <div className="relative mx-auto w-[200px] h-[200px] shrink-0">
          <svg
            viewBox="0 0 200 200"
            className="w-full h-full -rotate-90 select-none"
            role="img"
            aria-label={`Donut chart of ${monthLabel(month)} spending split across ${breakdown.slices.length} ${breakdown.slices.length === 1 ? "category" : "categories"}`}
          >
            {/* Background track */}
            <circle
              cx={100}
              cy={100}
              r={RADIUS}
              fill="none"
              stroke="#1c2b3c"
              strokeWidth={26}
            />

            {sliceGeometry.map(({ slice, dashLength, dashOffset }) => {
              const isSelected = activeSlice?.key === slice.key;
              const isDimmed = activeSlice !== null && !isSelected;
              const ariaLabel = hideFigures
                ? `${slice.label}: ${slice.percent}%`
                : `${slice.label}: ${formatRupees(slice.amountPaise)} (${slice.percent}%)`;

              return (
                <circle
                  key={slice.key}
                  cx={100}
                  cy={100}
                  r={RADIUS}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth={isSelected ? 31 : 26}
                  strokeDasharray={`${dashLength} ${CIRCUMFERENCE}`}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="butt"
                  opacity={isDimmed ? 0.32 : 1}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={ariaLabel}
                  onClick={() => toggleSlice(slice.key)}
                  onKeyDown={(e) => handleSliceKeyDown(e, slice.key)}
                  className="cursor-pointer transition-[opacity,stroke-width] duration-200 motion-reduce:transition-none focus:outline-none"
                />
              );
            })}
          </svg>

          {/* Center Summary Readout */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-7 text-center">
            {activeSlice ? (
              <>
                <span className="text-[11px] font-semibold text-on-surface-variant line-clamp-2 leading-tight">
                  {activeSlice.label}
                </span>
                <span className="mt-1 text-base font-extrabold text-on-surface tracking-tight tabular-nums">
                  {money(activeSlice.amountPaise)}
                </span>
                <span className="text-[11px] font-bold text-primary-soft tabular-nums">
                  {activeSlice.percent}%
                </span>
              </>
            ) : (
              <>
                <span className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
                  Total spend
                </span>
                <span className="mt-1 text-base font-extrabold text-on-surface tracking-tight tabular-nums">
                  {money(breakdown.totalPaise)}
                </span>
                <span className="text-[11px] text-on-surface-variant tabular-nums">
                  {breakdown.slices.length}{" "}
                  {breakdown.slices.length === 1 ? "category" : "categories"}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Accessible Text Legend */}
        <ul className="space-y-2" aria-label="Spending breakdown legend">
          {breakdown.slices.map((slice) => (
            <LegendRow
              key={slice.key}
              slice={slice}
              isSelected={activeSlice?.key === slice.key}
              isDimmed={activeSlice !== null && activeSlice.key !== slice.key}
              hideFigures={hideFigures}
              onToggle={() => toggleSlice(slice.key)}
            />
          ))}
        </ul>
      </div>

      {/* Emergency Fund Note */}
      {breakdown.emergencyTotalPaise > 0 && (
        <div
          role="note"
          className="rounded-xl border border-alert-amber/40 bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-200 flex items-start gap-2 tabular-nums"
        >
          <span aria-hidden="true" className="shrink-0">
            ⚠
          </span>
          <span>
            Includes <strong>{money(breakdown.emergencyTotalPaise)}</strong> (
            {breakdown.emergencyPercent}%) spent from the emergency reserve this month.
          </span>
        </div>
      )}
    </section>
  );
}

function LegendRow({
  slice,
  isSelected,
  isDimmed,
  hideFigures,
  onToggle,
}: {
  slice: SpendingSlice;
  isSelected: boolean;
  isDimmed: boolean;
  hideFigures: boolean;
  onToggle: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={isSelected}
        className={`w-full min-h-11 px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-3 cursor-pointer transition-colors motion-reduce:transition-none ${
          isSelected
            ? "border-primary-soft/80 bg-surface-container-high shadow-sm"
            : "border-surface-container-highest/50 bg-surface-container/60 hover:bg-surface-container"
        } ${isDimmed ? "opacity-60" : "opacity-100"}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className="w-3 h-3 rounded-full shrink-0 border border-white/10"
            style={{ backgroundColor: slice.color }}
          />
          <span className="text-xs sm:text-sm font-semibold text-on-surface truncate">
            {slice.label}
          </span>
          {slice.kind === "other" && slice.groupedCount ? (
            <span className="shrink-0 text-[10px] font-medium text-on-surface-variant">
              ({slice.groupedCount})
            </span>
          ) : null}
          {slice.kind === "emergency" ? (
            <span className="shrink-0 px-1.5 py-0.5 rounded bg-alert-amber/20 border border-alert-amber/40 text-[10px] font-semibold text-alert-amber">
              Reserve
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-3 shrink-0 tabular-nums text-xs sm:text-sm">
          <span className="font-bold text-on-surface">
            {hideFigures ? "••••••" : formatRupees(slice.amountPaise)}
          </span>
          <span className="w-10 text-right font-semibold text-on-surface-variant">
            {slice.percent}%
          </span>
        </div>
      </button>
    </li>
  );
}
