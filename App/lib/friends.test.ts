import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  canResetFriendMfa,
  checkOwnerRateLimit,
  generateTemporaryPassword,
  needsPasswordChange,
  RATE_LIMIT_ERROR,
  validateFriendEmail,
} from "./friends";

const mockCreateClient = vi.fn();
const mockCreateAdminClient = vi.fn();
const mockRevalidatePath = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: (...args: unknown[]) => mockCreateClient(...args),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: (...args: unknown[]) => mockCreateAdminClient(...args),
}));

vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

import { addFriend, listFriendsOverview } from "@/app/actions/friends";

describe("validateFriendEmail", () => {
  it("trims and lowercases valid emails", () => {
    expect(validateFriendEmail("  Priya.Sharma@Example.COM  ")).toEqual({
      ok: true,
      value: "priya.sharma@example.com",
    });
  });

  it("rejects empty, invalid, whitespace, control characters, and oversized emails", () => {
    expect(validateFriendEmail("").ok).toBe(false);
    expect(validateFriendEmail("   ").ok).toBe(false);
    expect(validateFriendEmail("no-at-sign.com").ok).toBe(false);
    expect(validateFriendEmail("user@localhost").ok).toBe(false);
    expect(validateFriendEmail("user..name@example.com").ok).toBe(false);
    expect(validateFriendEmail(".user@example.com").ok).toBe(false);
    expect(validateFriendEmail("user@-bad.com").ok).toBe(false);
    expect(validateFriendEmail("user name@example.com").ok).toBe(false);
    expect(validateFriendEmail("user\n@example.com").ok).toBe(false);
    expect(validateFriendEmail(`${"a".repeat(110)}@example.com`).ok).toBe(false);
  });
});

