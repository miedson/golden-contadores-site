/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  devIndicators: false,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.googleusercontent.com"
      }
    ]
  },
  async headers() {
    if (process.env.SITE_INDEXING_ENABLED === "true") return [];

    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
      }
    ];
  },
  experimental: {
    cpus: 1
  }
};

export default nextConfig;
