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

const actionBtn =
  "min-h-11 lg:min-h-8 inline-flex items-center px-1.5 rounded text-xs font-semibold text-accent hover:bg-surface-hover transition-colors disabled:opacity-60 cursor-pointer";
const mutedActionBtn =
  "min-h-11 lg:min-h-8 inline-flex items-center px-1.5 rounded text-xs font-medium text-muted hover:text-foreground hover:bg-surface-hover transition-colors disabled:opacity-60 cursor-pointer";

type Props =
  | { kind: "income"; rows: IncomeRow[]; categories?: undefined; hideFigures?: boolean }
  | { kind: "spend"; rows: TransactionRow[]; categories: CategoryRow[]; hideFigures?: boolean };

export function EntryList(props: Props) {
  const router = useRouter();
  const { canEdit, openEdit, notify } = useEntryUi();
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const table = props.kind === "income" ? "income" : "transactions";
  const byId = props.kind === "spend" ? new Map(props.categories.map((c) => [c.id, c])) : null;
  const hideFigures = props.hideFigures ?? false;

  const money = (paise: number) => (hideFigures ? "••••••" : formatRupees(paise));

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
    <div className="bh-card overflow-hidden">
      <ul className="divide-y divide-hairline">
        {rows.map((row) => {
          const deleted = row.deleted_at !== null;
          const inc = props.kind === "income" ? (row as IncomeRow) : null;
          const tx = props.kind === "spend" ? (row as TransactionRow) : null;
          const taxText = row.tax_flag.charAt(0).toUpperCase() + row.tax_flag.slice(1);
          const metaParts = inc
            ? [
                formatDate(row.entry_date),
                `Tax: ${taxText}`,
                inc.client,
                inc.invoice_number && `Inv ${inc.invoice_number}`,
              ].filter(Boolean)
            : [
                formatDate(row.entry_date),
                tx?.payment_method,
                `Tax: ${taxText}`,
              ].filter(Boolean);

          return (
            <li
              key={row.id}
              className={`px-4 py-3.5 sm:px-5 transition-colors ${
                deleted ? "bg-surface-alt/50 opacity-70" : "hover:bg-surface-alt/40"
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className={`break-words text-sm sm:text-base font-semibold text-foreground ${deleted ? "line-through text-muted" : ""}`}>
                    {inc ? inc.source : categoryPath(tx!.category_id, byId!)}
                  </p>

                  <p className="text-xs text-muted font-sans tabular-nums">
                    {metaParts.join(" · ")}
                  </p>

                  {row.note && (
                    <p className="text-xs text-muted break-words italic">“{row.note}”</p>
                  )}

                  {((tx && (tx.from_emergency || tx.recurring_rule_id)) || deleted) && (
                    <div className="pt-1 flex flex-wrap items-center gap-1.5">
                      {tx?.from_emergency && (
                        <span className="bh-badge-warning">Emergency fund</span>
                      )}
                      {tx?.recurring_rule_id &&
                        (canEdit ? (
                          <Link
                            href="/recurring"
                            className="bh-badge-indigo hover:underline"
                          >
                            <span aria-hidden="true">↻</span>
                            <span>Recurring</span>
                          </Link>
                        ) : (
                          <span className="bh-badge-indigo">
                            <span aria-hidden="true">↻</span>
                            <span>Recurring</span>
                          </span>
                        ))}
                      {deleted && (
                        <span className="bh-badge-negative">Deleted</span>
                      )}
                    </div>
                  )}
                </div>

                {/* Right-Aligned Focal Rupee Figure */}
                <div className="shrink-0 text-right font-sans tabular-nums">
                  <p
                    className={`text-base sm:text-lg font-bold tracking-tight ${
                      deleted
                        ? "line-through text-muted"
                        : inc
                        ? "text-positive"
                        : "text-foreground"
                    }`}
                  >
                    {inc ? <span aria-label="Income">+ </span> : <span aria-label="Spent">− </span>}
                    {money(row.amount_paise)}
                  </p>
                  {inc && (
                    <p className="mt-0.5 text-[11px] text-muted">
                      Net{" "}
                      <span className="font-semibold text-foreground">
                        {money(inc.amount_paise - inc.tds_paise)}
                      </span>
                      {inc.tds_paise > 0 && <> · TDS {money(inc.tds_paise)}</>}
                    </p>
                  )}
                </div>
              </div>

              {/* Subtle Hairline-Separated Row Actions */}
              <div className="mt-2.5 pt-2 border-t border-hairline/60 flex flex-wrap items-center gap-2">
                {canEdit && !deleted && (
                  <button
                    type="button"
                    className={actionBtn}
                    onClick={() =>
                      inc
                        ? openEdit({ mode: "edit", kind: "income", row: inc })
                        : openEdit({ mode: "edit", kind: "spend", row: tx! })
                    }
                  >
                    Edit
                  </button>
                )}
                {canEdit && deleted && (
                  <button
                    type="button"
                    className={actionBtn}
                    disabled={pending}
                    onClick={() => restore(row.id, label)}
                  >
                    Restore
                  </button>
                )}
                <button
                  type="button"
                  className={mutedActionBtn}
                  aria-expanded={historyId === row.id}
                  onClick={() => setHistoryId(historyId === row.id ? null : row.id)}
                >
                  History
                </button>
                {canEdit && !deleted && (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => remove(row.id, label)}
                    className="ml-auto min-h-11 lg:min-h-8 inline-flex items-center px-1.5 rounded text-xs font-medium text-muted hover:text-negative hover:bg-negative-tint transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    Delete
                  </button>
                )}
              </div>

              {historyId === row.id && <HistoryPanel table={table} id={row.id} />}
            </li>
          );
        })}
      </ul>
    </div>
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
    <div className="mt-2.5 rounded border border-hairline bg-surface-alt p-3 text-xs font-sans tabular-nums" aria-live="polite">
      <p className="mb-2 font-semibold text-foreground">History</p>
      {error && <p className="text-negative">{error}</p>}
      {!error && items === null && <p className="text-muted">Loading…</p>}
      {items && items.length === 0 && <p className="text-muted">No history recorded.</p>}
      {items && items.length > 0 && (
        <ol className="space-y-2">
          {items.map((item, i) => (
            <li key={i}>
              <p>
                <span className="font-medium text-foreground">{item.label}</span>{" "}
                <span className="text-muted">by {item.who} · {item.at}</span>
              </p>
              {item.changes.length > 0 && (
                <ul className="mt-1 space-y-0.5 text-muted">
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
