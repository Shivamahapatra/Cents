# Multi-Tenant Security Sweep (Phase M2)

**Date**: 2026-11-07  
**Scope**: Read-only multi-tenant security and authorization audit across all Server Actions, route handlers, pages, queries, layouts, and git history following Phase M2.  
**Related**: [[Security Checklist]], [[Adding a Friend]], [[Friend Guide]], [[Auditor Guide]], [[Multi-Customer Manual Test Plan]], [[Multi-Customer Architecture Audit]].

---

## 1. Inventory of Server Actions, Route Handlers, and Pages

### Server Actions

| Server Action | Allowed Role(s) | Server Enforcement Point | Customer ID Source | Client-Supplied ID in Write? | Relies on UI Alone? |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `categories.addCategory` | `customer` | `requireCustomer()` in `categories.ts#L43` | `session.customerId` (`auth.uid()`) | **No** (derived from session) | **No** |
| `categories.renameCategory` | `customer` | `requireCustomer()` in `categories.ts#L84` | `session.customerId` (`auth.uid()`) | **No** (derived from session) | **No** |
| `categories.moveCategory` | `customer` | `requireCustomer()` in `categories.ts#L105` | `session.customerId` (`auth.uid()`) | **No** (derived from session) | **No** |
| `categories.archiveCategory` | `customer` | `requireCustomer()` in `categories.ts#L138` | `session.customerId` (`auth.uid()`) | **No** (derived from session) | **No** |
| `customers.getSharedCustomers` | `auditor` | `requireAuditor()` in `customers.ts#L15` | None (reads shared rows via RLS) | Read-only | **No** |
| `customers.getCustomer` | `customer`, `auditor` | `getSession()` + customer check in `customers.ts#L48` | Route/Function param (validated UUID + RLS) | Read-only | **No** |
| `entries.createIncome` | `customer` | `requireCustomer()` in `entries.ts#L60` | `session.customerId` (`auth.uid()`) | **No** (derived from session) | **No** |
| `entries.updateIncome` | `customer` | `requireCustomer()` in `entries.ts#L84` | `session.customerId` (`auth.uid()`) | **No** (derived from session) | **No** |
| `entries.createTransaction` | `customer` | `requireCustomer()` in `entries.ts#L124` | `session.customerId` (`auth.uid()`) | **No** (derived from session) | **No** |
| `entries.updateTransaction` | `customer` | `requireCustomer()` in `entries.ts#L152` | `session.customerId` (`auth.uid()`) | **No** (derived from session) | **No** |
| `entries.setEntryDeleted` | `customer` | `requireCustomer()` in `entries.ts#L193` | `session.customerId` (`auth.uid()`) | **No** (derived from session) | **No** |
| `entries.getEntry` | `customer`, `auditor` | `getSession()` in `entries.ts#L227` | Entry ID lookup + Postgres RLS | Read-only | **No** (RLS enforced) |
| `entries.getEmergencyFundStatus` | `customer`, `auditor` | `getSession()` in `entries.ts#L282` | `session.customerId` (customer) or validated param (auditor) | Read-only | **No** |
| `entries.getHistory` | `customer`, `auditor` | `getSession()` in `entries.ts#L332` | `session.customerId` (customer) or validated param (auditor) | Read-only | **No** |
| `notes.createNote` | `customer`, `auditor` | `getSession()` in `notes.ts#L38` | Target entry's `customer_id` via Postgres RLS | **No** (derived from target entry) | **No** |
| `notes.updateNoteBody` | Author only | `getSession()` + `author_id` in `notes.ts#L101` | Entry lookup + Postgres RLS | **No** (author-only check) | **No** |
| `notes.setNoteStatus` | `customer`, `auditor` (own) | `getSession()` + `author_id` (auditor) in `notes.ts#L131` | Entry lookup + Postgres RLS | **No** (status only) | **No** |
| `notes.deleteNote` | Author only | `getSession()` + `author_id` in `notes.ts#L158` | Entry lookup + Postgres RLS | **No** (author-only check) | **No** |
| `notes.getNotesForEntry` | `customer`, `auditor` | `getSession()` in `notes.ts#L173` | Entry ID lookup + Postgres RLS | Read-only | **No** |
| `notes.getOpenNotesCount` | `customer`, `auditor` | `getSession()` in `notes.ts#L211` | `session.customerId` (customer) or validated param (auditor) | Read-only | **No** |
| `notes.getInboxNotes` | `customer`, `auditor` | `getSession()` in `notes.ts#L260` | `session.customerId` (customer) or validated param (auditor) | Read-only | **No** |
| `settings.getSettings` | `customer`, `auditor` | `getSession()` in `settings.ts#L41` | `session.customerId` (customer) or validated param (auditor) | Read-only | **No** |
| `settings.getCustomerProfile` | `customer`, `auditor` | `getSession()` in `settings.ts#L70` | `session.customerId` (customer) or validated param (auditor) | Read-only | **No** |
| `settings.updateSettings` | `customer` | `requireCustomer()` in `settings.ts#L100` | `session.customerId` (`auth.uid()`) | **No** (derived from session) | **No** |
| `settings.updateCustomerProfile` | `customer` | `requireCustomer()` in `settings.ts#L129` | `session.customerId` (`auth.uid()`) | **No** (derived from session) | **No** |
| `settings.checkLedgerEntriesExist` | `customer`, `auditor` | `getSession()` in `settings.ts#L156` | `session.customerId` (customer) or validated param (auditor) | Read-only | **No** |

