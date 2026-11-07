# Security Sweep

Comprehensive read-only security audit of the Cents codebase and repository history. Conducted in reference to [[Security Checklist]], [[Build Phases]], and [[CA Auditor Requirements]].

---

## 1. Executive Summary
- **Overall Posture**: Strong. Architecture enforces strict defense-in-depth:
  - Role-based authorization is verified on both the Next.js server runtime and the PostgreSQL RLS layer.
  - Zero hardcoded secrets, passwords, or real email addresses were identified in current source code or Git history.
  - Mandatory MFA (`aal2`) is enforced at both the proxy/middleware layer and the database layer via `public.app_role()`.
  - Zero external scripts, fonts, CDNs, analytics, or third-party tracking calls exist.
- **Vulnerabilities Found**:
  - **High**: 0
  - **Medium**: 2
  - **Low**: 2

---

## 2. Server Actions & Route Handlers Audit

All mutating operations and sensitive queries were inspected across `App/app/actions/*` and `App/app/auth/*`.

| Action / Handler | File | Allowed Role(s) | Server Authorization Check | Input Validation | Tables / RPCs Touched | Relies on UI Alone? |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `POST /auth/signout` | `App/app/auth/signout/route.ts` | Any | None required (clears session cookie) | N/A | Supabase Auth server | **No** |
| `addCategory` | `App/app/actions/categories.ts` | Admin only | `requireAdmin()` | `validateCategoryName`, `isUuid`, tree depth $\le 3$ check | `categories` (insert) | **No** |
| `renameCategory` | `App/app/actions/categories.ts` | Admin only | `requireAdmin()` | `validateCategoryName`, `isUuid` | `categories` (update) | **No** |
| `moveCategory` | `App/app/actions/categories.ts` | Admin only | `requireAdmin()` | `isUuid`, direction check (`up`/`down`) | `categories` (update) | **No** |
| `archiveCategory` | `App/app/actions/categories.ts` | Admin only | `requireAdmin()` | `isUuid`, default bucket guard, active children check | `categories` (update) | **No** |
| `createIncome` | `App/app/actions/entries.ts` | Admin only | `requireAdmin()` | `validateIncome` (date, positive paise, string length, TDS $\le$ amount, tax flag) | `income` (insert) | **No** |
| `updateIncome` | `App/app/actions/entries.ts` | Admin only | `requireAdmin()` | `isUuid`, `validateIncome`, optimistic locking (`updated_at`) | `income` (update) | **No** |
| `createTransaction` | `App/app/actions/entries.ts` | Admin only | `requireAdmin()` | `validateTransaction`, active category check | `categories` (read), `transactions` (insert) | **No** |
| `updateTransaction` | `App/app/actions/entries.ts` | Admin only | `requireAdmin()` | `isUuid`, `validateTransaction`, category active check, optimistic locking | `categories` (read), `transactions` (read, update) | **No** |
| `setEntryDeleted` | `App/app/actions/entries.ts` | Admin only | `requireAdmin()` | `table` enum check, `isUuid`, boolean check | `income` or `transactions` (update soft delete) | **No** |
| `getEntry` | `App/app/actions/entries.ts` | Admin & Auditor | `getSession()` | `table` enum check, `isUuid` | `income` or `transactions` (select) | **No** |
| `getEmergencyFundStatus` | `App/app/actions/entries.ts` | Admin & Auditor | `getSession()` | Date string slice (`YYYY-MM-01`) | `settings`, `transactions` (select) | **No** |
| `getHistory` | `App/app/actions/entries.ts` | Admin & Auditor | `getSession()` | `table` enum check, `isUuid` | `change_log`, `categories` (select) | **No** |
| `createNote` | `App/app/actions/notes.ts` | Admin & Auditor | `getSession()` | `isUuid` target/parent, `validateNoteBody` ($\le 2000$ chars, control character sanitization) | `ca_notes` (insert) | **No** |
| `updateNoteBody` | `App/app/actions/notes.ts` | Author only | `getSession()`, `.eq("author_id", session.user.id)`, DB trigger `ca_notes_owner_status_only` | `isUuid`, `validateNoteBody`, optimistic locking | `ca_notes` (update) | **No** |
| `setNoteStatus` | `App/app/actions/notes.ts` | Admin (any note); Auditor (own note only) | `getSession()`, conditional author filter for auditor, DB trigger `ca_notes_owner_status_only` | `isUuid`, status enum (`open`/`resolved`), `parent_note_id is null` | `ca_notes` (update) | **No** |
| `deleteNote` | `App/app/actions/notes.ts` | Author only | `getSession()`, `.eq("author_id", session.user.id)`, DB trigger `ca_notes_owner_status_only` | `isUuid`, optimistic locking | `ca_notes` (update soft delete) | **No** |
| `getNotesForEntry` | `App/app/actions/notes.ts` | Admin & Auditor | `getSession()` | `isUuid`, `targetType` enum | `ca_notes` (select) | **No** |
| `getOpenNotesCount` | `App/app/actions/notes.ts` | Admin & Auditor | `getSession()` | None required | `ca_notes` (select head count) | **No** |
| `getInboxNotes` | `App/app/actions/notes.ts` | Admin & Auditor | `getSession()` | `statusFilter` enum check | `ca_notes`, `transactions`, `income`, `categories` (select) | **No** |
| `getSettings` | `App/app/actions/settings.ts` | Admin & Auditor | `getSession()` | None required | `settings` (select id=1) | **No** |
| `updateSettings` | `App/app/actions/settings.ts` | Admin only | `requireAdmin()` | `validateSettings`, optimistic locking (`updated_at`) | `settings` (update id=1) | **No** |
| `checkLedgerEntriesExist` | `App/app/actions/settings.ts` | Admin & Auditor | `getSession()` | None required | `transactions`, `income` (select head count) | **No** |

