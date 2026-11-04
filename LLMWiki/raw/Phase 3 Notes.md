# Phase 3 Notes

Phase 3 implements settings, the dashboard, emergency fund tracking, and balance floor alerting in Cents, formalizing the [[Money Model]].

---

## 1. Schema & Migration 00004

- **Migration**: `App/supabase/migrations/00004_emergency_fund_and_balance.sql`
- **Columns Added**:
  - `transactions.from_emergency` (`boolean not null default false`)
  - `settings.emergency_target_paise` (`bigint not null default 50000 check (emergency_target_paise >= 0)`)
  - `settings.floor_basis` (`text not null default 'total' check (floor_basis in ('total', 'usable'))`)
  - `settings.tracking_start_month` (`date check (tracking_start_month is null or extract(day from tracking_start_month) = 1)`)
- **Trigger `trg_guard_transaction_rules`**:
  - Blocks logging against calculated categories (`savings` and `emergency_fund`).
  - Limits cumulative `from_emergency` spending in each month to `emergency_target_paise`.
  - Serializes updates with row lock on `settings`.
- **Function `balance_summary(p_month date, p_today date default null)`**:
  - Returns 18 columns for the queried month.
  - Returns 0 rows if tracking is unconfigured or prior to tracking start month.
  - The Next.js app calls this function directly without passing `p_today`.

---

## 2. Application Architecture

1. **Settings (`/settings`)**:
   - Server Component (`page.tsx`) queries `settings` row `id = 1` and checks if any ledger records exist via `checkLedgerEntriesExist()`.
   - Client Component (`SettingsForm.tsx`) allows Admin (Sneha) to edit settings with optimistic concurrency (`updated_at`).
   - If ledger entries already exist and the user changes `opening_balance` or `tracking_start_month`, an inline warning banner is displayed.
   - Auditor (Khanak) receives a dedicated read-only summary view with all editing controls suppressed.

2. **Dashboard (`/`)**:
   - Single source of truth: calls `supabase.rpc('balance_summary', { p_month: 'YYYY-MM-01' })`.
   - Never recomputes balances or savings in TypeScript.
   - Displays:
     - Month navigation with `MonthNav`.
     - Alert banner for balance floor:
       - `breach`: Red border, 🚨 icon, text with exact shortage and floor amount.
       - `warning`: Amber border, ⚠ icon, text with safe-to-spend amount and warning buffer.
       - `ok`: Calm border, 🛡 icon, safe-to-spend margin.
     - Total Balance and Usable Balance comparison cards.
     - Emergency Fund card with progress bar, available reserve, and refill notification.
     - Quick "Use emergency fund" action button opening the spend drawer in emergency mode.
     - Monthly Flow & Savings breakdown (Income received, Regular spending, Emergency spending, Projected savings, Refill due, Savings after refill).
     - Empty states for unconfigured start month (with call-to-action to `/settings`) and pre-tracking historical months.

3. **Entry UI Updates**:
   - Spend drawer includes "Paid from emergency fund" checkbox with real-time remaining reserve indicator.
   - Income drawer labels amount as "Amount (gross, ₹)" and "TDS withheld by client (₹)", noting that balance counts net cash received.
   - Category tree marks `savings` and `emergency_fund` with `Calculated, not logged` badge and blocks sub-bucket creation under them.
   - Category picker in spend drawer filters out calculated categories by default.
   - Entry list displays "Received: ₹X" on income rows and `🚨 Emergency fund` badge on emergency spending rows.

---

Related: [[Build Phases]], [[Money Model]], [[Phase 3 Manual Test Plan]], [[Balance Floor]]

