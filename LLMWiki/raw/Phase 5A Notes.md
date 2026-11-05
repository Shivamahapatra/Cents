# Phase 5A Notes

Phase 5A adds the auditor's review workspace, financial-year summaries, and two-way audit notes for [[Khanak]] (Auditor) and [[Sneha]] (Owner/Admin).

## Objectives
1. Provide a combined, chronological ledger (`/ledger`) uniting income and spending with 50-row pagination and comprehensive filtering.
2. Deliver financial-year summaries (`/summary`) powered directly by database RPC `period_totals`, classifying entries by tax flag (`personal`, `business`, `unsure`).
3. Implement interactive voucher notes (`ca_notes`), an audit inbox (`/notes`), and a dynamic open-queries counter badge.
4. Uphold strict role-level security: [[Khanak]] has complete read visibility and note-writing rights, but zero write or delete permissions on ledger records or categories. [[Sneha]] can resolve notes but cannot edit or delete notes written by the auditor.

## Database Additions (Migration 00005)
Migration `00005_auditor_support.sql` introduced:
1. **Income Tax Flag**:
   - Added `tax_flag text not null default 'unsure'` on `public.income`.
   - Constrained to `('personal', 'business', 'unsure')`.
   - Retains index `income_tax_flag_idx` on `(tax_flag)`.
2. **Aggregated Period Totals Function**:
   - `public.period_totals(p_from date, p_to date)` returning:
     - `entry_type text` ('income' | 'spending')
     - `tax_flag text`
     - `category_id uuid` (null for income)
     - `count bigint`
     - `total_gross_paise bigint`
     - `total_net_paise bigint`
   - Groups income by tax flag and spending by `(tax_flag, category_id)`.
   - Security definer with `search_path = public, auth`. Enforces `app_role() is not null` (both admin and auditor can execute).

## Core Components and Modules

### 1. Financial Year Utilities (`App/lib/financialYear.ts`)
- Indian Financial Year definition: 1 April to 31 March in `Asia/Kolkata` time.
- `fyOf(dateStr)`: Identifies the FY starting year for any ISO date or date-time string. Correctly allocates 31 March to the concluding year and 1 April to the new year.
- `fyLabel(fy)`: Formats standard Indian representation (e.g., `FY 2024-25`).
- `fyBounds(fy)`: Generates precise date strings: `{ from: 'YYYY-04-01', to: 'YYYY+1-03-31' }`.
- `listFys(trackingStartMonth, refDate)`: Computes selectable financial years spanning from tracking start to the present.

### 2. Combined Ledger (`/ledger`)
- Unifies `income` and `transactions` (spending) into a single chronological stream, sorted newest first.
- URL-driven filtering:
  - `type`: `all`, `income`, `spending`
  - `range`: Selected FY code or `custom` (`from`, `to`)
  - `tax`: `all`, `personal`, `business`, `unsure`
  - `category`: Category filter including all descendants resolved via recursive tree helper `getCategoryAndDescendantIds`.
  - `q`: Search description, remarks, or source with sanitized wildcard escaping (`escapeLikeWildcards`).
- Paginated at 50 items per page with Prev/Next controls and clear counts.
- Side drawer for inspecting voucher details, audit trail metadata, and inline [[NotesThread]].

### 3. Financial Year Summary (`/summary`)
- Single source of truth: queries database function `period_totals(p_from, p_to)`.
- Financial year selector with previous/next buttons.
- Summary metrics: Total Income (Net & Gross), Total Spending, and Net Savings.
- Breakdown by tax classification: Personal vs. Business breakdown for tax preparation.
- Category spend hierarchy: Aggregated totals mapped to full category paths (`Parent > Child`).
- **Unsure Review Banner**: Prominently highlights unclassified income and spending with a direct deep-link to `/ledger` filtered by `tax=unsure`, enabling quick resolution for CA filing.

### 4. CA Notes System (`App/lib/notes.ts`, `App/app/actions/notes.ts`, `NotesThread.tsx`)
- Threaded discussions attached directly to income or expense records.
- Notes Inbox (`/notes`) with Open, Resolved, and All status filters.
- Open notes count badge in the global navigation bar (`NavLinks.tsx`).
- Permission model enforced at client and database layers:
  - `canEditNote`: Author only.
  - `canDeleteNote`: Author only (soft delete via `deleted_at`).
  - `canChangeNoteStatus`: Note author OR admin can mark resolved or re-open.
  - Hard deletions and timestamp edits are forbidden by database triggers.

## Role-Based UX
- **Owner ([[Sneha]])**: Full control. Can create/edit/delete income and expenses, configure settings, and resolve audit notes.
- **Auditor ([[Khanak]])**: Read-only ledger view. Quick Add floating action button is hidden. Edit and Delete actions are hidden. Category creation is disabled. Can post notes and reply to threads.

Related: [[Build Phases]], [[CA Auditor Requirements]], [[Khanak]], [[Money Model]], [[Phase 5A Manual Test Plan]], [[Auditor Guide]]
