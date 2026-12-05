# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Customers (Primary):** A small, private, allowlist-invited circle of Indian personal-finance users (friends) managing their personal budgets, cash flows, recurring monthly bills, and friend-to-friend lendings/borrowings—primarily on mobile phones in Indian rupees (`₹` / `en-IN`).
- **Auditor (Secondary — Khanak):** One trusted Chartered Accountant who receives read-only access strictly to customers who opt in (`share_with_ca = true`), reviewing monthly balances, FY summaries, tax flags, attachments, and audit note threads (`/c/[customerId]/...`).
- **Owner (Sneha):** A customer account flagged in the database (`is_owner = true`) that can invite allowlisted friends and reset customer 2FA authenticators on `/friends` without ever viewing any friend's financial figures.
- **Demo Visitor:** One locked-down public demo customer (`is_demo = true`) seeded strictly with fake sample data for showcasing the app.

## Product Purpose

Cents is a private, calm, trustworthy personal-finance ledger for everyday clarity in rupees. Success means opening Cents on a phone and knowing within two seconds: how much money is genuinely safe to spend today after protecting your safety floor, emergency reserve, upcoming recurring bills, and borrowed repayments—while keeping every transaction clean and audit-ready for Indian Financial Year (April–March) tax review.

## Positioning

Unlike public SaaS budgeting apps, bank-scraping aggregators, or gamified crypto dashboards, Cents is a strictly private, zero-tracker closed-loop ledger for a known circle of friends with exact integer paise math, soft-delete audit trails, and optional read-only CA collaboration.

## Operating Context

- **Phone-first daily rhythm:** Most entries are logged on a phone in ~3 taps, with quick review of dashboard balances, daily safe-to-spend pace, spending calendar, and sub-bucket breakdown.
- **Timezone & calendar:** All "Today", month boundaries, bill due dates, and Financial Years (1 April – 31 March) run strictly in `Asia/Kolkata` (IST).
- **Zero-trust privacy:** Closed allowlist onboarding (no public sign-ups), mandatory TOTP MFA (`aal2`) for all real accounts, strict per-customer Postgres Row Level Security, zero analytics/trackers, and full self-service Excel/JSON data export.
- **Hosting:** Next.js 16 (App Router) + Supabase Free Tier + Vercel Hobby (`fra1`).

## Capabilities and Constraints

- **Money model:** Exact bigint paise (`1 INR = 100 paise`); carry-over opening balance, net income (gross minus TDS), regular vs emergency-reserve spending, calculated savings, and two-way lending/borrowing cash flows.
- **Planning & controls:** Configurable balance safety floor and warning buffer, 3-level category/sub-bucket tree with next-month carry-forward goals/limits, lazy idempotent monthly recurring bills, and two-way lendings/borrowings with settle/reopen + borrowed dues subtracted from Net Spendable.
- **Auditability:** Strict soft deletes (`deleted_at`), append-only `change_log`, per-voucher audit note threads between customer and auditor, and private Storage receipt attachments.
- **Non-negotiables:** Roles are strictly `'customer'` and `'auditor'` (never `'admin'`); zero fake/placeholder data on live accounts; warnings/alerts must never rely on color alone.

## Brand Commitments

- **Tone:** Calm, trustworthy, slightly warm, personal, and intentionally human-designed — never corporate SaaS and never a crypto/trading terminal.
- **Visual clarity:** Money screens must be glanceable first, with large crisp rupee figures, `tabular-nums`, and unambiguous numerical hierarchy.
- **Confirmed visual rejections (what we are moving away from):**
  - Purple/blue gradients and glowing radial SaaS backdrops
  - Glassmorphism / frosted translucent blur overlays as surface treatment
  - Neon accents
  - Generic Inter/Roboto font defaults
  - Identical rounded cards stacked monotonously everywhere
  - Emoji icons used as UI chrome
  - Pill badges plastered over everything

## Evidence on Hand

- Production codebase in `/App` (`App/app`, `App/components`, `App/lib`, `App/supabase/migrations/00001`–`00019`).
- Original product plans in `/Plans` (read-only).
- Architectural & decision vault in `/LLMWiki/raw`.
- No fabricated testimonials, public user metrics, or marketing claims exist.

## Product Principles

1. **Glanceable rupee truth first:** Every primary screen leads with clear, large, tabular-aligned INR figures and unmistakable mathematical relationships.
2. **Calm honesty over noise:** Prefer quiet typography, crisp rules, and plain text over decorative cards, glow effects, and pill clutter.
3. **Phone-first speed, ledger precision:** Optimize layouts and touch targets for one-handed mobile review and ~3-tap entry, without sacrificing desktop audit density.
4. **Private & auditable by default:** Keep CA sharing explicit, boundaries opaque, and every change traceable without visual surveillance clutter.
5. **Accessible beyond color:** Every risk, breach, overdue, or floor warning communicates through explicit text and clear icons, never hue alone.

## Accessibility & Inclusion

- WCAG AA text contrast across both light and dark modes.
- `font-variant-numeric: tabular-nums` enforced on every currency figure, calendar cell, breakdown legend, and ledger column.
- Full support for `prefers-reduced-motion: reduce` and unrestricted mobile pinch-zoom.
- Minimum 44x44px touch targets on mobile navigation, triggers, and action buttons, plus keyboard focus rings and skip links.
