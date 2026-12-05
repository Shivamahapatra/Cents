"use client";

import { useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { monthLabel } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import type { SpendingBreakdown, SpendingSlice } from "@/lib/spendingBreakdown";

interface SpendingBreakdownCardProps {
  month: string;
  breakdown: SpendingBreakdown;
  hideFigures?: boolean;
  readOnly?: boolean;
  calendarHref?: string;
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
  calendarHref,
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

  const headerRight = calendarHref ? (
    <Link
      href={calendarHref}
      className="min-h-11 lg:min-h-0 inline-flex items-center text-xs font-semibold text-accent hover:underline shrink-0"
    >
      Daily calendar →
    </Link>
  ) : null;

  // Empty month state
  if (breakdown.totalPaise <= 0 || breakdown.slices.length === 0) {
    return (
      <section
        aria-label={`Spending breakdown for ${monthLabel(month)}`}
        className={`bh-card p-5 sm:p-6 space-y-3 ${className}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
              Spending breakdown
            </h2>
            <p className="text-xs text-muted">
              No spending logged for {monthLabel(month)}.{" "}
              {readOnly
                ? "Sub-bucket splits appear once expenses are recorded."
                : "Log an expense to see where your money goes."}
            </p>
          </div>
          {headerRight ?? (
            <span className="text-sm font-semibold text-muted font-sans tabular-nums">
              {money(0)}
            </span>
          )}
        </div>
      </section>
    );
  }

  const sliceGeometry = computeSliceGeometry(breakdown.slices, breakdown.totalPaise);

  return (
    <section
      aria-label={`Spending breakdown for ${monthLabel(month)}`}
      className={`bh-card p-5 sm:p-6 space-y-5 ${className}`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-hairline pb-3">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
            Spending breakdown
          </h2>
          <p className="text-xs text-muted">
            Top sub-buckets · Select a slice or row to highlight
          </p>
        </div>
        {headerRight}
      </div>

      {/* Chart + Hairline Ruled Legend */}
      <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-6 items-center">
        {/* Inline SVG Donut */}
        <div className="relative mx-auto w-[196px] h-[196px] shrink-0">
          <svg
            viewBox="0 0 200 200"
            className="w-full h-full -rotate-90 select-none overflow-visible"
            role="img"
            aria-label={`Donut chart of ${monthLabel(month)} spending split across ${breakdown.slices.length} ${breakdown.slices.length === 1 ? "category" : "categories"}`}
          >
            {/* Background track */}
            <circle
              cx={100}
              cy={100}
              r={RADIUS}
              fill="none"
              stroke="rgb(var(--surface-alt-rgb))"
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
                  strokeWidth={isSelected ? 30 : 26}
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
                  className="cursor-pointer transition-[opacity,stroke-width] duration-200 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                />
              );
            })}
          </svg>

          {/* Center Summary Readout */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-7 text-center">
            {activeSlice ? (
              <>
                <span className="text-[11px] font-semibold text-muted line-clamp-2 leading-tight">
                  {activeSlice.label}
                </span>
                <span className="mt-1 text-base font-bold text-foreground font-sans tracking-tight tabular-nums">
                  {money(activeSlice.amountPaise)}
                </span>
                <span className="text-xs font-semibold text-accent tabular-nums">
                  {activeSlice.percent}%
                </span>
              </>
            ) : (
              <>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                  Total spend
                </span>
                <span className="mt-1 text-base font-bold text-foreground font-sans tracking-tight tabular-nums">
                  {money(breakdown.totalPaise)}
                </span>
                <span className="text-[11px] text-muted tabular-nums">
                  {breakdown.slices.length}{" "}
                  {breakdown.slices.length === 1 ? "category" : "categories"}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Accessible Ruled Legend */}
        <ul
          className="divide-y divide-hairline border-y border-hairline"
          aria-label="Spending breakdown legend"
        >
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
          className="bh-toast-warn flex items-start gap-2 tabular-nums text-xs"
        >
          <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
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
        className={`w-full min-h-11 px-2.5 py-2 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors motion-reduce:transition-none ${
          isSelected
            ? "bg-indigo-tint"
            : "hover:bg-surface-hover"
        } ${isDimmed ? "opacity-60" : "opacity-100"}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className="w-2.5 h-2.5 rounded-[2px] shrink-0"
            style={{ backgroundColor: slice.color }}
          />
          <span className="text-xs sm:text-sm font-medium text-foreground truncate">
            {slice.label}
          </span>
          {slice.kind === "other" && slice.groupedCount ? (
            <span className="shrink-0 text-[11px] text-muted">
              ({slice.groupedCount})
            </span>
          ) : null}
          {slice.kind === "emergency" ? (
            <span className="bh-badge-warning shrink-0 text-[10px]">
              Reserve
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-3 shrink-0 font-sans tabular-nums text-xs sm:text-sm">
          <span className="font-semibold text-foreground">
            {hideFigures ? "••••••" : formatRupees(slice.amountPaise)}
          </span>
          <span className="w-10 text-right font-semibold text-muted">
            {slice.percent}%
          </span>
        </div>
      </button>
    </li>
  );
}
