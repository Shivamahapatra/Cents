"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function MfaVerifyPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [factorId, setFactorId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    async function loadMfaFactor() {
      if (!isSupabaseConfigured()) {
        setInitializing(false);
        return;
      }

      try {
        const supabase = createClient();
        const { data: factorData, error: factorError } =
          await supabase.auth.mfa.listFactors();

        if (factorError) {
          setError("Failed to retrieve MFA factors. Please sign in again.");
          setInitializing(false);
          return;
        }

        const totp = factorData.totp.find((f) => f.status === "verified") || factorData.totp[0];

        if (!totp) {
          // No verified factor found, redirect to enrollment
          router.push("/mfa/enroll");
          return;
        }

        setFactorId(totp.id);
      } catch {
        setError("Error initializing MFA session.");
      } finally {
        setInitializing(false);
      }
    }

    loadMfaFactor();
  }, [router]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!factorId) {
      setError("No registered authenticator factor found.");
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();
      const challenge = await supabase.auth.mfa.challenge({ factorId });

      if (challenge.error) {
        setError("Could not generate MFA challenge. Please retry.");
        setLoading(false);
        return;
      }

      const verifyRes = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.data.id,
        code: code.trim(),
      });

      if (verifyRes.error) {
        setError("Invalid authentication code. Please check your authenticator app.");
        setLoading(false);
        return;
      }

      // Verification successful; session upgraded to AAL2
      router.push("/");
      router.refresh();
    } catch {
      setError("An error occurred during verification.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    if (isSupabaseConfigured()) {
      const supabase = createClient();
      await supabase.auth.signOut();
    }
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-background text-foreground antialiased relative flex flex-col justify-between overflow-x-hidden">
      {/* Header */}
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

          <div className="bh-badge-positive">
            <span className="w-1.5 h-1.5 rounded-full bg-positive" />
            <span className="hidden sm:inline">Two-factor authentication</span>
          </div>
        </div>
      </header>

      {/* Main Verification Card */}
      <main className="flex-1 flex flex-col items-center justify-center w-full max-w-7xl mx-auto px-4 py-8 sm:py-12">
        <div className="w-full max-w-md">
          <div className="w-full bh-card p-6 sm:p-8 flex flex-col gap-5">
            {/* Header */}
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded bg-indigo-tint border border-accent/25 flex items-center justify-center mb-3">
                <span className="text-xl text-accent select-none font-bold leading-none">₹</span>
              </div>

              <span className="bh-badge mb-2">
                Step 2 of 2 · Authenticator Code
              </span>

              <h1 className="text-xl font-bold text-foreground tracking-tight mt-1">
                Two-Factor Verification
              </h1>
              <p className="text-xs text-foreground-muted max-w-sm mt-1 leading-relaxed">
                Enter the 6-digit code from your authenticator app to complete sign-in.
              </p>
            </div>

            {/* Error state */}
            {error && (
              <div role="alert" className="bh-toast-error">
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

            {initializing ? (
              <div className="flex flex-col items-center justify-center py-8 text-foreground-muted text-xs gap-2">
                <svg className="w-5 h-5 animate-spin text-accent" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                <span>Checking authentication status...</span>
              </div>
            ) : (
              <form onSubmit={handleVerify} className="space-y-4">
                <div className="space-y-1.5 text-center">
                  <div className="flex items-center justify-between text-xs text-foreground-muted px-1">
                    <label htmlFor="totp-code" className="font-medium tracking-wide uppercase text-[11px]">
                      Authenticator Code
                    </label>
                    <span className="flex items-center gap-1 text-[11px] text-positive">
                      <span className="w-1.5 h-1.5 rounded-full bg-positive" />
                      Sync Valid
                    </span>
                  </div>

                  <input
                    id="totp-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    autoFocus
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                    className="bh-input text-center tracking-[0.5em] text-2xl py-3"
                    placeholder="000000"
                  />
                  <p className="text-[11px] text-foreground-muted pt-0.5">
                    Codes rotate every 30 seconds
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={loading || code.length !== 6}
                  className="w-full bh-btn-primary"
                >
                  {loading ? (
                    <>
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      <span>Verifying Code...</span>
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" />
                      </svg>
                      <span>Verify Code</span>
                    </>
                  )}
                </button>

                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="text-xs text-on-surface-variant hover:text-on-surface transition-colors inline-flex items-center gap-1 cursor-pointer"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                    </svg>
                    <span>Sign out and return to login</span>
                  </button>
                </div>
              </form>
            )}

            {/* Note Box */}
            <div className="p-3 rounded-xl bg-surface-container-low border border-surface-container-highest/40 flex items-start gap-2.5 text-left">
              <svg className="w-4 h-4 text-secondary-emerald shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
              <p className="text-[11px] text-on-surface-variant leading-relaxed">
                Two-factor authentication is required for all accounts. Never share your one-time code.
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
