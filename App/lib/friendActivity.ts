import { todayIST } from "@/lib/dates";
import type { AllowedUserDirectoryRow } from "@/lib/types";

export const INACTIVE_DAYS_THRESHOLD = 30;
export const LONG_INACTIVE_DAYS_THRESHOLD = 60;

export type InactivityStatus = "inactive" | "long_inactive" | null;

const SHORT_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const DAY_MS = 24 * 60 * 60 * 1000;

function parseISTDateUtcMs(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/**
 * Computes elapsed whole calendar days in Asia/Kolkata (IST) from `iso` to `now`.
 * Returns null when `iso` is missing or invalid, and clamps future timestamps to 0.
 */
export function daysSinceIST(
  iso: string | null | undefined,
  now: Date = new Date(),
): number | null {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;

  const startKey = todayIST(dt);
  const nowKey = todayIST(now);
  const diffDays = Math.floor(
    (parseISTDateUtcMs(nowKey) - parseISTDateUtcMs(startKey)) / DAY_MS,
  );
  return Math.max(0, diffDays);
}

/**
 * Formats an activity timestamp as an IST date plus relative day count,
 * e.g. "12 Nov, 21 days ago" or "5 Dec, Today". Returns "Never" when absent.
 */
export function formatActivityDateRelative(
  iso: string | null | undefined,
  now: Date = new Date(),
): string {
  const days = daysSinceIST(iso, now);
  if (days === null || !iso) return "Never";

  const dtKey = todayIST(new Date(iso));
  const nowKey = todayIST(now);
  const [yStr, mStr, dStr] = dtKey.split("-");
  const nowYear = nowKey.slice(0, 4);

  const dayNum = Number(dStr);
  const monthShort = SHORT_MONTHS[Number(mStr) - 1] ?? "";
  const datePart =
    yStr === nowYear ? `${dayNum} ${monthShort}` : `${dayNum} ${monthShort} ${yStr}`;

  const relativePart =
    days === 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`;

  return `${datePart}, ${relativePart}`;
}

/**
 * Evaluates customer ledger inactivity using named day thresholds.
 * Owner, auditor, and demo accounts are always excluded.
 * When `last_ledger_update_at` is null, falls back to `created_at` so newly invited
 * friends are not flagged immediately, while older accounts with zero activity are caught.
 */
export function getInactivityStatus(
  user: Pick<
    AllowedUserDirectoryRow,
    "role" | "is_owner" | "is_demo" | "created_at" | "last_ledger_update_at"
  >,
  now: Date = new Date(),
): InactivityStatus {
  if (user.is_owner || user.role === "auditor" || user.is_demo === true) {
    return null;
  }
  // Pre-00017 safety: field is undefined until migration 00017 is applied.
  if (user.last_ledger_update_at === undefined) {
    return null;
  }

  const refIso = user.last_ledger_update_at ?? user.created_at;
  const days = daysSinceIST(refIso, now);
  if (days === null) return null;

  if (days >= LONG_INACTIVE_DAYS_THRESHOLD) return "long_inactive";
  if (days >= INACTIVE_DAYS_THRESHOLD) return "inactive";
  return null;
}
