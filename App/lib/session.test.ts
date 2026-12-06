import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  getSession,
  invalidateSessionCache,
  runWithSessionStore,
} from "@/lib/session";
import * as serverSupabase from "@/lib/supabase/server";

describe("session request caching & mutation invalidation", () => {
  beforeEach(() => {
    invalidateSessionCache();
    vi.restoreAllMocks();
  });

  it("caches getSession across multiple calls in the same request context", async () => {
    let getUserCalls = 0;

    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockImplementation(async () => {
          getUserCalls++;
          return { data: { user: { id: "user-123", email: "sneha@example.com" } } };
        }),
      },
      from: vi.fn().mockImplementation((table: string) => ({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockImplementation(async () => {
              if (table === "allowed_users") {
                return { data: { role: "customer", display_name: "Sneha", user_id: "user-123", is_owner: true, is_demo: false } };
              }
              if (table === "customers") {
                return { data: { display_name: "Sneha M", privacy_ack_at: "2026-11-10T00:00:00Z", must_change_password: false, share_with_ca: true } };
              }
              return { data: null };
            }),
          }),
        }),
      })),
    };

    vi.spyOn(serverSupabase, "createClient").mockResolvedValue(mockSupabase as any);

    await runWithSessionStore({ session: undefined }, async () => {
      // First call: executes auth.getUser() and DB lookups
      const session1 = await getSession();
      expect(session1).not.toBeNull();
      expect(session1?.displayName).toBe("Sneha M");
      expect(session1?.privacyAckAt).toBe("2026-11-10T00:00:00Z");
      expect(session1?.isOwner).toBe(true);
      expect(session1?.isDemo).toBe(false);
      expect(session1?.mustChangePassword).toBe(false);
      expect(session1?.shareWithCa).toBe(true);
      expect(getUserCalls).toBe(1);

      // Second call in same request: returns cached session without hitting DB or Auth
      const session2 = await getSession();
      expect(session2).toBe(session1);
      expect(getUserCalls).toBe(1);

      // Third call in same request: still cached
      const session3 = await getSession();
      expect(session3).toBe(session1);
      expect(getUserCalls).toBe(1);
    });
  });

  it("invalidates cache after mutation so subsequent reads in the same request receive fresh data", async () => {
    let privacyAckAt: string | null = null;
    let displayName = "Original Name";
    let shareWithCa = false;
    let mustChangePassword = true;

    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: "user-456", email: "sneha@example.com" } },
        }),
      },
      from: vi.fn().mockImplementation((table: string) => ({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockImplementation(async () => {
              if (table === "allowed_users") {
                return { data: { role: "customer", display_name: "Sneha", user_id: "user-456", is_owner: false, is_demo: false } };
              }
              if (table === "customers") {
                return { data: { display_name: displayName, privacy_ack_at: privacyAckAt, must_change_password: mustChangePassword, share_with_ca: shareWithCa } };
              }
              return { data: null };
            }),
          }),
        }),
      })),
    };

    vi.spyOn(serverSupabase, "createClient").mockResolvedValue(mockSupabase as any);

    await runWithSessionStore({ session: undefined }, async () => {
      // 1. Initial read before mutation
      const initialSession = await getSession();
      expect(initialSession?.privacyAckAt).toBeNull();
      expect(initialSession?.mustChangePassword).toBe(true);
      expect(initialSession?.isOwner).toBe(false);
      expect(initialSession?.displayName).toBe("Original Name");
      expect(initialSession?.shareWithCa).toBe(false);

      // 2. Perform in-request mutation (e.g. user clicks privacy acknowledgement and changes password/name)
      privacyAckAt = "2026-11-17T21:15:00Z";
      mustChangePassword = false;
      displayName = "Updated Sneha";
      shareWithCa = true;

      // 3. Clear cache via invalidateSessionCache() (called by the mutation server action)
      invalidateSessionCache();

      // 4. Downstream render in the same request re-reads getSession()
      const mutatedSession = await getSession();
      expect(mutatedSession).not.toBeNull();
      expect(mutatedSession).not.toBe(initialSession);
      expect(mutatedSession?.privacyAckAt).toBe("2026-11-17T21:15:00Z");
      expect(mutatedSession?.mustChangePassword).toBe(false);
      expect(mutatedSession?.displayName).toBe("Updated Sneha");
      expect(mutatedSession?.shareWithCa).toBe(true);
    });
  });

  it("forceFresh: true bypasses cached session and re-reads state", async () => {
    let count = 0;
    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockImplementation(async () => {
          count++;
          return { data: { user: { id: `user-${count}` } } };
        }),
      },
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: null }),
          }),
        }),
      }),
    };

    vi.spyOn(serverSupabase, "createClient").mockResolvedValue(mockSupabase as any);

    await runWithSessionStore({ session: undefined }, async () => {
      const s1 = await getSession();
      expect(s1?.user.id).toBe("user-1");

      // Force fresh bypasses cache
      const s2 = await getSession({ forceFresh: true });
      expect(s2?.user.id).toBe("user-2");
    });
  });

  it("sets isDemo = true only for non-owner demo customers and forces shareWithCa = false", async () => {
    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: "demo-1", email: "demo@example.com" } },
        }),
      },
      from: vi.fn().mockImplementation((table: string) => ({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockImplementation(async () => {
              if (table === "allowed_users") {
                return { data: { role: "customer", display_name: "Demo User", user_id: "demo-1", is_owner: false, is_demo: true } };
              }
              if (table === "customers") {
                return { data: { display_name: "Demo User", privacy_ack_at: "2026-12-01T00:00:00Z", must_change_password: true, share_with_ca: true } };
              }
              return { data: null };
            }),
          }),
        }),
      })),
    };

    vi.spyOn(serverSupabase, "createClient").mockResolvedValue(mockSupabase as any);

    await runWithSessionStore({ session: undefined }, async () => {
      const s = await getSession();
      expect(s?.role).toBe("customer");
      expect(s?.isOwner).toBe(false);
      expect(s?.isDemo).toBe(true);
      expect(s?.shareWithCa).toBe(false);
      expect(s?.mustChangePassword).toBe(false);
    });
  });

  it("falls back without is_demo on Postgres 42703 (pre-00016 deploy) and sets isDemo = false", async () => {
    const selectedColumns: string[] = [];

    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: "user-999", email: "sneha@example.com" } },
        }),
      },
      from: vi.fn().mockImplementation((table: string) => ({
        select: vi.fn().mockImplementation((cols: string) => {
          if (table === "allowed_users") selectedColumns.push(cols);
          return {
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockImplementation(async () => {
                if (table === "allowed_users") {
                  if (cols.includes("is_demo")) {
                    return {
                      data: null,
                      error: {
                        code: "42703",
                        message: "column allowed_users.is_demo does not exist",
                      },
                    };
                  }
                  return {
                    data: {
                      role: "customer",
                      display_name: "Sneha",
                      user_id: "user-999",
                      is_owner: true,
                    },
                    error: null,
                  };
                }
                if (table === "customers") {
                  return {
                    data: {
                      display_name: "Sneha M",
                      privacy_ack_at: "2026-11-10T00:00:00Z",
                      must_change_password: false,
                      share_with_ca: false,
                    },
                    error: null,
                  };
                }
                return { data: null, error: null };
              }),
            }),
          };
        }),
      })),
    };

    vi.spyOn(serverSupabase, "createClient").mockResolvedValue(mockSupabase as any);

    await runWithSessionStore({ session: undefined }, async () => {
      const s = await getSession();
      expect(s).not.toBeNull();
      expect(s?.role).toBe("customer");
      expect(s?.customerId).toBe("user-999");
      expect(s?.isOwner).toBe(true);
      expect(s?.isDemo).toBe(false);
      expect(selectedColumns).toEqual([
        "role, display_name, user_id, is_owner, is_demo",
        "role, display_name, user_id, is_owner",
      ]);
    });
  });
});
