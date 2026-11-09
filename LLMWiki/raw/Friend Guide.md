# Friend Guide

Welcome to Cents! This guide explains how Cents works, how your money and privacy are protected, and how to use the app to track your finances.

See also: [[Adding a Friend]], [[Cents Overview]], [[Security Checklist]].

---

## 1. What is Cents?

Cents is a private, zero-tracking personal finance app designed to give you clarity and control over your money without surveillance, third-party analytics, or automatic bank syncing.

### Core Money Model
- **Opening Balance**: The total starting amount across all your bank accounts, cash, and wallets.
- **Income Received**: Money received (salary, freelancing, gifts, interest).
- **Spending**: Money you spend across your customizable expense categories.
- **Total Balance**: Calculated as `Opening Balance + Income - All Spending`.
- **Emergency Reserve**: A dedicated reserve (default ₹500) kept safe inside your balance. When you need it, you spend directly from it; Cents tops it back up automatically at month end.
- **Usable Balance**: `Total Balance - Emergency Reserve`. This is the money you can actually spend without touching your safety net.
- **Balance Floor Alert**: A custom warning threshold (e.g. ₹1,000) that warns you when your usable balance dips too low.

---

## 2. Navigating the App

When you log in, you will see a clean and distraction-free navigation bar:
- **Dashboard (`/`)**: View your usable balance, emergency reserve status, balance floor warnings, and current month summary.
- **Income (`/income`)**: Log salary, freelancing, and other inflows, flagging which ones are taxable.
- **Spending (`/transactions` or `/spending`)**: Record day-to-day expenses, assign them to categories, and optionally tag emergency spending.
- **Buckets (`/categories` or `/buckets`)**: Organize your expenses into custom hierarchical buckets (up to 3 levels deep).
- **Ledger (`/ledger`)**: Complete chronological ledger of every inflow and outflow, with filtering by month, search terms, and category.
- **Summary (`/summary`)**: Financial-year totals, quarterly breakdowns, and category rollups for tax planning.
- **Notes (`/notes`)**: Review queries, tax guidance, and notes exchanged with Khanak (the CA auditor).
- **Settings (`/settings`)**: Adjust your opening balance, emergency reserve amount, balance floor, profile display name, and CA sharing preferences.

---

## 3. Privacy & The CA Sharing Toggle

Your financial records are strictly isolated.

### Can Other Customers See My Data?
**No.** Every customer has an isolated account. Row Level Security in Postgres ensures that you can only read and write your own records. No customer can ever see another customer's income, expenses, categories, or notes.

### What About the CA (Auditor)?
Khanak is our chartered accountant / auditor preparing records for tax filings.
- In **Settings** (`/settings`), under **Profile & Privacy**, there is an option: **"Share my ledger with the CA"**.
- This is **disabled by default**.
- When **enabled**, Khanak gets read-only access to your ledger, income, spending, and financial-year summary so she can verify your tax deductions, classify expenses, and leave helpful review notes for you.
- Khanak **can never edit or delete** your transactions, categories, or settings.
- You can turn this toggle off at any time. The moment you disable it, Khanak immediately loses all access to your records.

### Technical Transparency
Sneha is the technical administrator and database owner of the Supabase project hosting Cents. While application permissions strictly segment data by account, Sneha has administrative access to the underlying cloud database infrastructure. Cents stores no bank account numbers, passwords, card numbers, or live credentials.

### Biometric Convenience & Password Managers
Friends who want biometric convenience can keep their Cents password (and optionally the authenticator code) in a password manager unlocked by Face ID or fingerprint, with the trade-off that storing both in one manager makes it a single lock.

