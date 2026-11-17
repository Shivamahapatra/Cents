"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { setNoteStatus, type InboxNoteItem } from "@/app/actions/notes";
import { NotesThread } from "@/components/NotesThread";
import { formatDate, formatDateTimeIST } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { authorDisplay, canChangeNoteStatus } from "@/lib/notes";
import type { Role } from "@/lib/types";

interface Props {
  initialItems: InboxNoteItem[];
  currentUserId: string;
  role: Role;
  currentStatus: "open" | "resolved" | "all";
  basePath?: string;
  ledgerBasePath?: string;
}

export function NotesList({
  initialItems,
  currentUserId,
  role,
  currentStatus,
  basePath = "/notes",
  ledgerBasePath = "/ledger",
}: Props) {
  const [items, setItems] = useState<InboxNoteItem[]>(initialItems);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleToggleStatus(item: InboxNoteItem) {
    const nextStatus = item.status === "open" ? "resolved" : "open";
    setError(null);
    startTransition(async () => {
      const res = await setNoteStatus(item.id, item.updated_at, nextStatus);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, status: nextStatus } : n)),
      );
    });
  }

  const filterHref = (s: string) => `${basePath}?status=${s}`;

  return (
    <div className="space-y-5">
      {/* Filter Tabs */}
      <div className="flex gap-2 border-b border-surface-container-highest/60 pb-3">
        {(["open", "resolved", "all"] as const).map((s) => (
          <Link
            key={s}
            href={filterHref(s)}
            className={`min-h-10 rounded-xl px-4 py-2 text-xs font-bold capitalize transition-all cursor-pointer ${
              currentStatus === s
                ? "bg-primary-container text-on-primary-container shadow-sm"
                : "border border-surface-container-highest bg-surface-container text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
            }`}
          >
            {s}
          </Link>
        ))}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-alert-red/70 bg-red-950/40 p-3 text-xs text-red-200 flex items-center gap-2">
          <span aria-hidden="true">⚠</span>
          <span>{error}</span>
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-10 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-surface-container-highest bg-surface-container text-2xl" aria-hidden="true">
            💬
          </div>
          <p className="text-base font-bold text-on-surface">No audit remarks found</p>
          <p className="mt-1 text-xs text-on-surface-variant max-w-sm mx-auto leading-relaxed">
            {currentStatus === "open"
              ? "All audit queries and remarks are currently resolved."
              : currentStatus === "resolved"
              ? "No resolved notes found."
              : "No notes have been recorded on any entries yet."}
          </p>
          <div className="mt-4">
            <Link
              href={ledgerBasePath}
              className="inline-flex min-h-10 items-center rounded-xl border border-surface-container-highest bg-surface-container px-4 text-xs font-semibold text-on-surface hover:bg-surface-container-high transition-colors"
            >
              Browse Ledger to leave remarks →
            </Link>
          </div>
        </div>
      ) : (
        <ul className="space-y-4">
          {items.map((item) => {
            const author = authorDisplay(item.author_id, currentUserId, role);
            const canStatus = canChangeNoteStatus(item, currentUserId, role);
            const isExpanded = expandedId === item.id;
            const target = item.target_summary;

            return (
              <li
                key={item.id}
                className={`rounded-2xl border p-5 shadow-sm transition-all ${
                  item.status === "open"
                    ? "border-alert-amber/40 bg-surface-container-low"
                    : "border-surface-container-highest/70 bg-surface-container-low/80"
                }`}
              >
                {/* Linked entry banner */}
                {target && (
                  <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-container-highest/60 bg-surface-container p-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          target.kind === "income"
                            ? "bg-secondary-emerald/15 text-secondary-emerald border border-secondary-emerald/30"
                            : "bg-primary-container/20 text-primary-soft border border-primary-container/40"
                        }`}
                      >
                        {target.kind === "income" ? "+ Income" : "− Spend"}
                      </span>
                      <span className="text-on-surface-variant font-medium">{formatDate(target.date)}</span>
                      <span className="font-bold text-on-surface">
                        {formatRupees(target.amount_paise)}
                      </span>
                      <span className="text-on-surface-variant font-medium">· {target.title}</span>
                    </div>

                    <Link
                      href={`${ledgerBasePath}?q=${encodeURIComponent(target.title.slice(0, 30))}`}
                      className="font-semibold text-primary-soft hover:underline"
                    >
                      View in Ledger →
                    </Link>
                  </div>
                )}

                {/* Note header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-on-surface">{author.label}</span>
                    <span className="text-xs text-on-surface-variant">{formatDateTimeIST(item.created_at)}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        item.status === "open"
                          ? "border border-alert-amber/50 bg-alert-amber/15 text-alert-amber"
                          : "border border-secondary-emerald/40 bg-secondary-emerald/15 text-secondary-emerald"
                      }`}
                    >
                      {item.status === "open" ? "Open" : "Resolved"}
                    </span>

                    {canStatus && (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(item)}
                        disabled={pending}
                        className="px-3 py-1 rounded-xl border border-surface-container-highest bg-surface-container text-xs font-semibold text-on-surface hover:bg-surface-container-high transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {item.status === "open" ? "Mark resolved" : "Re-open"}
                      </button>
                    )}
                  </div>
                </div>

                {/* Note body */}
                <p className="mt-3 whitespace-pre-wrap break-words text-xs sm:text-sm text-on-surface leading-relaxed">
                  {item.body}
                </p>

                {/* Footer and replies toggle */}
                <div className="mt-4 flex items-center justify-between border-t border-surface-container-highest/60 pt-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : item.id)}
                    className="font-semibold text-primary-soft hover:underline cursor-pointer"
                  >
                    {isExpanded
                      ? "Hide thread ▲"
                      : item.replies_count > 0
                      ? `View ${item.replies_count} ${item.replies_count === 1 ? "reply" : "replies"} ▼`
                      : "Reply to this remark ▼"}
                  </button>

                  <span className="text-[11px] text-on-surface-variant">
                    Updated {formatDateTimeIST(item.updated_at)}
                  </span>
                </div>

                {/* Expanded Thread */}
                {isExpanded && target && (
                  <div className="mt-4 border-t border-surface-container-highest/60 pt-4">
                    <NotesThread
                      targetType={target.kind === "income" ? "income" : "transaction"}
                      targetId={target.id}
                      currentUserId={currentUserId}
                      role={role}
                      customerId={item.customer_id}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
