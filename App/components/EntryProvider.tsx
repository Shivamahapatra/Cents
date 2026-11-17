"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { uploadAttachment } from "@/app/actions/attachments";
import { createIncome, createTransaction, getEmergencyFundStatus, getEntry, setEntryDeleted, updateIncome, updateTransaction } from "@/app/actions/entries";
import { EntryAttachments } from "@/components/EntryAttachments";
import { ATTACHMENT_ERRORS, MAX_ATTACHMENT_SIZE_BYTES, validateAttachmentMagicBytes } from "@/lib/attachments";
import { categoryPath, pickerOptions } from "@/lib/categories";
import { todayIST } from "@/lib/dates";
import { formatRupees, parseRupees } from "@/lib/money";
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
  "w-full min-h-11 rounded-lg border border-surface-border bg-background px-3 py-2 text-base text-foreground placeholder:text-foreground-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
const labelClass = "block text-sm font-medium text-foreground mb-1";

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
          className="fixed bottom-24 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-lg border border-surface-border bg-surface-raised px-4 py-3 text-sm shadow-xl"
        >
          <span>{notice.message}</span>
          <span className="flex items-center gap-3">
            {notice.undo && (
              <button
                type="button"
                onClick={runUndo}
                disabled={undoing}
                className="min-h-11 px-2 font-semibold text-blue-300 underline hover:text-blue-200 disabled:opacity-60"
              >
                {undoing ? "Undoing…" : "Undo"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss message"
              className="min-h-11 px-2 text-foreground-muted hover:text-foreground"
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
  const [createFile, setCreateFile] = useState<File | null>(null);

  async function handleCreateFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setCreateFile(null);
      return;
    }
    if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
      setError(ATTACHMENT_ERRORS.TOO_LARGE);
      e.target.value = "";
      return;
    }
    try {
      const buf = await file.slice(0, 32).arrayBuffer();
      const val = validateAttachmentMagicBytes(buf);
      if (!val.ok) {
        setError(val.error);
        e.target.value = "";
        return;
      }
    } catch {
      // ignore client slice error
    }
    setCreateFile(file);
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
      const table = kind === "income" ? "income" : "transactions";
      const id = "id" in res ? res.id : undefined;

      if (!editing && id && createFile) {
        const formData = new FormData();
        formData.append("file", createFile);
        formData.append("targetType", kind === "income" ? "income" : "transaction");
        formData.append("targetId", id);
        const attRes = await uploadAttachment(formData);
        if (!attRes.ok) {
          notify(`Entry saved, but receipt upload failed: ${attRes.error}`);
        } else {
          notify(
            kind === "income" ? "Income and receipt saved." : "Spending and receipt saved.",
            () => setEntryDeleted(table, id, true),
          );
        }
      } else if (!editing && id) {
        notify(kind === "income" ? "Income saved." : "Spending saved.", () => setEntryDeleted(table, id, true));
      } else {
        notify("Changes saved.");
      }
    });
  }

  const title = editing ? (kind === "income" ? "Edit income" : "Edit spending") : "Add entry";

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="entry-sheet-title"
        onSubmit={submit}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-surface-border bg-surface p-4 shadow-2xl sm:rounded-2xl sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="entry-sheet-title" className="text-lg font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="min-h-11 min-w-11 text-foreground-muted hover:text-foreground">✕</button>
        </div>

        {!editing && (
          <div className="mb-4 grid grid-cols-2 gap-2" role="group" aria-label="Entry type">
            {(["spend", "income"] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => { setKind(k); setError(null); }}
                className={`min-h-11 rounded-lg border text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  kind === k ? "border-accent bg-accent text-white" : "border-surface-border bg-background text-foreground-muted"
                }`}
              >
                {k === "spend" ? "− Spend" : "+ Income"}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label htmlFor="amount" className={labelClass}>
              {kind === "income" ? "Amount (gross, ₹)" : "Amount (₹)"}
            </label>
            <input id="amount" inputMode="decimal" autoComplete="off" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className={`${inputClass} text-xl`} />
            {kind === "income" && (
              <p className="mt-1 text-xs text-foreground-muted">Your balance counts amount minus TDS withheld.</p>
            )}
          </div>

          {kind === "spend" ? (
            <>
              <div>
                <label htmlFor="category" className={labelClass}>Category</label>
                <select id="category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
                  <option value="">Choose a category…</option>
                  {options.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
                </select>
              </div>

              <div className="rounded-lg border border-surface-border bg-surface-raised/40 p-3">
                <label className="flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={fromEmergency}
                    onChange={(e) => setFromEmergency(e.target.checked)}
                    className="h-4 w-4 rounded border-surface-border text-accent focus:ring-accent"
                  />
                  <span className="text-sm font-medium text-foreground">Paid from emergency fund</span>
                </label>
                {fromEmergency && (
                  <div className="mt-2 space-y-1 text-xs">
                    <p className="text-foreground-muted">
                      Emergency spending does not reduce your usable budget. Refills automatically at month end.
                    </p>
                    {reserveInfo && (
                      <p className="font-semibold text-blue-300">
                        Remaining reserve this month: {formatRupees(reserveInfo.remainingPaise)} of {formatRupees(reserveInfo.targetPaise)}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div>
              <label htmlFor="source" className={labelClass}>Source</label>
              <input id="source" list="source-suggestions" maxLength={LIMITS.source} value={source} onChange={(e) => setSource(e.target.value)} className={inputClass} />
              <datalist id="source-suggestions">{sources.map((s) => <option key={s} value={s} />)}</datalist>
            </div>
          )}

          <div>
            <label htmlFor="date" className={labelClass}>Date</label>
            <input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          </div>

          <details open={editing} className="rounded-lg border border-surface-border px-3 py-2">
            <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-foreground-muted">More details</summary>
            <div className="space-y-4 pb-2 pt-2">
              {kind === "income" ? (
                <>
                  <div>
                    <label htmlFor="client" className={labelClass}>Client</label>
                    <input id="client" maxLength={LIMITS.client} value={client} onChange={(e) => setClient(e.target.value)} className={inputClass} />
                  </div>
                  <div>
                    <label htmlFor="invoice" className={labelClass}>Invoice number</label>
                    <input id="invoice" maxLength={LIMITS.invoice} value={invoice} onChange={(e) => setInvoice(e.target.value)} className={inputClass} />
                  </div>
                  <div>
                    <label htmlFor="tds" className={labelClass}>TDS withheld by client (₹)</label>
                    <input id="tds" inputMode="decimal" value={tds} onChange={(e) => setTds(e.target.value)} placeholder="0" className={inputClass} />
                    <p className="mt-1 text-xs text-foreground-muted">Tax deducted at source by client.</p>
                  </div>
                  <div>
                    <label htmlFor="tax-income" className={labelClass}>Tax flag</label>
                    <select id="tax-income" value={taxFlag} onChange={(e) => setTaxFlag(e.target.value as TaxFlag)} className={inputClass}>
                      <option value="unsure">Unsure</option>
                      <option value="personal">Personal</option>
                      <option value="business">Business</option>
                    </select>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label htmlFor="method" className={labelClass}>Payment method</label>
                    <input id="method" list="method-suggestions" maxLength={LIMITS.paymentMethod} value={method} onChange={(e) => setMethod(e.target.value)} className={inputClass} />
                    <datalist id="method-suggestions">{methods.map((m) => <option key={m} value={m} />)}</datalist>
                  </div>
                  <div>
                    <label htmlFor="tax" className={labelClass}>Tax flag</label>
                    <select id="tax" value={taxFlag} onChange={(e) => setTaxFlag(e.target.value as TaxFlag)} className={inputClass}>
                      <option value="unsure">Unsure</option>
                      <option value="personal">Personal</option>
                      <option value="business">Business</option>
                    </select>
                  </div>
                </>
              )}
              <div>
                <label htmlFor="note" className={labelClass}>Note</label>
                <textarea id="note" rows={2} maxLength={LIMITS.note} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />
              </div>
            </div>
          </details>

          {!editing && (
            <div className="rounded-lg border border-surface-border bg-surface-raised/40 p-3 space-y-1.5">
              <label htmlFor="create-receipt-file" className="block text-xs font-medium text-foreground">
                📎 Attach a receipt or bill (Optional)
              </label>
              <input
                id="create-receipt-file"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleCreateFileSelect}
                disabled={pending}
                className="block w-full text-xs text-foreground-muted file:mr-3 file:min-h-9 file:rounded-lg file:border-0 file:bg-surface-raised file:px-3 file:py-1 file:text-xs file:font-semibold file:text-foreground hover:file:bg-surface-border cursor-pointer"
              />
              <p className="text-[11px] text-foreground-muted pt-0.5">
                🔒 Receipts are private and visible only to you and, if sharing is on, the CA. (JPEG, PNG, WebP, PDF up to 10MB)
              </p>
            </div>
          )}

          {editing && (inc || tx) && (
            <div className="rounded-lg border border-surface-border p-3">
              <EntryAttachments
                targetType={kind === "income" ? "income" : "transaction"}
                targetId={(inc ?? tx)!.id}
                customerId={(inc ?? tx)!.customer_id}
                canUpload={true}
                canDelete={true}
              />
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-alert-red/60 bg-red-950/40 px-3 py-2 text-sm text-red-200">
            <span aria-hidden="true">⚠ </span>{error}
          </p>
        )}
        {conflict && (
          <button type="button" onClick={reload} disabled={pending} className="mt-2 min-h-11 rounded-lg border border-surface-border px-4 text-sm font-medium hover:bg-surface-raised">
            Reload latest version
          </button>
        )}

        <button type="submit" disabled={pending} className="mt-5 min-h-12 w-full rounded-lg bg-accent text-base font-semibold text-white hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60">
          {pending ? "Saving…" : "Save"}
        </button>
      </form>
    </div>
  );
}
