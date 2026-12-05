"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getHistory, setEntryDeleted, type HistoryItem } from "@/app/actions/entries";
import { useEntryUi } from "@/components/EntryProvider";
import { categoryPath } from "@/lib/categories";
import { formatDate } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import type { CategoryRow, IncomeRow, TransactionRow } from "@/lib/types";

const btn =
  "min-h-11 rounded-lg border border-surface-border px-3 text-sm font-medium text-foreground hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60";

type Props =
  | { kind: "income"; rows: IncomeRow[]; categories?: undefined }
  | { kind: "spend"; rows: TransactionRow[]; categories: CategoryRow[] };

export function EntryList(props: Props) {
  const router = useRouter();
  const { canEdit, openEdit, notify } = useEntryUi();
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const table = props.kind === "income" ? "income" : "transactions";
  const byId = props.kind === "spend" ? new Map(props.categories.map((c) => [c.id, c])) : null;

  function remove(id: string, label: string) {
    startTransition(async () => {
      const res = await setEntryDeleted(table, id, true);
      if (!res.ok) return notify(res.error);
      router.refresh();
      notify(`${label} deleted.`, () => setEntryDeleted(table, id, false));
    });
  }

  function restore(id: string, label: string) {
    startTransition(async () => {
      const res = await setEntryDeleted(table, id, false);
      if (res.ok) router.refresh();
      notify(res.ok ? `${label} restored.` : res.error);
    });
  }

  const rows: (IncomeRow | TransactionRow)[] = props.rows;
  const label = props.kind === "income" ? "Income" : "Spending";

  return (
    <ul className="space-y-3">
      {rows.map((row) => {
        const deleted = row.deleted_at !== null;
        const inc = props.kind === "income" ? (row as IncomeRow) : null;
        const tx = props.kind === "spend" ? (row as TransactionRow) : null;
        return (
          <li key={row.id} className={`rounded-xl border border-surface-border bg-surface p-4 ${deleted ? "opacity-70" : ""}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-foreground-muted">{formatDate(row.entry_date)}</p>
                <p className={`break-words font-semibold ${deleted ? "line-through" : ""}`}>
                  {inc ? inc.source : categoryPath(tx!.category_id, byId!)}
                </p>
              </div>
              <p className={`shrink-0 text-lg font-bold tabular-nums ${deleted ? "line-through" : ""}`}>
                {inc ? <span aria-label="Income">+ </span> : <span aria-label="Spent">− </span>}
                {formatRupees(row.amount_paise)}
              </p>
            </div>

            <div className="mt-1 space-y-0.5 text-sm text-foreground-muted">
              {inc && (
                <p className="text-xs font-medium text-foreground tabular-nums">
                  Received: <span className="text-emerald-400">{formatRupees(inc.amount_paise - inc.tds_paise)}</span>
                  {inc.tds_paise > 0 && <span> (TDS {formatRupees(inc.tds_paise)})</span>}
                </p>
              )}
              {inc && (
                <p>Tax: {inc.tax_flag.charAt(0).toUpperCase() + inc.tax_flag.slice(1)}</p>
              )}
              {inc && (inc.client || inc.invoice_number) && (
                <p>{[inc.client, inc.invoice_number && `Invoice ${inc.invoice_number}`].filter(Boolean).join(" · ")}</p>
              )}
              {tx && (
                <p>
                  Tax: {tx.tax_flag.charAt(0).toUpperCase() + tx.tax_flag.slice(1)}
                  {tx.payment_method ? ` · ${tx.payment_method}` : ""}
                </p>
              )}
              {row.note && <p className="break-words">{row.note}</p>}
            </div>

            {tx && (tx.from_emergency || tx.recurring_rule_id) && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {tx.from_emergency && (
                  <p className="inline-block rounded-md border border-amber-500/50 bg-amber-950/40 px-2 py-0.5 text-xs font-semibold text-amber-200">
                    <span aria-hidden="true">🚨 </span>Emergency fund
                  </p>
                )}
                {tx.recurring_rule_id &&
                  (canEdit ? (
                    <Link
                      href="/recurring"
                      className="inline-flex items-center gap-1 rounded-md border border-primary-container/50 bg-primary-container/15 px-2 py-0.5 text-xs font-semibold text-primary-soft hover:underline"
                    >
                      <span aria-hidden="true">↻</span>
                      <span>Recurring</span>
                    </Link>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-md border border-primary-container/40 bg-primary-container/15 px-2 py-0.5 text-xs font-semibold text-primary-soft">
                      <span aria-hidden="true">↻</span>
                      <span>Recurring</span>
                    </span>
                  ))}
              </div>
            )}

            {deleted && (
              <p className="mt-2 inline-block rounded-md border border-alert-amber/60 bg-amber-950/40 px-2 py-1 text-xs font-semibold text-amber-200">
                <span aria-hidden="true">🗑 </span>Deleted
              </p>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              {canEdit && !deleted && (
                <>
                  <button type="button" className={btn} onClick={() => inc ? openEdit({ mode: "edit", kind: "income", row: inc }) : openEdit({ mode: "edit", kind: "spend", row: tx! })}>
                    Edit
                  </button>
                  <button type="button" className={btn} disabled={pending} onClick={() => remove(row.id, label)}>
                    Delete
                  </button>
                </>
              )}
              {canEdit && deleted && (
                <button type="button" className={btn} disabled={pending} onClick={() => restore(row.id, label)}>
                  Restore
                </button>
              )}
              <button type="button" className={btn} aria-expanded={historyId === row.id} onClick={() => setHistoryId(historyId === row.id ? null : row.id)}>
                History
              </button>
            </div>

            {historyId === row.id && <HistoryPanel table={table} id={row.id} />}
          </li>
        );
      })}
    </ul>
  );
}

function HistoryPanel({ table, id }: { table: "income" | "transactions"; id: string }) {
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getHistory(table, id).then((res) => {
      if (cancelled) return;
      if (res.ok) setItems(res.items);
      else setError(res.error);
    });
    return () => { cancelled = true; };
  }, [table, id]);

  return (
    <div className="mt-3 rounded-lg border border-surface-border bg-background p-3 text-sm" aria-live="polite">
      <p className="mb-2 font-semibold">History</p>
      {error && <p className="text-red-300">{error}</p>}
      {!error && items === null && <p className="text-foreground-muted">Loading…</p>}
      {items && items.length === 0 && <p className="text-foreground-muted">No history recorded.</p>}
      {items && items.length > 0 && (
        <ol className="space-y-3">
          {items.map((item, i) => (
            <li key={i}>
              <p>
                <span className="font-medium">{item.label}</span>{" "}
                <span className="text-foreground-muted">by {item.who} · {item.at}</span>
              </p>
              {item.changes.length > 0 && (
                <ul className="mt-1 space-y-0.5 text-foreground-muted">
                  {item.changes.map((c) => (
                    <li key={c.field} className="break-words">
                      {c.field}: <span className="line-through">{c.from}</span> → <span className="text-foreground">{c.to}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

