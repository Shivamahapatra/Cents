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

const inputClass =
  "w-full min-h-11 rounded-xl border border-surface-container-highest bg-surface-container px-3.5 py-2 text-sm text-on-surface placeholder:text-outline-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container transition-all";
const labelClass = "block text-xs font-semibold text-on-surface-variant uppercase tracking-wider mb-1.5";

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

      {canEdit && !sheet && (
        <button
          type="button"
          onClick={() => ui.openCreate("spend")}
          aria-label="Add an entry"
          className="fixed bottom-6 right-6 z-30 hidden lg:flex h-14 w-14 items-center justify-center rounded-full bg-primary-container text-3xl font-light text-on-primary-container shadow-[0_0_20px_rgba(37,99,235,0.45)] hover:brightness-110 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
        >
          <span aria-hidden="true">+</span>
        </button>
      )}

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-surface-container-highest bg-surface-container-low px-4 py-3 text-xs sm:text-sm shadow-2xl backdrop-blur-xl"
        >
          <span className="text-on-surface font-medium">{notice.message}</span>
          <span className="flex items-center gap-3">
            {notice.undo && (
              <button
                type="button"
                onClick={runUndo}
                disabled={undoing}
                className="min-h-11 sm:min-h-9 px-2 font-semibold text-primary-soft underline hover:text-white disabled:opacity-60 cursor-pointer"
              >
                {undoing ? "Undoing…" : "Undo"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss message"
              className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 inline-flex items-center justify-center px-2 text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              ✕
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

  const title = editing ? (kind === "income" ? "Edit Income" : "Edit Expense") : (kind === "income" ? "Add Income" : "Record Expense");

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-surface-container-lowest/80 backdrop-blur-md overflow-y-auto sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="entry-sheet-title"
        onSubmit={submit}
        className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-[28px] sm:rounded-2xl border-t sm:border border-surface-container-highest bg-surface-container-low shadow-[0_20px_40px_-15px_rgba(2,6,23,0.9)] my-auto flex flex-col"
      >
        {/* Subtle Top Glow Indicator Bar */}
        <div
          className={`h-1 w-full transition-colors duration-300 ${
            kind === "income" ? "bg-secondary-emerald" : "bg-primary-container"
          }`}
        />

        {/* Mobile Drag Handle */}
        <div className="sm:hidden w-full flex justify-center pt-2.5 pb-1">
          <div className="w-12 h-1.5 rounded-full bg-surface-container-highest" />
        </div>

        {/* Header Section */}
        <div className="px-5 sm:px-7 pt-4 pb-3 flex items-center justify-between border-b border-surface-container-highest/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-surface-container border border-surface-container-highest flex items-center justify-center text-primary-soft shadow-sm">
              {kind === "income" ? (
                <svg className="w-5 h-5 text-secondary-emerald" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 11l5-5m0 0l5 5m-5-5v12" />
                </svg>
              ) : (
                <svg className="w-5 h-5 text-primary-soft" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 13l-5 5m0 0l-5-5m5 5V6" />
                </svg>
              )}
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <h2 id="entry-sheet-title" className="text-base sm:text-lg font-bold text-on-surface tracking-tight">
                  {title}
                </h2>
                <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-container border border-surface-container-highest text-secondary-emerald text-[10px] font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-secondary-emerald" />
                  <span>Private ledger</span>
                </span>
              </div>
              <p className="text-xs text-on-surface-variant">
                {editing ? "Update entry values in your private ledger" : "Log directly to your private ledger"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-8 sm:w-8 sm:h-8 rounded-lg bg-surface-container border border-surface-container-highest/60 flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Form Body */}
        <div className="px-5 sm:px-7 py-5 flex flex-col gap-4 overflow-y-auto">
          {/* Segmented Type Toggle (when creating) */}
          {!editing && (
            <div className="flex p-1 bg-surface-container rounded-xl gap-1 border border-surface-container-highest/60" role="group" aria-label="Entry type">
              <button
                type="button"
                aria-pressed={kind === "spend"}
                onClick={() => { setKind("spend"); setError(null); }}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  kind === "spend"
                    ? "bg-primary-container text-on-primary-container shadow-[0_0_12px_rgba(37,99,235,0.35)]"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 13l-5 5m0 0l-5-5m5 5V6" />
                </svg>
                <span>Expense</span>
              </button>
              <button
                type="button"
                aria-pressed={kind === "income"}
                onClick={() => { setKind("income"); setError(null); }}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  kind === "income"
                    ? "bg-secondary-emerald text-black shadow-[0_0_12px_rgba(78,222,163,0.35)] font-bold"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 11l5-5m0 0l5 5m-5-5v12" />
                </svg>
                <span>Income</span>
              </button>
            </div>
          )}

          {/* Hero Amount Field with Stepper Buttons */}
          <div className="bg-surface-container p-4 rounded-2xl flex flex-col gap-2 border border-surface-container-highest/60 shadow-inner">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-on-surface-variant uppercase tracking-wider">
                {kind === "income" ? "Amount (Gross, ₹)" : "Transaction Amount (₹)"}
              </span>
              <span className="text-[11px] text-primary-soft font-medium">
                Indian Rupee (INR)
              </span>
            </div>

            <div className="flex items-center gap-2 py-1">
              <span className="text-3xl sm:text-4xl font-extrabold text-on-surface select-none">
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
                className="w-full bg-transparent text-3xl sm:text-4xl font-extrabold text-on-surface border-0 outline-none p-0 focus:ring-0 tracking-tight placeholder:text-outline-border"
              />
            </div>

            {/* Quick Stepper Pills */}
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-surface-container-highest/40">
              <button
                type="button"
                onClick={() => adjustAmount(100)}
                className="px-2.5 py-1 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-primary-soft text-xs font-semibold transition-all cursor-pointer"
              >
                +₹100
              </button>
              <button
                type="button"
                onClick={() => adjustAmount(500)}
                className="px-2.5 py-1 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-primary-soft text-xs font-semibold transition-all cursor-pointer"
              >
                +₹500
              </button>
              <button
                type="button"
                onClick={() => adjustAmount(1000)}
                className="px-2.5 py-1 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-primary-soft text-xs font-semibold transition-all cursor-pointer"
              >
                +₹1,000
              </button>
              <button
                type="button"
                onClick={() => adjustAmount(5000)}
                className="px-2.5 py-1 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-primary-soft text-xs font-semibold transition-all cursor-pointer"
              >
                +₹5,000
              </button>
              {amount && (
                <button
                  type="button"
                  onClick={resetAmount}
                  className="px-2 py-1 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface text-xs font-medium ml-auto transition-all cursor-pointer"
                  title="Clear amount"
                >
                  Clear
                </button>
              )}
            </div>

            {kind === "income" && (
              <p className="text-[11px] text-on-surface-variant pt-1">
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
                <select id="category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
                  <option value="">Choose a category…</option>
                  {options.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
                </select>
              </div>

              {/* Paid from Emergency Reserve Card */}
              <div className="rounded-xl border border-surface-container-highest/60 bg-surface-container p-3.5 transition-all">
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="text-base" aria-hidden="true">🚨</span>
                    <div>
                      <span className="text-xs font-bold text-on-surface block">Paid from emergency fund</span>
                      <span className="text-[11px] text-on-surface-variant block">
                        Does not reduce usable budget; refilled automatically at month end
                      </span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={fromEmergency}
                    onChange={(e) => setFromEmergency(e.target.checked)}
                    className="h-4 w-4 rounded border-surface-container-highest bg-surface-container-high text-primary-container focus:ring-primary-container cursor-pointer"
                  />
                </label>
                {fromEmergency && (
                  <div className="mt-2.5 pt-2 border-t border-surface-container-highest/50 text-xs flex items-center justify-between">
                    <span className="text-on-surface-variant text-[11px]">Available reserve:</span>
                    {reserveInfo ? (
                      <span className="font-semibold text-secondary-emerald">
                        {formatRupees(reserveInfo.remainingPaise)} of {formatRupees(reserveInfo.targetPaise)}
                      </span>
                    ) : (
                      <span className="text-on-surface-variant text-[11px]">Calculating…</span>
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
                className={inputClass}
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
              className={inputClass}
            />
          </div>

          {/* Collapsible Additional Details */}
          <details open={editing} className="group rounded-xl border border-surface-container-highest/60 bg-surface-container/40 px-4 py-2.5 transition-all">
            <summary className="cursor-pointer py-1 text-xs font-semibold text-on-surface-variant hover:text-on-surface flex items-center justify-between select-none">
              <span>Additional Details (Tax, Method, Memo)</span>
              <span className="text-[11px] group-open:rotate-180 transition-transform">▼</span>
            </summary>
            <div className="space-y-3.5 pt-3 pb-1 border-t border-surface-container-highest/40 mt-2">
              {kind === "income" ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="client" className={labelClass}>Client</label>
                      <input id="client" maxLength={LIMITS.client} value={client} onChange={(e) => setClient(e.target.value)} placeholder="Client / Payer entity" className={inputClass} />
                    </div>
                    <div>
                      <label htmlFor="invoice" className={labelClass}>Invoice Number</label>
                      <input id="invoice" maxLength={LIMITS.invoice} value={invoice} onChange={(e) => setInvoice(e.target.value)} placeholder="INV-2026-001" className={inputClass} />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="tds" className={labelClass}>TDS Withheld (₹)</label>
                      <input id="tds" inputMode="decimal" value={tds} onChange={(e) => setTds(e.target.value)} placeholder="0.00" className={inputClass} />
                      <p className="mt-1 text-[11px] text-on-surface-variant">Tax deducted at source</p>
                    </div>
                    <div>
                      <label htmlFor="tax-income" className={labelClass}>Tax Classification</label>
                      <select id="tax-income" value={taxFlag} onChange={(e) => setTaxFlag(e.target.value as TaxFlag)} className={inputClass}>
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
                    <input id="method" list="method-suggestions" maxLength={LIMITS.paymentMethod} value={method} onChange={(e) => setMethod(e.target.value)} placeholder="e.g. UPI, HDFC Card, Cash" className={inputClass} />
                    <datalist id="method-suggestions">
                      {methods.map((m) => <option key={m} value={m} />)}
                    </datalist>
                  </div>
                  <div>
                    <label htmlFor="tax" className={labelClass}>Tax Classification</label>
                    <select id="tax" value={taxFlag} onChange={(e) => setTaxFlag(e.target.value as TaxFlag)} className={inputClass}>
                      <option value="unsure">Unsure</option>
                      <option value="personal">Personal</option>
                      <option value="business">Business</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="note" className={labelClass}>Memo / Description</label>
                <textarea id="note" rows={2} maxLength={LIMITS.note} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional transaction note..." className={inputClass} />
              </div>
            </div>
          </details>
        </div>

        {/* Error Notification */}
        {error && (
          <div className="mx-5 sm:mx-7 mb-2 rounded-xl border border-alert-red/70 bg-red-950/40 p-3 text-xs text-red-200 flex items-center gap-2">
            <span aria-hidden="true">⚠</span>
            <span>{error}</span>
          </div>
        )}

        {conflict && (
          <div className="mx-5 sm:mx-7 mb-2">
            <button
              type="button"
              onClick={reload}
              disabled={pending}
              className="px-4 py-2 rounded-xl border border-surface-container-highest bg-surface-container text-xs font-medium hover:bg-surface-container-high transition-colors cursor-pointer"
            >
              Reload latest version
            </button>
          </div>
        )}

        {/* Action Footer */}
        <div className="px-5 sm:px-7 py-4 bg-surface-container-high/60 border-t border-surface-container-highest/60 flex items-center justify-between gap-3 mt-auto">
          <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
            <span className="w-1.5 h-1.5 rounded-full bg-secondary-emerald" />
            <span className="text-[11px] font-medium">Protected ledger</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={pending}
              className="px-4 py-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending}
              className="px-5 py-2.5 rounded-xl bg-primary-container text-on-primary-container text-xs font-bold shadow-[0_0_16px_rgba(37,99,235,0.4)] hover:brightness-110 active:scale-95 transition-all disabled:opacity-60 cursor-pointer flex items-center gap-1.5"
            >
              {pending ? (
                <span>Saving…</span>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span>{editing ? "Save Changes" : kind === "income" ? "Log Income" : "Log Expense"}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
