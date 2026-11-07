import { describe, expect, it } from "vitest";
import { getCategoryAndDescendantIds } from "@/lib/ledger";
import type { CategoryRow } from "@/lib/types";

describe("getCategoryAndDescendantIds", () => {
  const categories: CategoryRow[] = [
    { id: "root-1", customer_id: "cust-1", parent_id: null, name: "Expenses", kind: "expenses", sort_order: 1, deleted_at: null },
    { id: "sub-1", customer_id: "cust-1", parent_id: "root-1", name: "Food", kind: "expenses", sort_order: 1, deleted_at: null },
    { id: "sub-2", customer_id: "cust-1", parent_id: "sub-1", name: "Groceries", kind: "expenses", sort_order: 1, deleted_at: null },
    { id: "sub-archived", customer_id: "cust-1", parent_id: "sub-1", name: "Dining Out (archived)", kind: "expenses", sort_order: 2, deleted_at: "2026-01-01" },
    { id: "root-2", customer_id: "cust-1", parent_id: null, name: "Savings", kind: "savings", sort_order: 2, deleted_at: null },
  ];

  it("finds all descendant IDs including nested and archived", () => {
    const ids = getCategoryAndDescendantIds("root-1", categories);
    expect(ids).toEqual(["root-1", "sub-1", "sub-2", "sub-archived"]);
  });

  it("returns only itself when there are no children", () => {
    const ids = getCategoryAndDescendantIds("sub-2", categories);
    expect(ids).toEqual(["sub-2"]);
  });
});
