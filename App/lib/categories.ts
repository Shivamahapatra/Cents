import type { CategoryRow } from "@/lib/types";

/** A bucket can be nested at most 3 levels deep (top-level = level 1). */
export const MAX_DEPTH = 3;

const DEFAULT_KINDS = ["emergency_fund", "savings", "expenses"];

export interface CategoryNode extends CategoryRow {
  depth: number;
  children: CategoryNode[];
}

function bySort(a: CategoryRow, b: CategoryRow): number {
  return a.sort_order - b.sort_order || a.name.localeCompare(b.name);
}

/** Builds a sorted tree from active (non-archived) categories. Orphans are dropped. */
export function buildTree(categories: CategoryRow[]): CategoryNode[] {
  const active = categories.filter((c) => c.deleted_at === null);
  const nodes = new Map<string, CategoryNode>();
  for (const c of active) nodes.set(c.id, { ...c, depth: 1, children: [] });

  const roots: CategoryNode[] = [];
  for (const c of [...active].sort(bySort)) {
    const node = nodes.get(c.id)!;
    const parent = c.parent_id ? nodes.get(c.parent_id) : undefined;
    if (parent) parent.children.push(node);
    else if (!c.parent_id) roots.push(node);
  }

  const setDepth = (node: CategoryNode, depth: number) => {
    node.depth = depth;
    node.children.forEach((child) => setDepth(child, depth + 1));
  };
  roots.forEach((r) => setDepth(r, 1));
  return roots;
}

/** Depth of a category (1 = top-level). Returns 0 when the id is unknown. */
export function depthOf(id: string, byId: Map<string, CategoryRow>): number {
  let depth = 0;
  let current = byId.get(id);
  const seen = new Set<string>();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    depth += 1;
    current = current.parent_id ? byId.get(current.parent_id) : undefined;
  }
  return depth;
}

/** "Expenses › Subscriptions". Archived categories keep their name and are marked. */
export function categoryPath(id: string, byId: Map<string, CategoryRow>): string {
  const names: string[] = [];
  let current = byId.get(id);
  const seen = new Set<string>();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    names.unshift(current.name);
    current = current.parent_id ? byId.get(current.parent_id) : undefined;
  }
  if (names.length === 0) return "Unknown category";
  const own = byId.get(id);
  return names.join(" › ") + (own?.deleted_at ? " (archived)" : "");
}

/** Active categories in tree order with their path label, for pickers. */
export function pickerOptions(categories: CategoryRow[]): { id: string; label: string; depth: number }[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const out: { id: string; label: string; depth: number }[] = [];
  const walk = (nodes: CategoryNode[]) => {
    for (const n of nodes) {
      out.push({ id: n.id, label: categoryPath(n.id, byId), depth: n.depth });
      walk(n.children);
    }
  };
  walk(buildTree(categories));
  return out;
}

/** The three default top-level buckets can never be archived. */
export function isDefaultBucket(c: Pick<CategoryRow, "parent_id" | "kind">): boolean {
  return c.parent_id === null && DEFAULT_KINDS.includes(c.kind);
}

/** True when a new child may be added under this parent without exceeding MAX_DEPTH. */
export function canAddChild(parentId: string, byId: Map<string, CategoryRow>): boolean {
  const depth = depthOf(parentId, byId);
  return depth > 0 && depth < MAX_DEPTH;
}

