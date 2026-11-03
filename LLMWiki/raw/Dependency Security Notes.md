# Dependency Security Notes

Security assessment, vulnerability remediation, and dependency upgrade documentation for Cents (Phase 2.1).

Related concepts: [[Security Checklist]], [[Build Phases]], [[Phase 2 Notes]].

---

### 1. Upgrade Summary: Before vs After

All dependencies in `/App/package.json` are pinned to exact versions with targeted overrides for transitive vulnerabilities:

| Dependency | Before | After | Reason / Advisory Remediated |
|---|---|---|---|
| `next` | `15.1.11` | `16.4.4` | **Critical**: Multiple advisories in 15.x including cache key confusion in image optimization (GHSA-g5qg-72qw-gw5v), SSRF in middleware redirects (GHSA-4342-x723-ch2f), and unauthenticated DoS/RCE vectors. Upgraded to Next.js 16 Active LTS. |
| `react` | `^19.0.0` (resolved 19.3.1) | `19.3.1` | Pinned exact for Next.js 16 peer dependency compliance. |
| `react-dom` | `^19.0.0` (resolved 19.3.1) | `19.3.1` | Pinned exact for Next.js 16 peer dependency compliance. |
| `@supabase/supabase-js` | `^2.48.1` | `2.118.0` | **Low**: `@supabase/auth-js` path routing vulnerability (GHSA-8r88-6cj9-9fh5). |
| `@supabase/ssr` | `^0.5.2` | `0.5.2` | Pinned exact; fully compatible with Next.js 16 server actions and proxy. |
| `postcss` | `^8.5.2` (resolved 8.5.2) | `8.5.32` | **High**: XSS and path traversal in source map auto-loading (GHSA-qx2v-qp2m-jg93, GHSA-r28c-9q8g-f849). |
| `eslint-config-next` | `15.1.7` | `16.4.4` | Pinned exact for Next.js 16 ESLint flat config integration. |
| `eslint` | `^8.57.0` | `9.22.0` | Pinned exact for Next.js 16 flat config support. |
| `@types/react` | `19.3.0` | `19.3.0` | Pinned exact type definitions. |
| `@types/react-dom` | `^19.0.3` | `19.3.0` | Pinned exact type definitions. |
| `overrides.postcss` | — | `8.5.32` | Enforces patched PostCSS across all nested build toolchains. |
| `overrides.sharp` | — | `0.35.5` | **High**: Remediates libvips / libheif / librsvg vulnerabilities inherited in earlier sharp releases. |

---

### 2. Next.js 16 Migration Notes

1. **`proxy.ts` (replaces `middleware.ts`)**:
   - In Next.js 16, the `middleware.ts` file convention was deprecated and renamed to `proxy.ts` to clarify the network routing boundary.
   - The primary handler export was updated to `export async function proxy(request: NextRequest)`.
   - The route matcher and session gate in `proxy.ts` continue to protect every single route except `/login`, redirecting unauthenticated or `aal1` sessions to MFA verification.
2. **ESLint Decoupling (`next lint` removal)**:
   - Next.js 16 removed the internal `next lint` CLI wrapper in favor of executing the standard ESLint CLI directly.
   - Project was migrated to ESLint flat configuration (`eslint.config.mjs`) importing `eslint-config-next/core-web-vitals`.
   - NPM scripts updated to `"lint": "node ./node_modules/eslint/bin/eslint.js ."`.
3. **Async Request APIs**:
   - Next.js 16 strictly requires asynchronous access to `cookies()`, `headers()`, `params`, and `searchParams`. All Cents server actions and route pages were already implemented using async paradigms in Phase 1 & 2.

---

### 3. Vulnerability Audit Status

Running `npm audit --omit=dev` confirms:
```
found 0 vulnerabilities
```
**Zero production vulnerabilities remain.**

Remaining dev-tooling items (15 total: 1 low, 14 moderate):
- Confined exclusively to dev dependencies (`@typescript-eslint`, `minimatch`, `eslint-plugin-import`).
- These packages run only during local development/linting and are not bundled or deployed to the production environment. They will be updated upstream as ESLint v9 ecosystem plugins release updated minor versions.

---

### 4. Monthly Dependency Update Routine

To maintain security hygiene, execute the following routine on the first Tuesday of each month:

1. **Audit Production Vulnerabilities**:
   ```bash
   cd App
   npm audit --omit=dev
   ```
   If any advisory appears, check if the package can be updated or added to `overrides` in `package.json`.
2. **Inspect Outdated Packages**:
   ```bash
   npm outdated
   ```
3. **Run Full Verification Suite**:
   ```bash
   npm run typecheck
   npm test
   npm run lint
   npm run build
   ```
4. **Local Smoke Test**:
   ```bash
   npm start -p 3000
   curl -i http://localhost:3000/
   ```
   Confirm unauthenticated visitors receive `307 Temporary Redirect` to `/login`, and security headers (`Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`) are present.
5. **Git Commit & Push**:
   Never use `npm audit fix --force`. Only commit after all tests, typecheck, lint, and build pass.

