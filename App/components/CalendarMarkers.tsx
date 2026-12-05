/** Shape + colour markers for the calendar (never colour alone). */

/** Income marker: a small drawn plus chip. */
export function IncomeMarker({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border border-positive/40 bg-positive-tint text-positive ${className}`}
      aria-hidden="true"
    >
      <svg className="h-2.5 w-2.5" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
        <path d="M6 2v8M2 6h8" />
      </svg>
    </span>
  );
}

/** Emergency-reserve marker: a small drawn warning-triangle chip. */
export function EmergencyMarker({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border border-warning/40 bg-warning-tint text-warning ${className}`}
      aria-hidden="true"
    >
      <svg className="h-2.5 w-2.5" viewBox="0 0 12 12" fill="currentColor">
        <path d="M6 1.5 11 10.5H1L6 1.5Z" />
      </svg>
    </span>
  );
}
