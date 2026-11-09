# Go-Live Checklist

This checklist details every mandatory verification step required before onboarding live customers to [[Cents Overview|Cents]].

---

## 1. Authentication & Access Controls
- [ ] **Public Sign-ups Disabled:** In Supabase Dashboard -> **Authentication -> Providers -> Email**, ensure "Enable Sign Up" is **OFF**.
- [ ] **MFA Enforced:** Every user (`customer` and `auditor`) must enroll TOTP MFA immediately upon first login. Middleware blocks access to non-AAL2 sessions.
- [ ] **Minimum Password Length:** Enforce a minimum password length of at least 12 characters with symbol and number requirements in Supabase Authentication settings.
- [ ] **Allowlist Verification:** Verify that only confirmed email addresses exist in `public.allowed_users` with their exact designated role (`customer` or `auditor`).

---

## 2. Infrastructure & Deployment Controls
- [ ] **GitHub Production Branch Protection:** Require pull request reviews, passing status checks, and prohibit direct pushes to `main`.
- [ ] **Vercel Preview Protection:** Ensure non-production preview deployments on Vercel are password-protected or restricted to team members to prevent external probing.
- [ ] **Environment Variables:** Verify in Vercel project settings:
  - `NEXT_PUBLIC_SUPABASE_URL` is set to the production Supabase endpoint.
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY` is set to the production Anon key.
  - No `SUPABASE_SERVICE_ROLE_KEY` is present in Vercel or client environments.
- [ ] **2FA on Developer Accounts:** Verify that 2FA is active on the GitHub account, Vercel account, and Supabase account.
- [ ] **Private Repository Confirmation:** Verify that the GitHub repository remote is strictly set to **Private** (`git remote -v`).
- [ ] **Dependabot Alerts:** Verify zero high or critical dependency security alerts on GitHub.

---

## 3. Data Integrity & Privacy Verification
- [ ] **Wipe Test Data:** Run `Admin script - wipe a customer's entries.sql` on all pre-launch testing accounts to guarantee zero mock or seed records remain in the production database.
- [ ] **Real Settings Configuration:** Verify each customer sets their actual `opening_balance`, `tracking_start_month`, and safety floor figures in `/settings`.
- [ ] **Privacy Agreement Gate:** Ensure first-login blocking privacy agreement modal triggers for every new customer until acknowledged.
- [ ] **Baseline Backup:** Execute the initial pre-launch `pg_dump` snapshot per [[Backups]] and encrypt the archive.

---

## 4. Operational Sign-Off
- [ ] Sneha sign-off (Platform Owner).
- [ ] Khanak sign-off (Chartered Accountant / Auditor).

---

## 5. Related References
- [[Security Checklist]] — Exhaustive security control matrix.
- [[Backups]] — Snapshot routines.
- [[Removing a Customer]] — Data disposal routines.
- [[Phase 6 Manual Test Plan]] — Pre-launch test execution.

