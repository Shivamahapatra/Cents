import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const APP_ROOT = path.resolve(__dirname, "..");

function collectSourceFiles(dir: string, exts: RegExp): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === "node_modules" ||
      entry.name === ".next" ||
      entry.name === ".git"
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(full, exts));
    } else if (exts.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe("service role key & client bundle isolation", () => {
  const sourceFiles = collectSourceFiles(APP_ROOT, /\.(ts|tsx|mjs|js)$/);

  it("keeps lib/supabase/admin.ts protected with import 'server-only'", () => {
    const adminPath = path.join(APP_ROOT, "lib", "supabase", "admin.ts");
    const content = fs.readFileSync(adminPath, "utf8");
    const firstNonEmptyLine = content
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.length > 0 && !l.startsWith("//"));

    expect(firstNonEmptyLine).toBe('import "server-only";');
    expect(content).toContain("process.env.SUPABASE_SERVICE_ROLE_KEY");
  });

  it("never references SUPABASE_SERVICE_ROLE_KEY outside lib/supabase/admin.ts", () => {
    const allowedRel = new Set([
      "lib/supabase/admin.ts",
      "lib/serviceRoleGuard.test.ts",
    ]);

    for (const file of sourceFiles) {
      const rel = path.relative(APP_ROOT, file).replace(/\\/g, "/");
      if (allowedRel.has(rel)) continue;
      const content = fs.readFileSync(file, "utf8");
      expect(content, `${rel} must not reference SUPABASE_SERVICE_ROLE_KEY`).not.toContain(
        "SUPABASE_SERVICE_ROLE_KEY",
      );
    }
  });

  it("allows importing the admin client only from server-only owner actions", () => {
    const adminImportRe = /from\s+["'](?:@\/lib\/supabase\/admin|\.\.?\/.*supabase\/admin)["']/;
    const allowedImporters = new Set(["app/actions/friends.ts"]);

    for (const file of sourceFiles) {
      const rel = path.relative(APP_ROOT, file).replace(/\\/g, "/");
      if (rel === "lib/serviceRoleGuard.test.ts") continue;

      const content = fs.readFileSync(file, "utf8");
      const trimmed = content.trimStart();
      const isClientComponent =
        trimmed.startsWith('"use client"') || trimmed.startsWith("'use client'");

      if (adminImportRe.test(content)) {
        expect(isClientComponent, `${rel} is a client component and cannot import admin client`).toBe(false);
        expect(allowedImporters.has(rel), `Unexpected admin client importer: ${rel}`).toBe(true);
        expect(
          trimmed.startsWith('"use server"') || trimmed.startsWith("'use server'"),
          `${rel} must have "use server" directive`,
        ).toBe(true);
      }

      if (isClientComponent) {
        expect(content, `Client component ${rel} must not mention service_role`).not.toContain(
          "service_role",
        );
      }
    }
  });

  it("never leaks SUPABASE_SERVICE_ROLE_KEY or createAdminClient into built client chunks (.next/static)", () => {
    const staticDir = path.join(APP_ROOT, ".next", "static");
    if (!fs.existsSync(staticDir)) return;

    const chunks = collectSourceFiles(staticDir, /\.js$/);
    for (const chunk of chunks) {
      const content = fs.readFileSync(chunk, "utf8");
      expect(content).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
      expect(content).not.toContain("createAdminClient");
    }
  });
});
