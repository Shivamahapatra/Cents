"use client";

import { useMemo, useState, useTransition } from "react";
import { addCategory, archiveCategory, moveCategory, renameCategory } from "@/app/actions/categories";
import { clearNextMonthGoal, setNextMonthGoal } from "@/app/actions/goals";
import { MAX_DEPTH, buildTree, isCalculatedCategory, isDefaultBucket, type CategoryNode } from "@/lib/categories";
import { currentMonthIST, monthLabel } from "@/lib/dates";
import { getBucketGoalOverview } from "@/lib/goals";
import { formatRupees } from "@/lib/money";
import type { ActionResult } from "@/lib/session";
import { LIMITS, type CategoryRow, type GoalRow, type GoalType } from "@/lib/types";

const btn =
  "min-h-10 rounded-xl border border-surface-container-highest bg-surface-container px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container disabled:opacity-40 transition-all cursor-pointer";
const primaryBtn =
  "min-h-10 rounded-xl bg-primary-container px-3.5 py-1.5 text-xs font-semibold text-on-primary-container shadow-sm hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-soft disabled:opacity-50 transition-all cursor-pointer";
const dangerBtn =
  "min-h-10 rounded-xl border border-alert-red/50 bg-red-950/40 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-950/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-alert-red disabled:opacity-50 transition-all cursor-pointer";
const inputClass =
  "min-h-10 w-full rounded-xl border border-surface-container-highest bg-surface-container px-3.5 py-2 text-sm text-on-surface placeholder:text-outline-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container";

type Editing =
  | { type: "add"; parentId: string | null }
  | { type: "rename"; id: string }
  | { type: "archive"; id: string }
  | { type: "goal"; id: string }
  | null;

interface CategoryTreeProps {
  categories: CategoryRow[];
  canEdit: boolean;
  goals?: GoalRow[];
  currentMonth?: string;
}

