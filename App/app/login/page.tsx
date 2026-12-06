"use client";

import { Suspense, useCallback, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LoginSplash } from "@/components/LoginSplash";
import { checkIsDemoUser } from "@/lib/demo";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

const REASON_MESSAGES: Record<string, string> = {
  session_error: "Your session could not be verified. Please sign in again.",
  unauthorized:
    "Your account is not authorised to access this ledger. Please sign in with an approved account.",
};

function LoginReasonNotice() {
  const searchParams = useSearchParams();
  const reason = searchParams.get("reason");
  const message = reason ? REASON_MESSAGES[reason] : undefined;
  if (!message) return null;

  return (
    <div role="status" className="mt-5 bh-toast-warn">
      <svg
        className="w-4 h-4 shrink-0 mt-0.5"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
        />
      </svg>
      <span className="leading-relaxed">{message}</span>
    </div>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const emailInputRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSplashComplete = useCallback(() => {
    emailInputRef.current?.focus();
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!isSupabaseConfigured()) {
      setError("Database connection is not yet configured. Please set environment variables.");
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (signInError || !data.user) {
        // Strict security: generic error message to prevent user enumeration
        setError("Invalid email or password. Please check your credentials.");
        setLoading(false);
        return;
      }

      // Check MFA Status (only the DB-flagged demo user skips AAL2 enrollment/verification)
      const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

      if (aalData?.currentLevel === "aal2") {
        router.push("/");
      } else {
        const isDemoDb = await checkIsDemoUser(supabase);
        if (isDemoDb) {
          router.push("/");
        } else if (aalData?.nextLevel === "aal2") {
          router.push("/mfa/verify");
        } else {
          router.push("/mfa/enroll");
        }
      }
      router.refresh();
    } catch {
      setError("An unexpected authentication error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground antialiased relative flex flex-col justify-between overflow-x-hidden">
      <LoginSplash onComplete={handleSplashComplete} />
      {/* Top Header */}
      <header className="w-full border-b border-hairline bg-surface">
        <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded bg-surface-raised border border-hairline flex items-center justify-center">
              <span className="text-accent text-lg font-bold select-none leading-none">₹</span>
            </div>
            <div className="flex flex-col">
              <span className="font-display text-base font-bold text-foreground tracking-tight leading-none">Cents</span>
              <span className="text-[10px] font-semibold text-foreground-muted uppercase tracking-widest mt-1">
                Private Ledger
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline-flex bh-badge-positive">
              <span className="w-1.5 h-1.5 rounded-full bg-positive" />
              <span>Private ledger</span>
            </span>
            <span className="bh-badge">
              <svg className="w-3.5 h-3.5 text-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              <span className="hidden md:inline">2FA required</span>
            </span>
          </div>
        </div>
      </header>

      {/* Main Authentication Section */}
      <main className="flex-1 flex flex-col items-center justify-center w-full max-w-7xl mx-auto px-4 py-8 sm:py-12">
        <div className="flex flex-col w-full items-center justify-center">
          {/* Primary Folio Card */}
          <div className="w-full max-w-md bh-card p-6 sm:p-8">
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded bg-indigo-tint border border-accent/25 flex items-center justify-center mb-3">
                <span className="text-xl text-accent select-none font-bold leading-none">₹</span>
              </div>

              <div className="flex items-center gap-2">
                <span className="font-display text-2xl font-bold text-foreground tracking-tight">Cents</span>
                <span className="bh-badge-accent">Private</span>
              </div>
              <p className="text-[11px] uppercase tracking-widest text-foreground-muted mt-1 font-medium">
                Allowlist access · Two-factor required
              </p>

              <h1 className="text-xl font-bold text-foreground tracking-tight mt-6">
                Sign in to your account
              </h1>
              <p className="text-xs text-foreground-muted mt-1 max-w-xs leading-relaxed">
                Enter your approved email and password to access your ledger.
              </p>
            </div>

            {/* Reason / Error Message */}
            {!error && (
              <Suspense fallback={null}>
                <LoginReasonNotice />
              </Suspense>
            )}
            {error && (
              <div role="alert" className="mt-5 bh-toast-error">
                <svg
                  className="w-4 h-4 shrink-0 mt-0.5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                  />
                </svg>
                <span className="leading-relaxed">{error}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div className="space-y-1.5 text-left">
                <label
                  htmlFor="vault-email"
                  className="block text-xs font-medium text-foreground-muted"
                >
                  Email Address
                </label>
                <div className="relative rounded border border-hairline-strong bg-surface focus-within:border-accent transition-colors">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-foreground-muted">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 12a4 4 0 10-8 0 4 4 0 008 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-9 9m4.5-1.206a8.959 8.959 0 01-4.5 1.207" />
                    </svg>
                  </div>
                  <input
                    ref={emailInputRef}
                    id="vault-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full min-h-[44px] bg-transparent py-2.5 pl-10 pr-4 text-sm text-foreground placeholder:text-foreground-muted/60 focus:outline-none rounded"
                    placeholder="name@example.com"
                  />
                </div>
              </div>

              <div className="space-y-1.5 text-left">
                <label
                  htmlFor="vault-password"
                  className="block text-xs font-medium text-foreground-muted"
                >
                  Password
                </label>
                <div className="relative rounded border border-hairline-strong bg-surface focus-within:border-accent transition-colors">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-foreground-muted">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                  </div>
                  <input
                    id="vault-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[44px] bg-transparent py-2.5 pl-10 pr-11 text-sm text-foreground placeholder:text-foreground-muted/60 focus:outline-none rounded"
                    placeholder="••••••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute inset-y-0 right-0 min-w-[44px] flex items-center justify-center text-foreground-muted hover:text-foreground transition-colors cursor-pointer"
                  >
                    {showPassword ? (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              {/* Submit CTA */}
              <button
                type="submit"
                disabled={loading}
                className="w-full bh-btn-primary mt-2"
              >
                {loading ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    <span>Signing In...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                    </svg>
                  </>
                )}
              </button>
            </form>

            {/* Footnote Banner */}
            <div className="mt-6 p-3 rounded-xl bg-surface-container-low border border-surface-container-highest/40 flex items-start gap-2.5 text-left">
              <svg className="w-4 h-4 text-secondary-emerald shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              <p className="text-[11px] text-on-surface-variant leading-relaxed">
                Private ledger. Access is limited to approved users.
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 w-full">
        <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col md:flex-row items-center justify-between gap-3 text-xs text-on-surface-variant">
          <div className="flex items-center gap-2">
            <svg className="w-4 h-4 text-secondary-emerald" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
            <span>Private multi-customer ledger • Row Level Security</span>
          </div>
          <div className="flex items-center gap-4 text-[11px]">
            <span>Two-factor protected</span>
            <span className="text-outline-variant">•</span>
            <span>Cents</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
