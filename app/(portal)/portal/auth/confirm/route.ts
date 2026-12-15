import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseEnv } from "../../_lib/supabase/env";
import { requestOrigin } from "../../_lib/supabase/proxy";

/**
 * Email link landing (design/PORTAL_PLAN.md section 4): /portal/auth/confirm?token_hash=...&type=...
 * The token_hash + verifyOtp pattern works even when the link opens in another browser than the one
 * that asked for it (common on phones), unlike the PKCE code exchange.
 *
 * Where to go next depends only on the link type, never on a URL parameter, so the route cannot be
 * used as an open redirect:
 *   email / magiclink -> /portal
 *   invite / recovery -> /portal/auth/set-password
 * Any failure (missing, used or expired token) -> /portal/login?error=link.
 */
const NEXT_BY_TYPE: Record<string, { otpType: EmailOtpType; next: string }> = {
  email: { otpType: "email", next: "/portal" },
  // Older magic-link templates use type=magiclink; Supabase now documents type=email.
  magiclink: { otpType: "email", next: "/portal" },
  invite: { otpType: "invite", next: "/portal/auth/set-password" },
  recovery: { otpType: "recovery", next: "/portal/auth/set-password" },
};

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type") ?? "";
  const target = Object.hasOwn(NEXT_BY_TYPE, type) ? NEXT_BY_TYPE[type] : undefined;

  const origin = requestOrigin(request);
  const failed = NextResponse.redirect(new URL("/portal/login?error=link", origin));
  if (!tokenHash || !target) return failed;

  // The session cookies are written straight onto the redirect, with the no-cache headers
  // @supabase/ssr requires on responses that set auth cookies.
  const success = NextResponse.redirect(new URL(target.next, origin));
  const { url, key } = supabaseEnv();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value, options }) => success.cookies.set(name, value, options));
        Object.entries(headers).forEach(([name, value]) => success.headers.set(name, value));
      },
    },
  });

  const { error } = await supabase.auth.verifyOtp({ type: target.otpType, token_hash: tokenHash });
  if (error) return failed;
  return success;
}
