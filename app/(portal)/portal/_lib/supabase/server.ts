import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { supabaseEnv } from "./env";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers. Create one per request,
 * never share it (@supabase/ssr). Queries run as the signed-in user, so RLS applies.
 *
 * Cookies: Server Actions and Route Handlers can write them; Server Components cannot, so setAll
 * ignores that error there (proxy.ts refreshes the session before any page renders).
 * Cache headers: @supabase/ssr asks that responses setting auth cookies are never cached by a CDN.
 * Every /portal response already carries `Cache-Control: private, no-store` (next.config.ts), so the
 * headers argument of setAll is not needed here. proxy.ts and the confirm route, which build their
 * own responses, apply it.
 */
export async function createClient() {
  const { url, key } = supabaseEnv();
  const cookieStore = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component: cookies are read-only there. proxy.ts refreshes sessions.
        }
      },
    },
  });
}
