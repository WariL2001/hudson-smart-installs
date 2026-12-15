import { NextResponse, type NextRequest } from "next/server";
import { supabaseConfigured } from "./app/(portal)/portal/_lib/supabase/env";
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

// Shown on every portal URL (pages, the confirm route, form posts) when the deployment has no Supabase
// settings yet, e.g. production merged before its env vars were added: a clear 503 instead of a crash.
// Self-contained HTML, so it needs nothing else from the app. Public pages never reach the proxy.
const NOT_CONFIGURED_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Portal not configured · HSI Portal</title>
<style>
  body { margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 20px; box-sizing: border-box;
         background: #0A1622; color: #EEF4F8; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 26rem; border: 1px solid #24445E; border-radius: 16px; padding: 24px; background: #0E1E2D; }
  h1 { margin: 0 0 8px; font-size: 1.5rem; }
  p { margin: 0; color: #A9BCCB; }
  a { color: #FF7A00; }
</style>
</head>
<body>
<main>
  <h1>Portal not configured</h1>
  <p>The staff portal is not available on this deployment yet. Please try again later.</p>
  <p style="margin-top:12px"><a href="/">Go to the Hudson Smart Installs website</a></p>
</main>
</body>
</html>`;

export async function proxy(request: NextRequest) {
  if (!supabaseConfigured()) {
    console.error("[portal] NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are not set: answering 503.");
    return new NextResponse(NOT_CONFIGURED_HTML, {
      status: 503,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "private, no-store",
        "x-robots-tag": "noindex, nofollow",
        "retry-after": "3600",
      },
    });
  }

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
