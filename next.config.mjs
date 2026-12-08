/** @type {import('next').NextConfig} */
function isOfficialProductionSite() {
  try {
    const siteUrl = new URL(process.env.SITE_URL || "http://localhost:3000");
    return process.env.NODE_ENV === "production" &&
      siteUrl.protocol === "https:" &&
      ["goldencontadores.com.br", "www.goldencontadores.com.br"].includes(siteUrl.hostname);
  } catch {
    return false;
  }
}

const siteIndexingEnabled = isOfficialProductionSite();

const nextConfig = {
  output: "standalone",
  devIndicators: false,
  async redirects() {
    return [{
      source: "/team-golden.jpg",
      destination: "/team-golden.webp",
      permanent: true
    }];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.googleusercontent.com"
      }
    ]
  },
  async headers() {
    const headers = [
      {
        key: "Referrer-Policy",
        value: "strict-origin-when-cross-origin"
      },
      {
        key: "X-Content-Type-Options",
        value: "nosniff"
      },
      {
        key: "X-Frame-Options",
        value: "DENY"
      },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=()"
      },
      {
        key: "Content-Security-Policy",
        value: [
          "default-src 'self'",
          "base-uri 'self'",
          "object-src 'none'",
          "frame-ancestors 'none'",
          "form-action 'self'",
          "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: https://*.googleusercontent.com",
          "font-src 'self'",
          "connect-src 'self' https://challenges.cloudflare.com",
          "frame-src 'self' https://challenges.cloudflare.com"
        ].join("; ")
      }
    ];

    if (!siteIndexingEnabled) {
      headers.push({ key: "X-Robots-Tag", value: "noindex, nofollow" });
    }

    return [
      {
        source: "/:path*",
        headers
      }
    ];
  },
  experimental: {
    cpus: 1
  }
};

export default nextConfig;
