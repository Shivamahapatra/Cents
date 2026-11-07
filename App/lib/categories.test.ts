import { describe, expect, it } from "vitest";
import { buildTree, canAddChild, categoryPath, depthOf, isCalculatedCategory, isDefaultBucket, pickerOptions } from "@/lib/categories";
import type { CategoryRow } from "@/lib/types";

// Literal structural inputs for pure-function tests (not ledger data).
const row = (id: string, parent_id: string | null, name: string, sort_order: number, kind: CategoryRow["kind"] = "custom", deleted_at: string | null = null): CategoryRow => ({
  id, customer_id: "cust-1", parent_id, name, kind, sort_order, deleted_at,
});

const cats: CategoryRow[] = [
  row("a", null, "Alpha", 2, "expenses"),
  row("b", "a", "Beta", 1, "expenses"),
  row("c", "b", "Gamma", 1, "expenses"),
  row("d", "c", "Delta", 1, "expenses"),
  row("e", null, "Echo", 1, "savings"),
  row("f", "a", "Archived child", 2, "expenses", "2026-01-01T00:00:00Z"),
];

describe("category tree", () => {
  it("sorts by sort_order and excludes archived", () => {
    const tree = buildTree(cats);
    expect(tree.map((n) => n.name)).toEqual(["Echo", "Alpha"]);
    expect(tree[1].children.map((n) => n.name)).toEqual(["Beta"]);
  });

  it("computes depth", () => {
    const byId = new Map(cats.map((c) => [c.id, c]));
    expect(depthOf("a", byId)).toBe(1);
    expect(depthOf("c", byId)).toBe(3);
    expect(depthOf("missing", byId)).toBe(0);
  });

  it("limits nesting to 3 levels", () => {
    const byId = new Map(cats.map((c) => [c.id, c]));
    expect(canAddChild("a", byId)).toBe(true);
    expect(canAddChild("b", byId)).toBe(true);
    expect(canAddChild("c", byId)).toBe(false);
    expect(canAddChild("missing", byId)).toBe(false);
  });

  it("builds path labels and marks archived", () => {
    const byId = new Map(cats.map((c) => [c.id, c]));
    expect(categoryPath("c", byId)).toBe("Alpha › Beta › Gamma");
    expect(categoryPath("f", byId)).toBe("Alpha › Archived child (archived)");
    expect(categoryPath("zzz", byId)).toBe("Unknown category");
  });

  it("excludes calculated categories from spend pickers by default", () => {
    const labels = pickerOptions(cats).map((o) => o.label);
    expect(labels).toEqual(["Alpha", "Alpha › Beta", "Alpha › Beta › Gamma", "Alpha › Beta › Gamma › Delta"]);
  });

  it("includes calculated categories when explicitly requested", () => {
    const labels = pickerOptions(cats, { includeCalculated: true }).map((o) => o.label);
    expect(labels).toEqual(["Echo", "Alpha", "Alpha › Beta", "Alpha › Beta › Gamma", "Alpha › Beta › Gamma › Delta"]);
  });

  it("identifies calculated categories", () => {
    expect(isCalculatedCategory({ kind: "savings" })).toBe(true);
    expect(isCalculatedCategory({ kind: "emergency_fund" })).toBe(true);
    expect(isCalculatedCategory({ kind: "expenses" })).toBe(false);
    expect(isCalculatedCategory({ kind: "custom" })).toBe(false);
  });

  it("recognises the default top-level buckets only", () => {
    expect(isDefaultBucket({ parent_id: null, kind: "savings" })).toBe(true);
    expect(isDefaultBucket({ parent_id: "x", kind: "savings" })).toBe(false);
    expect(isDefaultBucket({ parent_id: null, kind: "custom" })).toBe(false);
    expect(isDefaultBucket({ parent_id: null, kind: "investments" })).toBe(false);
  });
});
