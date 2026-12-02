"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
        const { data: isDemoDb } = await supabase.rpc("is_demo_user");
        if (isDemoDb === true) {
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
    <div className="min-h-screen bg-surface-container-lowest text-on-surface antialiased relative flex flex-col justify-between overflow-x-hidden selection:bg-primary-container selection:text-on-primary-container">
      {/* Radial backdrop glow matching Stitch */}
      <div
        className="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgba(37,99,235,0.12),rgba(1,15,31,0))]"
        aria-hidden="true"
      />

      {/* Top Header */}
      <header className="relative z-10 w-full">
        <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-surface-container border border-surface-container-highest flex items-center justify-center shadow-[0_1px_8px_rgba(0,0,0,0.4)]">
              <span className="text-primary-soft text-lg font-bold select-none leading-none">¢</span>
            </div>
            <div className="flex flex-col">
              <span className="text-base font-bold text-on-surface tracking-tight leading-none">Cents</span>
              <span className="text-[10px] font-semibold text-on-surface-variant uppercase tracking-widest mt-1">
                Private Ledger
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-container border border-surface-container-highest shadow-[0_1px_8px_rgba(0,0,0,0.2)]">
              <span className="w-2 h-2 rounded-full bg-secondary-emerald animate-pulse" />
              <span className="text-xs font-medium text-on-surface">Private ledger</span>
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container-low border border-surface-container-highest/60 text-on-surface-variant text-xs">
              <svg className="w-3.5 h-3.5 text-primary-soft" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              <span className="hidden md:inline font-mono">2FA required</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Authentication Section */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center w-full max-w-7xl mx-auto px-4 py-8 sm:py-12">
        <div className="flex flex-col w-full items-center justify-center relative">
          {/* Subtle ambient glow behind card */}
          <div className="absolute -top-16 w-96 h-96 bg-primary-container/10 rounded-full blur-3xl pointer-events-none -z-10" />
          <div className="absolute bottom-0 right-1/4 w-80 h-80 bg-secondary-container/5 rounded-full blur-2xl pointer-events-none -z-10" />

          {/* Primary Card */}
          <div className="w-full max-w-md bg-surface-container border border-surface-container-highest/70 rounded-2xl shadow-2xl p-6 sm:p-8 relative overflow-hidden backdrop-blur-md">
            {/* Top Micro-Emitter accent line */}
            <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-transparent via-[#2563eb] to-transparent opacity-80" />

            {/* Header with Cents Emblem */}
            <div className="flex flex-col items-center text-center">
              <div className="relative flex items-center justify-center mb-3 group">
                <div className="w-14 h-14 rounded-full bg-surface-container-high border border-surface-container-highest flex items-center justify-center shadow-lg relative transition-transform duration-300 group-hover:scale-105">
                  <span className="text-2xl text-primary-soft select-none font-bold leading-none pl-0.5">¢</span>
                  {/* Status dot */}
                  <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-tertiary-red shadow-[0_0_8px_rgba(219,2,40,0.8)]" />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-2xl font-bold text-on-surface tracking-tight">Cents</span>
                <span className="text-[11px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-surface-container-highest border border-surface-container-highest text-primary-soft font-semibold">
                  Vault
                </span>
              </div>
              <p className="text-[11px] uppercase tracking-widest text-on-surface-variant mt-1 font-medium">
                Private Financial Ledger
              </p>

              {/* Status Pill */}
              <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-low border border-surface-container-highest/60 text-on-surface">
                <span className="w-1.5 h-1.5 rounded-full bg-secondary-emerald" />
                <span className="text-xs text-on-surface-variant font-medium">
                  Allowlist access • Two-factor required
                </span>
              </div>

              <h1 className="text-xl font-semibold text-on-surface tracking-tight mt-6">
                Sign in to your account
              </h1>
              <p className="text-xs text-on-surface-variant mt-1 max-w-xs leading-relaxed">
                Enter your approved email and password to access your ledger.
              </p>
            </div>

            {/* Error Message */}
            {error && (
              <div
                role="alert"
                className="mt-5 p-3 rounded-xl bg-red-950/60 border border-alert-red/60 text-red-200 text-xs flex items-start gap-2.5 animate-fadeIn"
              >
                <svg
                  className="w-4 h-4 text-alert-red shrink-0 mt-0.5"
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
                  className="block text-xs font-medium text-on-surface-variant"
                >
                  Email Address
                </label>
                <div className="relative rounded-xl bg-surface-container-lowest border border-surface-container-highest focus-within:border-primary-container focus-within:shadow-[0_0_12px_0_rgba(37,99,235,0.35)] transition-all">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-outline-border">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 12a4 4 0 10-8 0 4 4 0 008 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-9 9m4.5-1.206a8.959 8.959 0 01-4.5 1.207" />
                    </svg>
                  </div>
                  <input
                    id="vault-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-transparent py-2.5 pl-10 pr-4 text-sm text-on-surface placeholder:text-outline-border/60 focus:outline-none rounded-xl"
                    placeholder="name@example.com"
                  />
                </div>
              </div>

              <div className="space-y-1.5 text-left">
                <label
                  htmlFor="vault-password"
                  className="block text-xs font-medium text-on-surface-variant"
                >
                  Password
                </label>
                <div className="relative rounded-xl bg-surface-container-lowest border border-surface-container-highest focus-within:border-primary-container focus-within:shadow-[0_0_12px_0_rgba(37,99,235,0.35)] transition-all">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-outline-border">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
                    className="w-full bg-transparent py-2.5 pl-10 pr-10 text-sm text-on-surface placeholder:text-outline-border/60 focus:outline-none tracking-widest rounded-xl"
                    placeholder="••••••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-outline-border hover:text-on-surface transition-colors cursor-pointer"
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
                className="w-full py-3 px-4 rounded-xl bg-primary-container text-on-primary-container font-semibold text-sm flex items-center justify-center gap-2 hover:brightness-110 active:scale-[0.99] transition-all shadow-[0_4px_14px_rgba(37,99,235,0.4)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer mt-2"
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
