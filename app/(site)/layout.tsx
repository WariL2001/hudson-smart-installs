import "../globals.css";
import SiteDocument, { siteMetadata } from "../components/SiteDocument";

// Root layout of the public site. URLs are unchanged: the (site) route group is not part of the path.
export const metadata = siteMetadata;

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <SiteDocument>{children}</SiteDocument>;
}