---

## 3. Secret & Sensitive Pattern Search

Searched current workspace files and Git history across all commits:

| Pattern / Term | Occurrences in Current Files | Occurrences in Git History | Status |
| :--- | :--- | :--- | :--- |
| `service_role` / `SUPABASE_SERVICE_ROLE_KEY` | Mentioned only in documentation/rules (`CLAUDE.md`, `GEMINI.md`, `Security Checklist.md`) and empty in `App/.env.example`. | Committed in initial scaffold commit `3afa36f` as an empty variable `SUPABASE_SERVICE_ROLE_KEY=` with instruction `# (leave empty, server-only, avoid using)`. | **Clean** (never populated or committed) |
| Hardcoded Keys / Tokens | Live project URL and publishable key present in `App/.env.example`. | Added in commit `a54d86a` to `App/.env.example`. | **Medium finding** (see below) |
| Passwords | None. | None. | **Clean** |
| Real Email Addresses | None (only placeholders: `name@example.com` and `intruder@example.com`). | None across all commit diffs. | **Clean** |
| `console.log` | None. | None in any commit. | **Clean** |
| `console.error` | 7 occurrences across server actions and `summary/page.tsx`, outputting DB error code/message. | Retained on server runtime. | **Low finding** (see below) |
| `dangerouslySetInnerHTML` | None. | None. | **Clean** |
| `eval` / `eval(` | None. | None. | **Clean** |
| `NEXT_PUBLIC_` variables | `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` used in `lib/supabase/{client,server,middleware}.ts`. | No private secret prefixed with `NEXT_PUBLIC_`. | **Clean** |

---

## 4. Query `deleted_at` Audit

Every query targeting `income`, `transactions`, and `categories` was analyzed:

1. **`categories`**:
   - `categories/page.tsx`: Explicitly filters `.is("deleted_at", null)`.
   - `actions/categories.ts`: All mutation queries filter `.is("deleted_at", null)`.
   - `layout.tsx`, `ledger/page.tsx`, `summary/page.tsx`, `transactions/page.tsx`, `actions/entries.ts (getHistory)`, `actions/notes.ts (getInboxNotes)`: Intentionally query all categories without `.is("deleted_at", null)`. This is necessary by design to resolve historical category names and breadcrumb paths (`categoryPath()`) for vouchers associated with archived categories. When constructing spending pickers, `pickerOptions()` internally filters out archived categories via `buildTree()`.
