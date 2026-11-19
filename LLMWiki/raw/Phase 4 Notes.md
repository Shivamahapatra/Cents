# Phase 4 Notes

Phase 4 implements monthly bucket goals and in-app red/amber breach alerts in Cents while preserving multi-customer isolation and immutable month-by-month history.

Related: [[Build Phases]], [[Phase 4 Manual Test Plan]], [[Money Model]], [[Balance Floor]], [[Security Checklist]]

---

## 1. Schema & Migration `00009_goals_and_alerts.sql`

- **Migration**: `App/supabase/migrations/00009_goals_and_alerts.sql`
- **Goal Type Alignment**:
  - Dropped `goals_goal_type_check` (`('max', 'min')`) and replaced it with `goals_goal_type_check` (`('limit', 'target')`, default `'limit'`).
- **Unique Index**:
  - `goals_unique_active_per_month` enforces at most one active (`deleted_at is null`) goal row per `(customer_id, category_id, month)`.
- **Database Guard Trigger (`trg_guard_goal_rules` -> `guard_goal_rules()`)**:
  - Blocks goals on auto-calculated buckets (`savings`, `emergency_fund`).
  - Locks `category_id` and `month` on updates (write-once fields).
  - Enforces **next-month onwards (`Asia/Kolkata`)**: rejects inserts, updates, or soft-deletes where `month <= current IST month` so past and current months' goal history can never be rewritten.
- **SQL Aggregate RPC (`month_category_spend(p_month, p_customer_id)`)**:
  - `SECURITY INVOKER` stable function grouped by `category_id` for `[p_month_start, next_month_start)`.
  - Separates `regular_spend_paise` (`from_emergency = false`) from `emergency_spend_paise` (`from_emergency = true`) and respects RLS (`own_customer` / `ca_can_view`).

---

## 2. Effective-Month Carry-Forward & Tombstone Suppression

Implemented centrally in `App/lib/goals.ts`:

- **Effective Start Month**: A goal row at `month` (`YYYY-MM`) applies to `month` and carries forward to all future months until superseded by a newer goal row in a later month.
- **Clearing an Inherited Goal (`limit_paise = 0` Tombstone)**:
  - If a customer clears a goal that only existed for next month (`<= currentMonth` had no active goal), the next-month row is soft-deleted (`deleted_at`).
  - If an older goal (`<= currentMonth`) was carrying forward, `clearNextMonthGoal()` writes a `limit_paise = 0` tombstone at `nextMonth` so past/current months retain their historical goal while `nextMonth` onwards resolves to no goal (`null`).
  - `isGoalTombstone()` and `filterVisibleGoals()` ensure `limit_paise = 0` tombstones **never** appear in the Buckets UI, Dashboard goal cards, Red/Amber Alerts, Auditor views, or `/export/full-data` JSON exports.

---

## 3. Alert Thresholds & Edge Cases

- **Hierarchy Rollup**: Bucket spending sums non-deleted regular spending across the bucket and all descendant sub-buckets (`getCategoryAndDescendantIds`), including transactions logged to archived child buckets within that month.
- **Emergency-Fund Spending Exclusion**: Transactions flagged `from_emergency = true` do **not** count toward bucket limits or targets; when present in that bucket tree, dashboard cards display a `+ ₹X spent from emergency reserve (excluded from bucket goal)` footnote.
- **Goal Statuses (`"limit"` vs `"target"`)**:
  - **`limit`** (alert when spending goes over):
    - `breach`: `spent_paise > limit_paise` (glowing red alert banner + red card with exact rupee overage).
    - `warning`: `spent_paise * 100 >= limit_paise * 80` and `<= limit_paise` (amber warning state at 80%+).
    - `ok`: `< 80%`.
  - **`target`** (alert when the month ends below target):
    - Open month (`month >= currentMonthIST`): stays `"ok"` in-progress (`Target achieved` when `>= 100%`).
    - Closed month (`month < currentMonthIST`): `"breach"` when `spent_paise < limit_paise`, `"ok"` when `>= limit_paise`.
- **In-App Only**: No emails, push notifications, or third-party trackers.

---

## 4. UI & Export Integration

- **Buckets Screen (`CategoryTree.tsx`, `/categories`, `/c/[customerId]/categories`)**: Restyled to the Stitch Midnight palette with current/next-month goal badges and customer-only inline goal editing (`setNextMonthGoal` / `clearNextMonthGoal`). Auditor view is strictly read-only.
- **Customer Dashboard (`/`) & Auditor Client Overview (`/c/[customerId]`)**: Fetch `categories`, `goals`, and `month_category_spend` inside the existing `Promise.all`; render `GoalBreachBanner` alongside the safety-floor banner and `GoalsProgressSection` cards (honouring `Hide Figures`).
- **Full JSON Export (`/export/full-data`)**: Includes `goals` filtered via `filterVisibleGoals` (tombstones excluded).
