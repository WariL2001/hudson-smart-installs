import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
