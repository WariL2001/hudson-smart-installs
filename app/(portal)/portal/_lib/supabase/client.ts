import { createBrowserClient } from "@supabase/ssr";
import { supabaseEnv } from "./env";

/**
 * Browser client, for the few auth steps the API only offers in the browser (MFA enrolment, step 5).
 * Data reads and writes go through the server (Server Components and Server Actions), never here
 * (design/PORTAL_PLAN.md section 3). createBrowserClient reuses one instance per page.
 */
export function createClient() {
  const { url, key } = supabaseEnv();
  return createBrowserClient(url, key);
}