### Route Handlers

| Route Handler | Method | Allowed Role(s) | Server Enforcement | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `/auth/signout` | `POST` | Any authenticated user | Next.js server route invoking `supabase.auth.signOut()` | Clears session cookies and redirects to `/login` |

### Application Pages

| Route / Page | Allowed Role(s) | Server Gate & Mutual Redirects | Customer ID Scope |
| :--- | :--- | :--- | :--- |
| `/` (Dashboard) | `customer` | `getSession()`; auditor redirected to `/customers` | `session.customerId` |
| `/income` | `customer` | `getSession()`; auditor redirected to `/customers` | `session.customerId` |
| `/transactions` | `customer` | `getSession()`; auditor redirected to `/customers` | `session.customerId` |
| `/spending` | `customer` | Export alias of `/transactions` | `session.customerId` |
| `/categories` | `customer` | `getSession()`; auditor redirected to `/customers` | `session.customerId` |
| `/buckets` | `customer` | Export alias of `/categories` | `session.customerId` |
| `/ledger` | `customer` | `getSession()`; auditor redirected to `/customers` | `session.customerId` |
| `/summary` | `customer` | `getSession()`; auditor redirected to `/customers` | `session.customerId` |
| `/notes` | `customer` | `getSession()`; auditor redirected to `/customers` | `session.customerId` |
| `/settings` | `customer` | `getSession()`; auditor redirected to `/customers` | `session.customerId` |
| `/customers` | `auditor` | `getSession()`; customer redirected to `/` | Shared customers list via RLS |
| `/c/[customerId]` (Workspace) | `auditor` | `getSession()`; customer redirected to `/`; UUID validated | Route param `customerId` |
| `/c/[customerId]/income` | `auditor` | `getSession()`; customer redirected to `/`; UUID validated | Route param `customerId` |
| `/c/[customerId]/transactions` | `auditor` | `getSession()`; customer redirected to `/`; UUID validated | Route param `customerId` |
| `/c/[customerId]/spending` | `auditor` | Export alias of `/c/[customerId]/transactions` | Route param `customerId` |
| `/c/[customerId]/categories` | `auditor` | `getSession()`; customer redirected to `/`; UUID validated | Route param `customerId` |
| `/c/[customerId]/buckets` | `auditor` | Export alias of `/c/[customerId]/categories` | Route param `customerId` |
| `/c/[customerId]/ledger` | `auditor` | `getSession()`; customer redirected to `/`; UUID validated | Route param `customerId` |
| `/c/[customerId]/summary` | `auditor` | `getSession()`; customer redirected to `/`; UUID validated | Route param `customerId` |
| `/c/[customerId]/notes` | `auditor` | `getSession()`; customer redirected to `/`; UUID validated | Route param `customerId` |
| `/c/[customerId]/settings` | `auditor` | `getSession()`; customer redirected to `/`; UUID validated | Route param `customerId` |

