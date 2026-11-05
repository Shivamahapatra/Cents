# Phase 5A Manual Test Plan

Manual test protocol for verifying Phase 5A features across both user accounts: [[Sneha]] (Admin/Owner) and [[Khanak]] (Auditor).

## Prerequisites
- Both accounts created and provisioned with MFA (aal2) in Supabase.
- Migration `00005_auditor_support.sql` applied.
- Dev server or preview deployment running.

---

## Test Suite

### 1. Financial Year Midnight Boundary (IST)
- **Goal**: Verify that entries dated around the midnight transition between 31 March and 1 April are correctly partitioned into adjacent financial years.
- **Steps**:
  1. As Admin, log an income or transaction with date `2025-03-31`.
  2. Log a second entry with date `2025-04-01`.
  3. Navigate to `/ledger`.
  4. Select `FY 2024-25` from the FY filter dropdown. Confirm the `2025-03-31` entry appears and the `2025-04-01` entry is excluded.
  5. Select `FY 2025-26` from the dropdown. Confirm the `2025-04-01` entry appears and the `2025-03-31` entry is excluded.
- **Expected Result**: Precise allocation matching Indian financial year boundaries.

### 2. Income Tax Flag Logging & Editing
- **Goal**: Ensure the tax classification (`personal`, `business`, `unsure`) is captured, displayed, and modifiable for income entries.
- **Steps**:
  1. As Admin, navigate to `/income` and click **+ Add Income**.
  2. Verify the **Tax Classification** selector offers `Unsure (default)`, `Personal`, and `Business`.
  3. Create an income entry with `Business` selected.
  4. Confirm the entry displays a "Business" tag in the income table.
  5. Edit the income entry, switch the flag to `Personal`, and save.
  6. Confirm the entry updates and the tag reflects "Personal".
- **Expected Result**: Tax classification persists and displays correctly across views.

### 3. Ledger Filtering & Substring Search
- **Goal**: Verify combined ledger filtering by type, tax status, category hierarchy, and search sanitization.
- **Steps**:
  1. Open `/ledger`.
  2. Set Type filter to `Income`. Confirm only income vouchers appear.
  3. Set Type filter to `Spending`. Confirm only expense vouchers appear.
  4. Select a parent category that has sub-buckets. Confirm transactions logged under child categories appear in the filtered results.
  5. Enter special characters into search (e.g., `%`, `_`). Confirm no SQL errors occur and escaping operates safely.
  6. Filter by `Unsure` tax classification. Confirm all unclassified entries are isolated.
- **Expected Result**: Accurate, instantaneous client-side/server-side query filtering with zero errors.

### 4. Financial Year Summary Verification
- **Goal**: Confirm that `/summary` displays aggregated totals matching database calculations via `period_totals`.
- **Steps**:
  1. Navigate to `/summary`.
  2. Switch financial years using the dropdown.
  3. Verify that Net Income, Gross Income, Total Spending, and Net Savings match the sum of transactions for that period.
  4. Check the **Tax Classification Breakdown** table for correct segregation of Personal vs. Business expenses.
  5. If any entries have tax flag `unsure`, verify the **Items Marked 'Unsure'** banner appears with the exact count and total amount.
  6. Click the review link in the Unsure banner. Confirm it redirects to `/ledger` with `tax=unsure` pre-filtered.
- **Expected Result**: Financial metrics align with underlying data; Unsure deep link navigates seamlessly.

### 5. Notes Thread: Creation, Reply, and Status Toggle
- **Goal**: Test interactive remarks on vouchers.
- **Steps**:
  1. Sign in as [[Khanak]] (Auditor).
  2. Open `/ledger` and click **View** on an expense voucher.
  3. Scroll to the Notes section, type "Please provide GST invoice", and click **Post note**.
  4. Confirm the note appears with status `OPEN` and the author tagged as "You (Auditor)".
  5. Check the global navigation bar; confirm the `Notes` link displays a badge count increment.
  6. Sign in as [[Sneha]] (Admin).
  7. Navigate to `/notes` (Notes Inbox). Confirm Khanak's note appears under the `Open` tab.
  8. Click the entry to open the drawer. Click **Reply** and submit "Invoice uploaded to records".
  9. Click **Mark resolved**.
  10. Confirm the note status updates to `RESOLVED` and the open notes badge decrements.
- **Expected Result**: Real-time communication and status transitions function across both user sessions.

### 6. Security Definer & RLS Enforcements on Notes
- **Goal**: Verify that Admin cannot modify or delete notes written by Auditor.
- **Steps**:
  1. While signed in as [[Sneha]], open a voucher containing a note authored by [[Khanak]].
  2. Confirm there is NO **Edit** button and NO **Retract** button on Khanak's note.
  3. Attempting to invoke `updateNoteBody` or `deleteNote` server actions directly against Khanak's note ID returns an error and is blocked by the database trigger `ca_notes_owner_status_only`.
- **Expected Result**: Auditor's written statements remain untampered; owner can only toggle status or reply.

### 7. Read-Only Enforcement for Auditor
- **Goal**: Ensure the auditor cannot alter financial data.
- **Steps**:
  1. Sign in as [[Khanak]].
  2. Confirm the floating **+ Quick Add** button is hidden on all pages.
  3. Navigate to `/income` and `/transactions`. Confirm there are no Add, Edit, or Delete buttons.
  4. Navigate to `/categories`. Confirm the category tree is read-only (no add sub-bucket, rename, or archive buttons).
  5. Navigate to `/settings`. Confirm the page displays in read-only mode with no edit options.
- **Expected Result**: The application interface strictly reflects Khanak's read-only auditor permissions.

Related: [[Phase 5A Notes]], [[Auditor Guide]], [[CA Auditor Requirements]], [[Build Phases]]
