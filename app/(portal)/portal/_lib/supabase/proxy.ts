import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { JwtPayload } from "@supabase/supabase-js";
import { supabaseEnv } from "./env";

/**
 * Session refresh for proxy.ts (the @supabase/ssr pattern for Next 16's proxy). It reads the auth
 * cookies from the request, lets Supabase refresh an expired access token, and writes the new cookies
 * to both the request (so this render sees them) and the response (so the browser keeps them),
 * together with the no-cache headers @supabase/ssr requires on any response that sets auth cookies.
 *
 * getClaims() verifies the JWT signature; it is the call that triggers the refresh. getSession() is
 * never trusted on the server.
 */
export async function updateSession(request: NextRequest) {
  const { url, key } = supabaseEnv();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const claims: JwtPayload | null = data?.claims ?? null;

  return {
    supabase,
    claims,
    /** The response to return: read it last, setAll may have replaced it (e.g. after signOut). */
    response: () => response,
    /** A redirect that keeps the refreshed (or cleared) auth cookies and the no-cache headers. */
    redirect(pathname: string) {
      const redirect = NextResponse.redirect(new URL(pathname, requestOrigin(request)));
      response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
      ["cache-control", "expires", "pragma"].forEach((name) => {
        const value = response.headers.get(name);
        if (value) redirect.headers.set(name, value);
      });
      return redirect;
    },
  };
}

/**
 * The origin the browser used (from the Host header), for redirects. request.url is not enough: under
 * `next start` it reports localhost even when the browser is on 127.0.0.1, and auth cookies are bound
 * to the exact host. The redirect only goes back to the host the request came in on, and portal
 * responses are never cached (Cache-Control: no-store), so a forged Host header affects only the
 * request that sent it.
 */
export function requestOrigin(request: NextRequest): string {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.host;
  const proto = request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(/:$/, "");
  return `${proto}://${host}`;
}

const THIRTY_DAYS_S = 30 * 24 * 60 * 60;

/**
 * The 30-day session time-box (design/PORTAL_PLAN.md section 4, "Sessions"). The amr claim holds the
 * time of each sign-in factor of this session; the earliest one is when the session started, and it
 * stays the same across token refreshes. No amr = no proof of when it started = refused.
 * (The database enforces the same limit through private.session_ok().)
 */
export function sessionWithinTimeBox(claims: JwtPayload, nowS = Math.floor(Date.now() / 1000)): boolean {
  const amr = Array.isArray(claims.amr) ? claims.amr : [];
  const times = amr
    .map((entry) => (typeof entry === "object" && entry && "timestamp" in entry ? Number(entry.timestamp) : NaN))
    .filter((t) => Number.isFinite(t));
  if (times.length === 0) return false;
  return nowS - Math.min(...times) < THIRTY_DAYS_S;
}