export function CategoryTree({
  categories,
  canEdit,
  goals = [],
  currentMonth,
}: CategoryTreeProps) {
  const activeMonth = currentMonth ?? currentMonthIST();
  const tree = useMemo(() => buildTree(categories), [categories]);
  const [editing, setEditing] = useState<Editing>(null);
  const [text, setText] = useState("");
  const [goalAmount, setGoalAmount] = useState("");
  const [goalType, setGoalType] = useState<GoalType>("limit");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const hasInvestments = categories.some(
    (c) => c.parent_id === null && c.kind === "investments" && c.deleted_at === null,
  );

  function run(action: () => Promise<ActionResult>, done?: () => void) {
    setError(null);
    startTransition(async () => {
      const res = await action();
      if (!res.ok) return setError(res.error);
      setEditing(null);
      setText("");
      setGoalAmount("");
      done?.();
    });
  }

  function open(next: Editing, initial = "") {
    setEditing(next);
    setText(initial);
    setError(null);
  }

  function openGoalEditor(categoryId: string, initialGoal: GoalRow | null) {
    setEditing({ type: "goal", id: categoryId });
    setGoalAmount(
      initialGoal
        ? formatRupees(initialGoal.limit_paise).replace("₹", "").replace(/,/g, "")
        : "",
    );
    setGoalType(initialGoal?.goal_type ?? "limit");
    setError(null);
  }

  function renderGoalBadges(node: CategoryNode) {
    if (isCalculatedCategory(node)) return null;
    const overview = getBucketGoalOverview(goals, node.id, activeMonth);
    if (!overview.currentGoal && !overview.nextMonthGoal) return null;

    const sameAsCurrent =
      overview.currentGoal &&
      overview.nextMonthGoal &&
      overview.currentGoal.limit_paise === overview.nextMonthGoal.limit_paise &&
      overview.currentGoal.goal_type === overview.nextMonthGoal.goal_type;

    return (
      <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {overview.currentGoal && sameAsCurrent && (
          <span className="inline-flex items-center gap-1 rounded-full border border-primary-soft/30 bg-primary-container/15 px-2.5 py-0.5 text-[11px] font-semibold text-primary-soft">
            <span>
              Goal: {formatRupees(overview.currentGoal.limit_paise)}/mo{" "}
              {overview.currentGoal.goal_type === "limit" ? "limit" : "target"}
            </span>
          </span>
        )}

        {overview.currentGoal && !sameAsCurrent && (
          <span className="inline-flex items-center gap-1 rounded-full border border-surface-container-highest bg-surface-container px-2.5 py-0.5 text-[11px] font-medium text-on-surface-variant">
            <span>
              {monthLabel(activeMonth)}: {formatRupees(overview.currentGoal.limit_paise)}{" "}
              {overview.currentGoal.goal_type === "limit" ? "limit" : "target"}
            </span>
          </span>
        )}

        {overview.nextMonthGoal && !sameAsCurrent && (
          <span className="inline-flex items-center gap-1 rounded-full border border-secondary-emerald/35 bg-secondary-emerald/15 px-2.5 py-0.5 text-[11px] font-semibold text-secondary-emerald">
            <span>
              From {monthLabel(overview.nextMonth)}: {formatRupees(overview.nextMonthGoal.limit_paise)}{" "}
              {overview.nextMonthGoal.goal_type === "limit" ? "limit" : "target"}
            </span>
          </span>
        )}

        {overview.willStopNextMonth && (
          <span className="inline-flex items-center gap-1 rounded-full border border-alert-amber/35 bg-alert-amber/15 px-2.5 py-0.5 text-[11px] font-medium text-alert-amber">
            <span>Ends after {monthLabel(activeMonth)}</span>
          </span>
        )}
      </span>
    );
  }

  function renderNode(node: CategoryNode, siblings: CategoryNode[], index: number) {
    const isEditingHere = (type: string) => editing?.type === type && "id" in editing && editing.id === node.id;
    const isAddingHere = editing?.type === "add" && editing.parentId === node.id;
    const overview = isCalculatedCategory(node)
      ? null
      : getBucketGoalOverview(goals, node.id, activeMonth);

    return (
      <li key={node.id}>
        <div className="flex flex-col gap-2.5 rounded-2xl border border-surface-container-highest/70 bg-surface-container-low px-4 py-3 shadow-sm">
          {isEditingHere("rename") ? (
            <form
              className="flex w-full flex-wrap items-center gap-2"
              onSubmit={(e) => { e.preventDefault(); run(() => renameCategory(node.id, text)); }}
            >
              <label className="sr-only" htmlFor={`rename-${node.id}`}>New name</label>
              <input
                id={`rename-${node.id}`}
                autoFocus
                maxLength={LIMITS.categoryName}
                value={text}
                onChange={(e) => setText(e.target.value)}
                className={`${inputClass} flex-1 min-w-[180px]`}
              />
              <button type="submit" className={primaryBtn} disabled={pending}>Save</button>
              <button type="button" className={btn} onClick={() => setEditing(null)}>Cancel</button>
            </form>
          ) : (
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="break-words font-semibold text-sm sm:text-base text-on-surface">
                    {node.name}
                  </span>
                  {isCalculatedCategory(node) ? (
                    <span className="rounded-full border border-primary-soft/30 bg-primary-container/15 px-2.5 py-0.5 text-[11px] font-semibold text-primary-soft">
                      Calculated automatically
                    </span>
                  ) : (
                    <>
                      {isDefaultBucket(node) && (
                        <span className="text-[11px] font-medium text-on-surface-variant">(default)</span>
                      )}
                      {node.kind === "investments" && node.parent_id === null && (
                        <span className="text-[11px] font-medium text-on-surface-variant">(investments)</span>
                      )}
                    </>
                  )}
                </div>

                {renderGoalBadges(node)}
              </div>

              {canEdit && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    className={btn}
                    disabled={pending || index === 0}
                    aria-label={`Move ${node.name} up`}
                    onClick={() => run(() => moveCategory(node.id, "up"))}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className={btn}
                    disabled={pending || index === siblings.length - 1}
                    aria-label={`Move ${node.name} down`}
                    onClick={() => run(() => moveCategory(node.id, "down"))}
                  >
                    ↓
                  </button>
                  {!isCalculatedCategory(node) && overview && (
                    <button
                      type="button"
                      className={btn}
                      onClick={() => openGoalEditor(node.id, overview.nextMonthGoal)}
                    >
                      {overview.nextMonthGoal ? "Edit Goal" : "+ Goal"}
                    </button>
                  )}
                  {node.depth < MAX_DEPTH && !isCalculatedCategory(node) && (
                    <button
                      type="button"
                      className={btn}
                      onClick={() => open({ type: "add", parentId: node.id })}
                    >
                      + Sub-bucket
                    </button>
                  )}
                  <button
                    type="button"
                    className={btn}
                    onClick={() => open({ type: "rename", id: node.id }, node.name)}
                  >
                    Rename
                  </button>
                  {!isDefaultBucket(node) && (
                    <button
                      type="button"
                      className={btn}
                      onClick={() => open({ type: "archive", id: node.id })}
                    >
                      Archive
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {isEditingHere("goal") && overview && (
            <form
              className="mt-1 space-y-3 rounded-xl border border-surface-container-highest bg-surface-dim p-3.5 sm:p-4"
              onSubmit={(e) => {
                e.preventDefault();
                run(() =>
                  setNextMonthGoal({
                    category_id: node.id,
                    amount: goalAmount,
                    goal_type: goalType,
                  }),
                );
              }}
            >
              <div>
                <p className="text-xs font-bold text-on-surface">
                  Monthly Goal for “{node.name}” — From {monthLabel(overview.nextMonth)} onwards
                </p>
                <p className="mt-0.5 text-[11px] text-on-surface-variant">
                  Applies from {monthLabel(overview.nextMonth)} onwards. Past and current months are never changed.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor={`goal-type-${node.id}`} className="block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant mb-1">
                    Goal Type
                  </label>
                  <select
                    id={`goal-type-${node.id}`}
                    value={goalType}
                    onChange={(e) => setGoalType(e.target.value as GoalType)}
                    className={inputClass}
                  >
                    <option value="limit">Spending Limit (alert if over)</option>
                    <option value="target">Monthly Target (alert if month ends below)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor={`goal-amount-${node.id}`} className="block text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant mb-1">
                    Monthly Amount (₹)
                  </label>
                  <input
                    id={`goal-amount-${node.id}`}
                    type="text"
                    inputMode="decimal"
                    placeholder="e.g. 2,000"
                    value={goalAmount}
                    onChange={(e) => setGoalAmount(e.target.value)}
                    className={inputClass}
                    autoFocus
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button type="submit" className={primaryBtn} disabled={pending}>
                  Save Goal
                </button>
                <button type="button" className={btn} onClick={() => setEditing(null)} disabled={pending}>
                  Cancel
                </button>
                {overview.nextMonthGoal !== null && (
                  <button
                    type="button"
                    className={`${dangerBtn} sm:ml-auto`}
                    disabled={pending}
                    onClick={() => run(() => clearNextMonthGoal(node.id))}
                  >
                    Remove Goal from {monthLabel(overview.nextMonth)}
                  </button>
                )}
              </div>
            </form>
          )}

          {isEditingHere("archive") && (
            <div role="alert" className="flex w-full flex-wrap items-center gap-2 rounded-xl border border-alert-amber/40 bg-amber-950/30 p-3 text-xs text-amber-200">
              <span className="flex-1">
                Archive “{node.name}”? It disappears from pickers; old entries keep its name.
              </span>
              <button
                type="button"
                className={dangerBtn}
                disabled={pending}
                onClick={() => run(() => archiveCategory(node.id))}
              >
                Yes, archive
              </button>
              <button type="button" className={btn} onClick={() => setEditing(null)}>Cancel</button>
            </div>
          )}
        </div>

        {isAddingHere && (
          renderAddForm(`New sub-bucket under ${node.name}`)
        )}

        {node.children.length > 0 && (
          <ul className="ml-4 mt-2.5 space-y-2.5 border-l border-surface-container-highest/70 pl-3.5">
            {node.children.map((child, i) => renderNode(child, node.children, i))}
          </ul>
        )}
      </li>
    );
  }

  function renderAddForm(label: string) {
    const parentId = editing?.type === "add" ? editing.parentId : null;
    return (
      <form
        className="mt-2.5 flex flex-wrap items-center gap-2 rounded-2xl border border-surface-container-highest bg-surface-container-low p-3.5 shadow-sm"
        onSubmit={(e) => { e.preventDefault(); run(() => addCategory(parentId, text, "custom")); }}
      >
        <label htmlFor="new-bucket-name" className="w-full text-xs font-semibold text-on-surface-variant">{label}</label>
        <input
          id="new-bucket-name"
          autoFocus
          maxLength={LIMITS.categoryName}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Bucket name"
          className={`${inputClass} flex-1 min-w-[180px]`}
        />
        <button type="submit" className={primaryBtn} disabled={pending}>Add</button>
        <button type="button" className={btn} onClick={() => setEditing(null)}>Cancel</button>
      </form>
    );
  }

  return (
    <div>
      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-alert-red/60 bg-red-950/40 px-3.5 py-2.5 text-xs sm:text-sm text-red-200 flex items-center gap-2">
          <span aria-hidden="true">⚠</span>
          <span>{error}</span>
        </p>
      )}

      {tree.length === 0 ? (
        <p className="rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-8 text-center text-sm text-on-surface-variant">
          No buckets yet. The default buckets are created by the database setup.
        </p>
      ) : (
        <ul className="space-y-2.5">{tree.map((node, i) => renderNode(node, tree, i))}</ul>
      )}

      {canEdit && (
        <div className="mt-5">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={primaryBtn}
              onClick={() => open({ type: "add", parentId: null })}
            >
              + New top-level bucket
            </button>
            {!hasInvestments && (
              <button
                type="button"
                className={btn}
                disabled={pending}
                onClick={() => run(() => addCategory(null, "Investments", "investments"))}
              >
                + Add “Investments”
              </button>
            )}
          </div>
          {editing?.type === "add" && editing.parentId === null && renderAddForm("New top-level bucket name")}
        </div>
      )}
    </div>
  );
}
