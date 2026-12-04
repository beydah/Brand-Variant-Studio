import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "variantb\\.beydahsaglam\\.com" }],
        destination: "https://brand.beydahsaglam.com/:path*",
        permanent: true,
      },
      { source: "/variants", destination: "/", permanent: true },
      { source: "/likes", destination: "/?view=saved", permanent: true },
    ];
  },
};

export default nextConfig;
