import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockCreateServerClient = vi.fn();

vi.mock("@supabase/ssr", () => ({
  createServerClient: (...args: unknown[]) => mockCreateServerClient(...args),
}));

import { updateSession } from "@/lib/supabase/middleware";
import { checkIsDemoUser } from "@/lib/demo";
import { config as proxyConfig } from "@/proxy";

interface MockAuthState {
  user: { id: string; email?: string } | null;
  aalData?: { currentLevel: string | null; nextLevel: string | null } | null;
  aalError?: unknown;
  rpcImpl?: (fn: string) => Promise<{ data: unknown; error: unknown }>;
}

function setupMockSupabase(state: MockAuthState) {
  mockCreateServerClient.mockImplementation(() => ({
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: state.user }, error: null }),
      mfa: {
        getAuthenticatorAssuranceLevel: vi.fn().mockResolvedValue({
          data: state.aalData ?? null,
          error: state.aalError ?? null,
        }),
      },
    },
    rpc: vi.fn().mockImplementation((fn: string) => {
      if (state.rpcImpl) return state.rpcImpl(fn);
      return Promise.resolve({ data: false, error: null });
    }),
  }));
}

async function followRedirects(startPath: string, maxHops = 5) {
  let currentPath = startPath;
  const hops: string[] = [];

  for (let i = 0; i <= maxHops; i++) {
    const req = new NextRequest(new URL(currentPath, "https://cents.example"));
    const res = await updateSession(req);
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) throw new Error(`Redirect without location at ${currentPath}`);
      const nextUrl = new URL(location, "https://cents.example");
      const nextPath = `${nextUrl.pathname}${nextUrl.search}`;
      hops.push(nextPath);
      currentPath = nextPath;
      continue;
    }
    return { status: res.status, finalPath: currentPath, hops };
  }

  throw new Error(`Redirect loop detected from ${startPath}: ${[startPath, ...hops].join(" -> ")}`);
}

