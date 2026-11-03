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
    <main className="min-h-screen flex items-center justify-center p-4 bg-background">
      <div className="w-full max-w-sm bg-surface border border-surface-border rounded-xl p-6 sm:p-8 shadow-2xl">
        <div className="text-center mb-6">
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Two-Factor Authentication
          </h1>
          <p className="text-sm text-foreground-muted mt-1">
            Enter the 6-digit code from your authenticator app
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 p-3 rounded-lg bg-red-950/50 border border-alert-red text-red-200 text-sm flex items-start gap-2"
          >
            <svg
              className="w-5 h-5 text-alert-red shrink-0 mt-0.5"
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
            <span>{error}</span>
          </div>
        )}

        {initializing ? (
          <p className="text-center text-sm text-foreground-muted py-6">
            Checking authentication assurance level...
          </p>
        ) : (
          <form onSubmit={handleVerify} className="space-y-4">
            <div>
              <label
                htmlFor="totp-code"
                className="block text-xs font-semibold uppercase tracking-wider text-foreground-muted mb-1.5 text-center"
              >
                Security Code
              </label>
              <input
                id="totp-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                className="w-full text-center tracking-widest text-lg font-mono px-3.5 py-2.5 rounded-lg bg-surface-raised border border-surface-border text-foreground placeholder-foreground-muted/40 focus:outline-none focus:ring-2 focus:ring-accent"
                placeholder="123456"
              />
            </div>

            <button
              type="submit"
              disabled={loading || code.length !== 6}
              className="w-full py-2.5 px-4 rounded-lg bg-accent hover:bg-accent-hover text-white font-medium text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-surface focus:ring-accent disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? "Verifying..." : "Verify Code"}
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              className="w-full py-2 text-center text-xs text-foreground-muted hover:text-foreground transition-colors"
            >
              Sign out and return to login
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

