"use client";

import { useEntryUi } from "@/components/EntryProvider";

export function EmergencyButton() {
  const { openCreate, canEdit } = useEntryUi();
  if (!canEdit) return null;

  return (
    <button
      type="button"
      onClick={() => openCreate("spend", { fromEmergency: true })}
      className="inline-flex min-h-11 lg:min-h-9 items-center gap-2 rounded border border-warning/45 bg-warning-tint px-3.5 py-2 text-xs font-semibold text-warning hover:bg-surface-hover transition-colors cursor-pointer"
    >
      <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
      </svg>
      <span>Use emergency fund</span>
    </button>
  );
}
