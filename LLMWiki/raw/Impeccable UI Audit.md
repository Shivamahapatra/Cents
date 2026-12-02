# Impeccable UI Audit & Design Critique — Cents

Audited read-only using the globally installed `impeccable` (`pbakaus/impeccable`, v4.13.0) `audit`, `critique`, and deterministic `detect` methodology across Cents' Stitch Midnight UI. No application files were modified during this audit.

Related: [[Cents Overview]], [[Money Model]], [[Build Phases]], [[Phase 4 Notes]], [[Security Checklist]]

---

## Method & Provenance

- **Method**: Read-only codebase inspection + deterministic CLI detector (`impeccable detect --json App`) against `reference/audit.md`, `reference/critique.md`, and `reference/critique-rubric.md`.
- **Browser / Live Overlay Note**: No local Next.js dev server was started and live CDP browser contrast/screenshot inspection was skipped in this static pass. Contrast ratios noted below are calculated from hex tokens in [tailwind.config.ts](file:///o:/AI%20projects/Cents/App/tailwind.config.ts) and [globals.css](file:///o:/AI%20projects/Cents/App/app/globals.css).

---

## Audit Health Score (Technical — `/20`)

| # | Dimension | Score | Key Finding |
|---|---|---|---|
| 1 | Accessibility | 2/4 | `viewport.maximumScale: 1` blocks mobile pinch-zoom; 0 `prefers-reduced-motion` guards; missing `<h1>` on `/` and skip link; small mobile sign-out button (`p-1.5`) |
| 2 | Performance | 3/4 | Clean React Server Components + parallel RPC/query fetching; two continuous `animate-pulse` emitters in persistent chrome |
| 3 | Theming | 2/4 | Parallel token sets in `globals.css` vs `tailwind.config.ts`; off-palette `text-purple-300` flagged by `impeccable detect`; no `DESIGN.md` |
| 4 | Responsive Design | 2/4 | Mobile bottom nav exposes only 4 routes (hiding Calendar, FY Summary, and Audit Notes); `maximumScale: 1` locks zoom |
| 5 | Implementation Integrity | 3/4 | Strong domain specificity (IST dates, paise math, Hide Figures, non-color breach banners), softened by repeated header/sidebar chrome and missing `not-found.tsx` |
| **Total** | | **12/20** | **Acceptable (clear, high-leverage improvements identified)** |

---

## Critique Health Score (Nielsen Heuristics — `/40`)

| # | Heuristic | Score | Key Issue / Next Point |
|---|---|---|---|
| 1 | Visibility of System Status | 3/4 | Excellent floor banners, emergency-refill copy, and live midnight rollover; redundant `Private ledger` badge repeated 3× steals signal |
| 2 | Match System / Real World | 4/4 | Indian FY (Apr–Mar), `₹` `en-IN` grouping, IST calendar boundaries, and plain-English `Net spend` / `Net surplus` labels |
| 3 | User Control and Freedom | 3/4 | 10-second Undo toast, Escape close on dialogs, clear filters; mobile nav lacks direct access to Calendar / FY Summary / Notes |
| 4 | Consistency and Standards | 2/4 | Mixed token naming (`foreground-muted` vs `on-surface-variant`, `tertiary-red` vs `alert-red`) and off-palette purple in `SummaryView` / `LedgerView`; missing `tabular-nums` |
| 5 | Error Prevention | 4/4 | Conflict detection on stale edits, fail-closed floor/emergency guards, confirmation modal before enabling CA sharing |
| 6 | Recognition Rather Than Recall | 3/4 | Subtitles on cards explain formulas inline (`Opening + Income − Spending`), but 10-item flat sidebar blurs navigation grouping |
| 7 | Flexibility and Efficiency | 2/4 | Quick rupee stepper pills on entry sheet work well; desktop lacks keyboard skip link and mobile lacks quick access to Calendar/Notes |
| 8 | Aesthetic and Minimalist Design | 2/4 | Repetitive `Private ledger` / email / `Sign Out` controls across top bar + sidebar + hero widget, plus Quick Shortcuts duplicating sidebar links |
| 9 | Error Recovery | 3/4 | Friendly DB error mapping and reload-latest recovery button; missing branded `app/not-found.tsx` page |
| 10 | Help and Documentation | 3/4 | Good inline explanations across Settings & Privacy; missing `DESIGN.md` / `PRODUCT.md` reference |
| **Total** | | **29/40** | **Good (solid foundation; polish typography, navigation grouping, and a11y)** |

---

## Design Specificity Verdict

- **Assessment**: **Product-grounded.** Cents feels genuinely built for an Indian private ledger + CA workflow (Indian rupee grouping, `Hide Figures` privacy toggle, `From emergency reserve`, non-color-only breach banners, and clean customer/auditor separation) rather than a generic SaaS template.
- **Deterministic Scan (`impeccable detect --json App`)**:
  - **1 finding**: `ai-color-palette` warning at [SummaryView.tsx](file:///o:/AI%20projects/Cents/App/app/(app)/summary/SummaryView.tsx#L381) (`text-purple-300 on heading`), plus manual scan confirming purple class usage in [LedgerView.tsx](file:///o:/AI%20projects/Cents/App/app/(app)/ledger/LedgerView.tsx).

---

## Detailed Findings by Severity

### P1 — Major (Fix Before Next Polish Pass)

1. **[F1 · P1 · A11y / Responsive] Pinch-to-Zoom Disabled (`maximumScale: 1`)**
   - **Location**: [layout.tsx](file:///o:/AI%20projects/Cents/App/app/layout.tsx#L13-L18)
   - **Why it matters**: Locks mobile zoom (`maximumScale: 1`), breaking WCAG 2.1 SC 1.4.4 for users trying to zoom dense rupee tables or compact calendar cells.
   - **Fix**: Remove `maximumScale: 1` from `viewport`.
   - **Command**: `/impeccable harden`

2. **[F2 · P1 · A11y / Motion] Missing `prefers-reduced-motion` Support & Continuous `animate-pulse`**
   - **Location**: [globals.css](file:///o:/AI%20projects/Cents/App/app/globals.css#L18-L30), [layout.tsx](file:///o:/AI%20projects/Cents/App/app/(app)/layout.tsx#L140), [layout.tsx](file:///o:/AI%20projects/Cents/App/app/(app)/layout.tsx#L164), [login/page.tsx](file:///o:/AI%20projects/Cents/App/app/login/page.tsx#L83)
   - **Why it matters**: Zero reduced-motion media queries exist in the stylesheet, yet sticky headers pulse continuously (`animate-pulse`), violating WCAG SC 2.3.3.
   - **Fix**: Add `@media (prefers-reduced-motion: reduce)` guards and replace infinite `animate-pulse` status dots with static emerald indicators.
   - **Command**: `/impeccable animate`

3. **[F3 · P1 · Typography / A11y] Missing `tabular-nums`, No Top-Level `<h1>` on Dashboard, No Skip Link**
   - **Location**: [DashboardView.tsx](file:///o:/AI%20projects/Cents/App/app/(app)/DashboardView.tsx#L186-L515), [SummaryView.tsx](file:///o:/AI%20projects/Cents/App/app/(app)/summary/SummaryView.tsx#L345-L350), [NavLinks.tsx](file:///o:/AI%20projects/Cents/App/components/NavLinks.tsx#L138-L188)
   - **Why it matters**: Financial tables and KPI stacks use proportional sans figures without `tabular-nums`, causing column drift; `/` starts at `h2`/`h3` without a semantic `<h1>`; keyboard users tab through 10 sidebar items on every page load without a skip link.
   - **Fix**: Apply `tabular-nums` to all currency metrics/table cells, add a clean dashboard `<h1>` header, and add an accessible `"Skip to main content"` link at the top of `NavLinks`.
   - **Command**: `/impeccable typeset`

4. **[F4 · P1 · Responsive / IA] Mobile Nav Hides Calendar, FY Summary, and Audit Notes; Unchunked Desktop Sidebar**
   - **Location**: [NavLinks.tsx](file:///o:/AI%20projects/Cents/App/components/NavLinks.tsx#L32-L135), [NavLinks.tsx](file:///o:/AI%20projects/Cents/App/components/NavLinks.tsx#L261-L328)
   - **Why it matters**: Mobile bottom nav only surfaces 4 routes (`Home`, `Ledger`, `Buckets`, `Settings`), stranding `Calendar`, `FY Summary`, and `Notes` (along with the open audit-notes count badge). Meanwhile, desktop renders 9–10 ungrouped sidebar items in one flat column.
   - **Fix**: Group desktop nav into 3 scannable sections (`Overview`, `Entries`, `Review & Account`) and add a lightweight mobile `"More"` drawer/menu so Calendar, FY Summary, Notes (with badge), and Friends are 1 tap away on phones.
   - **Command**: `/impeccable adapt`

### P2 — Minor (Next Polish Pass)

5. **[F5 · P2 · Theming / Slop Check] Off-Palette Purple Classes & Dual Token Definitions**
   - **Location**: [SummaryView.tsx](file:///o:/AI%20projects/Cents/App/app/(app)/summary/SummaryView.tsx#L381), [LedgerView.tsx](file:///o:/AI%20projects/Cents/App/app/(app)/ledger/LedgerView.tsx), [globals.css](file:///o:/AI%20projects/Cents/App/app/globals.css#L5-L16), [tailwind.config.ts](file:///o:/AI%20projects/Cents/App/tailwind.config.ts#L11-L39)
   - **Why it matters**: `text-purple-300` breaks the Stitch Midnight navy/blue/emerald/amber/red system and triggered `impeccable detect`'s `ai-color-palette` warning; parallel token names (`surface-raised` vs `surface-container-high`) risk visual drift.
   - **Fix**: Replace purple accents with `primary-soft` / `secondary-emerald` tokens, consolidate tokens into CSS variables, and capture `DESIGN.md`.
   - **Command**: `/impeccable colorize` & `/impeccable document`

6. **[F6 · P2 · Minimalist Design] Redundant Shell Chrome & Duplicate Dashboard Shortcuts**
   - **Location**: [layout.tsx](file:///o:/AI%20projects/Cents/App/app/(app)/layout.tsx#L158-L188), [NavLinks.tsx](file:///o:/AI%20projects/Cents/App/components/NavLinks.tsx#L216-L253), [DashboardView.tsx](file:///o:/AI%20projects/Cents/App/app/(app)/DashboardView.tsx#L628-L756)
   - **Why it matters**: Desktop shows the user email, `Privacy`, `Password`, `Sign Out`, and `Private ledger` status simultaneously in the sidebar footer AND sticky top bar (plus `Private ledger` inside the Hero Balance Widget). Quick Shortcuts duplicates links permanently visible in the sidebar.
   - **Fix**: Slim down desktop top chrome (or remove redundant account links already anchored in the sidebar profile card) and trim duplicate dashboard cards.
   - **Command**: `/impeccable distill`

7. **[F7 · P2 · Foundations & Touch Targets] Undersized Mobile Sign-Out Hit Area, Micro-Contrast, Missing `app/not-found.tsx`**
   - **Location**: [layout.tsx](file:///o:/AI%20projects/Cents/App/app/(app)/layout.tsx#L144-L152) (`p-1.5` icon button < 44px), `outline-border` (`#8d90a0`) on `surface-container-high` (`#1c2b3c`, ~4.3:1), missing `App/app/not-found.tsx`.
   - **Fix**: Raise mobile header sign-out button to `min-h-11 min-w-11`, lighten secondary muted text token for ≥ 4.5:1 AA contrast across all card elevations, and add a branded `not-found.tsx`.
   - **Command**: `/impeccable polish`

---

## Recommended Action Order

1. **[P1] `/impeccable harden` + `/impeccable animate`**: Remove `maximumScale: 1`, add `prefers-reduced-motion` support, stop `animate-pulse` on static badges, fix `<44px` mobile sign-out target, and add `app/not-found.tsx`.
2. **[P1] `/impeccable typeset`**: Enforce `tabular-nums` across financial figures/tables, add dashboard `<h1>`, and add keyboard skip link.
3. **[P1] `/impeccable adapt`**: Group desktop sidebar links cleanly and make `Calendar`, `FY Summary`, and `Notes` (with unread count) reachable on mobile.
4. **[P2] `/impeccable colorize` + `/impeccable distill` + `/impeccable document`**: Remove off-palette purple in `SummaryView` / `LedgerView`, deduplicate header/sidebar chrome, and generate `DESIGN.md`.
5. **[P2] `/impeccable polish`**: Final AA contrast + spacing alignment pass across customer and auditor views.
