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

## 5. Live Supabase API Probe & Re-evaluation (2026-11-22)

To verify the state of passkey and WebAuthn MFA support directly on the live hosted Supabase project (`https://xzydmkqcfmsejilnmrcm.supabase.co`, GoTrue `v2.198.0`), an isolated live probe was run using a dedicated throwaway test user (`cents-test@example.com`).

### 5.1 Exact API Probe Results

1. **Step 1: Password Authentication (`POST /auth/v1/token?grant_type=password`)**:
   - **HTTP Status**: `200 OK`
   - **Session Claims**: `aal: "aal1"`, `amr: [{"method": "password", "timestamp": 1795353773}]`
   - *Confirmation*: Standard password authentication establishes an `aal1` session as expected.

2. **Step 2: WebAuthn MFA Enrollment (`POST /auth/v1/factors` with `factor_type: "webauthn"`)**:
   - **HTTP Status**: `422 Unprocessable Entity`
   - **Raw Response Body**:
     ```json
     {
       "code": 422,
       "error_code": "mfa_webauthn_enroll_not_enabled",
       "msg": "MFA enroll is disabled for WebAuthn"
     }
     ```
   - *Proof*: The hosted Supabase backend explicitly **rejects** enrolling WebAuthn as an MFA factor with `mfa_webauthn_enroll_not_enabled`. On managed Supabase Cloud, WebAuthn cannot be used as a secondary MFA factor to achieve `aal2`.

3. **Step 3: Passkey Registration Options (`POST /auth/v1/passkeys/registration/options`)**:
   - **HTTP Status**: `200 OK`
   - **Raw Response Body**:
     ```json
     {
       "challenge_id": "ece83599-c9e8-4de8-913e-cf8f877e5d8c",
       "options": {
         "rp": {
           "name": "Cents",
           "id": "cents-lippanart.vercel.app"
         },
         "user": {
           "name": "cents-test@example.com",
           "displayName": "cents-test@example.com",
           "id": "OWUzNTEyZGUtZjk3Mi00ZjY1LWI4Y2YtZmZlZGI5Y2U2MmUy"
         },
         "challenge": "qyK2s8UucTk6hWyy4C6dGXkZV5TTSqs7X7ZzQ-OZLzo",
         "pubKeyCredParams": [
           {"type": "public-key", "alg": -7},
           {"type": "public-key", "alg": -35},
           {"type": "public-key", "alg": -36},
           {"type": "public-key", "alg": -257},
           {"type": "public-key", "alg": -258},
           {"type": "public-key", "alg": -259},
           {"type": "public-key", "alg": -37},
           {"type": "public-key", "alg": -38},
           {"type": "public-key", "alg": -39},
           {"type": "public-key", "alg": -8}
         ],
         "timeout": 300000,
         "authenticatorSelection": {
           "residentKey": "required",
           "userVerification": "preferred"
         },
         "attestation": "none"
       },
       "expires_at": 1795354074
     }
     ```
   - *Proof*: Passkey registration options endpoint is live, enabled, and functional in the project (configured for RP `cents-lippanart.vercel.app`).

### 5.2 What the Node.js Probe Proves and Does Not Prove

- **What it PROVES**:
  - The hosted Supabase instance **actively blocks** `mfa.enroll({ factorType: "webauthn" })` with error code `mfa_webauthn_enroll_not_enabled` (HTTP 422). Thus, **WebAuthn-MFA cannot be enrolled or used to satisfy AAL2** on this Supabase project.
  - The hosted Supabase instance **supports native primary passkey registration** (`POST /passkeys/registration/options` returns HTTP 200 with valid WebAuthn options and RP configuration).
- **What it DOES NOT PROVE**:
  - Because Node.js lacks browser WebAuthn biometric APIs (`navigator.credentials.create()` / `navigator.credentials.get()`), this probe could not complete the client cryptographic ceremony or submit the verified assertion to `/passkeys/registration/verify` or `/token?grant_type=webauthn`.
  - It therefore does not independently generate a live passkey token, but Supabase's published architecture and GoTrue codebase confirm that passkey logins issue tokens with `aal: "aal1"` and `amr: [{"method": "passkey", ...}]`.

### 5.3 Supabase Changelog, Step-up Security Fix, and Unverified Claims Note

- **Passkeys Beta Launch**: Released May 28, 2026 as a passwordless primary credential (`signInWithPasskey()`), granting `aal1`.
- **AAL Enforcement Fix (v2.190.0 / commit `7e6f2e4`)**:
  - Supabase Auth added checks in `internal/api/passkey_registration.go` titled `"passkeys: enforce AAL checks on passkey registration and deletion"` so low-assurance sessions cannot register or delete passkeys without meeting required AAL levels.
  - *Verification note*: While the commit message and changelog entry in v2.190.0 are documented in release notes, specific PR discussion nuances (such as whether this was assigned internal PR #2565) remain unverified without direct GitHub API token access to the private or public pull request metadata.

### 5.4 Architectural Conclusion: Can Option A or WebAuthn-MFA Be Built?

1. **WebAuthn-MFA Design**:
   - **NOT POSSIBLE** on this Supabase project. The backend explicitly returns `422 Unprocessable Entity` (`mfa_webauthn_enroll_not_enabled`). Users cannot enroll a biometric key or YubiKey as a second factor to elevate from `aal1` to `aal2`.
2. **Option A (Passkey as Primary Factor + TOTP MFA)**:
   - **TECHNICALLY POSSIBLE, BUT ARCHITECTURALLY UNDESIRABLE**:
     - Supabase accepts passkey registration (`/passkeys/registration/options` returned HTTP 200) and would issue an `aal1` session upon sign-in.
     - However, because Cents strictly enforces `aal2` in `public.app_role()` and middleware, a passkey login would **not** grant access to the application or database. The user would still be redirected to `/mfa/verify` to enter a 6-digit TOTP code.
     - This breaks the seamless 1-tap biometric user experience and adds significant complexity for zero reduction in login steps.
3. **Verdict**:
   - **Maintain Option B (Deferred)**. Cents retains its clean, rock-solid email + password + TOTP MFA flow. No app code or database security policies will be altered.

---

## 6. Related References
- [[Security Checklist]] — Mandatory `aal2` session requirements and RLS policies.
- [[Build Phases]] — Phase status and roadmap.
- [[Friend Guide]] — Guidance on password manager biometric convenience.

