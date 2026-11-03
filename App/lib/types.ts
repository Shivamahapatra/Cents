export type Role = "admin" | "auditor";

export type CategoryKind = "emergency_fund" | "savings" | "expenses" | "investments" | "custom";

export interface CategoryRow {
  id: string;
  parent_id: string | null;
  name: string;
  kind: CategoryKind;
  sort_order: number;
  deleted_at: string | null;
}

export interface IncomeRow {
  id: string;
  entry_date: string;
  amount_paise: number;
  source: string;
  client: string | null;
  invoice_number: string | null;
  tds_paise: number;
  note: string | null;
  updated_at: string;
  deleted_at: string | null;
}

export type TaxFlag = "personal" | "business" | "unsure";

export interface TransactionRow {
  id: string;
  entry_date: string;
  amount_paise: number;
  category_id: string;
  note: string | null;
  payment_method: string | null;
  tax_flag: TaxFlag;
  updated_at: string;
  deleted_at: string | null;
}

export const INCOME_COLUMNS =
  "id, entry_date, amount_paise, source, client, invoice_number, tds_paise, note, updated_at, deleted_at";
export const TRANSACTION_COLUMNS =
  "id, entry_date, amount_paise, category_id, note, payment_method, tax_flag, updated_at, deleted_at";
export const CATEGORY_COLUMNS = "id, parent_id, name, kind, sort_order, deleted_at";

/** Text field limits, enforced on the server. */
export const LIMITS = {
  source: 80,
  client: 120,
  invoice: 60,
  note: 500,
  paymentMethod: 40,
  categoryName: 60,
} as const;

