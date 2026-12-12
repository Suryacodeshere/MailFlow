import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return ['/dashboard/:path*', '/email/:path*', '/api/:path*'].map(source => ({
      source, headers: [{key: 'X-Robots-Tag', value: 'noindex, nofollow'}],
    }));
  },
};

export default nextConfig;
