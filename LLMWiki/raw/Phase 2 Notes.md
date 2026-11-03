# Phase 2 Notes: Logging Income and Spending

Implementation documentation for Phase 2 of Cents. Covers money formatting, category tree management, income logging, transaction tracking, optimistic concurrency, and audit history.

Related: [[Build Phases]], [[Security Checklist]], [[Phase 1 Data Model]], [[Phase 2 Manual Test Plan]], [[Cents Decisions]].

---

### What Was Built

1. **Shared Pure Utilities (`/App/lib/`)**:
   - `money.ts`: Integer paise math with zero floating-point arithmetic. `parseRupees` handles flexible input (commas, ₹ symbol, up to 2 decimal places) with a strict cap of ₹10,00,00,000 (10 crore). `formatRupees` formats with `en-IN` grouping (₹1,00,000 or ₹1,00,000.50).
   - `dates.ts`: Computes "today" and month boundaries strictly in `Asia/Kolkata` (IST) to ensure consistency when deployed on UTC server environments.
   - `categories.ts`: Transforms linear database rows into an active category hierarchy, computes depth, builds path strings (e.g., `Expenses › Subscriptions`), and restricts nesting to at most 3 levels.
   - `validation.ts`: Server-side input sanitization and validation with strict length constraints and control character removal.
   - Unit tests powered by `vitest` covering all utility logic with literal inputs only.

2. **Category Tree Management (`/categories`)**:
   - Visual nested tree representation supporting Emergency Fund, Savings, Expenses, and custom buckets up to 3 levels deep.
   - Admin controls: Add sub-bucket, add custom top-level bucket, one-tap add "Investments" bucket, rename, re-order (up/down sibling sorting), and archive (soft delete).
   - Children inherit their parent's kind (`emergency_fund`, `savings`, `expenses`, `investments`, `custom`).
   - The three seeded default buckets cannot be archived. Archived categories remain associated with historical transactions but are omitted from pickers.
   - Read-only tree inspection for Auditor with no editing controls.

3. **Income Logging (`/income`)**:
   - Monthly view (IST month selector, defaults to current month), newest first.
   - Fields: `entry_date`, `amount_paise`, `source`, `client`, `invoice_number`, `tds_paise`, `note`.
   - Client-side and server-side validation ensuring TDS does not exceed the total income amount.
   - Source suggestions populated dynamically from previously logged sources (no hardcoded presets).
   - Admin can view, add, edit, soft-delete, and restore entries, with a "Show deleted" toggle.
   - 10-second contextual Undo toast for deletes and creates.

4. **Spending / Outflow Logging (`/transactions`)**:
   - Monthly view with identical navigation and display hygiene as income.
   - Fields: `entry_date`, `amount_paise`, `category_id`, `note`, `payment_method`, `tax_flag` (`personal`, `business`, `unsure`).
   - Category tree path picker displaying full breadcrumbs. Archived categories cannot be chosen for new entries.
   - Payment method suggestions populated dynamically from previously logged methods.

5. **Quick Add Bottom Sheet (`components/EntryProvider.tsx`)**:
   - Mobile-first floating action button (`+`) accessible on every application route.
   - Bottom sheet drawer with a two-way toggle (Spend vs Income), decimal-numeric keypad support (`inputMode="decimal"`), autofocus, and high-contrast navy/black styling using Tailwind tokens.
   - Fast 3-tap workflow for logging common expenses.

6. **Concurrency Safety & Audit History**:
   - Optimistic concurrency control: Updates verify that `updated_at` matches the timestamp loaded on the client. If zero rows are affected, a conflict alert is presented with a one-click option to reload the latest version.
   - Read-only "History" disclosure panel on every row fetching change audit logs from `public.change_log`. Actors are resolved to friendly roles ("You" or "Auditor") rather than raw database UUIDs.
   - Default queries strictly filter out soft-deleted rows (`is("deleted_at", null)`).

7. **Role-Aware Authorization**:
   - Auditor account is strictly read-only: no `+` quick-add button, no edit/delete/archive buttons, and no sub-bucket creation controls.
   - Double-layered enforcement: UI hides controls, and Server Actions strictly enforce `requireAdmin()`, while the database RLS policies enforce access rules at the PostgreSQL layer.

---

### Decisions & Assumptions

- **Investments bucket**: Provided as a one-tap creation shortcut with kind `'investments'` if not already present.
- **Tax Flag**: Defaulted to `'unsure'` for all transactions to facilitate CA review in Phase 5.
- **Dynamic Suggestions**: Sources and payment methods are extracted via distinct queries over recent entries; if the ledger is empty, input fields remain clean free-text without synthetic placeholders.
- **Deleted Items View**: The "Show deleted" toggle is accessible only to Admin; when enabled, deleted entries display with strikethroughs and a clear amber tag.

