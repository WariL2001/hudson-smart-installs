import { notFound } from "next/navigation";

// Unknown /portal/* URLs render the portal's own 404 (../not-found.tsx) inside the portal layout,
// instead of app/global-not-found.tsx, which carries the public site's chrome and Google Analytics.
export default function PortalMissing() {
  notFound();
}