describe("generateTemporaryPassword", () => {
  it("generates a 20-char high-entropy password with all required character classes", () => {
    const pw = generateTemporaryPassword();
    expect(pw.length).toBe(20);
    expect(/[A-Z]/.test(pw)).toBe(true);
    expect(/[a-z]/.test(pw)).toBe(true);
    expect(/[2-9]/.test(pw)).toBe(true);
    expect(/[!@#$%^&*\-_+=]/.test(pw)).toBe(true);
    expect(/[0O1lI]/.test(pw)).toBe(false);
  });

  it("produces unique values on successive calls", () => {
    const set = new Set(Array.from({ length: 10 }, () => generateTemporaryPassword()));
    expect(set.size).toBe(10);
  });
});

describe("checkOwnerRateLimit", () => {
  it("allows calls below burst and 10-minute thresholds", () => {
    const now = Date.UTC(2026, 10, 23, 12, 0, 0);
    expect(checkOwnerRateLimit([], now)).toEqual({ allowed: true });
    expect(
      checkOwnerRateLimit(
        [new Date(now - 10_000).toISOString(), new Date(now - 20_000).toISOString()],
        now,
      ),
    ).toEqual({ allowed: true });
  });

  it("blocks on >= 3 actions within 1 minute", () => {
    const now = Date.UTC(2026, 10, 23, 12, 0, 0);
    const res = checkOwnerRateLimit(
      [
        new Date(now - 5_000).toISOString(),
        new Date(now - 15_000).toISOString(),
        new Date(now - 45_000).toISOString(),
      ],
      now,
    );
    expect(res).toEqual({ allowed: false, error: RATE_LIMIT_ERROR });
  });

  it("blocks on >= 10 actions within 10 minutes", () => {
    const now = Date.UTC(2026, 10, 23, 12, 0, 0);
    const tenStamps = Array.from({ length: 10 }, (_, idx) =>
      new Date(now - (idx + 2) * 60_000).toISOString(),
    );
    // Notice timestamps older than 10 min don't count; let's keep all 10 inside 9.5 minutes
    const recentTen = Array.from({ length: 10 }, (_, idx) =>
      new Date(now - (idx * 45_000 + 70_000)).toISOString(),
    );
    expect(checkOwnerRateLimit(recentTen, now)).toEqual({
      allowed: false,
      error: RATE_LIMIT_ERROR,
    });
    // Mixing old (>10m) entries shouldn't block
    expect(checkOwnerRateLimit([tenStamps[9]], now)).toEqual({ allowed: true });
  });
});

describe("canResetFriendMfa", () => {
  const actorId = "11111111-1111-1111-1111-111111111111";
  const friendId = "22222222-2222-2222-2222-222222222222";

  it("allows resetting MFA only for non-owner customers with an auth account", () => {
    expect(
      canResetFriendMfa(
        { role: "customer", is_owner: false, user_id: friendId },
        actorId,
      ),
    ).toBe(true);
  });

  it("blocks owner, self, auditor, and users without auth logins", () => {
    expect(
      canResetFriendMfa({ role: "customer", is_owner: true, user_id: friendId }, actorId),
    ).toBe(false);
    expect(
      canResetFriendMfa({ role: "customer", is_owner: false, user_id: actorId }, actorId),
    ).toBe(false);
    expect(
      canResetFriendMfa({ role: "auditor", is_owner: false, user_id: friendId }, actorId),
    ).toBe(false);
    expect(
      canResetFriendMfa({ role: "customer", is_owner: false, user_id: null }, actorId),
    ).toBe(false);
  });
});

describe("needsPasswordChange", () => {
  it("gates only customer accounts with must_change_password = true", () => {
    expect(needsPasswordChange("customer", true)).toBe(true);
    expect(needsPasswordChange("customer", false)).toBe(false);
    expect(needsPasswordChange("customer", null)).toBe(false);
    expect(needsPasswordChange("auditor", true)).toBe(false);
    expect(needsPasswordChange(null, true)).toBe(false);
  });
});

describe("addFriend action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function buildOwnerSupabase(options?: { logError?: { code: string } | null }) {
    return {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: "owner-uid-1" } },
          error: null,
        }),
        mfa: {
          getAuthenticatorAssuranceLevel: vi.fn().mockResolvedValue({
            data: { currentLevel: "aal2" },
            error: null,
          }),
        },
      },
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "owner_actions") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                gte: vi.fn().mockReturnValue({
                  order: vi.fn().mockReturnValue({
                    limit: vi.fn().mockResolvedValue({ data: [], error: null }),
                  }),
                }),
              }),
            }),
          };
        }
        return {};
      }),
      rpc: vi.fn().mockImplementation(async (fn: string) => {
        if (fn === "is_owner") return { data: true, error: null };
        if (fn === "owner_list_allowed_users") return { data: [], error: null };
        if (fn === "log_owner_action") {
          return { data: null, error: options?.logError ?? null };
        }
        return { data: null, error: null };
      }),
    };
  }

  it("explicitly sets must_change_password = true when AFTER INSERT trigger leaves it false (flag arrives after insert)", async () => {
    let customerMustChange = false; // Simulates GoTrue inserting auth.users before raw_app_meta_data is populated
    const deletedUsers: string[] = [];

    mockCreateClient.mockResolvedValue(buildOwnerSupabase());
    mockCreateAdminClient.mockReturnValue({
      auth: {
        admin: {
          createUser: vi.fn().mockResolvedValue({
            data: { user: { id: "friend-uid-1" } },
            error: null,
          }),
          deleteUser: vi.fn().mockImplementation(async (uid: string) => {
            deletedUsers.push(uid);
            return { data: {}, error: null };
          }),
        },
      },
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "allowed_users") {
          return {
            insert: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: "allow-row-1" },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "customers") {
          return {
            update: vi.fn().mockImplementation((vals: { must_change_password?: boolean }) => ({
              eq: vi.fn().mockImplementation(async () => {
                if (typeof vals.must_change_password === "boolean") {
                  customerMustChange = vals.must_change_password;
                }
                return { error: null };
              }),
            })),
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockImplementation(async () => ({
                  data: { must_change_password: customerMustChange },
                  error: null,
                })),
              }),
            }),
          };
        }
        return {};
      }),
    });

    const res = await addFriend({
      email: "friend.after.insert@example.com",
      displayName: "Friend",
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.email).toBe("friend.after.insert@example.com");
      expect(res.temporaryPassword.length).toBe(20);
    }
    expect(customerMustChange).toBe(true);
    expect(deletedUsers).toEqual([]);
    expect(mockRevalidatePath).toHaveBeenCalledWith("/friends");
  });

  it("rolls back auth user and allowlist row and hides temporary password if post-create step fails", async () => {
    const deletedUsers: string[] = [];
    const deletedTables: string[] = [];

    mockCreateClient.mockResolvedValue(
      buildOwnerSupabase({ logError: { code: "P0001" } }),
    );
    mockCreateAdminClient.mockReturnValue({
      auth: {
        admin: {
          createUser: vi.fn().mockResolvedValue({
            data: { user: { id: "friend-uid-2" } },
            error: null,
          }),
          deleteUser: vi.fn().mockImplementation(async (uid: string) => {
            deletedUsers.push(uid);
            return { data: {}, error: null };
          }),
        },
      },
      from: vi.fn().mockImplementation((table: string) => {
        if (table === "allowed_users") {
          return {
            insert: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: "allow-row-2" },
                  error: null,
                }),
              }),
            }),
            delete: vi.fn().mockReturnValue({
              eq: vi.fn().mockImplementation(async () => {
                deletedTables.push("allowed_users");
                return { error: null };
              }),
            }),
          };
        }
        if (table === "customers") {
          return {
            update: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ error: null }),
            }),
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { must_change_password: true },
                  error: null,
                }),
              }),
            }),
            delete: vi.fn().mockReturnValue({
              eq: vi.fn().mockImplementation(async () => {
                deletedTables.push("customers");
                return { error: null };
              }),
            }),
          };
        }
        return {
          delete: vi.fn().mockReturnValue({
            eq: vi.fn().mockImplementation(async () => {
              deletedTables.push(table);
              return { error: null };
            }),
          }),
        };
      }),
    });

    const res = await addFriend({
      email: "friend.rollback@example.com",
      displayName: "Rollback Friend",
    });

    expect(res.ok).toBe(false);
    expect("temporaryPassword" in res).toBe(false);
    expect(deletedUsers).toEqual(["friend-uid-2"]);
    expect(deletedTables).toContain("allowed_users");
    expect(deletedTables).toContain("customers");
    expect(deletedTables).toContain("settings");
    expect(deletedTables).toContain("categories");
  });
});

