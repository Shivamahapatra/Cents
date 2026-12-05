"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createIncome, createTransaction, getEmergencyFundStatus, getEntry, setEntryDeleted, updateIncome, updateTransaction } from "@/app/actions/entries";
import { categoryPath, pickerOptions } from "@/lib/categories";
import { todayIST } from "@/lib/dates";
import { addRupeesExact, formatRupees, parseRupees } from "@/lib/money";
import type { ActionResult } from "@/lib/session";
import { LIMITS, type CategoryRow, type IncomeRow, type TaxFlag, type TransactionRow } from "@/lib/types";

export type SheetState =
  | { mode: "create"; kind: "income" | "spend"; fromEmergency?: boolean }
  | { mode: "edit"; kind: "income"; row: IncomeRow }
  | { mode: "edit"; kind: "spend"; row: TransactionRow };

interface Notice {
  message: string;
  undo?: () => Promise<ActionResult>;
}

interface EntryUi {
  canEdit: boolean;
  openCreate: (kind?: "income" | "spend", opts?: { fromEmergency?: boolean }) => void;
  openEdit: (state: Extract<SheetState, { mode: "edit" }>) => void;
  notify: (message: string, undo?: () => Promise<ActionResult>) => void;
}

const Ctx = createContext<EntryUi | null>(null);

export function useEntryUi(): EntryUi {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useEntryUi must be used inside EntryProvider");
  return ctx;
}

export function useOptionalEntryUi(): EntryUi | null {
  return useContext(Ctx);
}

const labelClass = "block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1.5";

