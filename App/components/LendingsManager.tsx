"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  createLending,
  setLendingDeleted,
  setLendingStatus,
  updateLending,
} from "@/app/actions/lendings";
import { firstOfMonthIST, formatDate } from "@/lib/dates";
import {
  computeLendingTotalsAndPeople,
  getOverdueDays,
  wouldLentBreachFloor,
} from "@/lib/lendings";
import { formatRupees, parseRupees } from "@/lib/money";
import type { BalanceSummaryRow, LendingDirection, LendingRow } from "@/lib/types";

interface LendingsManagerProps {
  supported: boolean;
  initialRows: LendingRow[];
  today: string;
  trackingStartMonth: string | null;
  balanceSummary: BalanceSummaryRow | null;
  readOnly?: boolean;
}

function paiseToDecimalText(paise: number): string {
  const whole = Math.trunc(paise / 100);
  const rem = Math.abs(paise % 100);
  return rem === 0 ? String(whole) : `${whole}.${String(rem).padStart(2, "0")}`;
}

export function LendingsManager({
  supported,
  initialRows,
  today,
  trackingStartMonth,
  balanceSummary,
  readOnly = false,
}: LendingsManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const summary = useMemo(
    () => computeLendingTotalsAndPeople(initialRows),
    [initialRows],
  );

  const existingNames = useMemo(() => {
    const seen = new Set<string>();
    for (const r of initialRows) {
      if (r.person_name.trim()) seen.add(r.person_name.trim());
    }
    return Array.from(seen).sort((a, b) => a.localeCompare(b));
  }, [initialRows]);

  const [editingRow, setEditingRow] = useState<LendingRow | null>(null);
  const [direction, setDirection] = useState<LendingDirection>("lent");
  const [personName, setPersonName] = useState("");
  const [amount, setAmount] = useState("");
  const [entryDate, setEntryDate] = useState(today);
  const [dueDate, setDueDate] = useState("");
  const [note, setNote] = useState("");

  const [confirmSettleId, setConfirmSettleId] = useState<string | null>(null);
  const [showSettled, setShowSettled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    undoLabel?: string;
    onUndo?: () => Promise<void>;
  } | null>(null);

  const minDate = firstOfMonthIST(trackingStartMonth) ?? undefined;

  const parsedAmount = parseRupees(amount);
  const lentDeltaForFloor = useMemo(() => {
    if (direction !== "lent" || !parsedAmount.ok) return 0;
    if (!editingRow) return parsedAmount.paise;
    // Adjust relative to the editing row's existing balance impact (if open).
    const existingFlow =
      editingRow.status === "open"
        ? editingRow.direction === "lent"
          ? -editingRow.amount_paise
          : editingRow.amount_paise
        : 0;
    const newFlow = editingRow.status === "open" ? -parsedAmount.paise : 0;
    return existingFlow - newFlow;
  }, [direction, parsedAmount, editingRow]);

  const floorCheck = wouldLentBreachFloor({
    direction,
    amountPaise: parsedAmount.ok ? parsedAmount.paise : 0,
    netBalanceDeltaPaise: lentDeltaForFloor,
    summary: balanceSummary,
  });

  function resetForm() {
    setEditingRow(null);
    setDirection("lent");
    setPersonName("");
    setAmount("");
    setEntryDate(today);
    setDueDate("");
    setNote("");
    setError(null);
  }

  function startEdit(row: LendingRow) {
    setEditingRow(row);
    setDirection(row.direction);
    setPersonName(row.person_name);
    setAmount(paiseToDecimalText(row.amount_paise));
    setEntryDate(row.entry_date);
    setDueDate(row.due_date ?? "");
    setNote(row.note ?? "");
    setError(null);
    setToast(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setToast(null);

    startTransition(async () => {
      const payload = {
        direction,
        person_name: personName,
        amount,
        entry_date: entryDate,
        due_date: dueDate,
        note,
      };
      const res = editingRow
        ? await updateLending(editingRow.id, editingRow.updated_at, payload)
        : await createLending(payload);

      if (!res.ok) {
        setError(res.error);
        return;
      }
      const label = direction === "lent" ? "Lent entry" : "Borrowed entry";
      const verb = editingRow ? "updated" : "recorded";
      resetForm();
      setToast({ message: `${label} ${verb} for ${personName.trim()}.` });
      router.refresh();
    });
  }

  function handleSettle(row: LendingRow) {
    setError(null);
    setToast(null);
    startTransition(async () => {
      const res = await setLendingStatus(row.id, "settled");
      setConfirmSettleId(null);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setToast({
        message: `Marked "${row.person_name}" (${formatRupees(row.amount_paise)}) as settled today.`,
        undoLabel: "Undo settle",
        onUndo: async () => {
          const undoRes = await setLendingStatus(row.id, "open");
          if (undoRes.ok) {
            setToast({ message: `Reopened "${row.person_name}".` });
            router.refresh();
          } else {
            setError(undoRes.error);
          }
        },
      });
      router.refresh();
    });
  }

  function handleReopen(row: LendingRow) {
    setError(null);
    setToast(null);
    startTransition(async () => {
      const res = await setLendingStatus(row.id, "open");
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setToast({
        message: `Reopened "${row.person_name}" (${formatRupees(row.amount_paise)}).`,
      });
      router.refresh();
    });
  }

  function handleDelete(row: LendingRow) {
    setError(null);
    setToast(null);
    startTransition(async () => {
      const res = await setLendingDeleted(row.id, true);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (editingRow?.id === row.id) resetForm();
      setToast({
        message: `Deleted record with "${row.person_name}" (${formatRupees(row.amount_paise)}).`,
        undoLabel: "Undo delete",
        onUndo: async () => {
          const undoRes = await setLendingDeleted(row.id, false);
          if (undoRes.ok) {
            setToast({ message: `Restored record with "${row.person_name}".` });
            router.refresh();
          } else {
            setError(undoRes.error);
          }
        },
      });
      router.refresh();
    });
  }

  if (!supported) {
    return (
      <div
        role="status"
        className="rounded-2xl border border-alert-amber/50 bg-amber-950/30 p-5 text-xs sm:text-sm text-amber-200 flex items-start gap-2.5"
      >
        <span aria-hidden="true">⚠</span>
        <div>
          <p className="font-bold">Database migration required</p>
          <p className="mt-1 text-xs text-amber-200/80">
            Run migration <code className="font-mono">00019_lendings.sql</code> in Supabase to
            enable two-way lendings & borrowings.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Totals Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
        <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
            Total owed to me
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-secondary-emerald">
            {formatRupees(summary.totalOwedToMePaise)}
          </p>
          <p className="mt-0.5 text-[11px] text-on-surface-variant">
            {summary.openLent.length} open {summary.openLent.length === 1 ? "loan" : "loans"}
          </p>
        </div>

        <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
            Total I owe
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-alert-amber">
            {formatRupees(summary.totalIOwePaise)}
          </p>
          <p className="mt-0.5 text-[11px] text-on-surface-variant">
            {summary.openBorrowed.length} open{" "}
            {summary.openBorrowed.length === 1 ? "borrowing" : "borrowings"}
          </p>
        </div>

        <div className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
            Net position
          </p>
          <p
            className={`mt-1.5 text-2xl font-extrabold ${
              summary.netPositionPaise > 0
                ? "text-secondary-emerald"
                : summary.netPositionPaise < 0
                ? "text-alert-red"
                : "text-on-surface"
            }`}
          >
            {summary.netPositionPaise > 0
              ? `+${formatRupees(summary.netPositionPaise)}`
              : formatRupees(summary.netPositionPaise)}
          </p>
          <p className="mt-0.5 text-[11px] text-on-surface-variant">
            {summary.netPositionPaise > 0
              ? "Net owed to you"
              : summary.netPositionPaise < 0
              ? "Net you owe"
              : "Balanced across open loans"}
          </p>
        </div>
      </div>

      {/* Undo / Status Toast */}
      {toast && (
        <div
          role="status"
          className="rounded-xl border border-secondary-emerald/50 bg-emerald-950/40 px-4 py-3 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{toast.message}</span>
          {toast.undoLabel && toast.onUndo && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => startTransition(toast.onUndo!)}
              className="px-3 py-1 rounded-lg bg-secondary-emerald/20 border border-secondary-emerald/50 text-xs font-bold text-secondary-emerald hover:brightness-110 cursor-pointer"
            >
              {toast.undoLabel}
            </button>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-alert-red/60 bg-red-950/60 px-4 py-3 text-xs text-red-200 flex items-start gap-2"
        >
          <span aria-hidden="true">⚠</span>
          <span>{error}</span>
        </div>
      )}

      {/* Add / Edit Form (Customer only) */}
      {!readOnly && (
        <section className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 sm:p-6 shadow-md space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-on-surface tracking-tight">
                {editingRow ? `Edit record with ${editingRow.person_name}` : "Add Lending or Borrowing"}
              </h2>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Adjusts your balance directly without counting as spending or income.
              </p>
            </div>
            {editingRow && (
              <button
                type="button"
                onClick={resetForm}
                className="px-3 py-1.5 rounded-lg border border-surface-container-highest bg-surface-container text-xs font-semibold text-on-surface hover:bg-surface-container-high cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Direction Toggle */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-container-lowest border border-surface-container-highest max-w-md">
              <button
                type="button"
                onClick={() => setDirection("lent")}
                className={`min-h-10 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  direction === "lent"
                    ? "bg-primary-container text-on-primary-container shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                I lent (they owe me)
              </button>
              <button
                type="button"
                onClick={() => setDirection("borrowed")}
                className={`min-h-10 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  direction === "borrowed"
                    ? "bg-amber-600/80 text-white shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                I borrowed (I owe them)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="lend-person"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant"
                >
                  Person
                </label>
                <input
                  id="lend-person"
                  type="text"
                  required
                  maxLength={80}
                  list="lending-people-list"
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  placeholder="e.g. Rahul"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-lowest border border-surface-container-highest text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-primary-container text-sm"
                />
                <datalist id="lending-people-list">
                  {existingNames.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="lend-amount"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant"
                >
                  Amount (₹)
                </label>
                <input
                  id="lend-amount"
                  type="text"
                  inputMode="decimal"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="500"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-lowest border border-surface-container-highest text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-primary-container text-sm tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="lend-date"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant"
                >
                  Date
                </label>
                <input
                  id="lend-date"
                  type="date"
                  required
                  min={minDate}
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-lowest border border-surface-container-highest text-on-surface focus:outline-none focus:border-primary-container text-sm tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="lend-due"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant"
                >
                  Due Date (optional)
                </label>
                <input
                  id="lend-due"
                  type="date"
                  min={entryDate || minDate}
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-lowest border border-surface-container-highest text-on-surface focus:outline-none focus:border-primary-container text-sm tabular-nums"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="lend-note"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant"
                >
                  Note (optional)
                </label>
                <input
                  id="lend-note"
                  type="text"
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Dinner split, medical advance"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-lowest border border-surface-container-highest text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-primary-container text-sm"
                />
              </div>
            </div>

            {/* Warn, don't block when lending pushes total or usable below safety floor */}
            {floorCheck.warns && (
              <div
                role="alert"
                className="rounded-xl border border-alert-amber/60 bg-amber-950/40 px-4 py-3 text-xs text-amber-200 flex items-start gap-2 tabular-nums"
              >
                <span aria-hidden="true" className="shrink-0">
                  ⚠
                </span>
                <span>
                  Lending {parsedAmount.ok ? formatRupees(parsedAmount.paise) : ""} will drop your
                  balance below your safety floor of {formatRupees(floorCheck.floorPaise)} (projected
                  usable balance {formatRupees(floorCheck.projectedUsablePaise)}). You can still
                  save if needed.
                </span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isPending}
                className="min-h-11 px-5 rounded-xl bg-primary-container text-on-primary-container text-xs sm:text-sm font-semibold shadow-[0_0_16px_rgba(37,99,235,0.3)] hover:brightness-110 disabled:opacity-60 cursor-pointer"
              >
                {isPending
                  ? "Saving..."
                  : editingRow
                  ? "Save Changes"
                  : direction === "lent"
                  ? "Save Lending"
                  : "Save Borrowing"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Grouped by Person */}
      {summary.byPerson.length > 0 && (
        <section className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 shadow-sm space-y-3">
          <h2 className="text-sm sm:text-base font-bold text-on-surface tracking-tight">
            By Person (Open Net)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 tabular-nums">
            {summary.byPerson.map((p) => (
              <div
                key={p.key}
                className="rounded-xl border border-surface-container-highest/50 bg-surface-container px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <span className="font-semibold text-on-surface truncate">{p.summaryLabel}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                    p.netPaise > 0
                      ? "bg-secondary-emerald/15 text-secondary-emerald"
                      : p.netPaise < 0
                      ? "bg-alert-amber/20 text-alert-amber"
                      : "bg-surface-container-high text-on-surface-variant"
                  }`}
                >
                  {p.netPaise > 0 ? "Receivable" : p.netPaise < 0 ? "Payable" : "Even"}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Two Sections: They Owe Me & I Owe Them */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <LendingSection
          title="They owe me"
          subtitle="Money you lent out (open)"
          rows={summary.openLent}
          today={today}
          readOnly={readOnly}
          isPending={isPending}
          confirmSettleId={confirmSettleId}
          onRequestSettle={(id) => setConfirmSettleId(id)}
          onCancelSettle={() => setConfirmSettleId(null)}
          onConfirmSettle={handleSettle}
          onEdit={startEdit}
          onDelete={handleDelete}
        />

        <LendingSection
          title="I owe them"
          subtitle="Money you borrowed (open — due items reduce Net spendable)"
          rows={summary.openBorrowed}
          today={today}
          readOnly={readOnly}
          isPending={isPending}
          confirmSettleId={confirmSettleId}
          onRequestSettle={(id) => setConfirmSettleId(id)}
          onCancelSettle={() => setConfirmSettleId(null)}
          onConfirmSettle={handleSettle}
          onEdit={startEdit}
          onDelete={handleDelete}
        />
      </div>

      {/* Collapsed Settled Section */}
      <section className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 shadow-sm">
        <button
          type="button"
          onClick={() => setShowSettled((prev) => !prev)}
          aria-expanded={showSettled}
          className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <h2 className="text-sm sm:text-base font-bold text-on-surface tracking-tight">
              Settled
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-surface-container border border-surface-container-highest text-[11px] font-semibold text-on-surface-variant tabular-nums">
              {summary.settled.length}
            </span>
          </div>
          <span className="text-xs font-semibold text-primary-soft">
            {showSettled ? "Hide ▲" : "Show ▼"}
          </span>
        </button>

        {showSettled && (
          <div className="mt-4 space-y-2.5">
            {summary.settled.length === 0 ? (
              <p className="text-xs text-on-surface-variant">No settled records yet.</p>
            ) : (
              summary.settled.map((row) => (
                <div
                  key={row.id}
                  className="rounded-xl border border-surface-container-highest/50 bg-surface-container/60 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-on-surface">{row.person_name}</span>
                      <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-[10px] font-semibold text-on-surface-variant">
                        {row.direction === "lent" ? "Lent (repaid to you)" : "Borrowed (you repaid)"}
                      </span>
                    </div>
                    <p className="text-on-surface-variant tabular-nums">
                      Date: {formatDate(row.entry_date)} · Settled:{" "}
                      <strong className="text-secondary-emerald">
                        {row.settled_date ? formatDate(row.settled_date) : "—"}
                      </strong>
                    </p>
                    {row.note && <p className="text-on-surface-variant italic">“{row.note}”</p>}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 tabular-nums">
                    <span className="text-sm font-bold text-on-surface">
                      {formatRupees(row.amount_paise)}
                    </span>
                    {!readOnly && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleReopen(row)}
                          className="min-h-10 sm:min-h-0 px-3 py-1.5 rounded-lg border border-surface-container-highest bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-primary-soft cursor-pointer disabled:opacity-50"
                        >
                          Reopen
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleDelete(row)}
                          className="min-h-10 sm:min-h-0 px-3 py-1.5 rounded-lg border border-alert-red/40 bg-red-950/30 hover:bg-red-950/60 text-xs font-semibold text-red-200 cursor-pointer disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function LendingSection({
  title,
  subtitle,
  rows,
  today,
  readOnly,
  isPending,
  confirmSettleId,
  onRequestSettle,
  onCancelSettle,
  onConfirmSettle,
  onEdit,
  onDelete,
}: {
  title: string;
  subtitle: string;
  rows: LendingRow[];
  today: string;
  readOnly: boolean;
  isPending: boolean;
  confirmSettleId: string | null;
  onRequestSettle: (id: string) => void;
  onCancelSettle: () => void;
  onConfirmSettle: (row: LendingRow) => void;
  onEdit: (row: LendingRow) => void;
  onDelete: (row: LendingRow) => void;
}) {
  return (
    <section className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 shadow-md space-y-3">
      <div>
        <h2 className="text-base font-bold text-on-surface tracking-tight">{title}</h2>
        <p className="text-xs text-on-surface-variant">{subtitle}</p>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-surface-container-highest/40 bg-surface-container/50 p-6 text-center text-xs text-on-surface-variant">
          No open entries here.
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => {
            const overdueDays = getOverdueDays(row, today);
            const isConfirming = confirmSettleId === row.id;

            return (
              <div
                key={row.id}
                className={`rounded-xl border p-3.5 space-y-2.5 text-xs ${
                  overdueDays > 0
                    ? "border-alert-red/60 bg-red-950/20"
                    : "border-surface-container-highest/60 bg-surface-container/60"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-on-surface">{row.person_name}</span>
                      {overdueDays > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-alert-red/60 bg-alert-red/20 text-alert-red text-[10px] font-bold uppercase tracking-wider">
                          <span aria-hidden="true">⚠</span>
                          <span>
                            Overdue by {overdueDays} {overdueDays === 1 ? "day" : "days"}
                          </span>
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-on-surface-variant tabular-nums">
                      Date: {formatDate(row.entry_date)}
                      {row.due_date ? ` · Due: ${formatDate(row.due_date)}` : " · No due date"}
                    </p>
                    {row.note && <p className="mt-1 text-on-surface-variant italic">“{row.note}”</p>}
                  </div>

                  <span className="text-base font-extrabold text-on-surface tabular-nums shrink-0">
                    {formatRupees(row.amount_paise)}
                  </span>
                </div>

                {!readOnly && (
                  <div className="pt-2 border-t border-surface-container-highest/40 flex flex-wrap items-center justify-between gap-2">
                    {isConfirming ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-medium text-amber-200">
                          Settle today ({formatDate(today)})?
                        </span>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => onConfirmSettle(row)}
                          className="min-h-10 sm:min-h-0 px-3 py-1 rounded-lg bg-secondary-emerald text-black text-xs font-bold hover:brightness-110 cursor-pointer disabled:opacity-50"
                        >
                          Confirm Settle
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={onCancelSettle}
                          className="min-h-10 sm:min-h-0 px-2.5 py-1 rounded-lg border border-surface-container-highest bg-surface-container text-xs text-on-surface-variant cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => onRequestSettle(row.id)}
                        className="min-h-10 sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-secondary-emerald/15 border border-secondary-emerald/40 text-xs font-semibold text-secondary-emerald hover:brightness-110 cursor-pointer disabled:opacity-50"
                      >
                        <span aria-hidden="true">✓</span>
                        <span>Settle</span>
                      </button>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => onEdit(row)}
                        className="min-h-10 sm:min-h-0 px-2.5 py-1.5 rounded-lg border border-surface-container-highest bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-primary-soft cursor-pointer disabled:opacity-50"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => onDelete(row)}
                        className="min-h-10 sm:min-h-0 px-2.5 py-1.5 rounded-lg border border-alert-red/40 bg-red-950/30 hover:bg-red-950/60 text-xs font-semibold text-red-200 cursor-pointer disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
