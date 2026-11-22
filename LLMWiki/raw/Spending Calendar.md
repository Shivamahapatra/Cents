# Spending Calendar

The **Spending Calendar** provides a visual monthly spending heatmap, daily summaries, income/emergency reserve markers, and direct voucher drill-down into the ledger for both customers and shared auditors.

---

## 1. Core Architecture & Features

1. **Monday-Start Grid (`Asia/Kolkata`)**:
   - Standard ISO financial weeks beginning Monday.
   - Padded with preceding and trailing month days for full 7-day row consistency.
   - Month navigation powered by the reusable `MonthNav` component.

2. **Heat Shading Model**:
   - Scaled dynamically to the month's maximum daily spend (`maxDaySpendPaise`).
   - 0 spend: Clean, neutral outline.
   - Spend $\le$ month average: Gentle Stitch midnight blue tint (`bg-primary-container/20` to `/40`).
   - Spend $>$ month average: Prominent illuminated blue (`bg-primary-container/70` with glow).
   - Emergency-reserve spending (`from_emergency = true`) is strictly excluded from daily spending totals and heat levels, following the same principle as [[Goals Engine]].

3. **Markers & Badges**:
   - **Income Marker**: Green dot (`#4edea3` / `bg-secondary-emerald`) indicates income received on that day.
   - **Emergency Reserve Marker**: Amber dot (`#f59e0b` / `bg-alert-amber`) indicates spending drawn from the emergency reserve.

4. **Day Detail Drill-Down**:
   - Tapping any date opens a slide-over panel on desktop or bottom sheet on mobile (`DayDetailPanel.tsx`).
   - Displays exact daily totals: Regular spend, Income, and Emergency reserve spend (with informational banner).
   - Lists individual vouchers and income records for that date.
   - Provides a 1-tap **"Open in ledger"** link routed directly to `${basePath}/ledger?from=YYYY-MM-DD&to=YYYY-MM-DD`.

5. **Month Summary Metrics**:
   - **Total Spent**: Total regular spending for the month.
   - **Daily Average**:
     - Current month: Computed using elapsed days so far (`today`), labelled *"avg per day so far"*.
     - Closed past months: Computed using total days in that month (`daysInMonth`), labelled *"avg per day"*.
     - Future months: ₹0.
   - **Highest Day**: Date and exact amount of peak spending day.
   - **No-Spend Days**: Count of days with ₹0 regular spend between the customer's tracking start month and today (current month) or full month (past months). Never counts future dates.

6. **Privacy & Roles**:
   - **Hide Figures**: Fully integrated toggle to mask all figures with `••••••` across cells, summaries, and day details.
   - **Customer View**: Accessible at `/calendar` and linked from the sidebar and dashboard.
   - **Auditor View**: Accessible at `/c/[customerId]/calendar`, read-only, gated behind `customers.share_with_ca = true`. Returns HTTP 404 (`notFound()`) if unshared.
   - **Pre-tracking Guard**: Months prior to the customer's `tracking_start_month` render a clean informational state without showing misleading data.

---

## 2. Database Aggregate: `month_daily_spend`

- Migration: `App/supabase/migrations/00010_daily_spend.sql`
- Security: `SECURITY INVOKER` function with `search_path = public, pg_temp`.
- RLS: Inherits caller's role (`app_role()`); customers restricted strictly to their own UUID; auditors restricted to shared customer UUIDs.
- Performance: Single `Promise.all` round-trip in Next.js Server Components with zero sequential waterfall calls.
