import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";

/**
 * Server-side authorization for portal pages and actions. getClaims() verifies the access token's
 * signature (never getSession() alone, which only reads the cookie). Signed out -> /portal/login.
 * The proxy already redirects signed-out visitors; this is the check that actually guards the page.
 */
export async function requireUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) redirect("/portal/login");
  return { supabase, claims };
}

/**
 * Origin of this deployment (production, a preview, or localhost), for the links in auth emails.
 * Email templates use {{ .RedirectTo }}/auth/confirm, and we pass `${origin}/portal` as RedirectTo,
 * so each preview gets links to itself. Supabase only accepts a RedirectTo on its allow list
 * (Auth -> URL Configuration); anything else falls back to the Site URL, so a forged Host header
 * cannot send links to another domain.
 */
export async function siteOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const proto = h.get("x-forwarded-proto") ?? (local ? "http" : "https");
  return `${proto}://${host}`;
}
