"use client";

import { useMemo, useState, useTransition } from "react";
import { addCategory, archiveCategory, moveCategory, renameCategory } from "@/app/actions/categories";
import { MAX_DEPTH, buildTree, isCalculatedCategory, isDefaultBucket, type CategoryNode } from "@/lib/categories";
import type { ActionResult } from "@/lib/session";
import { LIMITS, type CategoryRow } from "@/lib/types";

const btn =
  "min-h-11 rounded-lg border border-surface-border px-3 text-sm font-medium hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50";
const input =
  "min-h-11 w-full rounded-lg border border-surface-border bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

type Editing =
  | { type: "add"; parentId: string | null }
  | { type: "rename"; id: string }
  | { type: "archive"; id: string }
  | null;

export function CategoryTree({ categories, canEdit }: { categories: CategoryRow[]; canEdit: boolean }) {
  const tree = useMemo(() => buildTree(categories), [categories]);
  const [editing, setEditing] = useState<Editing>(null);
  const [text, setText] = useState("");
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
      done?.();
    });
  }

  function open(next: Editing, initial = "") {
    setEditing(next);
    setText(initial);
    setError(null);
  }

  function renderNode(node: CategoryNode, siblings: CategoryNode[], index: number) {
    const isEditingHere = (type: string) => editing?.type === type && "id" in editing && editing.id === node.id;
    const isAddingHere = editing?.type === "add" && editing.parentId === node.id;
    return (
      <li key={node.id}>
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-surface-border bg-surface px-3 py-2">
          {isEditingHere("rename") ? (
            <form
              className="flex w-full flex-wrap gap-2"
              onSubmit={(e) => { e.preventDefault(); run(() => renameCategory(node.id, text)); }}
            >
              <label className="sr-only" htmlFor={`rename-${node.id}`}>New name</label>
              <input id={`rename-${node.id}`} autoFocus maxLength={LIMITS.categoryName} value={text} onChange={(e) => setText(e.target.value)} className={`${input} flex-1`} />
              <button type="submit" className={btn} disabled={pending}>Save</button>
              <button type="button" className={btn} onClick={() => setEditing(null)}>Cancel</button>
            </form>
          ) : (
            <>
              <span className="min-w-0 flex-1 break-words font-medium">
                {node.name}
                {isCalculatedCategory(node) ? (
                  <span className="ml-2 rounded border border-blue-500/40 bg-blue-950/40 px-1.5 py-0.5 text-xs text-blue-200">
                    Calculated, not logged
                  </span>
                ) : (
                  <>
                    {isDefaultBucket(node) && <span className="ml-2 text-xs text-foreground-muted">(default)</span>}
                    {node.kind === "investments" && node.parent_id === null && <span className="ml-2 text-xs text-foreground-muted">(investments)</span>}
                  </>
                )}
              </span>
              {canEdit && (
                <span className="flex flex-wrap gap-1.5">
                  <button type="button" className={btn} disabled={pending || index === 0} aria-label={`Move ${node.name} up`} onClick={() => run(() => moveCategory(node.id, "up"))}>↑</button>
                  <button type="button" className={btn} disabled={pending || index === siblings.length - 1} aria-label={`Move ${node.name} down`} onClick={() => run(() => moveCategory(node.id, "down"))}>↓</button>
                  {node.depth < MAX_DEPTH && !isCalculatedCategory(node) && (
                    <button type="button" className={btn} onClick={() => open({ type: "add", parentId: node.id })}>+ Sub-bucket</button>
                  )}
                  <button type="button" className={btn} onClick={() => open({ type: "rename", id: node.id }, node.name)}>Rename</button>
                  {!isDefaultBucket(node) && (
                    <button type="button" className={btn} onClick={() => open({ type: "archive", id: node.id })}>Archive</button>
                  )}
                </span>
              )}
            </>
          )}

          {isEditingHere("archive") && (
            <div role="alert" className="flex w-full flex-wrap items-center gap-2 text-sm">
              <span>Archive “{node.name}”? It disappears from pickers; old entries keep its name.</span>
              <button type="button" className={btn} disabled={pending} onClick={() => run(() => archiveCategory(node.id))}>Yes, archive</button>
              <button type="button" className={btn} onClick={() => setEditing(null)}>Cancel</button>
            </div>
          )}
        </div>

        {isAddingHere && (
          renderAddForm(`New sub-bucket under ${node.name}`)
        )}

        {node.children.length > 0 && (
          <ul className="ml-4 mt-2 space-y-2 border-l border-surface-border pl-3">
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
        className="mt-2 flex flex-wrap gap-2 rounded-lg border border-surface-border bg-background p-3"
        onSubmit={(e) => { e.preventDefault(); run(() => addCategory(parentId, text, "custom")); }}
      >
        <label htmlFor="new-bucket-name" className="w-full text-sm font-medium">{label}</label>
        <input id="new-bucket-name" autoFocus maxLength={LIMITS.categoryName} value={text} onChange={(e) => setText(e.target.value)} className={`${input} flex-1`} />
        <button type="submit" className={btn} disabled={pending}>Add</button>
        <button type="button" className={btn} onClick={() => setEditing(null)}>Cancel</button>
      </form>
    );
  }

  return (
    <div>
      {error && (
        <p role="alert" className="mb-3 rounded-lg border border-alert-red/60 bg-red-950/40 px-3 py-2 text-sm text-red-200">
          <span aria-hidden="true">⚠ </span>{error}
        </p>
      )}

      {tree.length === 0 ? (
        <p className="rounded-xl border border-surface-border bg-surface p-6 text-center text-sm text-foreground-muted">
          No buckets yet. The default buckets are created by the database setup.
        </p>
      ) : (
        <ul className="space-y-2">{tree.map((node, i) => renderNode(node, tree, i))}</ul>
      )}

      {canEdit && (
        <div className="mt-5">
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn} onClick={() => open({ type: "add", parentId: null })}>+ New top-level bucket</button>
            {!hasInvestments && (
              <button type="button" className={btn} disabled={pending} onClick={() => run(() => addCategory(null, "Investments", "investments"))}>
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
