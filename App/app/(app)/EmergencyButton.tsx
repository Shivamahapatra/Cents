"use client";

import { useEntryUi } from "@/components/EntryProvider";

export function EmergencyButton() {
  const { openCreate, canEdit } = useEntryUi();
  if (!canEdit) return null;

  return (
    <button
      type="button"
      onClick={() => openCreate("spend", { fromEmergency: true })}
      className="inline-flex items-center gap-2 rounded-xl border border-alert-amber/50 bg-amber-950/30 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-900/40 transition-all shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-alert-amber cursor-pointer"
    >
      <span aria-hidden="true" className="text-sm">🚨</span>
      <span>Use emergency fund</span>
    </button>
  );
}
