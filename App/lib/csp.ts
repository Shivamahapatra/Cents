/**
 * Builds Content Security Policy directives based on runtime environment.
 * In development, 'unsafe-eval' is allowed for Turbopack/HMR.
 * In production, 'unsafe-eval' is strictly forbidden.
 */
export function buildScriptSrc(nodeEnv?: string): string {
  return nodeEnv === "development"
    ? "script-src 'self' 'unsafe-eval' 'unsafe-inline'"
    : "script-src 'self' 'unsafe-inline'";
}

export function buildCspDirectives(nodeEnv?: string): string[] {
  return [
    "default-src 'self'",
    buildScriptSrc(nodeEnv),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
  ];
}

export function buildCspHeader(nodeEnv?: string): string {
  return buildCspDirectives(nodeEnv).join("; ");
}

