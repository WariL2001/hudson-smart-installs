import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
