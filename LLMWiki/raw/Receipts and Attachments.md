# Receipts and Attachments

Phase 5B adds receipt and bill attachment capabilities to [[Cents Overview|Cents]], allowing customers to upload invoices, bills, and payment proofs linked directly to income and spending vouchers.

---

## 1. Security & Storage Architecture

### Private Bucket Isolation
- All files reside in the private Supabase Storage bucket `receipts` (`public = false`).
- Maximum file size: **10MB** (10,485,760 bytes), enforced on the storage bucket, the server action, and the client input.
- Allowed file types: `image/jpeg`, `image/png`, `image/webp`, and `application/pdf`.

### Content-Based Magic Byte Validation
To prevent extension spoofing or malicious file payloads, file types are validated by actual content inspection of the binary stream header:
- **JPEG**: `FF D8 FF`
- **PNG**: `89 50 4E 47 0D 0A 1A 0A`
- **WebP**: `RIFF` (bytes 0–3) and `WEBP` (bytes 8–11)
- **PDF**: `%PDF-` (`25 50 44 46`)

Files failing magic byte inspection are rejected before upload with a friendly error: *"Invalid file type. Only JPEG, PNG, WebP, and PDF receipts are supported."*

### Path Sandboxing & Sanitation
- Storage path convention: `<customer_id>/<entry_type>_<entry_id>_<timestamp>_<clean_filename>`
- Filenames are sanitized to strip path traversal (`..`, `/`, `\`), null bytes, control characters, and non-alphanumeric punctuation.
- The root folder segment `[1]` strictly corresponds to the customer's UUID (`auth.uid()`).

### Row Level Security on `storage.objects`
Enforced in `00008_receipts_storage.sql`:
1. **SELECT**: A customer can select only files in their own `<customer_id>/` folder. The CA auditor can select files only when `public.ca_can_view(customer_id)` evaluates to `true` (i.e. `share_with_ca = true`).
2. **INSERT**: Strictly restricted to the customer whose `auth.uid()` matches the folder name. The auditor and anonymous users have zero insert rights.
3. **UPDATE / DELETE**: Strictly restricted to the owning customer. The auditor has zero update or delete rights.

---

## 2. Server Actions & Signed URLs

All attachment operations are routed through server actions in `App/app/actions/attachments.ts`:

- `uploadAttachment(formData)`: Verifies customer session, size limit (10MB), and content magic bytes. Validates target entry existence and customer ownership, uploads to storage, and writes metadata to `public.attachments`. If database insertion fails, the uploaded storage object is rolled back immediately.
- `getAttachmentSignedUrl(attachmentId, targetCustomerId)`: Generates a short-lived **~60-second signed download URL**. Accessible to the owning customer and, if shared, the CA auditor.
- `deleteAttachment(attachmentId)`: Permanently deletes the binary file from Supabase Storage and soft-deletes the `public.attachments` record.
- `getAttachmentsForEntry(targetType, targetId, targetCustomerId)`: Retrieves active attachments for display in voucher modals and entry forms.

---

## 3. UI Experience & Privacy Promises

### Privacy Disclosure Note
Directly displayed on the upload interface:
> 🔒 *Receipts are private and visible only to you and, if sharing is on, the CA.*

### Ledger & Voucher Views
- Ledger entries with attached receipts show a paperclip badge (e.g. `📎 1 receipt`).
- Clicking **"View details & remarks →"** opens the voucher modal displaying the attached files, file sizes, and upload timestamps.
- One-click **"View / Download"** generates a secure 60-second signed URL opening the file in a new tab without exposing permanent storage URLs.
- Customers have a **"Delete"** button with confirmation.
- CA auditor has read-only access to view and download receipts for shared accounts, but cannot upload or delete.

---

## 4. Data Rights & Operational Deletion

1. **Full JSON Data Export (`/export/full-data`)**:
   - The JSON export package includes the complete `attachments` metadata array.
   - For active attachments, temporary 1-hour signed download URLs are included in the export payload so customers have direct access to their files.
2. **Account Deletion & Data Wipe Runbooks**:
   - Both `Admin script - remove a customer completely.sql` and `Admin script - wipe a customer's entries.sql` automatically purge storage objects from `storage.objects` where `bucket_id = 'receipts' and (storage.foldername(name))[1] = v_id::text;`.
   - Detailed in [[Removing a Customer]].

---

## 5. Related Notes
- [[Build Phases]] — Phase 5B tracking.
- [[Security Checklist]] — Storage RLS and tenant isolation verification.
- [[Removing a Customer]] — Automated customer deletion scripts including storage purge.
- [[Cents Decisions]] — Money model and privacy decisions.