2. **`income`**:
   - `income/page.tsx`: Default view enforces `.is("deleted_at", null)`. `showDeleted` toggle is strictly restricted to `isAdmin && params.deleted === "1"`.
   - `actions/entries.ts`: `updateIncome` enforces `.is("deleted_at", null)`; `checkLedgerEntriesExist` enforces `.is("deleted_at", null)`.
   - `getEntry`: Intentionally omits `deleted_at` filter to permit conflict detection and reload of deleted records.
3. **`transactions`**:
   - `transactions/page.tsx`: Default view enforces `.is("deleted_at", null)`. `showDeleted` toggle is strictly restricted to `isAdmin && params.deleted === "1"`.
   - `actions/entries.ts`: `updateTransaction` enforces `.is("deleted_at", null)`; `getEmergencyFundStatus` enforces `.is("deleted_at", null)`; `checkLedgerEntriesExist` enforces `.is("deleted_at", null)`.
4. **`ledger/page.tsx`**:
   - Both income and spend queries filter `q.is("deleted_at", null)` unless `showDeleted` is true.
   - *Observation*: Line 77 sets `const showDeleted = params?.deleted === "1"`. Unlike `/income` and `/transactions`, it does not check `session.role === "admin"`. (Flagged as Low finding).

---

## 5. Security Headers, Proxy Gate, and Route Protection

### Security Headers (`App/next.config.mjs`)
- `Content-Security-Policy`:
  - `default-src 'self'`
  - `script-src 'self' 'unsafe-eval' 'unsafe-inline'`
  - `style-src 'self' 'unsafe-inline'`
  - `img-src 'self' data:`
  - `font-src 'self' data:`
  - `connect-src 'self' https://*.supabase.co wss://*.supabase.co`
  - `frame-ancestors 'none'`
  - `form-action 'self'`
  - `base-uri 'self'`
  - `object-src 'none'`
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`
- `poweredByHeader: false` (removes `X-Powered-By`)

### Proxy & Route Protection Mapping
The Next.js 16 proxy gate (`App/proxy.ts` -> `App/lib/supabase/middleware.ts`) intercepts all routes (excluding static assets):

| Route | Protection Level | Middleware Behavior | Server Component / Layout Gate |
| :--- | :--- | :--- | :--- |
| `/login` | Public auth portal | If already authenticated, redirected to `/`. | Client-side form; rejects invalid credentials with generic error. |
| `/auth/signout` | Route handler | Permitted for unauthenticated or authenticated; signs out and redirects to `/login`. | Server route handler. |
| `/mfa/enroll` | Authenticated (`aal1` or `aal2`) | Unauthenticated redirected to `/login`. | Enrolls TOTP factor. |
| `/mfa/verify` | Authenticated (`aal1` with `aal2` enrolled) | Unauthenticated redirected to `/login`. Fully verified `aal2` redirected to `/`. | Verifies 6-digit TOTP challenge. |
| `/change-password` | MFA-verified (`aal2`) | Unauthenticated redirected to `/login`; unverified MFA redirected to `/mfa/verify` or `/mfa/enroll`. | Client-side password update form. |
| `/` | MFA-verified (`aal2`) | Requires `aal2`; otherwise redirected to `/mfa/verify` or `/login`. | `(app)/layout.tsx` checks `getSession()` $\rightarrow$ redirect to `/login`. Database RPC `balance_summary` checks `public.app_role() = 'aal2'`. |
| `/ledger` | MFA-verified (`aal2`) | Requires `aal2`. | `(app)/layout.tsx` + RLS `public.app_role() = 'aal2'`. |
| `/summary` | MFA-verified (`aal2`) | Requires `aal2`. | `(app)/layout.tsx` + `period_totals` RPC `app_role() is not null`. |
| `/notes` | MFA-verified (`aal2`) | Requires `aal2`. | `(app)/layout.tsx` + RLS `public.app_role() = 'aal2'`. |
| `/income` | MFA-verified (`aal2`) | Requires `aal2`. | `(app)/layout.tsx` + RLS `public.app_role() = 'aal2'`. |
| `/transactions` | MFA-verified (`aal2`) | Requires `aal2`. | `(app)/layout.tsx` + RLS `public.app_role() = 'aal2'`. |
| `/categories` | MFA-verified (`aal2`) | Requires `aal2`. | `(app)/layout.tsx` + RLS `public.app_role() = 'aal2'`. |
| `/settings` | MFA-verified (`aal2`) | Requires `aal2`. | `(app)/layout.tsx` + RLS `public.app_role() = 'aal2'`. |

---

## 6. External Scripts, Fonts, Analytics & Network Calls
- **External Scripts**: None. No Google Analytics, GTM, Vercel Analytics, Posthog, Sentry, or third-party tags.
- **External Fonts**: None. Uses native OS system font stack (`-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto...`).
- **External Network Calls**: None. The only network connections permitted or made are direct to Supabase (`https://*.supabase.co` and `wss://*.supabase.co`).
- **Robots / Crawlers**: `robots: { index: false, follow: false }` set in root layout.

