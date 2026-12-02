import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEMO_RESTRICTED_ERROR,
  canAccessOwnerArea,
  canBypassMfa,
  canChangePassword,
  canExportData,
  canModifySettingsOrGoals,
  canUploadReceipts,
} from "./demo";
import { invalidateSessionCache, runWithSessionStore, type Session } from "./session";
import * as serverSupabase from "@/lib/supabase/server";

const mockAdminCreateUser = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    auth: { admin: { createUser: (...args: unknown[]) => mockAdminCreateUser(...args) } },
  }),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import {
  clearMustChangePasswordFlag,
  completeRequiredPasswordChange,
  updateAccountPassword,
  updateCustomerProfile,
  updateSettings,
} from "@/app/actions/settings";
import { clearNextMonthGoal, setNextMonthGoal } from "@/app/actions/goals";
import { deleteAttachment, uploadAttachment } from "@/app/actions/attachments";
import { addFriend, resetFriendAuthenticator } from "@/app/actions/friends";

describe("demo account policy helpers", () => {
  it("allows 2FA bypass ONLY for the non-owner demo customer flag", () => {
    expect(canBypassMfa({ role: "customer", isDemo: true, isOwner: false })).toBe(true);

    // Normal customer, owner, and auditor NEVER bypass 2FA
    expect(canBypassMfa({ role: "customer", isDemo: false, isOwner: false })).toBe(false);
    expect(canBypassMfa({ role: "customer", isDemo: false, isOwner: true })).toBe(false);
    expect(canBypassMfa({ role: "auditor", isDemo: false, isOwner: false })).toBe(false);

    // Defense-in-depth against invalid combinations
    expect(canBypassMfa({ role: "customer", isDemo: true, isOwner: true })).toBe(false);
    expect(canBypassMfa({ role: "auditor", isDemo: true, isOwner: false })).toBe(false);
    expect(canBypassMfa({ role: null, isDemo: true, isOwner: false })).toBe(false);
  });

  it("blocks password change, owner access, receipts, exports, settings, and goals for demo users", () => {
    expect(canChangePassword({ isDemo: true })).toBe(false);
    expect(canChangePassword({ isDemo: false })).toBe(true);

    expect(canUploadReceipts({ isDemo: true })).toBe(false);
    expect(canUploadReceipts({ isDemo: false })).toBe(true);

    expect(canExportData({ isDemo: true })).toBe(false);
    expect(canExportData({ isDemo: false })).toBe(true);

    expect(canModifySettingsOrGoals({ isDemo: true })).toBe(false);
    expect(canModifySettingsOrGoals({ isDemo: false })).toBe(true);

    // Owner access requires customer + isOwner + !isDemo + aal2
    expect(canAccessOwnerArea({ role: "customer", isOwner: true, isDemo: false, aal: "aal2" })).toBe(
      true,
    );
    expect(canAccessOwnerArea({ role: "customer", isOwner: true, isDemo: false, aal: "aal1" })).toBe(
      false,
    );
    expect(canAccessOwnerArea({ role: "customer", isOwner: false, isDemo: true, aal: "aal2" })).toBe(
      false,
    );
    expect(canAccessOwnerArea({ role: "customer", isOwner: true, isDemo: true, aal: "aal2" })).toBe(
      false,
    );
    expect(canAccessOwnerArea({ role: "auditor", isOwner: false, isDemo: false, aal: "aal2" })).toBe(
      false,
    );
  });
});

describe("demo account server action lockdown", () => {
  beforeEach(() => {
    invalidateSessionCache();
    vi.restoreAllMocks();
  });

  function makeDemoSession(updateUserSpy = vi.fn()): Session {
    return {
      supabase: {
        auth: {
          updateUser: updateUserSpy,
        },
        from: vi.fn(),
        storage: { from: vi.fn() },
      } as unknown as Session["supabase"],
      user: { id: "demo-user-1" } as Session["user"],
      role: "customer",
      customerId: "demo-user-1",
      isOwner: false,
      isDemo: true,
      mustChangePassword: false,
      displayName: "Demo User",
      privacyAckAt: "2026-12-01T00:00:00Z",
      shareWithCa: false,
    };
  }

  it("rejects password, settings, goals, and receipt actions for a demo session", async () => {
    const updateUserSpy = vi.fn();
    const demoSession = makeDemoSession(updateUserSpy);

    await runWithSessionStore({ session: demoSession }, async () => {
      const pwRes = await updateAccountPassword("LongStrongPass!123", "LongStrongPass!123");
      expect(pwRes).toEqual({ ok: false, error: DEMO_RESTRICTED_ERROR });
      expect(updateUserSpy).not.toHaveBeenCalled();

      const reqPwRes = await completeRequiredPasswordChange("LongStrongPass!123", "LongStrongPass!123");
      expect(reqPwRes).toEqual({ ok: false, error: DEMO_RESTRICTED_ERROR });
      expect(updateUserSpy).not.toHaveBeenCalled();

      expect(await clearMustChangePasswordFlag()).toEqual({
        ok: false,
        error: DEMO_RESTRICTED_ERROR,
      });

      expect(
        await updateSettings("2026-12-01T00:00:00Z", {
          opening_balance: "1000",
          balance_floor: "15000",
          warning_buffer: "5000",
          emergency_target: "5000",
          floor_basis: "usable",
          tracking_start_month: "2026-11-01",
        }),
      ).toEqual({ ok: false, error: DEMO_RESTRICTED_ERROR });

      expect(await updateCustomerProfile("Hacker", true)).toEqual({
        ok: false,
        error: DEMO_RESTRICTED_ERROR,
      });

      expect(
        await setNextMonthGoal({
          category_id: "00000000-0000-4000-8000-000000000001",
          amount: "5000",
          goal_type: "limit",
        }),
      ).toEqual({ ok: false, error: DEMO_RESTRICTED_ERROR });

      expect(await clearNextMonthGoal("00000000-0000-4000-8000-000000000001")).toEqual({
        ok: false,
        error: DEMO_RESTRICTED_ERROR,
      });

      const fd = new FormData();
      expect(await uploadAttachment(fd)).toEqual({ ok: false, error: DEMO_RESTRICTED_ERROR });
      expect(await deleteAttachment("00000000-0000-4000-8000-000000000002")).toEqual({
        ok: false,
        error: DEMO_RESTRICTED_ERROR,
      });
    });
  });

  it("blocks owner friend-management actions for demo accounts", async () => {
    mockAdminCreateUser.mockReset();

    const mockServerClient = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: "demo-user-1" } },
          error: null,
        }),
        mfa: {
          getAuthenticatorAssuranceLevel: vi.fn().mockResolvedValue({
            data: { currentLevel: "aal2" },
            error: null,
          }),
        },
      },
      rpc: vi.fn().mockImplementation(async (fn: string) => {
        if (fn === "is_demo_user") return { data: true, error: null };
        if (fn === "is_owner") return { data: false, error: null };
        return { data: null, error: null };
      }),
    };

    vi.spyOn(serverSupabase, "createClient").mockResolvedValue(
      mockServerClient as unknown as Awaited<ReturnType<typeof serverSupabase.createClient>>,
    );

    const addRes = await addFriend({ email: "friend@example.com", displayName: "Friend" });
    expect(addRes).toEqual({ ok: false, error: "You do not have permission to do that." });
    expect(mockAdminCreateUser).not.toHaveBeenCalled();

    const resetRes = await resetFriendAuthenticator("00000000-0000-4000-8000-000000000003");
    expect(resetRes).toEqual({ ok: false, error: "You do not have permission to do that." });
  });
});
