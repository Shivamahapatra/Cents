# Cents Decisions

Settled:
- Income = individual entries, not a monthly total.
- Default buckets: Emergency Fund, Savings, Expenses.
- Investments can be added later as an option.
- Stack: Next.js, Supabase, Vercel.
- Multi-customer platform model (Phase M2):
  - Supported roles: `'customer'` (multi-tenant accounts) and `'auditor'` (Khanak).
  - The legacy role `'admin'` is completely removed.
  - Strict tenant isolation: every customer's data is isolated via `customer_id` and PostgreSQL RLS.
  - CA sharing model: customers explicitly control sharing via `share_with_ca` toggle in Settings.
  - Auditor access is conditional on `share_with_ca = true`. Non-shared customers are completely invisible to the auditor.
  - URL routing: Clean URLs for customers (`/`, `/income`, `/transactions`, `/spending`, `/categories`, `/buckets`, `/ledger`, `/summary`, `/notes`, `/settings`); customer directory (`/customers`) and customer workspaces (`/c/[customerId]/...`) for auditor.
- Money model resolved in Phase 3 ([[Money Model]]):
  - Total balance = opening balance + income received (amount minus TDS) - all spending.
  - Savings is calculated (`income - expenses`), never logged.
  - Emergency fund is an internal reserve within the total balance. Using it is flagged `from_emergency = true`; at month-end it is automatically topped back up from the main balance.
  - Usable balance = total balance - emergency reserve.
  - Balance floor basis can be set to either 'total' or 'usable' in settings.
  - Opening balance and tracking start month are user-configurable in Settings.
- Income tax flag: `personal`, `business`, `unsure` (default `unsure`) matching transactions.
- Financial Year runs 1 April to 31 March (Asia/Kolkata timezone).
- `period_totals` database RPC is the single source of truth for financial year income and spending aggregation.
- Auditor has full read access to shared customer books, change logs, and settings; write access is strictly limited to `ca_notes` (own notes).
- Customers cannot edit or delete notes written by the auditor; customers can change status (`open` <-> `addressed` <-> `dismissed`) and post replies.
- Phase 6 Data Rights & Export architecture:
  - Excel workbook export uses `exceljs` with `uuid: "^11.1.1"` override for zero production vulnerabilities.
  - Centralized column configuration (`App/lib/exportColumns.ts`) generates 6 sheets: Info, Summary, Income, Spending, Notes, Buckets.
  - Spreadsheet Formula Injection Defense: strings starting with `=`, `+`, `-`, `@`, `\t`, `\r` are prefixed with `'` and written as explicit strings.
  - 2-decimal rupee precision rendered numerically without floating point precision issues.
  - Full customer data JSON dump available on demand under Settings.
  - Export auditing: every export is recorded in `export_log` via security definer RPC `log_export` and visible to the customer.
  - Privacy Notice: plain-language policy at `/privacy` with mandatory first-login blocking agreement gate.
  - Operations & Data Removal: manual procedures via SQL Editor for customer deletion and test data wiping ([[Removing a Customer]], [[Backups]], [[Go-Live Checklist]]).

Parked:
- Per-bucket goal logic (limit vs minimum target)
- Automatic data entry / bank scraping (explicitly deferred)
