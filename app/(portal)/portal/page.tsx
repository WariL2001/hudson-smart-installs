import { redirect } from "next/navigation";

// Step 2 (portal shell): there is no signed-in area yet, so /portal goes to the sign-in page.
// Step 4 replaces this with the Today screen behind the session check in proxy.ts.
export default function PortalHome() {
  redirect("/portal/login");
}
