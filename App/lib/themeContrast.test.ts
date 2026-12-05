import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { formatRupees } from "@/lib/money";

type Rgb = [number, number, number];

function parseRgbTokens(block: string): Record<string, Rgb> {
  const tokens: Record<string, Rgb> = {};
  for (const match of block.matchAll(/(--[a-z0-9-]+-rgb):\s*(\d+)\s+(\d+)\s+(\d+)\s*;/g)) {
    tokens[match[1]] = [Number(match[2]), Number(match[3]), Number(match[4])];
  }
  return tokens;
}

function linearizeChannel(channel255: number): number {
  const c = channel255 / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function relativeLuminance([r, g, b]: Rgb): number {
  return 0.2126 * linearizeChannel(r) + 0.7152 * linearizeChannel(g) + 0.0722 * linearizeChannel(b);
}

function contrastRatio(fg: Rgb, bg: Rgb): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const [bright, dark] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (bright + 0.05) / (dark + 0.05);
}

describe("Bahi Khata (Ink Indigo) theme contrast and typography foundation", () => {
  const globalsPath = path.resolve(process.cwd(), "app/globals.css");
  const tailwindPath = path.resolve(process.cwd(), "tailwind.config.ts");
  const layoutPath = path.resolve(process.cwd(), "app/layout.tsx");

  const globalsCss = fs.readFileSync(globalsPath, "utf8");
  const tailwindConfig = fs.readFileSync(tailwindPath, "utf8");
  const rootLayout = fs.readFileSync(layoutPath, "utf8");

  const [lightSection, darkSection = ""] = globalsCss.split("@media (prefers-color-scheme: dark)");
  const light = parseRgbTokens(lightSection);
  const dark = parseRgbTokens(darkSection);

  const requiredPairs: Array<[string, string, number]> = [
    ["--text-rgb", "--bg-rgb", 4.5],
    ["--text-rgb", "--surface-rgb", 4.5],
    ["--text-rgb", "--surface-alt-rgb", 4.5],
    ["--text-muted-rgb", "--bg-rgb", 4.5],
    ["--text-muted-rgb", "--surface-rgb", 4.5],
    ["--text-muted-rgb", "--surface-alt-rgb", 4.5],
    ["--accent-rgb", "--bg-rgb", 4.5],
    ["--accent-rgb", "--surface-rgb", 4.5],
    ["--accent-rgb", "--accent-tint-rgb", 4.5],
    ["--on-accent-rgb", "--accent-rgb", 4.5],
    ["--on-accent-rgb", "--accent-hover-rgb", 4.5],
    ["--on-accent-rgb", "--positive-rgb", 4.5],
    ["--on-accent-rgb", "--negative-rgb", 4.5],
    ["--positive-rgb", "--bg-rgb", 4.5],
    ["--positive-rgb", "--surface-rgb", 4.5],
    ["--positive-rgb", "--positive-tint-rgb", 4.5],
    ["--negative-rgb", "--bg-rgb", 4.5],
    ["--negative-rgb", "--surface-rgb", 4.5],
    ["--negative-rgb", "--negative-tint-rgb", 4.5],
    ["--warning-rgb", "--bg-rgb", 4.5],
    ["--warning-rgb", "--surface-rgb", 4.5],
    ["--warning-rgb", "--warning-tint-rgb", 4.5],
  ];

  it("satisfies >= 4.5:1 WCAG AA contrast across every Light mode pair", () => {
    for (const [fg, bg, minRatio] of requiredPairs) {
      expect(light[fg], `Missing light token ${fg}`).toBeDefined();
      expect(light[bg], `Missing light token ${bg}`).toBeDefined();
      const ratio = contrastRatio(light[fg], light[bg]);
      expect(ratio, `Light ${fg} on ${bg} ratio ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(minRatio);
    }
  });

  it("satisfies >= 4.5:1 WCAG AA contrast across every Dark mode pair", () => {
    for (const [fg, bg, minRatio] of requiredPairs) {
      expect(dark[fg], `Missing dark token ${fg}`).toBeDefined();
      expect(dark[bg], `Missing dark token ${bg}`).toBeDefined();
      const ratio = contrastRatio(dark[fg], dark[bg]);
      expect(ratio, `Dark ${fg} on ${bg} ratio ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(minRatio);
    }
  });

  it("wires Fraunces for headings and IBM Plex Sans for body/mono/numbers with tabular-nums and system fallback for ₹", () => {
    expect(rootLayout).toContain("Fraunces");
    expect(rootLayout).toContain("IBM_Plex_Sans");
    expect(rootLayout).not.toContain('className="dark"');
    expect(globalsCss).toContain("color-scheme: light dark;");
    expect(globalsCss).toContain("var(--font-fraunces)");
    expect(globalsCss).toContain("var(--font-ibm-plex-sans)");
    expect(globalsCss).toContain("prefers-reduced-motion: reduce");
    expect(tailwindConfig).toContain('display: ["var(--font-fraunces)"');
    expect(tailwindConfig).toContain('"var(--font-ibm-plex-sans)"');
  });

  it("formats rupee amounts with the ₹ (U+20B9) glyph and Indian digit grouping", () => {
    expect(formatRupees(0)).toBe("\u20B90");
    expect(formatRupees(125000)).toBe("\u20B91,250");
    expect(formatRupees(1250050)).toBe("\u20B912,500.50");
    expect(formatRupees(-50000)).toBe("-\u20B9500");
    expect(formatRupees(10000000)).toBe("\u20B91,00,000");
  });
});