describe("listFriendsOverview access control", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function buildCallerSupabase(options: {
    userId: string | null;
    aal: "aal1" | "aal2";
    isOwner: boolean;
    isDemo?: boolean;
  }) {
    const rpcSpy = vi.fn().mockImplementation(async (fn: string) => {
      if (fn === "is_owner") return { data: options.isOwner, error: null };
      if (fn === "is_demo_user") return { data: options.isDemo ?? false, error: null };
      if (fn === "owner_list_allowed_users") {
        return {
          data: [
            {
              id: "allow-1",
              user_id: "cust-1",
              email: "friend@example.com",
              display_name: "Priya",
              role: "customer",
              is_owner: false,
              is_demo: false,
              account_exists: true,
              mfa_enrolled: true,
              created_at: "2026-10-01T00:00:00Z",
              last_ledger_update_at: "2026-11-12T08:00:00Z",
              last_sign_in_at: "2026-11-20T09:00:00Z",
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });

    return {
      rpcSpy,
      client: {
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: options.userId ? { id: options.userId } : null },
            error: null,
          }),
          mfa: {
            getAuthenticatorAssuranceLevel: vi.fn().mockResolvedValue({
              data: { currentLevel: options.aal },
              error: null,
            }),
          },
        },
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          }),
        }),
        rpc: rpcSpy,
      },
    };
  }

  it("rejects signed-out callers before querying directory or timestamps", async () => {
    const { client, rpcSpy } = buildCallerSupabase({
      userId: null,
      aal: "aal1",
      isOwner: false,
    });
    mockCreateClient.mockResolvedValue(client);

    const res = await listFriendsOverview();
    expect(res.ok).toBe(false);
    expect("users" in res).toBe(false);
    expect(rpcSpy).not.toHaveBeenCalledWith("owner_list_allowed_users");
  });

  it("rejects non-owner customers (AAL1 and AAL2) and auditor without returning timestamps", async () => {
    const scenarios = [
      { label: "customer-aal1", userId: "cust-1", aal: "aal1" as const, isOwner: false },
      { label: "customer-aal2", userId: "cust-1", aal: "aal2" as const, isOwner: false },
      { label: "auditor-aal2", userId: "auditor-1", aal: "aal2" as const, isOwner: false },
      { label: "demo-aal1", userId: "demo-1", aal: "aal1" as const, isOwner: false, isDemo: true },
      { label: "owner-aal1", userId: "owner-1", aal: "aal1" as const, isOwner: true },
    ];

    for (const s of scenarios) {
      const { client, rpcSpy } = buildCallerSupabase(s);
      mockCreateClient.mockResolvedValue(client);

      const res = await listFriendsOverview();
      expect(res.ok, `${s.label} should be denied`).toBe(false);
      expect("users" in res, `${s.label} must not receive users`).toBe(false);
      expect(rpcSpy).not.toHaveBeenCalledWith("owner_list_allowed_users");
    }
  });

  it("returns directory rows with activity timestamps only for AAL2 owner", async () => {
    const { client, rpcSpy } = buildCallerSupabase({
      userId: "owner-1",
      aal: "aal2",
      isOwner: true,
      isDemo: false,
    });
    mockCreateClient.mockResolvedValue(client);

    const res = await listFriendsOverview();
    expect(res.ok).toBe(true);
    expect(rpcSpy).toHaveBeenCalledWith("owner_list_allowed_users");
    if (res.ok) {
      expect(res.users).toHaveLength(1);
      expect(res.users[0]?.last_ledger_update_at).toBe("2026-11-12T08:00:00Z");
      expect(res.users[0]?.last_sign_in_at).toBe("2026-11-20T09:00:00Z");
    }
  });
});
