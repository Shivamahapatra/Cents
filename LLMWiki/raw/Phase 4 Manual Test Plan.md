# Phase 4 Manual Test Plan

Manual verification steps for bucket goals, next-month effective dating, red/amber alerts, emergency-fund exclusion, auditor RLS isolation, and full JSON data export.

Related: [[Phase 4 Notes]], [[Build Phases]], [[Security Checklist]], [[Multi-Customer Manual Test Plan]]

---

## Prerequisites
- Migration `00009_goals_and_alerts.sql` applied in Supabase.
- Customer account logged in with MFA (`aal2`) and `tracking_start_month` configured in `/settings`.
- Auditor account (Khanak) configured with MFA (`aal2`).

---

## Test Scenarios

### 1. Setting a Next-Month Goal & Protecting Current Month History
1. Open `/categories` (or `/buckets`) as Customer.
2. Verify `Savings` and `Emergency Fund` display `Calculated automatically` with **no** `+ Goal` button.
3. Under `Expenses`, open or create a sub-bucket (e.g. `Swiggy`) and click `+ Goal`.
4. Verify the form explicitly states it applies **from next month onwards** and defaults to `Spending Limit (alert if over)`.
5. Try entering `0` or `-100` &rarr; verify validation error rejects it cleanly.
6. Enter `2,000` and click `Save Goal`.
7. Verify the bucket shows `From <Next Month>: ₹2,000 limit`.
8. Open `/` (Dashboard for **current month**) &rarr; verify no `Swiggy` goal card appears in the current month, and the Goals empty-state card offers `1 bucket goal is scheduled starting <Next Month>` with a `Preview <Next Month> →` link.
9. Click `Preview <Next Month> →` &rarr; verify the `Swiggy` goal card appears for next month at `₹0 of ₹2,000 limit`.

### 2. Hierarchy Rollup, 80% Amber Warning & Glowing Red Breach
*(Test in the effective month or using an existing goal from a prior month if present.)*
1. On a spending bucket with a `₹2,000` `limit` (e.g. parent `Food` covering child `Swiggy`):
   - Log a `₹1,600` regular spend under `Swiggy`.
   - On Dashboard `/`, verify parent `Food` card shows `₹1,600 of ₹2,000 limit`, `⚠ 80% used`, amber border, and `₹400 remaining before limit`.
2. Log another `₹500` regular spend under `Swiggy` (total `₹2,100`):
   - On Dashboard `/`, verify **both** the top `GoalBreachBanner` (`🚨 1 Bucket Goal Breached` + `Red Alert` badge + exact `₹100 over`) and the `Food` goal card (`🚨 ₹100 over`, glowing red border, full progress bar) appear.
3. Click `Hide Figures` on Dashboard &rarr; verify both the top red banner and bucket goal cards mask rupee amounts as `••••••`.
4. Soft-delete the `₹500` transaction in `/ledger` &rarr; return to `/` and verify the red breach alert disappears and returns to `⚠ 80% used`.

### 3. Emergency-Fund Exclusion & Footnote
1. While `Food` is at `₹1,600` regular spend (`₹2,000` limit):
   - Log a `₹500` spend in `Food` checked **Paid from emergency fund**.
2. Open `/` &rarr; verify `Food` **still shows `₹1,600 of ₹2,000` (`⚠ 80% used`)** and does **not** breach `₹2,000`.
3. Verify the amber footnote appears on the `Food` card: `+ ₹500 spent from emergency reserve (excluded from bucket goal)`.

### 4. Monthly Target Goal (`goal_type = 'target'`)
1. Set a `target` goal of `₹5,000` on `Investments` starting next month.
2. In an open month with `₹3,000` logged: verify status stays calm (`✓ 60% of target` / `₹2,000 remaining to reach target`) and does **not** fire a red alert mid-month.
3. When viewing a closed past month where `< ₹5,000` was logged under an active target goal, verify the red breach alert triggers (`🚨 ₹X below`).

### 5. Clearing an Inherited Goal & Tombstone Suppression
1. When a goal carries forward from `<= currentMonth`, click `Edit Goal` on that bucket in `/categories` and click `Remove Goal from <Next Month>`.
2. Verify `/categories` shows `Ends after <Current Month>` without showing any `₹0` goal badge.
3. Preview `<Next Month>` on `/` &rarr; verify the bucket goal card no longer appears (never shows a `₹0` goal or red breach).
4. In `/settings`, download `Full JSON Data` &rarr; inspect the `goals` array and verify **no** `limit_paise: 0` tombstone row appears in the JSON export.

### 6. Auditor Read-Only & Sharing Isolation
1. With Customer's `share_with_ca = false`: log in as Khanak (`auditor`), attempt to navigate to `/c/<customerId>` or `/c/<customerId>/categories` &rarr; verify no goals or spending totals appear.
2. Enable `share_with_ca = true` for the customer, then inspect `/c/<customerId>` and `/c/<customerId>/categories` as Khanak:
   - Verify bucket goal cards and red alert banners appear accurately.
   - Verify there are **no** `+ Goal`, `Edit Goal`, `Save Goal`, or `Remove Goal` buttons anywhere in Khanak's workspace.
