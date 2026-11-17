# Phase 5B Manual Test Plan

This manual test plan verifies the receipts and attachments capabilities in [[Receipts and Attachments|Phase 5B]] across customer and CA auditor roles.

---

## Prerequisites
1. `00008_receipts_storage.sql` applied to Supabase (creates bucket `receipts` and RLS policies).
2. Two test customer accounts on the allowlist (e.g. Sneha and a secondary friend), plus Khanak (Auditor).
3. Test sample files:
   - A valid JPEG file (<10MB)
   - A valid PNG file (<10MB)
   - A valid PDF document (<10MB)
   - A file larger than 10MB (to test size rejection)
   - A disguised text file renamed to `.pdf` or `.png` (to test magic byte rejection)

---

## Test Scenarios

### 1. File Validation & Size Enforcement
- [ ] **Action**: Attempt to upload a file larger than 10MB in the Entry Sheet or Voucher detail.
  - **Expected**: Upload is rejected immediately with error: *"File exceeds 10MB limit. Receipts must be under 10MB."*
- [ ] **Action**: Create a plain text file (`invoice.txt`), rename it to `invoice.pdf` or `invoice.jpg`, and attempt to upload.
  - **Expected**: Upload is rejected by magic byte inspection with error: *"Invalid file type. Only JPEG, PNG, WebP, and PDF receipts are supported."*
- [ ] **Action**: Verify the upload area displays the privacy notice:
  - **Expected**: Text visible: *"🔒 Receipts are private and visible only to you and, if sharing is on, the CA."*

### 2. Customer Upload & Attachment Display
- [ ] **Action**: Create a new spend entry and attach a valid receipt file (PNG/JPEG/PDF).
  - **Expected**: The entry is created and the receipt is uploaded into `receipts/<customer_id>/...`. Notification confirms: *"Spending and receipt saved."*
- [ ] **Action**: Open the Ledger (`/ledger`).
  - **Expected**: The entry row displays a paperclip badge (e.g. `📎 1 receipt`).
- [ ] **Action**: Click **"View details & remarks →"** on the voucher.
  - **Expected**: The modal displays the **Receipts & Bills** section with file name, formatted size, and upload timestamp.
- [ ] **Action**: Upload a second receipt directly inside the voucher modal.
  - **Expected**: The second receipt appears in the list and the badge count increments to `📎 2 receipts`.

### 3. Signed URL Download & Expiry
- [ ] **Action**: In the voucher modal, click **"View / Download"**.
  - **Expected**: File opens in a new tab via a temporary Supabase signed URL.
- [ ] **Action**: Copy the signed URL and wait >60 seconds, then refresh the link in an incognito window.
  - **Expected**: Link returns an expired / forbidden error, confirming short-lived token security.

### 4. Attachment Deletion & Storage Purge
- [ ] **Action**: Click **"Delete"** next to an attached receipt in the voucher modal. Confirm the prompt.
  - **Expected**: The receipt is removed from the voucher list. The database row in `public.attachments` is marked soft-deleted (`deleted_at` set), and the binary object in the Supabase Storage bucket `receipts` is purged.

### 5. CA Auditor Review & Isolation
- [ ] **Action**: With Customer 1 having `share_with_ca = false`, log in as Khanak (Auditor) and visit `/customers`.
  - **Expected**: Customer 1 is not listed; entering `/c/[Customer1_ID]/ledger` returns 404.
- [ ] **Action**: Have Customer 1 toggle `share_with_ca = true` in Settings. Log in as Khanak and open `/c/[Customer1_ID]/ledger`.
  - **Expected**: Khanak sees Customer 1's entries and the `📎` paperclip badges.
- [ ] **Action**: As Khanak, click **"View details & remarks →"** on an entry with receipts.
  - **Expected**: Receipts are listed with **"View / Download"** buttons. Khanak can open and review the receipts.
- [ ] **Action**: Check if Khanak can upload or delete receipts.
  - **Expected**: There is **no upload form** and **no delete button** visible to the auditor. Attempting any write or delete via API fails with permission denied.

### 6. Full Data Export (`/export/full-data`)
- [ ] **Action**: As Customer 1, navigate to Settings -> Data Rights and click "Download full data (JSON)".
  - **Expected**: The downloaded JSON file includes an `attachments` array with file metadata, storage paths, and active 1-hour signed download URLs.

### 7. Administrative Runbook Purge
- [ ] **Action**: Execute `Admin script - remove a customer completely.sql` for a test customer.
  - **Expected**: Script deletes database records AND purges all storage objects under `receipts/<customer_id>/`.
