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
    <div className="space-y-4">
      {/* Filter Tabs */}
      <div className="flex gap-2 border-b border-surface-border pb-3">
        {(["open", "resolved", "all"] as const).map((s) => (
          <Link
            key={s}
            href={filterHref(s)}
            className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
              currentStatus === s
                ? "bg-accent text-white"
                : "border border-surface-border bg-surface text-foreground-muted hover:text-foreground"
            }`}
          >
            {s}
          </Link>
        ))}
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-alert-red/60 bg-red-950/40 p-3 text-sm text-red-200">
          <span aria-hidden="true">⚠ </span>{error}
        </p>
      )}

      {items.length === 0 ? (
        <div className="rounded-xl border border-surface-border bg-surface p-8 text-center">
          <p className="text-base font-medium">No notes found</p>
          <p className="mt-1 text-xs text-foreground-muted">
            {currentStatus === "open"
              ? "All audit queries and notes are currently resolved."
              : currentStatus === "resolved"
              ? "No resolved notes found."
              : "No notes have been recorded on any entries yet."}
          </p>
          <div className="mt-4">
            <Link
              href={ledgerBasePath}
              className="inline-flex min-h-11 items-center rounded-lg border border-surface-border bg-background px-4 text-xs font-semibold hover:bg-surface-raised"
            >
              Browse Ledger to leave notes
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
                className={`rounded-xl border p-4 shadow-sm transition-all ${
                  item.status === "open"
                    ? "border-amber-500/40 bg-surface"
                    : "border-surface-border bg-surface/70"
                }`}
              >
                {/* Linked entry banner */}
                {target && (
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-surface-border bg-background p-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold uppercase text-foreground-muted">
                        {target.kind === "income" ? "+ Income" : "− Spend"}
                      </span>
                      <span>{formatDate(target.date)}</span>
                      <span className="font-bold text-foreground">
                        {formatRupees(target.amount_paise)}
                      </span>
                      <span className="text-foreground-muted">· {target.title}</span>
                    </div>

                    <Link
                      href={`${ledgerBasePath}?q=${encodeURIComponent(target.title.slice(0, 30))}`}
                      className="font-medium text-blue-400 hover:underline"
                    >
                      View in Ledger →
                    </Link>
                  </div>
                )}

                {/* Note header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-foreground">{author.label}</span>
                    <span className="text-xs text-foreground-muted">{formatDateTimeIST(item.created_at)}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-semibold uppercase ${
                        item.status === "open"
                          ? "border border-amber-500/60 bg-amber-950/50 text-amber-200"
                          : "border border-emerald-500/60 bg-emerald-950/50 text-emerald-200"
                      }`}
                    >
                      {item.status === "open" ? "Open" : "Resolved"}
                    </span>

                    {canStatus && (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(item)}
                        disabled={pending}
                        className="min-h-9 rounded-lg border border-surface-border px-2.5 text-xs font-medium hover:bg-surface-raised disabled:opacity-50"
                      >
                        {item.status === "open" ? "Mark resolved" : "Re-open"}
                      </button>
                    )}
                  </div>
                </div>

                {/* Note body */}
                <p className="mt-2.5 whitespace-pre-wrap break-words text-sm text-foreground">
                  {item.body}
                </p>

                {/* Footer and replies toggle */}
                <div className="mt-3 flex items-center justify-between border-t border-surface-border pt-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : item.id)}
                    className="font-medium text-blue-400 hover:underline"
                  >
                    {isExpanded
                      ? "Hide thread ▲"
                      : item.replies_count > 0
                      ? `View ${item.replies_count} ${item.replies_count === 1 ? "reply" : "replies"} ▼`
                      : "Reply to this note ▼"}
                  </button>

                  <span className="text-foreground-muted">
                    Updated {formatDateTimeIST(item.updated_at)}
                  </span>
                </div>

                {/* Expanded Thread */}
                {isExpanded && target && (
                  <div className="mt-4 border-t border-surface-border pt-4">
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
