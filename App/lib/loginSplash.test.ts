import { describe, expect, it } from "vitest";
import {
  LOGIN_SPLASH_BOOTSTRAP_SCRIPT,
  LOGIN_SPLASH_FADE_MS,
  LOGIN_SPLASH_HOLD_MS,
  LOGIN_SPLASH_STORAGE_KEY,
  markLoginSplashSeen,
  shouldShowLoginSplash,
} from "@/lib/loginSplash";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe("loginSplash decision logic", () => {
  it("shows once per session and skips repeat visits in the same session", () => {
    const storage = createMemoryStorage();

    expect(
      shouldShowLoginSplash({
        search: "",
        prefersReducedMotion: false,
        storage,
      }),
    ).toBe(true);

    markLoginSplashSeen(storage);

    expect(
      shouldShowLoginSplash({
        search: "",
        prefersReducedMotion: false,
        storage,
      }),
    ).toBe(false);
  });

  it("skips completely when prefers-reduced-motion is enabled", () => {
    const storage = createMemoryStorage();

    expect(
      shouldShowLoginSplash({
        search: "",
        prefersReducedMotion: true,
        storage,
      }),
    ).toBe(false);
  });

  it("skips completely when ?reason= is present in the URL", () => {
    const storage = createMemoryStorage();

    expect(
      shouldShowLoginSplash({
        search: "?reason=session_error",
        prefersReducedMotion: false,
        storage,
      }),
    ).toBe(false);

    expect(
      shouldShowLoginSplash({
        search: "?reason=unauthorized",
        prefersReducedMotion: false,
        storage,
      }),
    ).toBe(false);

    expect(
      shouldShowLoginSplash({
        search: "next=%2F&reason=any",
        prefersReducedMotion: false,
        storage,
      }),
    ).toBe(false);
  });

  it("handles blocked sessionStorage in private mode without throwing and respects memory guard", () => {
    const brokenStorage = {
      getItem: () => {
        throw new Error("SecurityError: sessionStorage unavailable");
      },
      setItem: () => {
        throw new Error("SecurityError: sessionStorage unavailable");
      },
    };

    expect(() => markLoginSplashSeen(brokenStorage)).not.toThrow();

    expect(
      shouldShowLoginSplash({
        search: "",
        prefersReducedMotion: false,
        storage: brokenStorage,
        alreadyShownInMemory: false,
      }),
    ).toBe(true);

    expect(
      shouldShowLoginSplash({
        search: "",
        prefersReducedMotion: false,
        storage: brokenStorage,
        alreadyShownInMemory: true,
      }),
    ).toBe(false);
  });

  it("uses expected durations and bootstrap script checks", () => {
    expect(LOGIN_SPLASH_HOLD_MS).toBe(1800);
    expect(LOGIN_SPLASH_FADE_MS).toBe(300);
    expect(LOGIN_SPLASH_BOOTSTRAP_SCRIPT).toContain("prefers-reduced-motion: reduce");
    expect(LOGIN_SPLASH_BOOTSTRAP_SCRIPT).toContain(".has('reason')");
    expect(LOGIN_SPLASH_BOOTSTRAP_SCRIPT).toContain(LOGIN_SPLASH_STORAGE_KEY);
    expect(LOGIN_SPLASH_BOOTSTRAP_SCRIPT).toContain("centsSplash");
  });
});