describe("middleware & auth redirect loop prevention", () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
  });

  afterEach(() => {
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevKey;
  });

  it("does not loop when getAuthenticatorAssuranceLevel returns an error (aalError)", async () => {
    setupMockSupabase({
      user: { id: "u-1", email: "sneha@example.com" },
      aalData: null,
      aalError: new Error("AAL lookup failed"),
    });

    const fromRoot = await followRedirects("/");
    expect(fromRoot.status).toBe(200);
    expect(fromRoot.finalPath).toBe("/login?reason=session_error");
    expect(fromRoot.hops.length).toBeLessThanOrEqual(2);

    const onLoginDirectly = await followRedirects("/login");
    expect(onLoginDirectly.status).toBe(200);
    expect(onLoginDirectly.finalPath).toBe("/login");
    expect(onLoginDirectly.hops).toEqual([]);
  });

  it("does not bounce /login?reason=unauthorized back to / for signed-in users without customer role", async () => {
    setupMockSupabase({
      user: { id: "u-1", email: "sneha@example.com" },
      aalData: { currentLevel: "aal2", nextLevel: "aal2" },
    });

    const res = await followRedirects("/login?reason=unauthorized");
    expect(res.status).toBe(200);
    expect(res.finalPath).toBe("/login?reason=unauthorized");
    expect(res.hops).toEqual([]);
  });

  it("fails closed to normal 2FA when is_demo_user RPC errors or throws", async () => {
    // Case A: PostgREST returns PGRST202 (migration 00016 not applied)
    setupMockSupabase({
      user: { id: "u-1", email: "sneha@example.com" },
      aalData: { currentLevel: "aal1", nextLevel: "aal2" },
      rpcImpl: async () => ({
        data: null,
        error: { code: "PGRST202", message: "Could not find function public.is_demo_user" },
      }),
    });

    const missingRpcResult = await followRedirects("/");
    expect(missingRpcResult.status).toBe(200);
    expect(missingRpcResult.finalPath).toBe("/mfa/verify");
    expect(missingRpcResult.hops.length).toBeLessThanOrEqual(2);

    // Case B: rpc throws an unexpected exception
    setupMockSupabase({
      user: { id: "u-2", email: "new@example.com" },
      aalData: { currentLevel: "aal1", nextLevel: "aal1" },
      rpcImpl: async () => {
        throw new Error("Network failure");
      },
    });

    const thrownResult = await followRedirects("/");
    expect(thrownResult.status).toBe(200);
    expect(thrownResult.finalPath).toBe("/mfa/enroll");
    expect(thrownResult.hops.length).toBeLessThanOrEqual(2);

    // Direct checkIsDemoUser contract
    expect(
      await checkIsDemoUser({
        rpc: async () => ({ data: true, error: { message: "untrusted error" } }),
      }),
    ).toBe(false);
    expect(
      await checkIsDemoUser({
        rpc: async () => {
          throw new Error("boom");
        },
      }),
    ).toBe(false);
    expect(
      await checkIsDemoUser({
        rpc: async () => ({ data: true, error: null }),
      }),
    ).toBe(true);
  });

  it("resolves every route in at most 2 redirects with zero self-redirects across all user states", async () => {
    const scenarios: { name: string; state: MockAuthState }[] = [
      {
        name: "logged-out",
        state: { user: null },
      },
      {
        name: "aal1 enrolled normal",
        state: {
          user: { id: "u-1" },
          aalData: { currentLevel: "aal1", nextLevel: "aal2" },
          rpcImpl: async () => ({ data: false, error: null }),
        },
      },
      {
        name: "aal1 unenrolled normal",
        state: {
          user: { id: "u-2" },
          aalData: { currentLevel: "aal1", nextLevel: "aal1" },
          rpcImpl: async () => ({ data: false, error: null }),
        },
      },
      {
        name: "aal1 demo user",
        state: {
          user: { id: "demo-1" },
          aalData: { currentLevel: "aal1", nextLevel: "aal1" },
          rpcImpl: async () => ({ data: true, error: null }),
        },
      },
      {
        name: "aal2 verified",
        state: {
          user: { id: "u-1" },
          aalData: { currentLevel: "aal2", nextLevel: "aal2" },
        },
      },
    ];

    const paths = ["/", "/login", "/mfa/verify", "/mfa/enroll", "/change-password"];

    for (const scenario of scenarios) {
      setupMockSupabase(scenario.state);
      for (const path of paths) {
        const res = await followRedirects(path);
        expect(res.status, `${scenario.name} starting at ${path}`).toBe(200);
        expect(res.hops.length, `${scenario.name} starting at ${path}`).toBeLessThanOrEqual(2);
        expect(res.hops, `${scenario.name} starting at ${path} self-redirect`).not.toContain(path);
      }
    }
  });

  it("excludes static assets and metadata routes in proxy.ts matcher while covering app & auth routes", () => {
    const pattern = new RegExp(`^${proxyConfig.matcher[0]}$`);

    const excluded = [
      "/_next/static/chunks/main.js",
      "/_next/image",
      "/favicon.ico",
      "/custom-icon.ico",
      "/robots.txt",
      "/sitemap.xml",
      "/manifest.webmanifest",
      "/icon.svg",
      "/favicon.ico",
      "/apple-icon.png",
      "/icons/icon-192.png",
      "/icons/icon-512.png",
      "/icons/icon-512-maskable.png",
      "/cents-icon.svg",
      "/cents-loading.svg",
      "/fonts/plex.woff2",
    ];
    for (const p of excluded) {
      expect(pattern.test(p), `expected ${p} to be excluded`).toBe(false);
    }

    const matched = ["/", "/login", "/mfa/verify", "/mfa/enroll", "/change-password", "/ledger"];
    for (const p of matched) {
      expect(pattern.test(p), `expected ${p} to be matched`).toBe(true);
    }
  });
});
