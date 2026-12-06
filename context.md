# Cents: context

## What it is
Private multi-customer personal finance platform supporting individual customer accounts and one chartered accountant / auditor (Khanak).

## Folder layout
- /App: Next.js code
- /Plans: Sneha's three original plan files (general plan, customer experience, Khanak's experience)
- /LLMWiki/raw: notes and plans (Obsidian vault; .obsidian is git-ignored)

## Decisions made
- Roles: strictly `'customer'` and `'auditor'`. The term `'admin'` is completely removed across all code, types, UI text, and documentation.
- Multi-customer architecture (Phase M2):
  - Every customer has an isolated account keyed by `customer_id` (`auth.uid()`).
  - Ledgers, categories, income, transactions, ca_notes, and settings are strictly partitioned by `customer_id` with composite foreign keys.
  - CA sharing model: `customers.share_with_ca` boolean flag (default `false`).
  - Auditor access is conditional on `share_with_ca = true`. Non-shared customers are completely invisible to the auditor.
  - URL routing: Clean URLs for customers (`/`, `/income`, `/transactions`, `/spending`, `/categories`, `/buckets`, `/ledger`, `/summary`, `/notes`, `/settings`).
  - Auditor lands on `/customers` directory and accesses customer workspaces at `/c/[customerId]/...`.
