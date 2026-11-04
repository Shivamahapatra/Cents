"use client";

import { useEntryUi } from "@/components/EntryProvider";

export function EmergencyButton() {
  const { openCreate, canEdit } = useEntryUi();
  if (!canEdit) return null;

  return (
    <button
      type="button"
      onClick={() => openCreate("spend", { fromEmergency: true })}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-950/40 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-900/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <span aria-hidden="true">🚨</span>
      <span>Use emergency fund</span>
    </button>
  );
}

