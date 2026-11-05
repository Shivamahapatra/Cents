# Auditor Guide

A reference guide for [[Khanak]], Auditor preparing for CA examination and financial review.

## Overview
Cents is designed to give you complete visibility into the financial records, receipts, and tax categorizations maintained by [[Sneha]].

As the Auditor, your account has:
- Complete read access to all income vouchers, spending transactions, category trees, settings, and change histories.
- Interactive audit notes capabilities: you can attach remarks, questions, or clarification requests to any entry.
- A financial-year summary view structured around Indian income tax preparation (1 April to 31 March).

## Logging In
1. Navigate to the Cents web application.
2. Sign in with your registered email and password.
3. Complete the two-factor authentication (MFA TOTP) prompt using your authenticator app.
4. Your role is recognized as `auditor`, tailoring the interface for audit review.

## Navigating the Application

### 1. Combined Ledger (`/ledger`)
- Access the chronological ledger listing every income and spending transaction.
- **Filters**:
  - **Type**: Toggle between `All`, `Income`, and `Spending`.
  - **Financial Year / Range**: Filter by standard Indian financial years (e.g., `FY 2024-25`) or select a custom date window.
  - **Tax Classification**: Filter by `Personal`, `Business`, or `Unsure`.
  - **Category**: Filter by any top-level bucket or sub-bucket. Choosing a parent bucket automatically includes all its sub-categories.
  - **Search**: Search by description, merchant, remarks, or income source.
- **Reviewing Details**: Click **View** on any entry to open the detail panel displaying full metadata, timestamps, and previous revisions.

### 2. Financial Year Summary (`/summary`)
- Review financial-year performance and tax breakdowns:
  - **Total Net Income**: Net earnings received across all sources.
  - **Gross Income & TDS**: Gross earnings and tax deducted at source.
  - **Total Spending**: Complete operational and personal expenditures.
  - **Net Savings**: Net income minus total spending.
- **Tax Classification Summary**: Grouped breakdown of Business vs. Personal spending and income.
- **Items Marked 'Unsure'**: A dedicated alert section highlighting transactions flagged as unsure. Click the link to jump directly to those entries in the ledger to review or query them.
- **Spending by Category**: Detailed hierarchical breakdown showing totals per category path.

### 3. CA Notes & Queries (`/notes`)
- You can leave notes directly on any voucher via the **View** drawer in the Ledger or on the Income/Transactions lists.
- Use notes to ask for supporting receipts, question business tax justifications, or request invoice details.
- Track all queries across the entire ledger using the **Notes Inbox** (`/notes`).
  - **Open**: Notes awaiting response or clarification.
  - **Resolved**: Closed audit points.
  - **All**: Complete conversation history.
- The top navigation bar displays a live badge indicating the number of open notes.

## Permissions & Data Security
- **Read-Only Ledger**: You cannot alter, delete, or create financial entries or categories. Add/Edit/Delete actions are intentionally hidden.
- **Authorship Control**: You have full control over your own notes (you can edit or retract remarks you posted).
- **Protection of Audit Notes**: The system prohibits [[Sneha]] from editing or deleting your notes. She can reply to your notes and mark them as resolved, but cannot modify your written audit trail.

Related: [[CA Auditor Requirements]], [[Khanak]], [[Phase 5A Notes]], [[Build Phases]], [[Cents Decisions]]
