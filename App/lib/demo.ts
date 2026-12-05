import type { Role } from "@/lib/types";

export const DEMO_RESTRICTED_ERROR = "This action is disabled for the demo account.";

/**
 * Queries the `is_demo_user` database RPC safely.
 * Fails closed (returns false) on any error, missing RPC, or exception
 * so normal 2FA enforcement can never be bypassed or trigger a redirect loop.
 */
export async function checkIsDemoUser(supabase: {
  rpc: (fn: string) => PromiseLike<{ data: unknown; error: unknown }>;
}): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc("is_demo_user");
    return !error && data === true;
  } catch {
    return false;
  }
}

/**
 * Only the designated database demo customer (allowed_users.is_demo = true,
 * role = 'customer', is_owner = false) can bypass 2FA/AAL2.
 * Keyed strictly on database flags, never on an email address string.
 */
export function canBypassMfa(ctx: {
  role: Role | null;
  isDemo: boolean;
  isOwner: boolean;
}): boolean {
  return ctx.role === "customer" && ctx.isDemo === true && ctx.isOwner === false;
}

export function canChangePassword(ctx: { isDemo: boolean }): boolean {
  return !ctx.isDemo;
}

export function canAccessOwnerArea(ctx: {
  role: Role | null;
  isOwner: boolean;
  isDemo: boolean;
  aal: string | null;
}): boolean {
  return (
    ctx.role === "customer" &&
    ctx.isOwner === true &&
    ctx.isDemo === false &&
    ctx.aal === "aal2"
  );
}

export function canUploadReceipts(ctx: { isDemo: boolean }): boolean {
  return !ctx.isDemo;
}

export function canExportData(ctx: { isDemo: boolean }): boolean {
  return !ctx.isDemo;
}

export function canModifySettingsOrGoals(ctx: { isDemo: boolean }): boolean {
  return !ctx.isDemo;
}
