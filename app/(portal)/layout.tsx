import "./portal.css";
import type { Metadata, Viewport } from "next";
import { Archivo, Inter } from "next/font/google";

// Root layout of the staff portal (/portal). Separate from the public site's layout in app/(site):
// no Google Analytics, no JSON-LD, no navbar/footer, no Lenis or GSAP. Never linked from public pages.

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-display",
  display: "swap",
  adjustFontFallback: true,
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
  adjustFontFallback: true,
});

// Every portal page is private and per user: render on each request, never prerender. On a
// prerendered page Next would replace the Cache-Control: private, no-store set in next.config.ts.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "HSI Portal", template: "%s · HSI Portal" },
  // Layer 1 of 3 (design/PORTAL_PLAN.md section 5): also the X-Robots-Tag header and no sitemap entry.
  robots: { index: false, follow: false, nocache: true },
};

export const viewport: Viewport = {
  themeColor: "#0A1622",
  colorScheme: "dark",
};

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${inter.variable} ${archivo.variable} min-h-dvh`}>{children}</body>
    </html>
  );
}
