# Phase 3 Manual Test Plan

Manual test procedures to verify settings, the dashboard, emergency fund reserve handling, and balance floor alerts across both user roles (Sneha - Admin, Khanak - Auditor).

---

## Prerequisites
- Migration `00004_emergency_fund_and_balance.sql` applied in Supabase.
- Two user accounts configured in `allowed_users`:
  - Sneha (`admin`)
  - Khanak (`auditor`)

---

## Test Scenarios

### 1. Initial Empty States & Setup
1. **Unconfigured Tracking**:
   - Log in as Sneha. Open `/`.
   - Verify empty state card appears: "Tracking Not Configured" with button "Configure Settings".
   - Click "Configure Settings", navigating to `/settings`.
2. **Settings Configuration**:
   - Set Tracking Start Month to current month (e.g. `2026-11`).
   - Set Opening Balance to `₹10,000`.
   - Set Balance Floor to `₹15,000`.
   - Set Warning Buffer to `₹5,000`.
   - Set Emergency Fund Target to `₹500`.
   - Set Floor Basis to `Total Balance`.
   - Save settings. Verify success indicator appears.
3. **Auditor View of Settings**:
   - Log in as Khanak. Open `/settings`.
   - Verify read-only card is displayed showing all configured values.
   - Verify no input fields, save buttons, or edit controls exist.

### 2. Dashboard Rendering & Empty Month State
1. **Pre-tracking Month**:
   - In Dashboard `/`, click `← Prev` to go to month before tracking began.
   - Verify card: "Before Tracking Began" appears with link to jump to tracking start month.
2. **Current Tracking Month**:
   - Navigate back to tracking month.
   - Verify Total Balance displays `₹10,000` (opening balance).
   - Verify Emergency Fund card displays `₹500 available` (100% available).
   - Verify Usable Balance displays `₹9,500` (₹10,000 - ₹500 reserve).
   - Verify Floor Alert status:
     - With `floor_paise = ₹15,000`, `total_balance = ₹10,000`:
     - Verify Red Breach alert: "Balance Floor Breached! Balance is ₹5,000 below your safety floor of ₹15,000." with 🚨 icon.

### 3. Income Logging & Net Received Accounting
1. **Add Gross Income with TDS**:
   - Click `+` and choose `+ Income`.
   - Enter Amount: `10,000`.
   - Enter Source: `Consulting Client`.
   - Under More Details, enter TDS: `1,000`.
   - Save.
2. **Verify Ledger & Dashboard**:
   - On `/income`, verify row shows: "Received: ₹9,000 (TDS ₹1,000)".
   - On `/`, verify Total Balance increases by ₹9,000 (from ₹10,000 to ₹19,000).
   - Floor Status: With Total Balance = ₹19,000 and Floor = ₹15,000 (Buffer = ₹5,000):
     - Balance is ₹19,000, which is $< ₹20,000$ (Floor + Buffer).
     - Verify Amber Warning alert: "Approaching Balance Floor. ₹4,000 safe to spend before reaching the ₹15,000 floor." with ⚠ icon.

### 4. Spend Logging & Emergency Fund Operations
1. **Regular Spend**:
   - Click `+`, enter Amount: `2,000`.
   - Choose Category (e.g. `Expenses`). Ensure "Paid from emergency fund" is unchecked.
   - Save.
   - Total Balance drops to ₹17,000. Usable Balance drops to ₹16,500.
2. **Calculated Category Protection**:
   - Open `/categories`. Verify `Savings` and `Emergency Fund` show the badge `Calculated, not logged`.
   - Verify there is no `+ Sub-bucket` button on either of these categories.
   - Open Spend drawer and inspect Category picker. Verify `Savings` and `Emergency Fund` do NOT appear in the list.
3. **Emergency Fund Spend**:
   - On Dashboard, click the "🚨 Use emergency fund" button.
   - Verify Spend sheet opens with "Paid from emergency fund" checkbox pre-checked.
   - Verify reserve status indicator says: "Remaining reserve this month: ₹500 of ₹500".
   - Enter Amount: `200`. Select Category: `Expenses`. Save.
   - On Dashboard:
     - Total Balance drops by ₹200 (from ₹17,000 to ₹16,800).
     - Emergency Fund reserve drops to ₹300 available (₹300 of ₹500).
     - Usable Balance stays at ₹16,500 (since the reserve dropped from ₹500 to ₹300: $16,800 - 300 = 16,500$).
     - Note appears: "₹200 spent from emergency fund this month. Refill of ₹200 is due at month end from main balance."
4. **Emergency Fund Overdraw Prevention**:
   - Try to log another emergency spend with Amount: `400` in the same month.
   - Verify database trigger blocks it with friendly message:
     "Only ₹300 is left in the emergency fund for that month. Log the rest as a normal spend."

### 5. Floor Basis Switching & Historical Warning
1. **Floor Basis Toggle**:
   - Go to `/settings`.
   - Change Floor Basis to "Usable Balance".
   - Save.
   - On Dashboard, verify floor calculation note states: "Assessed against usable balance (₹16,500)."
2. **Historical Warning on Settings**:
   - In `/settings`, edit Opening Balance or Tracking Start Month.
   - Verify amber notice appears: "Note: You have existing income or spending records. Modifying the opening balance or tracking start month will alter past and current balance calculations."

---

Related: [[Build Phases]], [[Money Model]], [[Phase 3 Notes]], [[Security Checklist]]

