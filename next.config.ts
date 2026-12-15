import type { NextConfig } from "next";

// Headers for the staff portal (design/PORTAL_PLAN.md section 4). The full Content-Security-Policy
// (self + the Supabase URL) comes in step 12; until then CSP only blocks framing.
const PORTAL_HEADERS = [
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
  { key: "Cache-Control", value: "private, no-store" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "Permissions-Policy", value: "geolocation=(self), camera=(), microphone=()" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/portal", headers: PORTAL_HEADERS },
      { source: "/portal/:path*", headers: PORTAL_HEADERS },
    ];
  },
  experimental: {
    // The public site and the portal each have their own root layout (app/(site), app/(portal)),
    // so there is no app/layout.tsx. Unknown URLs render app/global-not-found.tsx instead.
    globalNotFound: true,
  },
  // Old URLs that moved for good (308 Permanent Redirect).
  async redirects() {
    return [
      { source: "/it-support", destination: "/services", permanent: true },
      { source: "/networking-cabling", destination: "/services#data-cabling", permanent: true },
      { source: "/smart-home-office", destination: "/services#smart-home", permanent: true },
      { source: "/reviews", destination: "/testimonials", permanent: true },
    ];
  },
  images: {
    // Serve AVIF first, WebP as the fallback (the hero poster is the mobile LCP image).
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "**.ggpht.com",
      },
    ],
  },
};

export default nextConfig;
