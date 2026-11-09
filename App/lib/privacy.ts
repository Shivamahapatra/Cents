import type { Role } from "@/lib/types";

/**
 * Checks whether a user account must be gated behind the blocking privacy acknowledgement notice.
 * Returns true only for customer accounts who have not yet acknowledged the privacy notice.
 */
export function needsPrivacyAck(
  role: Role | null,
  privacyAckAt: string | null | undefined,
): boolean {
  if (role !== "customer") return false;
  return !privacyAckAt || typeof privacyAckAt !== "string" || privacyAckAt.trim() === "";
}

