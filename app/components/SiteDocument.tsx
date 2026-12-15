import Script from "next/script";

import type { Metadata } from "next";
import Navbar from "./Navbar";
import Footer from "./Footer";
import MobileCta from "./MobileCta";
import SmoothScroll from "./motion/SmoothScroll";
import { Archivo, Inter } from "next/font/google";
import { GOOGLE_MAPS_URL, SHOW_GOOGLE_REVIEWS } from "../lib/site-config";

// Variable fonts. adjustFontFallback sizes the local fallback font to match the
// metrics of the web font, so text does not shift (CLS) when the font swaps in.
const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"], // width axis for the expanded display cut (font-stretch: 112%)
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

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://www.hudsonsmartinstalls.com";
export const siteMetadata: Metadata = {
    metadataBase: new URL(SITE_URL),
    title: {
      default: "Hudson Smart Installs",
      template: "%s | Hudson Smart Installs",
    },
    description:
      "Low-voltage installation and maintenance for homes and small businesses in North Jersey. Security cameras, structured cabling, smart home devices, access control, TV mounting, and more.",
    keywords: [
      "low voltage installation",
      "security camera installation",
      "structured cabling",
      "data cabling",
      "access control systems",
      "TV mounting",
      "smart home devices",
      "low-voltage",
      "network wiring",
      "Cat6",
      "fiber optic",
      "Jersey City",
      "Hoboken",
      "North Jersey",
      "Hudson County",
      "Essex County",
      "Bergen County",
    ],
    // Each page sets its own self-referencing canonical (alternates.canonical in its metadata).
    openGraph: {
      title: "Hudson Smart Installs",
      description:
        "Low-voltage installation and maintenance in North Jersey. Cameras, cabling, smart devices, access control, and clean TV mounting.",
      url: "/",
      siteName: "Hudson Smart Installs",
      // Using your logo for now; we can generate a 1200x630 OG image later.
      images: [{ url: "/opengraph-image", width: 1200, height: 630 }],
      locale: "en_US",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: "Hudson Smart Installs",
      description:
        "Low-voltage installation and maintenance in North Jersey. Cameras, cabling, smart devices, access control, and clean TV mounting.",
      images: ["/opengraph-image"],
    },
    manifest: "/site.webmanifest",
    themeColor: "#0B1C2B",
    robots: { index: true, follow: true },
    icons: {
      // app/icon.png is served automatically at /icon.png
      icon: [
        { url: "/icon.png", type: "image/png" },
      ],
      // reuse the same icon for Apple for now
      apple: [
        { url: "/icon.png", sizes: "512x512", type: "image/png" },
      ],
    },
    
  };
  


// Service-area business: no street address, and never a rating or review count. The Google Maps
// profile links appear only while SHOW_GOOGLE_REVIEWS is on (app/lib/site-config.ts).
const localBusinessJsonLd = {
  "@context": "https://schema.org",
  "@type": "LocalBusiness",
  "@id": `${SITE_URL}/#business`,
  name: "Hudson Smart Installs",
  legalName: "Hudson Smart Installs LLC",
  url: SITE_URL,
  telephone: "+1-551-304-7001",
  address: {
    "@type": "PostalAddress",
    addressLocality: "Jersey City",
    addressRegion: "NJ",
    addressCountry: "US",
  },
  areaServed: ["Hudson County", "Essex County", "Bergen County"].map((name) => ({
    "@type": "AdministrativeArea",
    name: `${name}, NJ`,
  })),
  ...(SHOW_GOOGLE_REVIEWS ? { hasMap: GOOGLE_MAPS_URL, sameAs: [GOOGLE_MAPS_URL] } : {}),
};

/**
 * The public site's whole document: <html>, <body>, fonts, Google Analytics, JSON-LD, navbar,
 * footer and smooth scrolling. Shared by the (site) root layout and app/global-not-found.tsx, so
 * the 404 page for unknown URLs keeps the same chrome as every other public page.
 * Each caller imports app/globals.css itself.
 */
export default function SiteDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body
        className={`${inter.variable} ${archivo.variable} relative min-h-screen bg-brand-cream text-ink-900 antialiased`}
      >
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-6OPTD9YS3F"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-6OPTD9YS3F');
          `}
        </Script>

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(localBusinessJsonLd).replace(/</g, "\\u003c"),
          }}
        />

        <a href="#main" className="skip-link">Skip to content</a>

        <Navbar />

        <main id="main">{children}</main>

        <Footer />
        <MobileCta />
        <SmoothScroll />
      </body>
    </html>
  );
}
