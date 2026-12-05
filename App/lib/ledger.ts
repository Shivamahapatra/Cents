import type { CategoryRow, TaxFlag } from "@/lib/types";

export interface LedgerEntry {
  kind: "income" | "spend";
  id: string;
  customer_id: string;
  entry_date: string;
  amount_paise: number;
  tax_flag: TaxFlag;
  deleted_at: string | null;
  note: string | null;
  updated_at: string;
  // Income fields
  source?: string;
  client?: string | null;
  invoice_number?: string | null;
  tds_paise?: number;
  // Spend fields
  category_id?: string;
  category_path?: string;
  payment_method?: string | null;
  from_emergency?: boolean;
  recurring_rule_id?: string | null;
  recurring_due_date?: string | null;
  // Note counts
  open_notes_count: number;
  total_notes_count: number;
  // Attachment count
  attachments_count?: number;
}

/** Returns the category ID and all its descendant IDs (sub-buckets at all depths). */
export function getCategoryAndDescendantIds(
  rootId: string,
  categories: CategoryRow[],
): string[] {
  const result: string[] = [rootId];
  const childrenByParent = new Map<string, string[]>();
  for (const c of categories) {
    if (c.parent_id) {
      const list = childrenByParent.get(c.parent_id) ?? [];
      list.push(c.id);
      childrenByParent.set(c.parent_id, list);
    }
  }

  const queue = [rootId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const kids = childrenByParent.get(cur) ?? [];
    for (const k of kids) {
      result.push(k);
      queue.push(k);
    }
  }
  return result;
}
