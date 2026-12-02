# Money Model

The Cents money model resolves how balance, emergency funds, savings, and the balance floor interact in real-world tracking. It is formalized in database migration `00004_emergency_fund_and_balance.sql` and the SQL function `balance_summary(p_month date, p_today date)`.

---

## 1. Core Principles

1. **Total Balance & Month-Over-Month Carry-Over**:
   $$\text{Closing Balance}(N) = \text{Opening Balance}(N) + \sum (\text{Month } N \text{ Net Income}) - \sum \text{Month } N \text{ All Spending}$$
   $$\text{Opening Balance}(N+1) = \text{Closing Balance}(N)$$
   - Initial opening balance for the `tracking_start_month` is configured in `settings`.
   - For every subsequent month $N+1$, `month_opening_paise` is computed dynamically by `balance_summary` from all prior-month entries (`[tracking_start_month, v_start)`) rather than storing a mutable snapshot that could drift when past entries are edited.
   - Negative closing balances carry over as negative opening balances (shown in red with an explicit warning badge, never color alone).
   - Every transaction and income entry stays strictly in its own `entry_date` month with no double-counting.
   - Income counts only the cash actually received into the account (Gross minus TDS withheld by the client).
   - ALL spending (regular and emergency) reduces the total balance as it happens.

2. **Emergency Fund as an Internal Reserve**:
   - The emergency fund is NOT a separate bank account. It is an internal reserve (default target: ₹500, configurable) kept inside the total balance.
   - Using the emergency fund is logged as a standard spend flagged with `from_emergency = true`.
   - The active reserve during an open month is:
     $$\text{Reserve} = \max(\text{Emergency Target} - \text{Month Emergency Spend}, 0)$$
   - At month-end, the emergency fund reserve automatically resets / tops back up to the target from the main balance. No button click or artificial transfer record is logged.

3. **Usable Balance**:
   $$\text{Usable Balance} = \text{Total Balance} - \text{Active Reserve}$$
   - Represents the money safe to spend on discretionary/lifestyle expenses without dipping into the emergency buffer.

4. **Savings is Calculated, Never Logged**:
   - Money is never "spent" to savings. Savings is the residue of income minus spending.
   - In the tracking start month, the initial emergency fund target is set aside from savings:
     $$\text{Initial Month Funding} = \text{Emergency Target}$$
   - Projected savings during the month:
     $$\text{Projected Savings} = \text{Month Income} - \text{Month Regular Spend} - \text{Initial Funding}$$
   - Savings after month-end refill:
     $$\text{Savings After Refill} = \text{Projected Savings} - \text{Month Emergency Spend}$$

5. **Balance Floor Alerts**:
   - Configurable in `settings`:
     - `balance_floor_paise` (default ₹15,000)
     - `warning_buffer_paise` (default ₹5,000)
     - `floor_basis`: `'total'` or `'usable'`
   - Evaluated balance:
     $$\text{Floor Balance} = \begin{cases} \text{Usable Balance} & \text{if floor\_basis = 'usable'} \\ \text{Total Balance} & \text{if floor\_basis = 'total'} \end{cases}$$
   - Status states:
     - **Breach (Red Alert)**: $\text{Floor Balance} < \text{Balance Floor}$
     - **Warning (Amber Alert)**: $\text{Floor Balance} < \text{Balance Floor} + \text{Warning Buffer}$
     - **OK (Calm)**: $\text{Floor Balance} \ge \text{Balance Floor} + \text{Warning Buffer}$
   - Red alerts must always feature an icon, explicit text, and distance ("₹X below floor"), never color alone.

---

## 2. Sneha's Worked Example

- **Initial State**:
  - Opening Balance: ₹10,000
  - Emergency Fund Target: ₹500
  - Tracking Start Month: November 2026

- **Step 1: Normal Inflow and Outflow**
  - Income received: ₹10,000
  - Regular spending: ₹5,000
  - $\text{Total Balance} = 10,000 + 10,000 - 5,000 = \text{₹}15,000$
  - $\text{Reserve} = \text{₹}500$
  - $\text{Usable Balance} = 15,000 - 500 = \text{₹}14,500$
  - $\text{Initial Reserve Funding} = \text{₹}500$
  - $\text{Projected Savings} = 10,000 - 5,000 - 500 = \text{₹}4,500$

- **Step 2: Spend ₹200 from Emergency Fund**
  - Emergency spend: ₹200 (`from_emergency = true`)
  - $\text{Total Balance} = 15,000 - 200 = \text{₹}14,800$ (cash left the bank account)
  - $\text{Reserve Remaining} = 500 - 200 = \text{₹}300$
  - $\text{Usable Balance} = 14,800 - 300 = \text{₹}14,500$ (unaffected, since the spend came from reserve)
  - $\text{Projected Savings} = \text{₹}4,500$
  - $\text{Refill Due at Month End} = \text{₹}200$
  - $\text{Savings After Refill} = 4,500 - 200 = \text{₹}4,300$

- **Step 3: Month Closes and New Month Begins**
  - Emergency reserve automatically resets to full target: ₹500
  - $\text{Total Balance} = \text{₹}14,800$ (unaltered)
  - $\text{Usable Balance} = 14,800 - 500 = \text{₹}14,300$ (refill absorbed from main balance)

---

## 3. Database Rules Enforced by Postgres

1. **Trigger `trg_guard_transaction_rules`**:
   - Cannot insert or assign a transaction to `savings` or `emergency_fund` categories (raises exception: *"Savings and Emergency Fund are calculated for you, not logged. Choose a spending category."*).
   - In any given month, total active emergency spending cannot exceed `emergency_target_paise`. Attempts to exceed the remaining reserve raise an exception (*"Only ₹X is left in the emergency fund for that month. Log the rest as a normal spend."*).
   - Concurrency lock: acquires `SELECT ... FOR UPDATE` on `settings` (id=1) during emergency spend validation to prevent race conditions.

2. **RPC `balance_summary(p_month date, p_customer_id uuid default null, p_today date default null)`** (updated in `00006_multi_customer.sql` and `00014_month_opening_carryover.sql`):
   - Sole source of truth for the dashboard (`App/lib/balance.ts` provides a pre-`00014` algebraic fallback and unit tests).
   - `security invoker`: respects RLS policies for authenticated sessions (`REVOKE ALL` from `public, anon`; `GRANT EXECUTE` to `authenticated`).
   - Returns `month_opening_paise` alongside `total_paise`, `reserve_paise`, and `usable_paise`.
   - Returns 0 rows if `tracking_start_month` is unconfigured or if queried month is prior to tracking start.

---

Related: [[Build Phases]], [[Phase 3 Notes]], [[Balance Floor]], [[Cents Decisions]]

