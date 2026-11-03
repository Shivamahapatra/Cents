"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function MfaEnrollPage() {
  const router = useRouter();
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    async function startEnrollment() {
      if (!isSupabaseConfigured()) {
        setInitializing(false);
        return;
      }

      try {
        const supabase = createClient();
        const { data, error: enrollError } = await supabase.auth.mfa.enroll({
          factorType: "totp",
          issuer: "Cents",
        });

        if (enrollError) {
          setError(enrollError.message);
          setInitializing(false);
          return;
        }

        setFactorId(data.id);
        setQrCode(data.totp.qr_code);
        setSecret(data.totp.secret);
      } catch {
        setError("Failed to initiate MFA enrollment.");
      } finally {
        setInitializing(false);
      }
    }

    startEnrollment();
  }, []);

  async function handleVerifyEnrollment(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!factorId) {
      setError("No enrollment session active.");
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();
      const challenge = await supabase.auth.mfa.challenge({ factorId });

      if (challenge.error) {
        setError("Failed to initiate challenge. Please retry.");
        setLoading(false);
        return;
      }

      const verifyRes = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.data.id,
        code: code.trim(),
      });

      if (verifyRes.error) {
        setError("Invalid code. Please ensure your device clock is synchronized and retry.");
        setLoading(false);
        return;
      }

      // Enrolled and verified at AAL2
      router.push("/");
      router.refresh();
    } catch {
      setError("Verification failed.");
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
      <div className="w-full max-w-md bg-surface border border-surface-border rounded-xl p-6 sm:p-8 shadow-2xl">
        <div className="text-center mb-6">
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Set Up Two-Factor Authentication
          </h1>
          <p className="text-sm text-foreground-muted mt-1">
            MFA is mandatory for all Cents accounts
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
            Generating authenticator secret...
          </p>
        ) : (
          <div className="space-y-6">
            {qrCode ? (
              <div className="flex flex-col items-center p-4 bg-white rounded-lg mx-auto w-fit">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrCode}
                  alt="Scan this QR code in Google Authenticator or your TOTP app"
                  className="w-48 h-48"
                />
              </div>
            ) : null}

            {secret && (
              <div className="bg-surface-raised p-3 rounded-lg border border-surface-border text-center">
                <span className="block text-xs uppercase tracking-wider text-foreground-muted mb-1">
                  Manual Entry Key
                </span>
                <code className="text-xs font-mono text-accent select-all break-all">
                  {secret}
                </code>
              </div>
            )}

            <form onSubmit={handleVerifyEnrollment} className="space-y-4">
              <div>
                <label
                  htmlFor="verify-code"
                  className="block text-xs font-semibold uppercase tracking-wider text-foreground-muted mb-1.5 text-center"
                >
                  Enter Code from Authenticator
                </label>
                <input
                  id="verify-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  className="w-full text-center tracking-widest text-lg font-mono px-3.5 py-2.5 rounded-lg bg-surface-raised border border-surface-border text-foreground placeholder-foreground-muted/40 focus:outline-none focus:ring-2 focus:ring-accent"
                  placeholder="000000"
                />
              </div>

              <button
                type="submit"
                disabled={loading || code.length !== 6}
                className="w-full py-2.5 px-4 rounded-lg bg-accent hover:bg-accent-hover text-white font-medium text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-surface focus:ring-accent disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? "Activating MFA..." : "Confirm & Activate MFA"}
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                className="w-full py-2 text-center text-xs text-foreground-muted hover:text-foreground transition-colors"
              >
                Sign out
              </button>
            </form>
          </div>
        )}
      </div>
    </main>
  );
}