### Authentication & MFA Pages

| Route | Access Requirement | Enforcement Mechanism |
| :--- | :--- | :--- |
| `/login` | Public (Unauthenticated) | Middleware redirects authenticated users to `/` |
| `/change-password` | Authenticated + MFA (`aal2`) | Middleware enforces `aal2` before page access |
| `/mfa/enroll` | Authenticated (`aal1` pending enrollment) | Middleware gates access; redirects unauthenticated to `/login` |
| `/mfa/verify` | Authenticated (`aal1` enrolled, pending challenge) | Middleware gates access; redirects fully verified (`aal2`) to `/` |

---

## 2. Auditor Read Parameter Validation & Customer Boundary Isolation

1. **Auditor Parameter Validation**:
   - Every auditor page under `/c/[customerId]/...` unpacks `params` and explicitly validates `isUuid(customerId)`.
   - In `/c/[customerId]/layout.tsx`, if the UUID is invalid or if `getCustomer(customerId)` returns an error (meaning the customer either does not exist or has `share_with_ca = false`), the layout immediately halts rendering and presents an opaque error card:
     > *"This customer ledger is either not shared with you or does not exist."*
   - This identical response prevents any user enumeration or existence disclosure of non-sharing customers.
2. **Customer Isolation**:
   - Customer clean routes (`/`, `/income`, `/transactions`, `/categories`, `/ledger`, `/summary`, `/notes`, `/settings`) derive `customerId` exclusively from `session.customerId` (`auth.uid()`).
   - If a customer attempts to access `/customers` or `/c/[customerId]`, the server components redirect the user back to `/`.
   - Even if a malicious client craftily invoked database queries directly via the Supabase client, PostgreSQL Row Level Security policies (`public.own_customer(customer_id)`) block all cross-tenant access at the database engine level.

---

## 3. Shared Queries, Autocomplete, Badges, and Layouts

1. **Autocomplete Sources and Payment Methods**:
   - In `App/app/(app)/layout.tsx`, `sources` and `methods` queries for autocomplete are executed **only** when `isCustomer && customerId` is true, and are strictly scoped by `.eq("customer_id", customerId)`.
   - In `App/app/(app)/c/[customerId]/layout.tsx`, `EntryProvider` is rendered with `sources={[]}` and `methods={[]}`, ensuring no autocomplete suggestions are leaked to the auditor.
2. **Open Notes Badges and Counts**:
   - Customer open notes badge: In `App/app/(app)/layout.tsx`, `ca_notes` count is explicitly scoped to `customer_id: customerId`.
   - Auditor open notes badge: In `App/app/(app)/c/[customerId]/layout.tsx`, `getOpenNotesCount(customerId)` is passed the validated `customerId` param.
3. **Audit History and Actor Labels**:
   - In `App/app/actions/entries.ts#L400-L409`, history actor attribution maps internal IDs into neutral labels:
     - For customers: shows `"You"` and `"Auditor"`.
     - For auditor: shows `"Customer"` and `"Auditor"`.
     - System actions: shows `"System"`.
   - Raw UUIDs, email addresses, or names of other users are never exposed in history payloads.

---

## 4. Git History and Static Code Audit (Last 20 Commits)

