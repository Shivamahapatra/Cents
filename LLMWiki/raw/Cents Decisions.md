# Cents Decisions

Settled:
- Income = individual entries, not a monthly total
- Default buckets: Emergency Fund, Savings, Expenses
- Investments can be added later as an option
- Stack: Next.js, Supabase, Vercel
- Strictly private: two users only
- Khanak cannot create categories (assumed)
- Money model resolved in Phase 3 ([[Money Model]]): Total balance = opening balance + income received (amount minus TDS) - all spending.
- Savings is calculated, never logged.
- Emergency fund is an internal reserve within the total balance. Using it is flagged `from_emergency = true`; at month-end it is automatically topped back up from the main balance.
- Usable balance = total balance - emergency reserve.
- Balance floor basis can be set to either 'total' or 'usable' in settings.
- Opening balance and tracking start month are user-configurable in [[Phase 3 Notes|Settings]].
- Income has tax flag: `personal`, `business`, `unsure` (default `unsure`) matching transactions.
- Financial Year runs 1 April to 31 March (Asia/Kolkata timezone).
- `period_totals` database RPC is the single source of truth for financial year income and spending aggregation.
- Auditor has full read access to all books, change logs, and settings; write access is strictly limited to `ca_notes` (own notes).
- Owner cannot edit or delete notes written by the auditor; owner can change status (`open` <-> `resolved`) and post replies.

Parked:
- Per-bucket goal logic (limit vs minimum target)

Open:
- What columns Khanak wants in her Excel export (see [[CA Auditor Requirements]])
