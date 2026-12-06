"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  LOGIN_SPLASH_FADE_MS,
  LOGIN_SPLASH_HOLD_MS,
  markLoginSplashSeen,
  shouldShowLoginSplash,
} from "@/lib/loginSplash";

type SplashPhase = "visible" | "fading" | "gone";

// Module-level guard prevents replaying if React remounts in the same session,
// including when sessionStorage is blocked in private browsing mode.
let shownInMemory = false;

function getSafeSessionStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function LoginSplash({ onComplete }: { onComplete?: () => void }) {
  const [phase, setPhase] = useState<SplashPhase>("visible");
  const decisionRef = useRef<boolean | null>(null);
  const finishedRef = useRef(false);
  const timersRef = useRef<{ hold: number; end: number }>({ hold: 0, end: 0 });
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const finishSplash = useCallback((notifyFocus: boolean) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    window.clearTimeout(timersRef.current.hold);
    window.clearTimeout(timersRef.current.end);
    delete document.documentElement.dataset.centsSplash;
    setPhase("gone");
    if (notifyFocus) {
      window.requestAnimationFrame(() => onCompleteRef.current?.());
    }
  }, []);

  useEffect(() => {
    const storage = getSafeSessionStorage();
    if (decisionRef.current === null) {
      const reducedMotion =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const shouldShow = shouldShowLoginSplash({
        search: window.location.search,
        prefersReducedMotion: reducedMotion,
        storage,
        alreadyShownInMemory: shownInMemory,
      });
      decisionRef.current = shouldShow;
      if (shouldShow) {
        shownInMemory = true;
        markLoginSplashSeen(storage);
      }
    }

    if (!decisionRef.current || finishedRef.current) {
      delete document.documentElement.dataset.centsSplash;
      const clearTimer = window.setTimeout(() => setPhase("gone"), 0);
      return () => window.clearTimeout(clearTimer);
    }

    document.documentElement.dataset.centsSplash = "1";

    function handleKeyDown() {
      finishSplash(true);
    }

    window.addEventListener("keydown", handleKeyDown);

    timersRef.current.hold = window.setTimeout(() => {
      setPhase("fading");
    }, LOGIN_SPLASH_HOLD_MS);

    timersRef.current.end = window.setTimeout(() => {
      finishSplash(true);
    }, LOGIN_SPLASH_HOLD_MS + LOGIN_SPLASH_FADE_MS);

    const timers = timersRef.current;
    return () => {
      window.clearTimeout(timers.hold);
      window.clearTimeout(timers.end);
      window.removeEventListener("keydown", handleKeyDown);
      delete document.documentElement.dataset.centsSplash;
    };
  }, [finishSplash]);

  if (phase === "gone") return null;

  return (
    <div
      role="status"
      aria-live="polite"
      onClick={() => finishSplash(true)}
      className={`cents-login-splash fixed inset-0 z-50 flex-col items-center justify-center bg-background px-6 select-none cursor-pointer transition-opacity duration-300 ease-out ${
        phase === "fading" ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <span className="sr-only">Loading Cents</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/cents-loading.svg"
        alt=""
        width={400}
        height={128}
        decoding="async"
        className="w-full max-w-[300px] sm:max-w-[360px] h-auto"
      />
    </div>
  );
}
