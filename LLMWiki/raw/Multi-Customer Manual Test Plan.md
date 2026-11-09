# Multi-Customer Manual Test Plan

This document outlines the step-by-step verification plan for testing multi-customer isolation, CA sharing, and permission boundaries across 4 distinct accounts.

See also: [[Adding a Friend]], [[Friend Guide]], [[Auditor Guide]], [[Security Checklist]].

---

## Test Accounts Setup

Set up 4 accounts in `public.allowed_users`:
1. **Customer A (Sneha)**: `role = 'customer'`, `display_name = 'Sneha'`
2. **Customer B (Friend 1)**: `role = 'customer'`, `display_name = 'Arjun'`, `share_with_ca = true`
3. **Customer C (Friend 2)**: `role = 'customer'`, `display_name = 'Meera'`, `share_with_ca = false`
4. **Auditor (Khanak)**: `role = 'auditor'`, `display_name = 'Khanak'`

---

## Test Scenarios

### Scenario 1: Customer Clean URLs & Isolation
1. **Log in as Arjun (Customer B)**:
   - Verify navigation links point to `/`, `/income`, `/transactions`, `/categories`, `/ledger`, `/summary`, `/notes`, `/settings`.
   - Add a custom category `"Guitar Lessons"`.
   - Record an income entry and an expense entry.
2. **Log in as Meera (Customer C)**:
   - Navigate to `/categories`. Verify `"Guitar Lessons"` is NOT visible (strict category isolation).
   - Navigate to `/ledger`. Verify Arjun's entries do NOT appear.
   - Navigate to `/` (Dashboard). Verify opening balance and totals reflect only Meera's settings.
3. **Direct URL Tampering Test**:
   - As Meera, attempt to query or navigate to any auditor routes: `/customers` or `/c/<Arjun_UUID>`.
   - Expected behavior: Immediately redirected to `/`.

---

## Scenario 2: Auditor Flow & Sharing Visibility
1. **Log in as Khanak (Auditor)**:
   - Landing page is `/customers`.
   - Verify the customer list displays **Arjun (Customer B)** because `share_with_ca = true`.
   - Verify **Meera (Customer C)** is **NOT** listed because `share_with_ca = false`.
2. **Auditor Inspecting Shared Customer**:
   - Click on Arjun. URL transitions to `/c/<Arjun_UUID>`.
   - Verify persistent banner indicates: *"Viewing ledger for Arjun (Read-only auditor view)"*.
   - Verify subpages `/c/<Arjun_UUID>/ledger`, `/summary`, `/income`, `/transactions`, `/categories`, `/settings` load correctly.
   - Verify all modification buttons (`+ Add Income`, `+ Add Expense`, `+ Add Category`, Edit Settings) are hidden.
3. **Auditor Accessing Unshared Customer**:
   - Manually type `/c/<Meera_UUID>` into the address bar.
   - Expected behavior: Page renders: *"This customer ledger is either not shared with you or does not exist."* with a return link to `/customers`.
   - Verify no hint is leaked as to whether Meera's account exists or not.
4. **Auditor Visiting Customer Clean URLs**:
   - Manually type `/` or `/income` or `/transactions`.
   - Expected behavior: Immediately redirected to `/customers`.

---

## Scenario 3: Revoking CA Access
1. **Log in as Arjun (Customer B)**:
   - Go to `/settings` > **Profile & Privacy**.
   - Toggle **"Share my ledger with the CA"** to OFF.
   - Save settings.
2. **Switch to Khanak (Auditor)**:
   - Refresh `/customers`.
   - Verify Arjun is no longer listed in `/customers`.
   - Try directly accessing `/c/<Arjun_UUID>`.
   - Expected behavior: Renders *"This customer ledger is either not shared with you or does not exist."*

---

## Scenario 4: CA Notes Workflow
1. **Re-enable Sharing for Arjun**:
   - Arjun toggles **"Share my ledger with the CA"** to ON. Confirmation modal appears explaining read-only access. Arjun confirms and saves.
2. **Khanak Leaves a Note**:
   - Khanak navigates to `/c/<Arjun_UUID>/ledger`.
   - Opens a transaction, clicks *"Add CA note"*, enters: *"Need receipt for tax deduction"*.
   - Note is saved with status `open`.
3. **Arjun Replies to Note**:
   - Arjun logs in and visits `/notes`.
   - Sees the note on his transaction.
   - Replies: *"Receipt uploaded to tax folder"*, changes status to `addressed`.
   - Note update succeeds. Arjun cannot delete or edit Khanak's note text.
4. **Cross-Tenant Note Injection Defense**:
   - Attempt to call `createNote` or `createReply` targeting an entry owned by Meera while logged in as Arjun or targeting an unshared customer as Khanak.
   - Database trigger and composite foreign key constraint reject the operation with an error.

