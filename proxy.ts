import type { NextRequest } from "next/server";
import { sessionWithinTimeBox, updateSession } from "./app/(portal)/portal/_lib/supabase/proxy";

/**
 * Proxy (Next 16's new name for middleware). It runs only on /portal: public pages never reach it,
 * so their caching is unchanged (design/PORTAL_PLAN.md section 5).
 *
 * Step 4 (auth): refreshes the Supabase session on every portal request, then
 *   - signed out (or past the 30-day time-box) on a private portal page -> /portal/login;
 *   - signed in on /portal/login -> /portal.
 * This is a convenience gate, not the security boundary: every page checks the user again on the
 * server (getClaims), and RLS checks every query.
 */
const PUBLIC_PATHS = new Set(["/portal/login", "/portal/auth/confirm"]);

export async function proxy(request: NextRequest) {
  const session = await updateSession(request);
  const path = request.nextUrl.pathname.replace(/\/+$/, "") || "/";

  if (session.claims && !sessionWithinTimeBox(session.claims)) {
    // Older than 30 days: end it here (this also clears the cookies through setAll) and sign in again.
    await session.supabase.auth.signOut({ scope: "local" });
    return session.redirect("/portal/login?error=expired");
  }

  if (!session.claims && !PUBLIC_PATHS.has(path)) {
    return session.redirect("/portal/login");
  }

  if (session.claims && path === "/portal/login") {
    return session.redirect("/portal");
  }

  return session.response();
}

export const config = {
  // /portal itself, and everything under it except the portal's future static files
  // (service worker, manifest, icons: design/PORTAL_PLAN.md section 6).
  matcher: ["/portal", "/portal/((?!sw\\.js$|manifest\\.webmanifest$|icons/).*)"],
};
