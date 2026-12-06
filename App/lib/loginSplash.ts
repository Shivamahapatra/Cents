export const LOGIN_SPLASH_STORAGE_KEY = "cents_login_splash_seen";
export const LOGIN_SPLASH_HOLD_MS = 1800;
export const LOGIN_SPLASH_FADE_MS = 300;

/**
 * Synchronous pre-paint check injected before the login page HTML.
 * Sets `data-cents-splash="1"` on `<html>` only on the first visit of a
 * browser session when motion is allowed and there is no `?reason=` query.
 * When JS is disabled, this script never runs and `.cents-login-splash` stays `display: none`.
 */
export const LOGIN_SPLASH_BOOTSTRAP_SCRIPT = `(function(){try{if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;if(new URLSearchParams(window.location.search).has('reason'))return;if(window.sessionStorage&&window.sessionStorage.getItem('${LOGIN_SPLASH_STORAGE_KEY}')==='1')return;document.documentElement.dataset.centsSplash='1';}catch(e){document.documentElement.dataset.centsSplash='1';}})();`;

export interface LoginSplashDecisionInput {
  search: string;
  prefersReducedMotion: boolean;
  storage?: Pick<Storage, "getItem"> | null;
  alreadyShownInMemory?: boolean;
}

export function shouldShowLoginSplash({
  search,
  prefersReducedMotion,
  storage,
  alreadyShownInMemory = false,
}: LoginSplashDecisionInput): boolean {
  if (prefersReducedMotion) return false;
  if (alreadyShownInMemory) return false;

  if (search) {
    const query = search.startsWith("?") ? search.slice(1) : search;
    if (new URLSearchParams(query).has("reason")) return false;
  }

  if (storage) {
    try {
      if (storage.getItem(LOGIN_SPLASH_STORAGE_KEY) === "1") {
        return false;
      }
    } catch {
      // Private browsing / blocked sessionStorage: fall back to once per page/SPA memory lifecycle.
    }
  }

  return true;
}

export function markLoginSplashSeen(storage?: Pick<Storage, "setItem"> | null): void {
  if (!storage) return;
  try {
    storage.setItem(LOGIN_SPLASH_STORAGE_KEY, "1");
  } catch {
    // Ignore storage quota or private-mode security errors.
  }
}
