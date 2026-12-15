import { NextResponse, type NextRequest } from "next/server";

/**
 * Proxy (Next 16's new name for middleware). It runs only on /portal: public pages never reach it,
 * so their caching is unchanged (design/PORTAL_PLAN.md section 5).
 * Step 2 (portal shell): pass-through. Step 4 adds the Supabase session refresh and the sign-in redirect.
 */
export function proxy(request: NextRequest) {
  void request;
  return NextResponse.next();
}

export const config = {
  // /portal itself, and everything under it except the portal's future static files
  // (service worker, manifest, icons: design/PORTAL_PLAN.md section 6).
  matcher: ["/portal", "/portal/((?!sw\\.js$|manifest\\.webmanifest$|icons/).*)"],
};
