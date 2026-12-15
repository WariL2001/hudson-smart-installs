import "./globals.css";
// The same component Next renders as its default 404 ("404: This page could not be found.").
import NotFound from "next/dist/client/components/builtin/not-found";
import SiteDocument, { siteMetadata } from "./components/SiteDocument";

// With one root layout per route group there is no app/layout.tsx, so a URL that matches no route
// renders this file (experimental.globalNotFound in next.config.ts). It wraps Next's default 404
// content in the public site's document, exactly as the old single root layout did.
export const metadata = siteMetadata;

export default function GlobalNotFound() {
  return (
    <SiteDocument>
      <NotFound />
    </SiteDocument>
  );
}
