import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async redirects() {
    return [
      { source: "/variants", destination: "/", permanent: true },
      { source: "/likes", destination: "/?view=saved", permanent: true },
    ];
  },
};

export default nextConfig;
