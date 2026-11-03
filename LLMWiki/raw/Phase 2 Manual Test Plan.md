# Phase 2 Manual Test Plan

Verification protocol for Phase 2: Logging Income and Spending.
To be executed manually by Sneha using tiny, real or test-labeled values (e.g. ₹1 or ₹5 labelled "TEST").

Related: [[Build Phases]], [[Security Checklist]], [[Phase 2 Notes]], [[Phase 1 Security Test Plan]].

---

### Manual Verification Checklist

1. **Currency and Formatting**:
   - [ ] Enter `1234.5` in amount field: verify it saves as `₹1,234.50`.
   - [ ] Enter `100000`: verify it displays as `₹1,00,000` (`en-IN` numbering style).
   - [ ] Enter `₹ 500`: verify symbol and spacing are stripped and accepted cleanly.
   - [ ] Try entering `0`, `-10`, or `12.345`: verify client/server validation rejects invalid or 3-decimal values.

2. **IST Month Boundaries**:
   - [ ] Open `/income` and `/transactions`: verify default month selector displays the current IST month (`YYYY-MM`).
   - [ ] Add an entry for today: confirm it immediately appears under the active month list.
   - [ ] Use `← Prev` and `Next →` buttons: verify monthly lists paginate correctly and total counters recalculate.

3. **Bucket Hierarchy & Restrictions (`/categories`)**:
   - [ ] Attempt to archive `Expenses`, `Emergency Fund`, or `Savings`: confirm no archive button exists for default buckets.
   - [ ] Add a top-level bucket `Investments` via the one-tap button: verify it appears with `(investments)` tag.
   - [ ] Add sub-bucket under `Expenses` (e.g. `Groceries`): verify depth 2 is created.
   - [ ] Add sub-bucket under `Groceries` (depth 3): verify creation succeeds.
   - [ ] Check depth 3 bucket: verify `+ Sub-bucket` option is hidden or disabled (3-level maximum limit).
   - [ ] Attempt to add a duplicate bucket name under the same parent: confirm friendly error message appears without breaking the UI.
   - [ ] Reorder siblings using `↑` and `↓`: confirm order updates and persists.
   - [ ] Archive a custom bucket: verify it disappears from active picker options in the `+` drawer, but past transactions retain the path label marked `(archived)`.

4. **Income Logging (`/income`)**:
   - [ ] Click `+`, select `+ Income`, enter Date, Amount `₹10.00`, Source `TEST Freelance`, and Save.
   - [ ] Verify entry appears with green/bold `+ ₹10`.
   - [ ] Open More Details and set TDS to `₹15.00`: verify system rejects with "TDS cannot be more than the amount."
   - [ ] Click `Delete` on an income item: verify entry disappears, and a 10-second banner offers `Undo`.
   - [ ] Click `Undo`: confirm entry is immediately restored.
   - [ ] Toggle `Show deleted`: confirm deleted rows are displayed with strikethrough text and amber "Deleted" badge.
   - [ ] Click `Restore` on a deleted row: confirm it returns to active status.

5. **Spending Logging (`/transactions`)**:
   - [ ] Click `+`, select `− Spend`, amount `₹5.00`, choose category path (e.g. `Expenses › Subscriptions`), Tax flag `Unsure`, and Save.
   - [ ] Verify transaction appears in the list with `− ₹5`.
   - [ ] Verify category path is visible on every row.
   - [ ] Click `Edit`, change amount to `₹6.00`, and Save: confirm list reflects updated amount.

6. **Optimistic Concurrency & Reload**:
   - [ ] Open an entry edit sheet in Tab A.
   - [ ] In Tab B, edit and save the same entry (or soft-delete it).
   - [ ] In Tab A, attempt to save your edit: verify system alerts that the entry was modified elsewhere.
   - [ ] Click `Reload latest version`: verify updated values from Tab B populate the form safely.

7. **History Disclosure Panel**:
   - [ ] On an entry that was edited or deleted, click `History`.
   - [ ] Confirm audit entries display with IST timestamps, formatted amounts, and actor as `You` or `Auditor` (no raw UUIDs).
   - [ ] Confirm field-level diffs show `from → to` values accurately.

8. **Auditor Read-Only Verification**:
   - [ ] Log out and log in as Khanak (Auditor role).
   - [ ] Verify floating `+` quick-add button is absent.
   - [ ] Navigate to `/income`, `/transactions`, and `/categories`: verify data is visible, but `Edit`, `Delete`, `Restore`, `Add`, and `Archive` controls are completely absent.
   - [ ] Verify the header badge displays `Auditor (read-only)`.

