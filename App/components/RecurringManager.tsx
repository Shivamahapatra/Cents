"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  createRecurringRule,
  deleteRecurringRule,
  toggleRecurringRuleActive,
  updateRecurringRule,
} from "@/app/actions/recurring";
import { categoryPath, pickerOptions } from "@/lib/categories";
import { formatDate } from "@/lib/dates";
import { formatRupees } from "@/lib/money";
import { getNextDueDate } from "@/lib/recurring";
import type { CategoryRow, RecurringRuleRow } from "@/lib/types";

function paiseToDecimalText(paise: number): string {
  const whole = Math.trunc(paise / 100);
  const rem = Math.abs(paise % 100);
  return rem === 0 ? String(whole) : `${whole}.${String(rem).padStart(2, "0")}`;
}

interface RecurringManagerProps {
  supported: boolean;
  initialRules: RecurringRuleRow[];
  postedRuleMonthKeys: string[];
  categories: CategoryRow[];
  paymentMethods: string[];
  today: string; // YYYY-MM-DD (Asia/Kolkata)
  trackingStartMonth: string | null;
}

export function RecurringManager({
  supported,
  initialRules,
  postedRuleMonthKeys,
  categories,
  paymentMethods,
  today,
  trackingStartMonth,
}: RecurringManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const categoryChoices = pickerOptions(categories);
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const postedSet = new Set(postedRuleMonthKeys);

  const [editingRule, setEditingRule] = useState<RecurringRuleRow | null>(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState(categoryChoices[0]?.id ?? "");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [dayOfMonth, setDayOfMonth] = useState("1");
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState("");
  const [isActive, setIsActive] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  function resetForm() {
    setEditingRule(null);
    setName("");
    setAmount("");
    setCategoryId(categoryChoices[0]?.id ?? "");
    setPaymentMethod("");
    setDayOfMonth("1");
    setStartDate(today);
    setEndDate("");
    setIsActive(true);
    setError(null);
  }

  function startEdit(rule: RecurringRuleRow) {
    setEditingRule(rule);
    setName(rule.name);
    setAmount(paiseToDecimalText(rule.amount_paise));
    setCategoryId(rule.category_id);
    setPaymentMethod(rule.payment_method ?? "");
    setDayOfMonth(String(rule.day_of_month));
    setStartDate(rule.start_date);
    setEndDate(rule.end_date ?? "");
    setIsActive(rule.is_active);
    setError(null);
    setStatusMessage(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      const payload = {
        name,
        amount,
        category_id: categoryId,
        payment_method: paymentMethod,
        day_of_month: dayOfMonth,
        start_date: startDate,
        end_date: endDate,
        is_active: isActive,
      };

      const res = editingRule
        ? await updateRecurringRule(editingRule.id, editingRule.updated_at, payload)
        : await createRecurringRule(payload);

      if (!res.ok) {
        setError(res.error);
        return;
      }

      const verb = editingRule ? "updated" : "added";
      resetForm();
      setStatusMessage(
        `Recurring bill ${verb}. Past posted expenses remain untouched; future occurrences follow the updated schedule.`,
      );
      router.refresh();
    });
  }

  function handleToggleActive(rule: RecurringRuleRow) {
    setError(null);
    setStatusMessage(null);
    startTransition(async () => {
      const next = !rule.is_active;
      const res = await toggleRecurringRuleActive(rule.id, next);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setStatusMessage(next ? `Resumed "${rule.name}".` : `Paused "${rule.name}".`);
      router.refresh();
    });
  }

  function handleDelete(rule: RecurringRuleRow) {
    setError(null);
    setStatusMessage(null);
    startTransition(async () => {
      const res = await deleteRecurringRule(rule.id);
      setConfirmDeleteId(null);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (editingRule?.id === rule.id) resetForm();
      setStatusMessage(
        `Deleted rule "${rule.name}". Already-posted expenses stay in your ledger.`,
      );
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
            Run migration <code className="font-mono">00018_recurring_bills.sql</code> in Supabase
            to enable recurring bills.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {!trackingStartMonth && (
        <div
          role="status"
          className="rounded-2xl border border-alert-amber/50 bg-amber-950/30 px-4 py-3 text-xs text-amber-200 flex items-start gap-2"
        >
          <span aria-hidden="true">⚠</span>
          <span>
            Set your <strong>Tracking start month</strong> in Settings before bills can auto-post.
          </span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-secondary-emerald/50 bg-emerald-950/40 px-4 py-3 text-xs text-emerald-200"
        >
          {statusMessage}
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

      {/* Add / Edit Rule Form */}
      <section className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 sm:p-6 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-on-surface tracking-tight">
              {editingRule ? `Edit "${editingRule.name}"` : "Add Monthly Recurring Bill"}
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              {editingRule
                ? "Changes apply only to upcoming unposted dates; previously posted expenses stay unchanged."
                : "Automatically records a regular expense on each due date from the start date onward (never back-posts earlier dates)."}
            </p>
          </div>
          {editingRule && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-1.5 rounded-lg border border-surface-container-highest bg-surface-container text-xs font-semibold text-on-surface hover:bg-surface-container-high cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="rec-name"
              className="block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant"
            >
              Bill Name
            </label>
            <input
              id="rec-name"
              type="text"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. House Rent, Netflix"
              className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-lowest border border-surface-container-highest text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-primary-container text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="rec-amount"
              className="block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant"
            >
              Amount (₹)
            </label>
            <input
              id="rec-amount"
              type="text"
              inputMode="decimal"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="15000"
              className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-lowest border border-surface-container-highest text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-primary-container text-sm tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="rec-category"
              className="block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant"
            >
              Sub-bucket
            </label>
            <select
              id="rec-category"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-lowest border border-surface-container-highest text-on-surface focus:outline-none focus:border-primary-container text-sm"
            >
              {categoryChoices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="rec-method"
              className="block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant"
            >
              Payment Method (optional)
            </label>
            <input
              id="rec-method"
              type="text"
              maxLength={40}
              list="rec-payment-methods"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              placeholder="e.g. UPI AutoPay, Card"
              className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-lowest border border-surface-container-highest text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-primary-container text-sm"
            />
            <datalist id="rec-payment-methods">
              {paymentMethods.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="rec-day"
              className="block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant"
            >
              Day of Month (1–31)
            </label>
            <input
              id="rec-day"
              type="number"
              min={1}
              max={31}
              required
              value={dayOfMonth}
              onChange={(e) => setDayOfMonth(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-lowest border border-surface-container-highest text-on-surface focus:outline-none focus:border-primary-container text-sm tabular-nums"
            />
            <p className="text-[11px] text-on-surface-variant">
              Shorter months (e.g. Feb) automatically post on the month&apos;s last day.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="rec-start"
              className="block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant"
            >
              Start Date (IST)
            </label>
            <input
              id="rec-start"
              type="date"
              required
              min={
                editingRule
                  ? editingRule.start_date < today
                    ? editingRule.start_date
                    : today
                  : today
              }
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-lowest border border-surface-container-highest text-on-surface focus:outline-none focus:border-primary-container text-sm tabular-nums"
            />
            <p className="text-[11px] text-on-surface-variant">
              Defaults to today ({formatDate(today)}). Earlier dates are never back-posted.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="rec-end"
              className="block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant"
            >
              End Date (optional)
            </label>
            <input
              id="rec-end"
              type="date"
              min={startDate || today}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-lowest border border-surface-container-highest text-on-surface focus:outline-none focus:border-primary-container text-sm tabular-nums"
            />
          </div>

          <div className="flex items-center gap-2.5 pt-2 sm:pt-6">
            <input
              id="rec-active"
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-surface-container-highest bg-surface-container-lowest accent-primary-container cursor-pointer"
            />
            <label htmlFor="rec-active" className="text-xs sm:text-sm font-medium text-on-surface cursor-pointer">
              Rule active (auto-post on due day)
            </label>
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={isPending || categoryChoices.length === 0}
              className="w-full min-h-11 px-4 rounded-xl bg-primary-container text-on-primary-container text-xs sm:text-sm font-semibold shadow-[0_0_16px_rgba(37,99,235,0.3)] hover:brightness-110 disabled:opacity-60 cursor-pointer"
            >
              {isPending
                ? "Saving..."
                : editingRule
                ? "Save Changes"
                : "Add Recurring Bill"}
            </button>
          </div>
        </form>
      </section>

      {/* Rules List */}
      <section className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-5 sm:p-6 shadow-md space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-on-surface tracking-tight">
              Your Recurring Rules
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Auto-posted transactions are tagged in your Ledger and Spending pages. Deleting a rule keeps existing entries.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-surface-container border border-surface-container-highest text-[11px] font-semibold text-on-surface-variant tabular-nums">
            {initialRules.length} {initialRules.length === 1 ? "rule" : "rules"}
          </span>
        </div>

        {initialRules.length === 0 ? (
          <div className="rounded-xl border border-surface-container-highest/50 bg-surface-container/60 p-6 text-center text-xs sm:text-sm text-on-surface-variant">
            No recurring bills added yet. Add rent, broadband, or subscriptions above to have them auto-post on their due day.
          </div>
        ) : (
          <div className="space-y-3">
            {initialRules.map((rule) => {
              const nextDue = getNextDueDate(rule, today, postedSet);
              const catLabel = categoryPath(rule.category_id, categoryMap);
              const confirmingDelete = confirmDeleteId === rule.id;

              return (
                <div
                  key={rule.id}
                  className={`rounded-xl border p-4 transition-colors ${
                    rule.is_active
                      ? "border-surface-container-highest/70 bg-surface-container/60"
                      : "border-surface-container-highest/40 bg-surface-container/30 opacity-75"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm sm:text-base font-bold text-on-surface">
                          {rule.name}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                            rule.is_active
                              ? "border-secondary-emerald/40 bg-secondary-emerald/15 text-secondary-emerald"
                              : "border-alert-amber/40 bg-amber-950/50 text-alert-amber"
                          }`}
                        >
                          {rule.is_active ? "Active" : "Paused"}
                        </span>
                      </div>

                      <p className="text-xs text-on-surface-variant">
                        {catLabel}
                        {rule.payment_method ? ` · ${rule.payment_method}` : ""}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-on-surface-variant tabular-nums pt-0.5">
                        <span>
                          Day <strong className="text-on-surface">{rule.day_of_month}</strong> monthly
                        </span>
                        <span>
                          Next due:{" "}
                          <strong className="text-on-surface">
                            {nextDue
                              ? formatDate(nextDue)
                              : rule.is_active
                              ? "Ended"
                              : "Paused"}
                          </strong>
                        </span>
                        <span>Starts {formatDate(rule.start_date)}</span>
                        {rule.end_date && <span>Ends {formatDate(rule.end_date)}</span>}
                      </div>
                    </div>

                    <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
                      <span className="text-lg font-extrabold text-on-surface tabular-nums">
                        {formatRupees(rule.amount_paise)}
                      </span>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(rule)}
                          disabled={isPending}
                          className="min-h-11 sm:min-h-0 px-3 py-1.5 rounded-lg border border-surface-container-highest bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-on-surface cursor-pointer disabled:opacity-50"
                        >
                          {rule.is_active ? "Pause" : "Resume"}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(rule)}
                          disabled={isPending}
                          className="min-h-11 sm:min-h-0 px-3 py-1.5 rounded-lg border border-surface-container-highest bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-primary-soft cursor-pointer disabled:opacity-50"
                        >
                          Edit
                        </button>
                        {confirmingDelete ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDelete(rule)}
                              disabled={isPending}
                              className="min-h-11 sm:min-h-0 px-3 py-1.5 rounded-lg bg-alert-red text-white text-xs font-semibold hover:brightness-110 cursor-pointer disabled:opacity-50"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              disabled={isPending}
                              className="min-h-11 sm:min-h-0 px-2.5 py-1.5 rounded-lg border border-surface-container-highest bg-surface-container text-xs text-on-surface-variant cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(rule.id)}
                            disabled={isPending}
                            className="min-h-11 sm:min-h-0 px-3 py-1.5 rounded-lg border border-alert-red/40 bg-red-950/30 hover:bg-red-950/60 text-xs font-semibold text-red-200 cursor-pointer disabled:opacity-50"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
