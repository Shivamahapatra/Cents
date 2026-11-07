# CA Auditor Requirements

What [[Khanak]] needs from Cents:

- Customer directory portal (`/customers`) listing all clients who have enabled sharing.
- Per-customer read-only workspace (`/c/[customerId]`) for income, outflows, categories, summary, and ledger.
- Filter by category hierarchy, date, Indian financial year (April to March), and full-text search.
- Tax flag on transactions: Personal, Business, or Unsure.
- Income details: client/source, invoice number, gross amount, TDS deducted, and taxable status.
- Interactive CA notes on any transaction or income voucher, with Open / Addressed / Dismissed status and replies from the customer.
- Protection of audit trail: customers cannot edit or delete auditor remarks.
- Financial-year summary view with net savings, business vs personal splits, and highlights of items marked 'Unsure'.
- Soft delete and edit history so the ledger can be audited reliably.
- Respect customer privacy: customers who haven't enabled sharing are completely invisible to the auditor.

Related: [[Auditor Guide]], [[Friend Guide]], [[Adding a Friend]], [[Build Phases]], [[Cents Decisions]]