export function EntryProvider({
  canEdit,
  categories,
  sources,
  methods,
  children,
}: {
  canEdit: boolean;
  categories: CategoryRow[];
  sources: string[];
  methods: string[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [undoing, startUndo] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback((message: string, undo?: () => Promise<ActionResult>) => {
    if (timer.current) clearTimeout(timer.current);
    setNotice({ message, undo });
    timer.current = setTimeout(() => setNotice(null), 10000);
  }, []);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const ui = useMemo<EntryUi>(
    () => ({
      canEdit,
      openCreate: (kind = "spend", opts) =>
        canEdit && setSheet({ mode: "create", kind, fromEmergency: opts?.fromEmergency }),
      openEdit: (state) => canEdit && setSheet(state),
      notify,
    }),
    [canEdit, notify],
  );

  function runUndo() {
    const undo = notice?.undo;
    if (!undo) return;
    startUndo(async () => {
      const res = await undo();
      if (res.ok) router.refresh();
      notify(res.ok ? "Undone." : res.error);
    });
  }

  return (
    <Ctx.Provider value={ui}>
      {children}

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-md border border-hairline bg-surface px-4 py-3 text-xs sm:text-sm font-sans tabular-nums shadow-dialog"
        >
          <span className="text-foreground font-medium">{notice.message}</span>
          <span className="flex items-center gap-2 shrink-0">
            {notice.undo && (
              <button
                type="button"
                onClick={runUndo}
                disabled={undoing}
                className="min-h-11 lg:min-h-9 px-2.5 font-semibold text-accent underline hover:text-indigo-ink-hover disabled:opacity-60 cursor-pointer"
              >
                {undoing ? "Undoing…" : "Undo"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss message"
              className="min-h-11 min-w-11 lg:min-h-9 lg:min-w-9 inline-flex items-center justify-center rounded text-muted hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </span>
        </div>
      )}

      {canEdit && sheet && (
        <EntrySheet
          key={sheet.mode === "edit" ? `${sheet.kind}-${sheet.row.id}` : `new-${sheet.kind}`}
          state={sheet}
          categories={categories}
          sources={sources}
          methods={methods}
          onClose={() => setSheet(null)}
          notify={notify}
        />
      )}
    </Ctx.Provider>
  );
}

function EntrySheet({
  state,
  categories,
  sources,
  methods,
  onClose,
  notify,
}: {
  state: SheetState;
  categories: CategoryRow[];
  sources: string[];
  methods: string[];
  onClose: () => void;
  notify: EntryUi["notify"];
}) {
  const router = useRouter();
  const editing = state.mode === "edit";
  const [kind, setKind] = useState<"income" | "spend">(state.kind);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  const inc = state.mode === "edit" && state.kind === "income" ? state.row : null;
  const tx = state.mode === "edit" && state.kind === "spend" ? state.row : null;

  const [loadedUpdatedAt, setLoadedUpdatedAt] = useState((inc ?? tx)?.updated_at ?? "");
  const [date, setDate] = useState((inc ?? tx)?.entry_date ?? todayIST());
  const [amount, setAmount] = useState(
    (inc ?? tx) ? formatRupees((inc ?? tx)!.amount_paise).replace("₹", "").replace(/,/g, "") : "",
  );
  const [categoryId, setCategoryId] = useState(tx?.category_id ?? "");
  const [source, setSource] = useState(inc?.source ?? "");
  const [client, setClient] = useState(inc?.client ?? "");
  const [invoice, setInvoice] = useState(inc?.invoice_number ?? "");
  const [tds, setTds] = useState(inc && inc.tds_paise > 0 ? formatRupees(inc.tds_paise).replace("₹", "").replace(/,/g, "") : "");
  const [note, setNote] = useState((inc ?? tx)?.note ?? "");
  const [method, setMethod] = useState(tx?.payment_method ?? "");
  const [taxFlag, setTaxFlag] = useState<TaxFlag>((inc ?? tx)?.tax_flag ?? "unsure");
  const [fromEmergency, setFromEmergency] = useState(
    state.mode === "edit"
      ? Boolean(state.kind === "spend" && state.row.from_emergency)
      : Boolean(state.mode === "create" && state.fromEmergency),
  );
  const [reserveInfo, setReserveInfo] = useState<{ targetPaise: number; remainingPaise: number } | null>(null);

  function adjustAmount(delta: number) {
    setAmount((prev) => addRupeesExact(prev, delta));
  }

  function resetAmount() {
    setAmount("");
  }

  useEffect(() => {
    if (kind === "spend" && fromEmergency && date) {
      let cancelled = false;
      getEmergencyFundStatus(date).then((res) => {
        if (!cancelled && res.ok) {
          setReserveInfo({ targetPaise: res.targetPaise, remainingPaise: res.remainingPaise });
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [kind, fromEmergency, date]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const options = useMemo(() => {
    const list = pickerOptions(categories);
    if (tx && !list.some((o) => o.id === tx.category_id)) {
      const byId = new Map(categories.map((c) => [c.id, c]));
      list.push({ id: tx.category_id, label: categoryPath(tx.category_id, byId), depth: 0 });
    }
    return list;
  }, [categories, tx]);

  function applyLatest(res: Awaited<ReturnType<typeof getEntry>>) {
    if (!res.ok) return setError(res.error);
    const row = res.income ?? res.transaction;
    if (!row) return;
    setLoadedUpdatedAt(row.updated_at);
    setDate(row.entry_date);
    setAmount(formatRupees(row.amount_paise).replace("₹", "").replace(/,/g, ""));
    setNote(row.note ?? "");
    if (res.income) {
      setSource(res.income.source);
      setClient(res.income.client ?? "");
      setInvoice(res.income.invoice_number ?? "");
      setTds(res.income.tds_paise > 0 ? formatRupees(res.income.tds_paise).replace("₹", "").replace(/,/g, "") : "");
      setTaxFlag(res.income.tax_flag ?? "unsure");
    }
    if (res.transaction) {
      setCategoryId(res.transaction.category_id);
      setMethod(res.transaction.payment_method ?? "");
      setTaxFlag(res.transaction.tax_flag);
      setFromEmergency(Boolean(res.transaction.from_emergency));
    }
    setConflict(false);
    setError("Loaded the latest version. Check the values and save again.");
  }

  function reload() {
    const row = inc ?? tx;
    if (!row) return;
    startTransition(async () => {
      applyLatest(await getEntry(kind === "income" ? "income" : "transactions", row.id));
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const amt = parseRupees(amount);
    if (!amt.ok) return setError(amt.error);
    if (kind === "spend" && !categoryId) return setError("Choose a category.");
    if (kind === "income" && source.trim() === "") return setError("Source is required.");

    startTransition(async () => {
      let res: ActionResult<{ id?: string }>;
      if (kind === "income") {
        const input = { entry_date: date, amount, source, client, invoice_number: invoice, tds, tax_flag: taxFlag, note };
        res = inc ? await updateIncome(inc.id, loadedUpdatedAt, input) : await createIncome(input);
      } else {
        const input = {
          entry_date: date,
          amount,
          category_id: categoryId,
          note,
          payment_method: method,
          tax_flag: taxFlag,
          from_emergency: fromEmergency,
        };
        res = tx ? await updateTransaction(tx.id, loadedUpdatedAt, input) : await createTransaction(input);
      }

      if (!res.ok) {
        setError(res.error);
        setConflict(Boolean(res.conflict));
        return;
      }
      onClose();
      router.refresh();
      const table = kind === "income" ? "income" : "transactions";
      const id = "id" in res ? res.id : undefined;

      if (!editing && id) {
        notify(kind === "income" ? "Income saved." : "Spending saved.", () => setEntryDeleted(table, id, true));
      } else {
        notify("Changes saved.");
      }
    });
  }

  const title = editing
    ? kind === "income"
      ? "Edit income"
      : "Edit expense"
    : kind === "income"
    ? "Record income"
    : "Record expense";

  const reserveDepleted = Boolean(reserveInfo && reserveInfo.remainingPaise <= 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/50 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="entry-sheet-title"
        onSubmit={submit}
        className="relative flex flex-col max-h-[92dvh] w-full max-w-xl overflow-hidden rounded-t-md sm:rounded-md border border-hairline bg-surface shadow-sheet sm:shadow-dialog my-auto"
      >
        {/* Top Accent Indicator Bar */}
        <div
          className={`h-1 w-full shrink-0 transition-colors duration-200 ${
            kind === "income" ? "bg-positive" : "bg-accent"
          }`}
        />

        {/* Compact Single-Row Header */}
        <div className="shrink-0 px-5 py-3.5 flex items-center justify-between gap-3 border-b border-hairline">
          <h2 id="entry-sheet-title" className="text-lg font-semibold text-foreground tracking-tight">
            {title}
          </h2>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-11 min-w-11 lg:min-h-9 lg:min-w-9 rounded bg-surface-alt border border-hairline flex items-center justify-center text-muted hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable Middle Form Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-4">
          {/* Segmented Type Toggle (when creating) */}
          {!editing && (
            <div
              className="grid grid-cols-2 p-1 bg-surface-alt rounded-md gap-1 border border-hairline"
              role="group"
              aria-label="Entry type"
            >
              <button
                type="button"
                aria-pressed={kind === "spend"}
                onClick={() => { setKind("spend"); setError(null); }}
                className={`min-h-11 lg:min-h-9 px-3 rounded text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  kind === "spend"
                    ? "bg-indigo-ink text-on-indigo-ink"
                    : "text-muted hover:text-foreground"
                }`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M17 13l-5 5m0 0l-5-5m5 5V6" />
                </svg>
                <span>Expense</span>
              </button>
              <button
                type="button"
                aria-pressed={kind === "income"}
                onClick={() => { setKind("income"); setError(null); }}
                className={`min-h-11 lg:min-h-9 px-3 rounded text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  kind === "income"
                    ? "bg-positive text-on-indigo-ink"
                    : "text-muted hover:text-foreground"
                }`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M7 11l5-5m0 0l5 5m-5-5v12" />
                </svg>
                <span>Income</span>
              </button>
            </div>
          )}

          {/* Hero Amount Field with One-Handed Quick Steppers */}
          <div className="bg-surface-alt p-4 rounded-md flex flex-col gap-2.5 border border-hairline">
            <div className="flex items-center justify-between gap-2 min-h-6">
              <label htmlFor="amount" className="text-[11px] font-semibold text-muted uppercase tracking-wider">
                {kind === "income" ? "Amount (Gross, ₹)" : "Amount (₹)"}
              </label>
              {amount && (
                <button
                  type="button"
                  onClick={resetAmount}
                  className="min-h-11 lg:min-h-7 px-2 -my-2 rounded text-xs font-semibold text-muted hover:text-foreground transition-colors cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex items-baseline gap-2">
              <span className="text-3xl sm:text-4xl font-bold text-foreground font-sans tabular-nums select-none" aria-hidden="true">
                ₹
              </span>
              <input
                id="amount"
                inputMode="decimal"
                autoComplete="off"
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full bg-transparent text-3xl sm:text-4xl font-bold text-foreground font-sans tabular-nums border-0 outline-none p-0 focus:ring-0 tracking-tight placeholder:text-muted/50"
              />
            </div>

            {/* 44px Quick Steppers */}
            <div className="grid grid-cols-4 gap-1.5 pt-2.5 border-t border-hairline font-sans tabular-nums">
              {[100, 500, 1000, 5000].map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => adjustAmount(step)}
                  className="min-h-11 lg:min-h-9 rounded border border-hairline bg-surface hover:bg-surface-hover text-accent text-xs font-semibold transition-colors cursor-pointer"
                >
                  +{formatRupees(step * 100)}
                </button>
              ))}
            </div>

            {kind === "income" && (
              <p className="text-xs text-muted">
                Your balance counts gross amount minus TDS withheld.
              </p>
            )}
          </div>

          {/* Core Fields */}
          {kind === "spend" ? (
            <>
              <div>
                <label htmlFor="category" className={labelClass}>
                  Category / Bucket
                </label>
                <select id="category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="bh-select">
                  <option value="">Choose a category…</option>
                  {options.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
                </select>
              </div>

              {/* Paid from Emergency Reserve */}
              <div
                className={`rounded border p-3.5 transition-colors ${
                  fromEmergency
                    ? "border-warning/45 bg-warning-tint"
                    : "border-hairline bg-surface-alt"
                }`}
              >
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <svg
                      className={`w-4 h-4 mt-0.5 shrink-0 ${fromEmergency ? "text-warning" : "text-muted"}`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                    </svg>
                    <div>
                      <span className="text-xs font-semibold text-foreground block">
                        Paid from emergency fund
                      </span>
                      <span className="text-[11px] text-muted block">
                        Does not reduce usable budget; refilled automatically at month end
                      </span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={fromEmergency}
                    onChange={(e) => setFromEmergency(e.target.checked)}
                    className="h-5 w-5 rounded border-border-strong bg-surface text-accent focus:ring-accent cursor-pointer shrink-0"
                  />
                </label>
                {fromEmergency && (
                  <div className="mt-2.5 pt-2 border-t border-hairline text-xs flex items-center justify-between gap-2 font-sans tabular-nums">
                    <span className="text-muted">Available reserve:</span>
                    {reserveInfo ? (
                      <span className={`font-semibold ${reserveDepleted ? "text-negative" : "text-positive"}`}>
                        {reserveDepleted
                          ? `${formatRupees(reserveInfo.remainingPaise)} available — reserve depleted`
                          : `${formatRupees(reserveInfo.remainingPaise)} of ${formatRupees(reserveInfo.targetPaise)}`}
                      </span>
                    ) : (
                      <span className="text-muted">Calculating…</span>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div>
              <label htmlFor="source" className={labelClass}>
                Source / Payer
              </label>
              <input
                id="source"
                list="source-suggestions"
                maxLength={LIMITS.source}
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="e.g. Salary, Client retainer, Dividend"
                className="bh-input"
              />
              <datalist id="source-suggestions">
                {sources.map((s) => <option key={s} value={s} />)}
              </datalist>
            </div>
          )}

          <div>
            <label htmlFor="date" className={labelClass}>
              Date
            </label>
            <input
              id="date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="bh-input"
            />
          </div>

          {/* Collapsible Additional Details */}
          <details open={editing} className="group rounded border border-hairline bg-surface-alt/60 px-3.5">
            <summary className="min-h-11 lg:min-h-9 cursor-pointer py-2 text-xs font-semibold text-muted hover:text-foreground flex items-center justify-between select-none list-none">
              <span>
                {kind === "income"
                  ? "Additional details (client, invoice, TDS, tax, memo)"
                  : "Additional details (method, tax, memo)"}
              </span>
              <svg
                className="w-4 h-4 shrink-0 transition-transform group-open:rotate-180"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M19 9l-7 7-7-7" />
              </svg>
            </summary>
            <div className="space-y-3.5 pt-3 pb-3.5 border-t border-hairline">
              {kind === "income" ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="client" className={labelClass}>Client</label>
                      <input id="client" maxLength={LIMITS.client} value={client} onChange={(e) => setClient(e.target.value)} placeholder="Client / Payer entity" className="bh-input" />
                    </div>
                    <div>
                      <label htmlFor="invoice" className={labelClass}>Invoice Number</label>
                      <input id="invoice" maxLength={LIMITS.invoice} value={invoice} onChange={(e) => setInvoice(e.target.value)} placeholder="INV-2026-001" className="bh-input" />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="tds" className={labelClass}>TDS Withheld (₹)</label>
                      <input id="tds" inputMode="decimal" value={tds} onChange={(e) => setTds(e.target.value)} placeholder="0.00" className="bh-input" />
                      <p className="mt-1 text-[11px] text-muted">Tax deducted at source</p>
                    </div>
                    <div>
                      <label htmlFor="tax-income" className={labelClass}>Tax Classification</label>
                      <select id="tax-income" value={taxFlag} onChange={(e) => setTaxFlag(e.target.value as TaxFlag)} className="bh-select">
                        <option value="unsure">Unsure</option>
                        <option value="personal">Personal</option>
                        <option value="business">Business</option>
                      </select>
                    </div>
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="method" className={labelClass}>Payment Method / Mode</label>
                    <input id="method" list="method-suggestions" maxLength={LIMITS.paymentMethod} value={method} onChange={(e) => setMethod(e.target.value)} placeholder="e.g. UPI, HDFC Card, Cash" className="bh-input" />
                    <datalist id="method-suggestions">
                      {methods.map((m) => <option key={m} value={m} />)}
                    </datalist>
                  </div>
                  <div>
                    <label htmlFor="tax" className={labelClass}>Tax Classification</label>
                    <select id="tax" value={taxFlag} onChange={(e) => setTaxFlag(e.target.value as TaxFlag)} className="bh-select">
                      <option value="unsure">Unsure</option>
                      <option value="personal">Personal</option>
                      <option value="business">Business</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="note" className={labelClass}>Memo / Description</label>
                <textarea id="note" rows={2} maxLength={LIMITS.note} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional transaction note..." className="bh-input" />
              </div>
            </div>
          </details>
        </div>

        {/* Error & Optimistic Lock Recovery */}
        {(error || conflict) && (
          <div className="shrink-0 px-5 pb-2 space-y-2">
            {error && (
              <div role="alert" className="bh-toast-error">
                <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                </svg>
                <span>{error}</span>
              </div>
            )}

            {conflict && (
              <button
                type="button"
                onClick={reload}
                disabled={pending}
                className="bh-btn-secondary w-full sm:w-auto text-xs"
              >
                Reload latest version
              </button>
            )}
          </div>
        )}

        {/* Pinned Thumb-Zone Action Footer */}
        <div className="shrink-0 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-surface-alt border-t border-hairline flex items-center gap-2.5 sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="bh-btn-secondary flex-1 sm:flex-none text-xs sm:text-sm"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={pending}
            className="bh-btn-primary flex-[2] sm:flex-none text-xs sm:text-sm"
          >
            {pending ? (
              <span>Saving…</span>
            ) : (
              <>
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <span>
                  {editing ? "Save changes" : kind === "income" ? "Save income" : "Save expense"}
                </span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