- Income is logged as individual entries (date, amount, source), not a monthly total.
- Default buckets: Emergency Fund, Savings, Expenses; sub-buckets allowed under any bucket up to 3 levels deep.
- Investments is not a default; it can be added later as an option.
- Khanak cannot create categories or alter financial records.
- Stack: Next.js 16 (App Router), React 19, Supabase (Postgres, Auth, Storage), Vercel.
- All monetary values stored as bigint paise (1 INR = 100 paise).
- Balance floor alert when usable or total balance drops below a user-configurable setting.
- Strictly allowlist-based registration via `public.allowed_users`, mandatory TOTP MFA (`aal2`).
- Zero hard delete policies across all tables (strict soft delete via `deleted_at`).
- Money model resolved in Phase 3 ([[Money Model]]): Total balance = opening balance + income received (gross - TDS) - all spending.
- Savings is calculated (`income - spending`), never logged directly.
- Emergency fund is an internal reserve within the total balance. Using it is flagged `from_emergency = true`; at month-end it is automatically topped back up from the main balance.
- Usable balance = total balance - emergency reserve.
- Opening balance and tracking start month are user-configurable in Settings.
- Income has tax classification (`personal`, `business`, `unsure`, default `unsure`), aligning with transactions.
- Indian Financial Year (1 April - 31 March) in `Asia/Kolkata` time drives ledger ranges and summaries.
- Database RPC `period_totals(p_from, p_to, p_customer_id)` is the single source of truth for financial-year summary reporting.
- Database RPC `balance_summary(p_month, p_customer_id)` is the single source of truth for monthly balance, carried-over month opening balance (`month_opening_paise` in `00014_month_opening_carryover.sql`, with algebraic fallback in `App/lib/balance.ts`), emergency fund calculations, and active lending/settlement cash flows (`00019_lendings.sql`, keeping the exact 19 columns and leaving income/spending/floor formulas intact) (`SECURITY INVOKER` + RLS). No stored balance snapshots; hero balance identity explicitly shows `Opening + Income − Spending + Lendings (net) = Total` on both customer and auditor dashboards.
- Two-way Lendings & Borrowings (`00019_lendings.sql`, `public.lendings`, `App/lib/lendings.ts`, `App/lib/lendingsServer.ts`, `App/app/actions/lendings.ts`, `/lendings` and read-only `/c/[customerId]/lendings` via `App/components/LendingsManager.tsx`): supports `'lent'` and `'borrowed'` entries with optional due date, person grouping, overdue badges (text + icon), one-tap Settle/Reopen (recording `settled_date` in `Asia/Kolkata` with confirmation and Undo toast), soft-delete + Undo, pre-save floor breach warning (warn, don't block), separate Dashboard `LendingSummaryCard` and Calendar `CalendarLendingStrip` (keeping spending/income totals untouched), and inclusion of open borrowed dues (this month + overdue, with undated borrowings shown as a note without subtracting; lent money never counted until settled) inside **Net spendable** and **Safe to spend per day**.
- Dashboard "Safe to spend per day" card (`App/components/SafeToSpendDailyCard.tsx` + `computeSafeToSpendPerDay` in `App/lib/balance.ts`) divides **Net spendable** (`safe_to_spend_paise - upcomingBillsTotalPaise`) by remaining days in the current `Asia/Kolkata` month (inclusive of today), rounded down to whole rupees, with live IST midnight rollover, `Hide Figures` support, read-only auditor display, and explicit states for at/below floor or covered by upcoming bills (`₹0 / day`), closed months, and future months (hidden when tracking data is absent).
- Monthly Recurring Bills (`00018_recurring_bills.sql`, `App/lib/recurring.ts`, `App/lib/recurringServer.ts`, `App/app/actions/recurring.ts`, `/recurring` via `App/components/RecurringManager.tsx`, and Dashboard `App/components/NetSpendableCard.tsx`): free-plan lazy idempotent server-side catch-up (`public.post_due_recurring_bills()`) on customer page loads inserts regular `transactions` dated on the real due day (clamping days 29–31 to month-end including leap years, never back-posting before `start_date` or `tracking_start_month`, never posting future dates or reposting soft-deleted entries thanks to `UNIQUE (recurring_rule_id, recurring_due_date)`). Dashboard shows itemized **Net spendable** (`safe_to_spend_paise` minus unposted upcoming bills, zero double counting, read-only on `/c/[customerId]`, projected bills on future months, hidden on closed months).
- P1 accessibility, typography, and motion polish ([[Impeccable UI Audit]]): enabled mobile pinch-zoom (removed `viewport.maximumScale`), added `prefers-reduced-motion` CSS + `motion-reduce:animate-none` guards, applied `tabular-nums` across financial figures and tables, added dashboard `<h1>` and `"Skip to main content"` links (`id="main-content"`), raised mobile icon/header buttons to ≥ 44px (`min-h-11`), and added branded Stitch Midnight `App/app/not-found.tsx`.
- Database RPC `month_category_spend(p_month, p_customer_id)` aggregates regular vs emergency-fund spending per category for the month (`SECURITY INVOKER` + RLS).
- Monthly Spending Breakdown donut chart (`App/lib/spendingBreakdown.ts`, `App/components/SpendingBreakdownCard.tsx`): hand-written interactive inline SVG donut + accessible text legend shown on both Spending pages (`/spending`, `/transactions`, read-only `/c/[customerId]/spending`) and Dashboards (`/`, read-only `/c/[customerId]`) using existing `month_category_spend` / loaded `transactions` data (zero new queries or dependencies). Shows top 6 Expenses sub-buckets + `"Other"` + dedicated `"Emergency Fund"` slice (direct Expenses root spend labelled `"Expenses (General)"`, largest-remainder `%` summing to 100%), excludes soft-deleted transactions and deleted categories, respects `Hide Figures` and `prefers-reduced-motion`, and uses `tabular-nums`.
- Database RPC `month_daily_spend(p_month, p_customer_id)` aggregates daily regular vs emergency-fund spending, net income (`amount_paise - tds_paise` via `00015_calendar_net_income.sql`), and entry counts for the month in `Asia/Kolkata` dates (`SECURITY INVOKER` + RLS).
- Spending Calendar available at `/calendar` (customer) and `/c/[customerId]/calendar` (auditor, read-only when shared): monthly Net Spend / Net Surplus summary strip above the calendar, Monday-start ISO weeks, heat shading, emergency-reserve and net income markers, live `Asia/Kolkata` midnight rollover for Today highlight, day entry detail drawer, automatic `router.refresh()` after entry create/edit/delete/undo, and month metrics.
- Owner-only Manage Friends (`/friends`): database flag `allowed_users.is_owner` guarded by `SECURITY INVOKER` trigger (`guard_allowed_users_owner()`), DB-backed rate limits, append-only `owner_actions` audit table, explicit + trigger-synced (`00013` `sync_require_password_change()`) `must_change_password` provisioning + `ForcePasswordChangeGate` + automatic rollback on post-create failure, MFA reset (`resetFriendAuthenticator`), `server-only` isolation for `SUPABASE_SERVICE_ROLE_KEY` (Vercel Production Sensitive only), and owner-only customer activity dates via `00017_friend_activity_timestamps.sql` (`owner_list_allowed_users()` returning `is_demo`, `last_ledger_update_at`, and `last_sign_in_at` with zero financial figures; `App/lib/friendActivity.ts` showing IST date + relative days and 30d `Inactive` / 60d `Long inactive` badges excluding owner, auditor, and demo).
- Public demo customer (`00016_demo_account.sql`): single-row `allowed_users.is_demo` boolean flag (`role = 'customer'`, never `is_owner` or `'auditor'`), guarded by `guard_allowed_users_demo()` (`postgres`-only in SQL Editor). `public.app_role()` and app middleware/login allow AAL1 ONLY when `is_demo = true`; every other customer, owner, and auditor continues to require AAL2. Demo accounts are locked down from password changes (DB trigger `guard_demo_password_change()` + server action), `/friends` & owner actions, receipt uploads (actions + storage RLS), exports, goals, settings/CA-sharing changes, and UI Password links, with a reset/reseed SQL script in `App/supabase/migrations/Admin script - reset demo account.sql`.
- Bucket goals apply from next month onwards (`Asia/Kolkata`) via `goals.month` carry-forward and `guard_goal_rules()`, never rewriting past months. `limit_paise = 0` tombstones terminate carry-forward from that month onwards and are centrally filtered (`filterVisibleGoals`) from UI, alerts, auditor view, and JSON export.
- Auditor has read-only access across shared records and change histories; write access is restricted solely to `ca_notes` (inserting and updating own notes).
- Customers cannot edit or delete notes written by the auditor; customers can toggle status (open/addressed/dismissed) and post replies. Hard-deletes and timestamp alterations on notes are blocked at database level.

## Open questions
- **Bahi Khata UI redesign (`redesign` branch, pending visual review):** Design foundation + Dashboard & Navigation shell pass + Ledger / Spending / Income / Add-Edit Entry Sheet pass + Calendar & Day Detail pass completed on branch `redesign` (never merged to `main`). Next step after user preview on Vercel branch URL is the remaining screen-group passes (Recurring/Lendings, Buckets/Summary/Notes/Settings, Auth/Customers/Friends).

## Status
- **`login-splash` branch — Animated Login Logo Splash (2026-12-06):**
  - Added full-screen overlay splash (`App/components/LoginSplash.tsx` + `App/lib/loginSplash.ts`) rendering `<img src="/cents-loading.svg" alt="" />` over Bahi Khata `bg-background` (`#F7F4EE` light / `#141210` dark) for 1.8s with a 0.3s fade-out before unmounting completely from the DOM (`role="status"` + sr-only `"Loading Cents"`).
  - Synchronous inline pre-paint bootstrap (`App/app/login/layout.tsx` + `.cents-login-splash` / `html[data-cents-splash="1"]` in `App/app/globals.css`) prevents form flash on fresh sessions while leaving the login form visible and usable with JavaScript disabled.
  - Plays once per browser session (`sessionStorage` in `try/catch` plus module-level `shownInMemory` fallback for private mode), skips cleanly for `prefers-reduced-motion: reduce` and `?reason=` URLs, dismisses on tap or any key press, focuses `#vault-email` only after unmount (`requestAnimationFrame`), leaves `App/lib/csp.ts` and `App/next.config.mjs` untouched, and includes unit tests in `App/lib/loginSplash.test.ts`.
  - Built cleanly (`typecheck`, `lint`, `next build` `○ /login`, and `293` Vitest tests across `26` files).
- **`app-icon` branch — App Icon, Favicon & PWA Manifest (2026-12-06):**
  - **Generated icon suite from `App/public/cents-icon.svg` via `App/scripts/generate-icons.mjs` (`sharp` dev dependency):**
    - `App/app/icon.svg`: exact copy of `App/public/cents-icon.svg` (`#2B3A67` ink indigo rounded square with `#F7F4EE` rupee mark & faint ledger rule).
    - `App/app/favicon.ico`: multi-resolution ICO (`32x32` and `48x48` PNG payloads).
    - `App/app/apple-icon.png`: `180x180` full-bleed opaque `#2B3A67` square (`hasAlpha = false`) for iOS Home Screen clipping.
    - `App/public/icons/icon-192.png` (`192x192`), `App/public/icons/icon-512.png` (`512x512`, `purpose: "any"`), and `App/public/icons/icon-512-maskable.png` (`512x512` opaque full-bleed `#2B3A67` maskable icon with the mark inside the central 80% safe zone).
  - **Web App Manifest & Serving:** Added `App/app/manifest.ts` (`name`/`short_name: "Cents"`, `display: "standalone"`, `start_url: "/"`, `background_color: "#F7F4EE"`, `theme_color: "#2B3A67"`). Kept existing `viewport.themeColor` (`#F7F4EE` light / `#141210` dark) in `App/app/layout.tsx`, verified `App/lib/csp.ts` permits `/manifest.webmanifest` and all icons via `'self'`, verified `App/proxy.ts` excludes manifest/icon paths for logged-out visitors, and extended `App/lib/middleware.test.ts`.
  - Also includes cherry-picked SVGs (`84258a3`) and login redirect-loop hardening (`247640c`) with full checks passing (`typecheck`, `lint`, `next build`, `288` Vitest tests across `25` files).
- **`redesign` branch — Bahi Khata (Ink Indigo) UI Redesign (2026-12-05):**
  - **Foundation:** Replaced legacy Stitch navy/blue-glass/glow styling across `App/app/layout.tsx`, `App/app/globals.css`, `App/tailwind.config.ts`, `App/lib/spendingBreakdown.ts`, and routes/components with Bahi Khata light (`#F7F4EE` / `#FFFDF9` / `#2B3A67`) and dark (`#141210` / `#1D1A17` / `#8FA3D9`) tokens, `Fraunces` headings, `IBM Plex Sans` (`tabular-nums`) for all numbers/`₹`, 4–6px corners, 1px hairlines, and WCAG AA `>= 4.5:1` verified in `App/lib/themeContrast.test.ts`.
  - **Dashboard & Navigation shell pass (`/impeccable critique` + `/impeccable polish`):**
    - Unified Customer `/` (`DashboardView.tsx`) and Auditor `/c/[customerId]` (`page.tsx`) into one **Top Ledger Folio** (`.bh-card`) leading with `SafeToSpendDailyCard` (`₹ / day`), `NetSpendableCard` itemized math, and `Usable balance` / `Total balance` + explicit `Opening + Income − Spending + Lendings (net) = Total` equation.
    - Stripped duplicate header/sidebar chrome (removed desktop top bar for customers and 5 extra role badges for auditor; moved `Sign Out` out of red at rest), grouped scrollable desktop sidebar (`NavLinks.tsx`) + mobile inline `Add` button + mobile `More` overflow `.bh-sheet` drawer for all routes & open notes indicator, moved `Hide figures` to the top dashboard bar with complete eye SVG, moved `EmergencyButton` into the Emergency fund reserve section, collapsed zero-state Lendings & Goals and redundant `Savings after refill` when ₹0, and eliminated all remaining legacy Stitch tokens, blur orbs, emojis, `rounded-full` status pills, and card shadows across the 12 shell/dashboard files.
  - **Ledger, Spending, Income & Entry Sheet pass (`/impeccable critique` + `/impeccable polish`):**
    - Redesigned `EntryProvider.tsx` (`EntrySheet`) for fast one-handed phone entry: pinned thumb-zone footer buttons (`Cancel`, `Save expense` / `Save income` / `Save changes`), single scrollable form body, `min-h-11` segmented Expense/Income switcher, flat `bg-surface-alt` hero amount block (`tabular-nums`), 4-column `+₹100`..`+₹5,000` steppers, high-contrast emergency reserve warning box (`bg-warning-tint` + SVG warning icon), and collapsible `<summary>` details; removed duplicate desktop FAB and restyled Undo toast with `.bh-card shadow-dialog`.
    - Redesigned `EntryAttachments.tsx` (hairline-divided attachment rows, SVG paperclip, `tabular-nums`, inline non-blocking delete confirmation replacing `window.confirm()`, `min-h-11` primary/secondary buttons).
    - Replaced stacked monthly entry cards with a ruled `.bh-card` folio in `EntryList.tsx` (`divide-y divide-hairline`, `text-positive` net income figures, right-pinned muted delete trigger, hairline-ruled `HistoryPanel`) and created `MonthlyEntriesView.tsx` unifying `/transactions`, `/spending`, `/income`, and auditor `/c/[customerId]/*` routes (Fraunces headings, `Hide figures` toggle for customers, hairline-ruled monthly summary `<dl>`, single empty-state box with direct `Record expense` / `Record income` action, and conditional `<SpendingBreakdownCard />` only when `liveRows.length > 0`).
    - Redesigned `/ledger`, `/c/[customerId]/ledger`, and `LedgerView.tsx`: consolidated desktop `.bh-table` down to 6 columns (`Date`, `Entry`, `Method`, `Classification`, `Amount`, `Remarks`), replaced mobile card stack with ruled folio list, added `Hide figures` toggle for customers (masking table, mobile rows, and detail dialog), surfaced `attachments_count` paperclip badge, added `Escape` modal dismiss, `"custom"` option in `fy-select`, labeled date inputs, removable active-filter chips + `"Reset all"`, human-readable modal header (`Ref #xxxxxxxx` + `"Open month ↗"`), and eliminated all legacy tokens/shadows/emojis/`rounded-full` pills/`py-0.2` across the 11 files (`0` Impeccable `detect` findings).
  - **Calendar & Day Detail pass (`/impeccable critique` + `/impeccable polish`):**
    - Streamlined `/calendar` (`App/app/(app)/calendar/page.tsx`) and `/c/[customerId]/calendar` (`App/app/(app)/c/[customerId]/calendar/page.tsx`) by removing triple nested padding (so all 7 day columns fit comfortably on 375px–390px phones at `>= 44px` tap size without horizontal overflow) and stripping the duplicate auditor `"Read-Only"` banner.
    - Redesigned `SpendingCalendar.tsx` and extracted shared shape-plus-colour marker chips into `CalendarMarkers.tsx`: moved Fraunces `Calendar` heading, customer-only `Hide figures` toggle (`aria-pressed`, hidden for auditor), and `MonthNav` into the unified header; replaced 3 stacked top cards with a hairline-ruled `<dl>` (`Net spend`/`Net surplus`, `Total expenses`, `Net income` leading above the fold); unified heatmap cell & legend classes (`HEAT_LEVELS`) with high-contrast Today styling (`bg-indigo-ink` / inverted `bg-surface` on Level 3 + `ring-accent ring-offset-surface` + desktop `"Today"` badge + legend reference, without colour alone); added non-colour `+` Income and `▲` Emergency chips + descriptive `aria-label`s, arrow-key grid navigation, muted future cells, consolidated 3-metric ruled pace strip (`Daily average`, clickable `Highest day`, `No-spend days`), recovery `"Go to ..."` link in `Before tracking start`, and month-scoped `activeSelectedDate`.
    - Redesigned `DayDetailPanel.tsx` (portaled via `createPortal` to `z-[60]` above the `z-50` mobile bottom nav with `pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)]`, `Escape` dismiss, focus move/restore, body scroll lock, ruled entry rows showing payment method/tax flag/Emergency/Recurring/`Deleted` strikethrough badges + footnote when soft-deleted entries exist, and secondary CTA styling when empty) and `CalendarLendingStrip.tsx` (`.bh-card`, non-zero legs only, `Hide figures` masking, `min-h-11` mobile `Lendings →` button, auditor-appropriate copy).
  - **Login redirect-loop & fail-closed hardening (`redesign` branch, 2026-12-05):**
    - Added fail-closed `checkIsDemoUser(supabase)` helper in `App/lib/demo.ts` (returns `true` only when `!error && data === true`, never throws) and used it in both `App/lib/supabase/middleware.ts` and `App/app/login/page.tsx`.
    - Fixed `/login` ↔ `/` redirect loops in `App/lib/supabase/middleware.ts` (checks `getAuthenticatorAssuranceLevel()` before redirecting `/login` → `/`, redirects `aalError` to `/login?reason=session_error` only when not already on `/login`, and stops redirecting `/login` → `/` whenever a `?reason=` query param is present).
    - Added Postgres `42703` missing-column fallback in `App/lib/session.ts` (`allowed_users.is_demo` retries without `is_demo` and forces `isDemo = false`), updated `App/app/(app)/page.tsx` to redirect unauthorized/roleless signed-in users to `/login?reason=unauthorized`, added `<LoginReasonNotice />` (inside `<Suspense>`) on `App/app/login/page.tsx`, extended `App/proxy.ts` matcher exclusions (`robots.txt`, `sitemap.xml`, `manifest.webmanifest`, `.ico`, `.woff2`), and added loop/fail-closed reproduction tests in `App/lib/middleware.test.ts` and `App/lib/session.test.ts`.
  - Full checks passed on `redesign` after final edit: `typecheck`, `lint`, `next build`, and `288` Vitest tests (`25` files).
- **`main` branch (stable production baseline):**
  All 6 screens of the previous design system, Goals/Red Alerts, Recurring Bills, Lendings/Borrowings, Spending Donut & Calendar, Manage Friends activity timestamps, Demo Account, Performance optimizations, and Exports are live/verified.

## Build phases
See [[Build Phases]] in /LLMWiki/raw.

## Phase 4: Goals and Red Alerts (2026-11-19)
- Migration `00009_goals_and_alerts.sql`: replaced `goals_goal_type_check` with `('limit', 'target')` (default `'limit'`), added unique index `goals_unique_active_per_month`, database guard trigger `guard_goal_rules()` enforcing next-month-onwards immutability (`Asia/Kolkata`) and blocking calculated buckets (`savings`, `emergency_fund`), and `SECURITY INVOKER` RPC `month_category_spend(p_month, p_customer_id)`.
- Pure engine (`App/lib/goals.ts`): `isGoalTombstone`, `filterVisibleGoals` (suppresses `limit_paise = 0` tombstones across UI, alerts, auditor, and JSON export), effective-month carry-forward resolution, 3-level hierarchy spend rollup, emergency-fund spending exclusion + reserve footnote count, 80% amber warning and glowing red breach detection for `limit` (anytime) and `target` (month closed).
- Actions (`App/app/actions/goals.ts`): `setNextMonthGoal`, `clearNextMonthGoal`, `getGoals` (customer-only writes, shared-auditor read-only).
- UI (Stitch Midnight styling): `CategoryTree.tsx` & `/categories` + `/c/[customerId]/categories` goal badges and customer inline editor; `GoalsProgressSection.tsx` & `GoalBreachBanner` integrated into `/` and `/c/[customerId]` dashboards.
- Export & Documentation: `goals` (tombstone-filtered via `filterVisibleGoals`) included in `/export/full-data`; 12 new unit tests in `App/lib/goals.test.ts`; updated [[Phase 4 Notes]], [[Phase 4 Manual Test Plan]], [[Build Phases]], and [[Security Checklist]].

## UI Restyling — Stitch Design System (2026-11-17)
- Screen 1: Login & 2FA (`/login`, `/mfa/verify`, `/mfa/enroll`) restyled to match Stitch midnight palette (`#051424`, `#122131`, `#1c2b3c`, `#273647`, `#2563eb`, `#b4c5ff`, `#4edea3`, `#db0228`).
- Screen 2: Dashboard (`/`) and responsive navigation shell restyled to match Stitch design system.
  - Hardened Auditor Navigation: Dedicated auditor portal headers, client switching banner, and 5 clean bottom-navigation tabs with zero customer-only elements.
- Screen 3: Add Transaction modal (desktop) and bottom sheet (mobile) in `EntryProvider.tsx`:
  - Segmented Expense vs Income selector with active blue/emerald glowing indicator.
  - Hero Amount card with large Indian Rupee formatting (`₹`), quick stepper increment pills (`+₹100`, `+₹500`, `+₹1,000`, `+₹5,000`), exact integer paise math (`addRupeesExact`), and quick-clear.
  - Category / Bucket selector and Source datalist matching Stitch styling tokens.
  - "Paid from emergency fund" toggle card with live reserve status calculation.
  - Collapsible "Additional Details" section for client, invoice, TDS withheld, tax flag, and payment method (DOM-persistent state).
  - Action footer with "Protected ledger" badge, Cancel, and Save actions. Receipt upload kept out as requested.
- Screen 4: Ledger (`/ledger` & `/c/[customerId]/ledger`):
  - Desktop responsive data table with sticky headers, hover highlights, tax classification badges, soft-delete indicator, and direct note count indicators.
  - Mobile card feed with touch-friendly layout, clear date/type/amount hierarchy, and remark triggers.
  - Collapsible search and filter drawer (FY, entry type, tax classification, category/sub-bucket, custom dates, open audit notes, emergency fund, soft-deleted entries).
  - Excel Export button directly accessible from the toolbar.
  - Summary status bar with active search clear button and responsive pagination.
  - Slide-over detail dialog with audit thread inspection (`NotesThread`) and direct edit navigation for customers.
  - Receipt upload / paperclip column excluded until Phase 5B review.
- Screen 5: Settings (`/settings` & `/c/[customerId]/settings`):
  - Customer view (`/settings`): Profile & Privacy card with CA sharing toggle switch (confirmation modal on activation), safety floor and warning buffer settings, emergency fund target, tracking start month, opening balance, Excel workbook export, full JSON data export, privacy notice link, account password change shortcut, and export audit history table.
  - Auditor view (`/c/[customerId]/settings`): Read-only view with client profile and sharing status, tracking start month, opening balance, safety floor, and buffer parameters.
  - Grounded copy throughout without unsupported security claims.
- Screen 6: Auditor Views (`/customers`, `/c/[customerId]`, `/c/[customerId]/summary`, `/c/[customerId]/notes`, `/c/[customerId]/categories`):
  - Directory (`/customers`): Shows only shared customer names with "Shared" badge, zero balance or financial figures.
  - Client Overview (`/c/[customerId]`): Read-only monthly balance floor, emergency fund reserve, and flow breakdowns.
  - FY Summary (`/c/[customerId]/summary` & `/summary`): Annual cash flows, tax classification breakdown, category spend tables, and direct Excel export.
  - Audit Notes Inbox (`/c/[customerId]/notes` & `/notes`): Status filter pills, voucher link banners, expanding conversation threads, and resolve/reopen actions.
  - Categories Tree (`/c/[customerId]/categories`): Read-only bucket hierarchy up to 3 levels deep.

## Phase 5B (2026-11-17)
- Storage & Schema: Migration `00008_receipts_storage.sql` created private bucket `receipts`, metadata columns on `public.attachments`, and strict `storage.objects` RLS policies.
- Validation: Pure helper `App/lib/attachments.ts` with content-based magic bytes detection for JPEG, PNG, WebP, and PDF, file size limit (10MB), and path sanitization.
- Actions: `uploadAttachment`, `getAttachmentSignedUrl` (~60s expiry), `deleteAttachment` (purges storage object + soft-deletes DB row), and `getAttachmentsForEntry`.
- UI: `EntryAttachments.tsx` rendered in voucher modal and EntrySheet; paperclip badge in customer and auditor ledgers; privacy notice on upload button (*"Receipts are private and visible only to you and, if sharing is on, the CA"*).
- Data Rights & Operations: Full JSON export (`/export/full-data`) includes attachments with 1-hour signed URLs; `Removing a Customer` runbook and admin SQL scripts purge customer storage objects.
- Tests & Documentation: 14 new unit tests added (162 total passing), [[Receipts and Attachments]], [[Phase 5B Manual Test Plan]], and [[Security Checklist]] updated.

## Phase 7 (2026-11-09)
- Researched Supabase Auth passkeys & WebAuthn support via official documentation and client libraries.
- Confirmed passkeys issue `aal1` and no production WebAuthn MFA factor issues `aal2`.
- Decided on Option B: deferred to keep the codebase lean and prevent weakening Cents' strict `aal2` database security model.
- Documented revisit triggers and password manager biometric guidance in [[Passkeys Decision]] and [[Friend Guide]].

## Phase 6 (2026-11-09)
- Excel workbook export: Route handlers at `/export` (customers) and `/c/[customerId]/export` (auditor). Six sheets generated: Info, Summary, Income, Spending, Notes, Buckets.
- Full JSON data dump: Route handler at `/export/full-data` providing complete records (profile, settings, buckets, income, spending, CA notes, change logs, export logs) with soft-deleted rows marked.
- Export runtime & duration: Explicitly configured with `export const runtime = 'nodejs'` and `export const maxDuration = 60` across `/export`, `/export/full-data`, and `/c/[customerId]/export`.
- Export transparency promise & failure handling: Implemented in `App/lib/exportUtils.ts` (`decideExportDeliveryOnLogFailure`). If `log_export` fails for an auditor export, delivery is strictly blocked (HTTP 500 friendly message) so unlogged auditor downloads never occur. For a customer's own exports, the file is delivered with an `X-Cents-Export-Warning` header. Unit test coverage added.
- Spreadsheet safety & formula injection: Checked with Context7 and official specs regarding `quotePrefix`. ExcelJS does not have native cell-level `quotePrefix` support; retained literal apostrophe (`'`) prefixing on cells starting with `=`, `+`, `-`, `@`, `\t`, `\r` and verified formula injection tests.
- Export security & auditing: Security definer RPC `log_export` records all exports; customers inspect their export history in Settings under "Exports of my data".
- Privacy & Consent: Plain-language `/privacy` page; blocking modal gate on first customer login until acknowledged (`customers.privacy_ack_at`).
- Operational Runbooks: [[Removing a Customer]] (verbatim scripts for full account deletion and ledger wipe), [[Backups]] (weekly manual `pg_dump` via Session pooler, encrypted offline storage, quarterly restore verification, and Supabase free tier inactivity pause warnings), [[Go-Live Checklist]], and [[Phase 6 Manual Test Plan]].
- Test coverage: Pure unit tests added for `exportUtils` (formula sanitization, paise conversion, filename sanitation, log export failure decision), `exportColumns`, and `privacy` gating (148 tests passing).

## Phase M2 (2026-11-07)
- Multi-customer data model and types: `Role = "customer" | "auditor"`. All types and schema updated with `customer_id`.
- Profile and privacy settings: `customers` table with `display_name` and `share_with_ca` toggle. Added confirmation modal when enabling CA sharing.
- Auditor customer portal (`/customers`) displaying only customers who explicitly enabled `share_with_ca`.
- Customer workspaces (`/c/[customerId]/...`) displaying persistent read-only banner, customer display name, and full ledger/summary/categories/notes audit capabilities.
- Opaque 404/not found error message (*"This customer ledger is either not shared with you or does not exist."*) returned to auditor when accessing unshared or non-existent customer UUIDs.
- Clean customer routes (`/`, `/income`, `/transactions`, `/spending`, `/categories`, `/buckets`, `/ledger`, `/summary`, `/notes`, `/settings`) with mutual redirect protections: auditor visiting clean URLs is redirected to `/customers`; customers visiting `/customers` or `/c/...` are redirected to `/`.
- Documentation created: [[Adding a Friend]], [[Friend Guide]], and [[Multi-Customer Manual Test Plan]]. Updated [[Auditor Guide]], [[Security Checklist]], [[CA Auditor Requirements]], [[Cents Overview]], [[Cents Decisions]], [[Build Phases]], and [[Cents Index]].

## Phase M2 Security Hardening (2026-11-09)
- M-1: `getEntry` updated in `App/app/actions/entries.ts` to explicitly enforce `customer_id` matching for customer sessions and validated active customer ID for auditor sessions.
- M-2: `getNotesForEntry` updated in `App/app/actions/notes.ts` to pre-verify target voucher ownership/sharing before reading notes, and filter `ca_notes` by `customer_id`. `LedgerEntry`, `LedgerView`, `NotesList`, and `NotesThread` updated to thread customer ID.
- L-1: `setNoteStatus` updated in `App/app/actions/notes.ts` to filter by `customer_id` for customer sessions.
- L-2: CSP in `App/next.config.mjs` hardened to omit `'unsafe-eval'` in production; pure helper and unit tests added in `App/lib/csp.ts` and `App/lib/csp.test.ts`.
- L-3: `App/.env.example` sanitized to generic placeholders (`https://your-project.supabase.co`) with no secrets; confirmed `App/.env.local` remains Git-ignored.
- Documentation: Updated [[Security Sweep M2]] with Resolution table.