---

## 7. Findings & Recommendations

### [MEDIUM-1] Live Supabase Project URL and Key in `App/.env.example`
- **Location**: `App/.env.example` (lines 2–3)
- **Description**: Commit `a54d86a` populated `App/.env.example` with the active Supabase project endpoint (`https://xzydmkqcfmsejilnmrcm.supabase.co`) and a publishable key (`sb_publishable_Q1nG73w3bReAoF_hgUHhRA_EbKSJp3d`). While publishable keys are public by design, committing the specific project instance details into `.env.example` exposes project metadata in Git. Additionally, `.env.example` uses `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, whereas runtime code reads `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- **Suggested Fix**: Replace specific credentials in `App/.env.example` with placeholder strings:
  ```env
  NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
  NEXT_PUBLIC_SUPABASE_ANON_KEY=
  SUPABASE_SERVICE_ROLE_KEY=
  ```

---

### [MEDIUM-2] Content Security Policy Retains `'unsafe-eval'` in Production
- **Location**: `App/next.config.mjs` (line 14)
- **Description**: The Content Security Policy defines `script-src 'self' 'unsafe-eval' 'unsafe-inline'`. Next.js requires `'unsafe-eval'` during development/turbopack for hot reloading, but in production environments, leaving `'unsafe-eval'` enabled relaxes script execution constraints and increases exposure if DOM-based XSS were ever introduced.
- **Suggested Fix**: Restrict `'unsafe-eval'` to non-production environments:
  ```javascript
  const isDev = process.env.NODE_ENV !== "production";
  // ...
  `script-src 'self' ${isDev ? "'unsafe-eval'" : ""} 'unsafe-inline'`
  ```

---

### [LOW-1] Inconsistent Soft-Delete Toggle Permission on `/ledger`
- **Location**: `App/app/(app)/ledger/page.tsx` (line 77)
- **Description**: On `/income` and `/transactions`, viewing soft-deleted entries requires `isAdmin && params.deleted === "1"`. On `/ledger`, line 77 parses `const showDeleted = params?.deleted === "1"`. If an Auditor manually appends `?deleted=1` to `/ledger`, soft-deleted vouchers are returned. While [[Khanak]] as an auditor legitimately inspects historical entries and audit trails, the URL parameter behavior differs from the other entry views.
- **Suggested Fix**: Align `/ledger` with `/income` and `/transactions`:
  ```typescript
  const showDeleted = session.role === "admin" && params?.deleted === "1";
  ```
  *(Or if Auditor is intended to inspect soft-deleted records across all views, expose explicit UI toggles consistently).*

---

### [LOW-2] Database Exception Messages Output to Server Error Console
- **Location**: `App/app/actions/{categories,entries,notes,settings}.ts` and `App/app/(app)/summary/page.tsx`
- **Description**: Server actions log Postgres errors using `console.error("db error", error.code, error.message)`. If check constraints or database triggers fail, the exception string (which can include values such as emergency balance limits) is written to server logs. User inputs and password fields are never logged.
- **Suggested Fix**: In production environments, replace raw `console.error` calls with structured logging that filters error details, or ensure server log destinations are restricted to authorized administrators.

---

Related: [[Security Checklist]], [[Build Phases]], [[CA Auditor Requirements]], [[Phase 1 Security Test Plan]], [[Phase 5A Notes]]

