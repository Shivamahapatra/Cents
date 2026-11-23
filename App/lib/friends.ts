import { randomInt } from "node:crypto";
import { LIMITS, type Role } from "@/lib/types";
import type { Validated } from "@/lib/validation";

const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Visually unambiguous character sets (omits 0/O and 1/l/I).
const UPPER_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER_CHARS = "abcdefghijkmnopqrstuvwxyz";
const DIGIT_CHARS = "23456789";
const SYMBOL_CHARS = "!@#$%^&*-_+=";
const ALL_CHARS = `${UPPER_CHARS}${LOWER_CHARS}${DIGIT_CHARS}${SYMBOL_CHARS}`;

const MAX_ACTIONS_PER_MINUTE = 3;
const MAX_ACTIONS_PER_TEN_MINUTES = 10;

export const RATE_LIMIT_ERROR =
  "Too many requests. Please wait a few minutes and try again.";

/**
 * Validates and normalizes an email address for allowlisting.
 * Rejects control characters, whitespace, consecutive dots, and invalid domain labels.
 */
export function validateFriendEmail(raw: unknown): Validated<string> {
  if (typeof raw !== "string") {
    return { ok: false, error: "Enter a valid email address." };
  }
  if (CONTROL_CHARS_RE.test(raw)) {
    return { ok: false, error: "Enter a valid email address." };
  }

  const normalized = raw.trim().toLowerCase();
  if (!normalized || normalized.length > LIMITS.email) {
    return {
      ok: false,
      error: normalized
        ? `Email must be ${LIMITS.email} characters or fewer.`
        : "Email is required.",
    };
  }

  if (/\s/.test(normalized) || !EMAIL_RE.test(normalized)) {
    return { ok: false, error: "Enter a valid email address." };
  }

  const [local, domain] = normalized.split("@");
  if (
    !local ||
    !domain ||
    local.length > 64 ||
    local.startsWith(".") ||
    local.endsWith(".") ||
    local.includes("..") ||
    domain.startsWith(".") ||
    domain.endsWith(".") ||
    domain.includes("..")
  ) {
    return { ok: false, error: "Enter a valid email address." };
  }

  const labels = domain.split(".");
  if (labels.some((label) => !label || label.startsWith("-") || label.endsWith("-"))) {
    return { ok: false, error: "Enter a valid email address." };
  }

  return { ok: true, value: normalized };
}

function pickChar(pool: string): string {
  return pool[randomInt(0, pool.length)];
}

/**
 * Generates a high-entropy 20-character temporary password on the server using node:crypto.
 * Guaranteed to include uppercase, lowercase, numeric, and symbol characters, shuffled
 * via unbiased Fisher-Yates. Never stored or logged by the server.
 */
export function generateTemporaryPassword(): string {
  const chars: string[] = [];

  for (let i = 0; i < 3; i++) chars.push(pickChar(UPPER_CHARS));
  for (let i = 0; i < 3; i++) chars.push(pickChar(LOWER_CHARS));
  for (let i = 0; i < 3; i++) chars.push(pickChar(DIGIT_CHARS));
  for (let i = 0; i < 3; i++) chars.push(pickChar(SYMBOL_CHARS));
  while (chars.length < 20) chars.push(pickChar(ALL_CHARS));

  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join("");
}

/**
 * Checks sliding-window rate limits for owner management actions.
 * Limits: max 3 actions per minute and max 10 actions per 10 minutes.
 */
export function checkOwnerRateLimit(
  recentTimestampsIso: string[],
  nowMs: number = Date.now(),
): { allowed: true } | { allowed: false; error: string } {
  const oneMinuteAgo = nowMs - 60_000;
  const tenMinutesAgo = nowMs - 10 * 60_000;

  let lastMinute = 0;
  let lastTenMinutes = 0;

  for (const iso of recentTimestampsIso) {
    const ms = Date.parse(iso);
    if (Number.isNaN(ms) || ms > nowMs + 5_000) continue;
    if (ms >= tenMinutesAgo) lastTenMinutes++;
    if (ms >= oneMinuteAgo) lastMinute++;
  }

  if (lastMinute >= MAX_ACTIONS_PER_MINUTE || lastTenMinutes >= MAX_ACTIONS_PER_TEN_MINUTES) {
    return { allowed: false, error: RATE_LIMIT_ERROR };
  }

  return { allowed: true };
}

/**
 * Determines whether the owner may reset a user's MFA authenticator.
 * Allowed ONLY for non-owner customers with an active auth account other than the actor.
 */
export function canResetFriendMfa(
  target: { role: string; is_owner: boolean; user_id: string | null },
  actorUserId: string,
): boolean {
  if (target.is_owner) return false;
  if (target.role !== "customer") return false;
  if (!target.user_id || target.user_id === actorUserId) return false;
  return true;
}

/**
 * Returns true when a customer account is flagged to change their temporary password.
 */
export function needsPasswordChange(
  role: Role | null,
  mustChangePassword: boolean | null | undefined,
): boolean {
  return role === "customer" && mustChangePassword === true;
}
