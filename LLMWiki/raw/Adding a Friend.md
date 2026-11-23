# Adding a Friend

This guide outlines the step-by-step checklist for Sneha to invite a friend (customer) to Cents, manage their access, and handle offboarding.

See also: [[Manage Friends]], [[Friend Guide]], [[Auditor Guide]], [[Security Checklist]], [[Multi-Customer Manual Test Plan]].

---

## 1. Onboarding Checklist (For Sneha — Recommended via `/friends`)

Cents uses an explicit allowlist in Supabase Postgres. Only accounts in `public.allowed_users` can register, log in, or access Cents.

### Method A: Manage Friends UI (`/friends`, Owner Only)
1. Sign in as the database owner (`is_owner = true` in `allowed_users`) with 2FA (`aal2`).
2. Open **Manage Friends** (`/friends`) from the sidebar.
3. Enter your friend's **Email Address** (validated and lowercased automatically) and **Display Name**, then click **Create Friend Account**.
4. **How it works behind the scenes**:
   - Creates the `allowed_users` row (`role = 'customer'`, `is_owner = false`).
   - Creates the Supabase Auth login with `app_metadata: { require_password_change: true }`, which atomically triggers `on_auth_user_created_provision()` to provision `customers` (`share_with_ca = false`, `must_change_password = true`), `settings`, and the 3 default buckets in one database transaction.
   - Generates a 20-character temporary password on the server and displays it in a **one-time modal**. It is never stored or logged.
5. Copy and share the email + temporary password privately with your friend along with [[Friend Guide]].
   - After signing in and scanning their TOTP 2FA QR code (`aal2`), a mandatory blocking prompt requires them to replace the temporary password before accessing their ledger.

> [!WARNING]
> **If `addFriend` fails after the Auth login is created:** Cents never returns or shows the temporary password and never cleans up customer tables inside app code. Remove any partial account in the Supabase SQL Editor using `App/supabase/migrations/Admin script - remove a customer completely.sql` (see [[Removing a Customer]]) before trying again.

### Method B: Manual SQL Onboarding
If you prefer adding an allowlist entry without a temporary password so your friend sets up their password via the Supabase Dashboard:
Run the following SQL statement in the Supabase SQL Editor:

```sql
insert into public.allowed_users (email, role, display_name)
values ('<friend_email_lowercase>', 'customer', '<friend_name>');
```

- **`<friend_email_lowercase>`**: The friend's exact email address in lowercase (e.g. `'priya@example.com'`).
- **`role`**: Must be `'customer'`.
- **`<friend_name>`**: Friendly name or display name (max 60 characters).

> [!NOTE]
> When the friend first logs in, their Supabase Auth user record is automatically linked via foreign key to their entry in `customers` and `settings` with default values (emergency fund reserve = ₹500, balance floor = ₹0, sharing with CA = disabled).

### Step 2: Share Registration Instructions
Send your friend the link to the Cents application along with [[Friend Guide]]:
1. Navigate to `/login`.
2. Enter their allowed email and choose a strong master password to register.
3. Set up Multi-Factor Authentication (TOTP) by scanning the QR code with an authenticator app (Google Authenticator, Aegis, 1Password, etc.).
4. Enter the 6-digit TOTP code to complete login.

---

## 2. Managing CA Sharing

Each customer controls whether Khanak (the CA auditor) can view their records.

- By default, **"Share my ledger with the CA"** is **Disabled** (`false`).
- The customer can toggle this at any time in **Settings** (`/settings`) under **Profile & Privacy**.
- When turned ON, Khanak can see the customer in `/customers` and inspect their ledger, income, spending, categories, summary, and ca_notes in read-only mode to assist with tax planning and CA preparation.
- When turned OFF, Khanak immediately loses all visibility. Trying to access `/c/<customerId>` returns the opaque response: *"This customer ledger is either not shared with you or does not exist."*
- CA notes already recorded remain attached to the customer's entries and are never deleted.

---

## 3. Offboarding Checklist

If a friend wishes to stop using Cents or remove their account:

### Step 1: Remove from `allowed_users`
Run the following SQL in Supabase:

```sql
delete from public.allowed_users where email = '<friend_email_lowercase>';
```

This immediately blocks any future logins or session refreshes via middleware and session checks.

### Step 2: Clean Up Auth & Ledger Data (If Requested)
If the user requests complete removal of all financial records:
1. In Supabase Dashboard, go to **Authentication > Users** and delete their user account, OR run:
   ```sql
   delete from auth.users where email = '<friend_email_lowercase>';
   ```
2. Due to `ON DELETE CASCADE` on `customer_id` across `customers`, `settings`, `categories`, `income`, `transactions`, and `ca_notes`, all customer ledger entries and notes are cleanly removed.

