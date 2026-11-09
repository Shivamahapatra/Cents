import { describe, expect, it } from "vitest";
import { buildCspDirectives, buildCspHeader, buildScriptSrc } from "@/lib/csp";

describe("buildScriptSrc", () => {
  it("includes 'unsafe-eval' when NODE_ENV is development", () => {
    expect(buildScriptSrc("development")).toBe("script-src 'self' 'unsafe-eval' 'unsafe-inline'");
  });

  it("omits 'unsafe-eval' in production or when undefined", () => {
    expect(buildScriptSrc("production")).toBe("script-src 'self' 'unsafe-inline'");
    expect(buildScriptSrc(undefined)).toBe("script-src 'self' 'unsafe-inline'");
    expect(buildScriptSrc("test")).toBe("script-src 'self' 'unsafe-inline'");
  });
});

describe("buildCspDirectives and buildCspHeader", () => {
  it("production CSP does not contain 'unsafe-eval'", () => {
    const prodDirectives = buildCspDirectives("production");
    expect(prodDirectives).not.toContain("script-src 'self' 'unsafe-eval' 'unsafe-inline'");
    expect(prodDirectives).toContain("script-src 'self' 'unsafe-inline'");

    const prodHeader = buildCspHeader("production");
    expect(prodHeader).not.toContain("unsafe-eval");
    expect(prodHeader).toContain("script-src 'self' 'unsafe-inline'");
    expect(prodHeader).toContain("default-src 'self'");
    expect(prodHeader).toContain("frame-ancestors 'none'");
    expect(prodHeader).toContain("object-src 'none'");
  });

  it("development CSP contains 'unsafe-eval'", () => {
    const devDirectives = buildCspDirectives("development");
    expect(devDirectives).toContain("script-src 'self' 'unsafe-eval' 'unsafe-inline'");

    const devHeader = buildCspHeader("development");
    expect(devHeader).toContain("unsafe-eval");
  });
});

