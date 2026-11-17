"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function MfaEnrollPage() {
  const router = useRouter();
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [showManualKey, setShowManualKey] = useState(false);
  const [copied, setCopied] = useState(false);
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

  async function handleCopyKey() {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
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
    <div className="min-h-screen bg-surface-container-lowest text-on-surface antialiased relative flex flex-col justify-between overflow-x-hidden selection:bg-primary-container selection:text-on-primary-container">
      {/* Radial backdrop glow */}
      <div
        className="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgba(37,99,235,0.12),rgba(1,15,31,0))]"
        aria-hidden="true"
      />

      {/* Header */}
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

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-container-low border border-surface-container-highest/60 text-on-surface-variant text-xs">
            <span className="w-2 h-2 rounded-full bg-secondary-emerald" />
            <span className="hidden sm:inline">Two-factor authentication</span>
          </div>
        </div>
      </header>

      {/* Main Enrollment Card */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center w-full max-w-7xl mx-auto px-4 py-8 sm:py-12">
        <div className="relative w-full max-w-md flex flex-col items-center">
          <div className="absolute -top-12 left-1/2 -translate-x-1/2 w-80 h-80 bg-primary-container/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-10 left-1/4 w-60 h-60 bg-secondary-container/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative w-full bg-surface-container border border-surface-container-highest/70 rounded-2xl shadow-2xl p-6 sm:p-8 flex flex-col gap-5 overflow-hidden backdrop-blur-md">
            {/* Top Micro-Emitter accent line */}
            <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-transparent via-[#2563eb] to-transparent opacity-80" />

            {/* Header */}
            <div className="flex flex-col items-center text-center">
              <div className="relative mb-3">
                <div className="w-14 h-14 rounded-2xl bg-surface-container-high border border-surface-container-highest flex items-center justify-center shadow-[0_0_24px_rgba(37,99,235,0.25)]">
                  <span className="text-2xl text-primary-soft select-none font-bold leading-none -translate-y-0.5">¢</span>
                </div>
                {/* Status dot */}
                <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-tertiary-red opacity-75" />
                  <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-tertiary-red" />
                </span>
              </div>

              {/* Step Indicator Pill */}
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-low border border-surface-container-highest/60 mb-2">
                <span className="w-1.5 h-1.5 rounded-full bg-secondary-emerald" />
                <span className="text-[11px] uppercase tracking-wider text-on-surface-variant font-medium">
                  Step 2 of 2 • Authenticator Setup
                </span>
              </div>

              <h1 className="text-xl font-bold text-on-surface tracking-tight mt-1">
                Set Up Authenticator App
              </h1>
              <p className="text-xs text-on-surface-variant max-w-sm mt-1 leading-relaxed">
                Scan this QR code with Google Authenticator, 1Password, or Authy to connect your account.
              </p>
            </div>

            {/* Error Message */}
            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-950/60 border border-alert-red/60 text-red-200 text-xs flex items-start gap-2.5 animate-fadeIn"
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

            {initializing ? (
              <div className="flex flex-col items-center justify-center py-8 text-on-surface-variant text-xs gap-2">
                <svg className="w-5 h-5 animate-spin text-primary-soft" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                <span>Generating authenticator secret...</span>
              </div>
            ) : (
              <div className="space-y-5">
                {/* QR Code Container */}
                {qrCode ? (
                  <div className="flex flex-col items-center">
                    <div className="p-3.5 bg-white rounded-2xl shadow-[0_0_28px_-4px_rgba(180,197,255,0.35)] flex items-center justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={qrCode}
                        alt="Scan this QR code in Google Authenticator or your TOTP app"
                        className="w-44 h-44 sm:w-48 sm:h-48"
                      />
                    </div>
                  </div>
                ) : null}

                {/* Manual Entry Key Collapsible */}
                {secret && (
                  <div className="w-full flex flex-col items-center">
                    <button
                      type="button"
                      onClick={() => setShowManualKey(!showManualKey)}
                      className="group flex items-center gap-1.5 text-xs text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
                    >
                      <span>Can&apos;t scan the QR code?</span>
                      <svg
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${showManualKey ? "rotate-180" : ""}`}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>

                    {showManualKey && (
                      <div className="w-full mt-2.5 flex flex-col gap-1">
                        <div className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-surface-container-lowest border border-surface-container-highest shadow-inner">
                          <div className="flex items-center gap-2 min-w-0 pr-2">
                            <svg className="w-4 h-4 text-primary-soft shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                            </svg>
                            <span className="font-mono text-xs tracking-wider text-on-surface font-semibold select-all truncate">
                              {secret}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={handleCopyKey}
                            className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container-high hover:bg-primary-container text-on-surface hover:text-on-primary-container text-[11px] font-medium transition-all active:scale-95 cursor-pointer"
                          >
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                            </svg>
                            <span>{copied ? "Copied!" : "Copy"}</span>
                          </button>
                        </div>
                        <p className="text-[10px] text-on-surface-variant/70 text-left pl-1">
                          Base32 Secret: Time-based One-Time Password (TOTP)
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Verification Form */}
                <form onSubmit={handleVerifyEnrollment} className="space-y-4 pt-1">
                  <div className="space-y-1.5 text-center">
                    <div className="flex items-center justify-between text-xs text-on-surface-variant px-1">
                      <label htmlFor="enroll-code" className="font-medium tracking-wide uppercase text-[11px]">
                        Enter 6-digit Code to Confirm
                      </label>
                      <span className="flex items-center gap-1 text-[11px] text-secondary-emerald">
                        <span className="w-1.5 h-1.5 rounded-full bg-secondary-emerald" />
                        Live Sync
                      </span>
                    </div>

                    <input
                      id="enroll-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      required
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                      className="w-full text-center tracking-[0.5em] text-2xl font-mono py-3 px-4 rounded-xl bg-surface-container-lowest border border-surface-container-highest text-on-surface placeholder:text-outline-border/40 focus:outline-none focus:border-primary-container focus:shadow-[0_0_16px_rgba(37,99,235,0.35)] transition-all"
                      placeholder="000000"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading || code.length !== 6}
                    className="w-full py-3 px-4 rounded-xl bg-primary-container text-on-primary-container font-semibold text-sm flex items-center justify-center gap-2 shadow-[0_4px_16px_rgba(37,99,235,0.35)] hover:brightness-110 active:scale-[0.99] transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {loading ? (
                      <>
                        <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        <span>Activating MFA...</span>
                      </>
                    ) : (
                      <>
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        <span>Confirm & Activate MFA</span>
                      </>
                    )}
                  </button>

                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="text-xs text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
                    >
                      Sign out and cancel
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Note Box */}
            <div className="p-3 rounded-xl bg-surface-container-low border border-surface-container-highest/40 flex items-start gap-2.5 text-left">
              <svg className="w-4 h-4 text-secondary-emerald shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
              <p className="text-[11px] text-on-surface-variant leading-relaxed">
                Two-factor authentication is required for all accounts. If you lose access to your authenticator app, contact the owner to reset it.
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
