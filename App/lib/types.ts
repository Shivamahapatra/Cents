export type Role = "customer" | "auditor";

export type CategoryKind = "emergency_fund" | "savings" | "expenses" | "investments" | "custom";

export interface CategoryRow {
  id: string;
  customer_id: string;
  parent_id: string | null;
  name: string;
  kind: CategoryKind;
  sort_order: number;
  deleted_at: string | null;
}

export interface IncomeRow {
  id: string;
  customer_id: string;
  entry_date: string;
  amount_paise: number;
  source: string;
  client: string | null;
  invoice_number: string | null;
  tds_paise: number;
  tax_flag: TaxFlag;
  note: string | null;
  updated_at: string;
  deleted_at: string | null;
}

export type TaxFlag = "personal" | "business" | "unsure";

export interface TransactionRow {
  id: string;
  customer_id: string;
  entry_date: string;
  amount_paise: number;
  category_id: string;
  note: string | null;
  payment_method: string | null;
  tax_flag: TaxFlag;
  from_emergency: boolean;
  updated_at: string;
  deleted_at: string | null;
  recurring_rule_id?: string | null;
  recurring_due_date?: string | null;
}

export interface CustomerRow {
  id: string;
  display_name: string;
  share_with_ca: boolean;
  privacy_ack_at: string | null;
  must_change_password?: boolean;
  created_at: string;
  updated_at: string;
}

export interface SettingsRow {
  customer_id: string;
  opening_balance_paise: number;
  balance_floor_paise: number;
  warning_buffer_paise: number;
  emergency_target_paise: number;
  floor_basis: "total" | "usable";
  tracking_start_month: string | null;
  updated_at: string;
  updated_by: string | null;
}

export interface BalanceSummaryRow {
  month_start: string;
  tracking_start: string;
  month_closed: boolean;
  total_paise: number;
  reserve_paise: number;
  usable_paise: number;
  month_income_paise: number;
  month_spend_paise: number;
  month_emergency_paise: number;
  reserve_funding_paise: number;
  projected_savings_paise: number;
  refill_due_paise: number;
  savings_after_refill_paise: number;
  floor_paise: number;
  floor_basis_used: "total" | "usable";
  floor_balance_paise: number;
  safe_to_spend_paise: number;
  floor_status: "ok" | "warning" | "breach";
  month_opening_paise?: number;
}

export const CUSTOMER_COLUMNS =
  "id, display_name, share_with_ca, privacy_ack_at, must_change_password, created_at, updated_at";
export const INCOME_COLUMNS =
  "id, customer_id, entry_date, amount_paise, source, client, invoice_number, tds_paise, tax_flag, note, updated_at, deleted_at";
export const TRANSACTION_COLUMNS =
  "id, customer_id, entry_date, amount_paise, category_id, note, payment_method, tax_flag, from_emergency, updated_at, deleted_at";
export const CATEGORY_COLUMNS = "id, customer_id, parent_id, name, kind, sort_order, deleted_at";
export const SETTINGS_COLUMNS =
  "customer_id, opening_balance_paise, balance_floor_paise, warning_buffer_paise, emergency_target_paise, floor_basis, tracking_start_month, updated_at, updated_by";
export const CA_NOTE_COLUMNS =
  "id, customer_id, transaction_id, income_id, body, status, author_id, parent_note_id, created_at, updated_at, deleted_at, deleted_by";

export interface ExportLogRow {
  id: string;
  customer_id: string;
  exported_by: string;
  kind: "workbook" | "full_data";
  period_from: string | null;
  period_to: string | null;
  row_counts: Record<string, number> | null;
  created_at: string;
}

export const EXPORT_LOG_COLUMNS =
  "id, customer_id, exported_by, kind, period_from, period_to, row_counts, created_at";

export interface AttachmentRow {
  id: string;
  customer_id: string;
  transaction_id: string | null;
  income_id: string | null;
  storage_path: string;
  file_name: string;
  file_size_bytes: number | null;
  mime_type: string | null;
  created_at: string;
  created_by: string | null;
  updated_at: string;
  deleted_at: string | null;
  deleted_by: string | null;
}

export const ATTACHMENT_COLUMNS =
  "id, customer_id, transaction_id, income_id, storage_path, file_name, file_size_bytes, mime_type, created_at, created_by, updated_at, deleted_at, deleted_by";

export interface CaNoteRow {
  id: string;
  customer_id: string;
  transaction_id: string | null;
  income_id: string | null;
  body: string;
  status: "open" | "resolved";
  author_id: string;
  parent_note_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  deleted_by: string | null;
}

export interface PeriodTotalRow {
  entry_kind: "income" | "spend";
  tax_flag: TaxFlag;
  category_id: string | null;
  entries: number;
  gross_paise: number;
  tds_paise: number;
  net_paise: number;
}

export type GoalType = "limit" | "target";

export interface GoalRow {
  id: string;
  customer_id: string;
  category_id: string;
  month: string; // YYYY-MM effective start month
  limit_paise: number;
  goal_type: GoalType;
  created_at: string;
  created_by: string | null;
  updated_at: string;
  deleted_at: string | null;
  deleted_by: string | null;
}

export const GOAL_COLUMNS =
  "id, customer_id, category_id, month, limit_paise, goal_type, created_at, created_by, updated_at, deleted_at, deleted_by";

export interface MonthCategorySpendRow {
  category_id: string;
  regular_spend_paise: number;
  emergency_spend_paise: number;
}

export interface MonthDailySpendRow {
  day_date: string;
  regular_spend_paise: number;
  emergency_spend_paise: number;
  income_paise: number;
  spend_count: number;
  income_count: number;
}

export interface AllowedUserDirectoryRow {
  id: string;
  user_id: string | null;
  email: string;
  display_name: string | null;
  role: Role;
  is_owner: boolean;
  is_demo?: boolean;
  account_exists: boolean;
  mfa_enrolled: boolean;
  created_at: string;
  last_ledger_update_at?: string | null;
  last_sign_in_at?: string | null;
}

export type OwnerActionKind = "add_friend" | "reset_mfa";

export interface OwnerActionRow {
  id: string;
  actor_id: string;
  action: OwnerActionKind;
  target_email: string;
  target_user_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export const OWNER_ACTION_COLUMNS =
  "id, actor_id, action, target_email, target_user_id, metadata, created_at";

export interface RecurringRuleRow {
  id: string;
  customer_id: string;
  name: string;
  amount_paise: number;
  category_id: string;
  payment_method: string | null;
  day_of_month: number;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export const RECURRING_RULE_COLUMNS =
  "id, customer_id, name, amount_paise, category_id, payment_method, day_of_month, start_date, end_date, is_active, created_at, updated_at, deleted_at";

export type LendingDirection = "lent" | "borrowed";
export type LendingStatus = "open" | "settled";

export interface LendingRow {
  id: string;
  customer_id: string;
  direction: LendingDirection;
  person_name: string;
  amount_paise: number;
  entry_date: string;
  due_date: string | null;
  note: string | null;
  status: LendingStatus;
  settled_at: string | null;
  settled_date: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export const LENDING_COLUMNS =
  "id, customer_id, direction, person_name, amount_paise, entry_date, due_date, note, status, settled_at, settled_date, created_at, updated_at, deleted_at";

/** Text field limits, enforced on the server. */
export const LIMITS = {
  displayName: 60,
  email: 120,
  source: 80,
  client: 120,
  invoice: 60,
  note: 500,
  paymentMethod: 40,
  categoryName: 60,
  noteBody: 2000,
  recurringName: 100,
  personName: 80,
} as const;
