// Supabase project URL and publishable key (design/PORTAL_PLAN.md section 4, "Secrets").
// Both are public by design (RLS protects the data). The NEXT_PUBLIC_ names must be written out in
// full so Next can inline them into the browser client.
/** False when a deployment has not been given its Supabase settings yet (proxy.ts then answers 503). */
export function supabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

export function supabaseEnv(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Portal auth is not configured: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }
  return { url, key };
}
