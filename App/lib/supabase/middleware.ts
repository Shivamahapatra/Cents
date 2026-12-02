import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // If Supabase environment is unconfigured (e.g. during build or before setup),
  // pass through safely without crashing the build.
  if (!supabaseUrl || !supabaseAnonKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options?: any }>) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isLoginPage = pathname === "/login";
  const isMfaVerifyPage = pathname === "/mfa/verify";
  const isMfaEnrollPage = pathname === "/mfa/enroll";
  const isChangePasswordPage = pathname === "/change-password";
  const isFriendsPage = pathname === "/friends" || pathname.startsWith("/friends/");
  const isAuthAction = pathname.startsWith("/auth/");

  // 1. Unauthenticated users: can ONLY access /login
  if (!user) {
    if (!isLoginPage && !isAuthAction) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      return NextResponse.redirect(url);
    }
    return supabaseResponse;
  }

  // 2. Authenticated user visiting /login: redirect to root
  if (isLoginPage) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  // 3. MFA enforcement via Authenticator Assurance Level (AAL)
  const { data: aalData, error: aalError } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (aalError) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (aalData.currentLevel === "aal2") {
    // Fully MFA verified: if navigating to MFA verify, redirect to dashboard
    if (isMfaVerifyPage) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      return NextResponse.redirect(url);
    }
    return supabaseResponse;
  }

  // Only the database-flagged demo user (allowed_users.is_demo = true) skips AAL2.
  const { data: isDemoDb } = await supabase.rpc("is_demo_user");
  if (isDemoDb === true) {
    if (isMfaVerifyPage || isMfaEnrollPage || isChangePasswordPage || isFriendsPage) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      return NextResponse.redirect(url);
    }
    return supabaseResponse;
  }

  // Session is aal1 (password-only authenticated) for all non-demo users
  if (aalData.nextLevel === "aal2") {
    // User already enrolled MFA; must verify TOTP challenge
    if (!isMfaVerifyPage && !isAuthAction) {
      const url = request.nextUrl.clone();
      url.pathname = "/mfa/verify";
      return NextResponse.redirect(url);
    }
  } else {
    // User has not yet enrolled MFA; must complete enrollment
    if (!isMfaEnrollPage && !isAuthAction) {
      const url = request.nextUrl.clone();
      url.pathname = "/mfa/enroll";
      return NextResponse.redirect(url);
    }
  }

  return supabaseResponse;
}
