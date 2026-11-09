/**
 * Column definitions and field extractors for Cents Excel exports.
 * All workbook columns are centralized here so column orders, headers,
 * and formats can be modified in a single location.
 */

export interface ExportColumn<T> {
  header: string;
  key: string;
  width: number;
  format?: "currency" | "date" | "datetime" | "number" | "text";
  getValue: (item: T) => string | number | boolean | null | undefined;
}

export interface IncomeExportItem {
  id: string;
  entry_date: string;
  amount_paise: number;
  tds_paise: number;
  source: string;
  client: string | null;
  invoice_number: string | null;
  tax_flag: string;
  note: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  notes_count: number;
}

export interface SpendingExportItem {
  id: string;
  entry_date: string;
  amount_paise: number;
  category_path: string;
  tax_flag: string;
  from_emergency: boolean;
  payment_method: string | null;
  note: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  notes_count: number;
}

export interface NoteExportItem {
  id: string;
  created_at: string;
  target_type: "Income" | "Spending";
  target_date: string;
  target_amount_paise: number;
  author_label: "Customer" | "Auditor";
  body: string;
  status: string;
  reply_to: string;
}

export interface BucketExportItem {
  id: string;
  name: string;
  path: string;
  kind_label: string;
  status: string;
  sort_order: number;
}

export const INCOME_EXPORT_COLUMNS: ExportColumn<IncomeExportItem>[] = [
  { header: "Date", key: "entry_date", width: 14, format: "date", getValue: (i) => i.entry_date },
  { header: "Gross (₹)", key: "gross_rupees", width: 16, format: "currency", getValue: (i) => i.amount_paise },
  { header: "TDS withheld (₹)", key: "tds_rupees", width: 18, format: "currency", getValue: (i) => i.tds_paise },
  { header: "Received (₹)", key: "received_rupees", width: 16, format: "currency", getValue: (i) => i.amount_paise - i.tds_paise },
  { header: "Source", key: "source", width: 22, format: "text", getValue: (i) => i.source },
  { header: "Client", key: "client", width: 20, format: "text", getValue: (i) => i.client ?? "—" },
  { header: "Invoice number", key: "invoice_number", width: 18, format: "text", getValue: (i) => i.invoice_number ?? "—" },
  { header: "Tax flag", key: "tax_flag", width: 14, format: "text", getValue: (i) => i.tax_flag.charAt(0).toUpperCase() + i.tax_flag.slice(1) },
  { header: "Note", key: "note", width: 30, format: "text", getValue: (i) => i.note ?? "" },
  { header: "Status", key: "status", width: 22, format: "text", getValue: (i) => i.deleted_at ? `Deleted on ${i.deleted_at.slice(0, 10)}` : "Active" },
  { header: "Created at", key: "created_at", width: 22, format: "datetime", getValue: (i) => i.created_at },
  { header: "Last changed at", key: "updated_at", width: 22, format: "datetime", getValue: (i) => i.updated_at },
  { header: "Number of notes", key: "notes_count", width: 16, format: "number", getValue: (i) => i.notes_count },
  { header: "Entry ID", key: "id", width: 38, format: "text", getValue: (i) => i.id },
];

export const SPENDING_EXPORT_COLUMNS: ExportColumn<SpendingExportItem>[] = [
  { header: "Date", key: "entry_date", width: 14, format: "date", getValue: (s) => s.entry_date },
  { header: "Amount (₹)", key: "amount_rupees", width: 16, format: "currency", getValue: (s) => s.amount_paise },
  { header: "Category", key: "category_path", width: 28, format: "text", getValue: (s) => s.category_path },
  { header: "Tax flag", key: "tax_flag", width: 14, format: "text", getValue: (s) => s.tax_flag.charAt(0).toUpperCase() + s.tax_flag.slice(1) },
  { header: "Paid from emergency fund", key: "from_emergency", width: 25, format: "text", getValue: (s) => s.from_emergency ? "Yes" : "No" },
  { header: "Payment method", key: "payment_method", width: 20, format: "text", getValue: (s) => s.payment_method ?? "—" },
  { header: "Note", key: "note", width: 30, format: "text", getValue: (s) => s.note ?? "" },
  { header: "Status", key: "status", width: 22, format: "text", getValue: (s) => s.deleted_at ? `Deleted on ${s.deleted_at.slice(0, 10)}` : "Active" },
  { header: "Created at", key: "created_at", width: 22, format: "datetime", getValue: (s) => s.created_at },
  { header: "Last changed at", key: "updated_at", width: 22, format: "datetime", getValue: (s) => s.updated_at },
  { header: "Number of notes", key: "notes_count", width: 16, format: "number", getValue: (s) => s.notes_count },
  { header: "Entry ID", key: "id", width: 38, format: "text", getValue: (s) => s.id },
];

export const NOTES_EXPORT_COLUMNS: ExportColumn<NoteExportItem>[] = [
  { header: "Note date", key: "created_at", width: 22, format: "datetime", getValue: (n) => n.created_at },
  { header: "Entry type", key: "target_type", width: 14, format: "text", getValue: (n) => n.target_type },
  { header: "Entry date", key: "target_date", width: 14, format: "date", getValue: (n) => n.target_date },
  { header: "Entry amount (₹)", key: "target_amount_rupees", width: 18, format: "currency", getValue: (n) => n.target_amount_paise },
  { header: "Author", key: "author_label", width: 14, format: "text", getValue: (n) => n.author_label },
  { header: "Note text", key: "body", width: 40, format: "text", getValue: (n) => n.body },
  { header: "Status", key: "status", width: 14, format: "text", getValue: (n) => n.status.charAt(0).toUpperCase() + n.status.slice(1) },
  { header: "Reply to", key: "reply_to", width: 24, format: "text", getValue: (n) => n.reply_to },
];

export const BUCKETS_EXPORT_COLUMNS: ExportColumn<BucketExportItem>[] = [
  { header: "Name", key: "name", width: 22, format: "text", getValue: (b) => b.name },
  { header: "Path", key: "path", width: 32, format: "text", getValue: (b) => b.path },
  { header: "Type", key: "kind_label", width: 18, format: "text", getValue: (b) => b.kind_label },
  { header: "Status", key: "status", width: 22, format: "text", getValue: (b) => b.status },
  { header: "Sort order", key: "sort_order", width: 12, format: "number", getValue: (b) => b.sort_order },
];

