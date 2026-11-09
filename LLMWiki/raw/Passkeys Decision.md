# Passkeys Decision (Phase 7)

This document records the architectural research, Step 0 findings, and product decision regarding passkey (biometric WebAuthn) authentication in [[Cents Overview|Cents]].

---

## 1. Context & Step 0 Research Findings

During the Phase 7 evaluation, we investigated official Supabase Auth documentation and the installed `@supabase/supabase-js` (v2.118.0 / `@supabase/auth-js` v2.97.0) to determine whether biometric passkeys could satisfy Cents' mandatory **AAL2 (Authenticator Assurance Level 2)** security model.

### Key Technical Findings:
1. **Passkey Sign-In Yields `aal1` Only**:
   - In Supabase Auth, `supabase.auth.signInWithPasskey()` is designed strictly as a passwordless *primary factor* replacement for email/password.
   - Upon successful WebAuthn ceremony verification, Supabase issues a session with `aal: "aal1"` and an Authentication Methods Reference (`amr`) array of `[{ "method": "passkey", ... }]`.
2. **No WebAuthn MFA Factor Reaches `aal2` in Production**:
   - While `@supabase/auth-js` includes draft client definitions for `factorType: 'webauthn'`, Supabase's hosted production backend currently only supports `totp` (authenticator apps) and SMS/phone messaging as multi-factor authentication (MFA) factors that can escalate a session to `aal2`.
   - WebAuthn cannot currently be enrolled as a secondary factor to transition an `aal1` session to `aal2`.
3. **Client Opt-In & Stability**:
   - Passkey methods in `@supabase/supabase-js` require opting into an experimental beta flag:
     ```typescript
     const supabase = createClient(supabaseUrl, supabaseAnonKey, {
       auth: { experimental: { passkey: true } },
     });
     ```
4. **Limits & Environment Settings**:
   - **Limit**: Up to 10 passkeys per user account (`too_many_passkeys` error).
   - **Origins & Development**: The dashboard allows listing multiple origins in `rp_origins` (e.g. `["https://cents.domain.com", "http://localhost:3000"]`), allowing local development alongside production.
5. **Architectural Conflict**:
   - Cents' database security function `public.app_role()` strictly rejects any session where `auth.jwt()->>'aal'` is not `'aal2'`, returning `NULL` for the user's role and causing all RLS policies to deny access.
   - The application middleware similarly blocks any session that has not achieved `aal2`.
   - Therefore, a pure passkey biometric login would either fail to access any ledger data or would require weakening Cents' non-negotiable `aal2` database constraint.

---

## 2. The Two Options Evaluated

1. **Option A: Passkey as an Alternative First Factor (Passkey + TOTP)**
   - Allow users to click "Sign in with a passkey" instead of typing email and password.
   - Because the session is issued at `aal1`, the user would still be redirected to `/mfa/verify` to enter their 6-digit TOTP authenticator code to reach `aal2`.
   - *Verdict*: Does not provide a true 1-tap biometric login experience, adds experimental client flags, and could confuse users who expect Face ID/Touch ID to bypass the TOTP code.

2. **Option B: Do Not Build Passkeys for Now (Deferred)**
   - Keep Cents' existing email + password + TOTP MFA authentication flow unchanged.
   - Modify zero application code and maintain our zero-dependency, stable auth model.

---

## 3. Product Decision

**Decision: Option B (Deferred).**

Cents will not implement passkey authentication at this time. Application code remains untouched, and our strict `aal2` database and middleware enforcement remains completely intact.

---

## 4. Revisit Triggers

Re-evaluate this decision when:
1. **Supabase announces native `aal2` issuance for user-verified passkeys**; or
2. **Supabase officially promotes WebAuthn as a production MFA factor that transitions a session from `aal1` to `aal2`**.
3. **Routine check**: Review the Supabase Auth changelog and release notes every few months for updates on WebAuthn MFA or AAL2 passkeys.

---

## 5. Related References
- [[Security Checklist]] — Mandatory `aal2` session requirements and RLS policies.
- [[Build Phases]] — Phase status and roadmap.
- [[Friend Guide]] — Guidance on password manager biometric convenience.