| Target Pattern | Repository Code Findings | Git History (Last 20 Commits) | Status |
| :--- | :--- | :--- | :--- |
| `service_role` / `SUPABASE_SERVICE_ROLE_KEY` | Mentioned only in documentation/rules (`CLAUDE.md`, `GEMINI.md`, `Security Checklist.md`) and empty in `App/.env.example`. | Present in commit `7c255b0` as documentation and empty `.env.example` placeholder. | **Clean** (never populated or committed) |
| Hard-coded Keys & Tokens | None found across all code and configs. | None found in last 20 commit diffs. | **Clean** |
| Real Email Addresses | None (only sample documentation placeholders: `name@example.com`, `priya@example.com`, `intruder@example.com`). | None found in last 20 commit diffs. | **Clean** |
| `console.log` of Financial/User Data | Zero `console.log` calls in `App/`. Only error codes and message strings logged via `console.error` (e.g. `error.code`, `error.message`). | Zero instances of logging user or financial data. | **Clean** |
| `dangerouslySetInnerHTML` | Zero occurrences in the entire repository. | Zero occurrences. | **Clean** |
| `eval()` | Zero occurrences in application code. | Zero occurrences. | **Clean** |
| Unneeded `NEXT_PUBLIC_` Variables | Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are used in `lib/supabase/{client,server,middleware}.ts`. | No private secret prefixed with `NEXT_PUBLIC_`. | **Clean** |

---

## 5. Login Gate, Security Headers, and External Dependencies

1. **Login Gate & MFA (`aal2`) Verification**:
   - Enforced in `App/proxy.ts` -> `App/lib/supabase/middleware.ts`.
   - Unauthenticated visitors on any protected path are redirected via 307 to `/login`.
   - Authenticated sessions with `aal1` (pending TOTP verification) are strictly restricted:
     - If enrolled in MFA: redirected to `/mfa/verify`.
     - If not enrolled in MFA: redirected to `/mfa/enroll`.
   - All protected routes (including `/`, `/ledger`, `/summary`, `/settings`, `/change-password`, and `/c/[customerId]`) require an `aal2` verified session.
2. **Security Headers**:
   - Enforced globally in `App/next.config.mjs`:
     - `Content-Security-Policy`: restricts origins to `'self'`, permits image/font data URIs, and restricts network connections to `'self' https://*.supabase.co wss://*.supabase.co`.
     - `X-Frame-Options: DENY` (anti-clickjacking).
     - `X-Content-Type-Options: nosniff` (anti-MIME-sniffing).
     - `Referrer-Policy: strict-origin-when-cross-origin`.
     - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`.
     - `poweredByHeader: false`.
3. **External Network Calls & Scripts**:
   - Zero third-party scripts, analytics tools, tracking pixels, or external CDNs.
   - Zero external web fonts (pure native system font stack: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto...`).

---

## 6. Ranked Findings & Suggested Improvements

### High Severity
*None identified.* The multi-tenant architecture strictly enforces role boundaries, session-derived customer IDs, PostgreSQL RLS policies, and composite foreign key constraints.

---

### Medium Severity

#### Finding M-1: Defense-in-Depth Customer Scoping in `getEntry` (`entries.ts`)
- **Severity**: **Medium**
- **Location**: `App/app/actions/entries.ts#L223-L244`
- **Description**: `getEntry(table, id)` queries `income` or `transactions` by `id` directly without appending `.eq("customer_id", session.customerId)` when invoked by a customer. While PostgreSQL Row Level Security successfully blocks cross-tenant reads at the database engine level, application-layer defense-in-depth is recommended to avoid relying solely on database RLS.
- **Suggested Fix**:
  ```ts
  let query = session.supabase.from(table).select(...).eq("id", id);
  if (session.role === "customer") {
    query = query.eq("customer_id", session.customerId);
  }
  ```

#### Finding M-2: Defense-in-Depth Scoping in `getNotesForEntry` (`notes.ts`)
- **Severity**: **Medium**
- **Location**: `App/app/actions/notes.ts#L169-L186`
- **Description**: `getNotesForEntry(targetType, targetId)` queries `ca_notes` by target ID without an explicit `.eq("customer_id", customerId)`. PostgreSQL RLS prevents returning notes from unshared records, but resolving the target entry's `customer_id` or verifying caller access adds explicit application-layer assertion.
- **Suggested Fix**: Check that the caller owns or has shared access to the target voucher before querying `ca_notes`.

---

