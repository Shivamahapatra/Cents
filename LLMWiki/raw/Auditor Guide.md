# Auditor Guide

A reference guide for [[Khanak]], Auditor preparing for CA examination and financial review.

## Overview

Cents provides complete visibility into the financial records, receipts, and tax categorizations maintained by customers who choose to share their ledgers with you.

As the Auditor, your account has:

- A customer portal (`/customers`) listing all customers who have shared their ledger with you.
- Complete read access to shared customer income vouchers, spending transactions, category trees, settings, and change histories under `/c/[customerId]`.
- Interactive audit notes capabilities: you can attach remarks, questions, or clarification requests to any entry.
- A financial-year summary view structured around Indian income tax preparation (1 April to 31 March).

## Logging In

1. Navigate to the Cents web application.
2. Sign in with your registered email and password.
3. Complete the two-factor authentication (MFA TOTP) prompt using your authenticator app.
4. Your role is recognized as `auditor`. You are immediately directed to the Customer Directory (`/customers`).

## Navigating the Application

### 1. Customer Directory (`/customers`)

- Displays all customers who have toggled **"Share my ledger with the CA"** to enabled.
- Customers who have not enabled sharing (or who have revoked access) do not appear here.
- Selecting a customer opens their audit workspace under `/c/[customerId]`.

### 2. Customer Audit Workspace (`/c/[customerId]`)

When viewing a customer's workspace, a persistent banner reminds you that you are in a read-only auditor view for that specific customer.

- **Dashboard (`/c/[customerId]`)**: Overview of usable balance, emergency reserve status, and current month cash flow.
- **Combined Ledger (`/c/[customerId]/ledger`)**:
  - Chronological ledger of all inflows and outflows for that customer.
  - **Filters**: Type (`All`, `Income`, `Spending`), Financial Year (e.g., `FY 2024-25`), Tax Classification (`Personal`, `Business`, `Unsure`), Category hierarchy, and full-text Search.
  - **Reviewing Details**: Click **View** on any entry to open the detail panel displaying metadata, timestamps, and revision histories.
- **Financial Year Summary (`/c/[customerId]/summary`)**:
  - Net Income, Gross Income & TDS, Total Spending, Net Savings.
  - Tax classification breakdown (Business vs Personal).
  - Items marked 'Unsure' alerting you to ambiguous deductions.
  - Category spending breakdown.
- **Customer Notes (`/c/[customerId]/notes`)**:
  - Filter notes for this specific customer (`Open`, `Addressed`, `Dismissed`, `All`).
  - Open any note to review the conversation or reply.
- **Customer Income & Transactions (`/c/[customerId]/income`, `/c/[customerId]/transactions`)**: Detailed lists with read-only view.
- **Customer Settings (`/c/[customerId]/settings`)**: Read-only inspection of the customer's opening balance, balance floor, emergency fund target, and profile settings.

## Permissions & Data Security

- **Privacy by Default**: You can only access a customer's records if they have explicitly enabled **"Share my ledger with the CA"**. If a customer has not shared, navigating to `/c/<customerId>` returns: *"This customer ledger is either not shared with you or does not exist."*
- **Read-Only Ledger**: You cannot alter, delete, or create financial entries, categories, or customer settings. Add/Edit/Delete actions are disabled and hidden.
- **Audit Notes Rights**: You have full control over your own notes (you can create notes, reply, and edit remarks you posted).
- **Audit Trail Integrity**: The customer cannot edit or delete your written notes. They can reply to your notes and update their status (e.g. from `open` to `addressed`), but cannot tamper with your audit trail.

Related: [[CA Auditor Requirements]], [[Khanak]], [[Friend Guide]], [[Adding a Friend]], [[Build Phases]], [[Cents Decisions]]