### Low Severity

#### Finding L-1: Customer Scoping in `setNoteStatus` Server Action
- **Severity**: **Low**
- **Location**: `App/app/actions/notes.ts#L122-L135`
- **Description**: When `setNoteStatus` is called by an auditor, it explicitly checks `query = query.eq("author_id", session.user.id)`. When called by a customer, it relies entirely on the PostgreSQL RLS policy `ca_notes_customer_update` (`using (public.own_customer(customer_id))`).
- **Suggested Fix**: Add `if (session.role === "customer") { query = query.eq("customer_id", session.customerId); }` to the query builder.

#### Finding L-2: CSP `'unsafe-eval'` in Production Environment
- **Severity**: **Low**
- **Location**: `App/next.config.mjs#L14`
- **Description**: `script-src` in `Content-Security-Policy` contains `'unsafe-eval'`. While commonly enabled during local development, production Next.js deployments generally do not need `'unsafe-eval'`.
- **Suggested Fix**: Conditionally omit `'unsafe-eval'` when `process.env.NODE_ENV === "production"`.

#### Finding L-3: Project Details in `.env.example`
- **Severity**: **Low**
- **Location**: `App/.env.example`
- **Description**: `App/.env.example` includes the project's actual Supabase URL (`https://xzydmkqcfmsejilnmrcm.supabase.co`) and a publishable key. While publishable keys are safe for client-side distribution, standard template hygiene avoids committing actual project URLs.
- **Suggested Fix**: Replace with generic placeholder `https://your-project.supabase.co`.

---

## 7. Resolved Security Sweep Fixes

All Medium and Low findings identified during the Phase M2 sweep have been resolved and verified with unit tests and production builds:

| Item | Finding | Status | Resolution Details |
| :--- | :--- | :--- | :--- |
| **M-1** | `getEntry` customer scoping | **Resolved** | Updated `getEntry(table, id, targetCustomerId?)` in `App/app/actions/entries.ts`. For customer sessions, explicitly enforces `.eq("customer_id", session.customerId)`. For auditor sessions, requires a validated `targetCustomerId` UUID and enforces `.eq("customer_id", targetCustomerId)`. Unidentified customer or missing UUID returns an immediate error before executing table lookups. |
| **M-2** | `getNotesForEntry` entry & notes scoping | **Resolved** | Updated `getNotesForEntry(targetType, targetId, targetCustomerId?)` in `App/app/actions/notes.ts`. Pre-verifies that the target transaction or income entry belongs to the caller (for customer, `.eq("customer_id", session.customerId)`) or to the active shared customer (for auditor, `.eq("customer_id", targetCustomerId)` under Postgres RLS). Also filters `ca_notes` by `.eq("customer_id", customerId)`. Updated `LedgerEntry` interface, `LedgerView.tsx`, `NotesList.tsx`, and `NotesThread.tsx` to pass the active customer ID down the component tree. |
| **L-1** | `setNoteStatus` customer scoping | **Resolved** | Updated `setNoteStatus(id, loadedUpdatedAt, status)` in `App/app/actions/notes.ts` to add `query = query.eq("customer_id", session.customerId)` when the caller has the customer role, establishing application-layer tenant locking alongside database RLS. |
| **L-2** | CSP `'unsafe-eval'` removal in production | **Resolved** | Created `App/lib/csp.ts` with pure functions `buildScriptSrc` and `buildCspDirectives`. Configured `App/next.config.mjs` to dynamically allow `'unsafe-eval'` only when `process.env.NODE_ENV === "development"`. In production builds, `script-src` strictly emits `'self' 'unsafe-inline'`. Verified in running production server (`Invoke-WebRequest`) and covered with unit tests in `App/lib/csp.test.ts`. |
| **L-3** | `.env.example` sanitization | **Resolved** | Replaced live project URL with `https://your-project.supabase.co` and replaced key with empty `NEXT_PUBLIC_SUPABASE_ANON_KEY=`. Verified that `App/.env.local` remains strictly ignored by Git via `git check-ignore`. |


