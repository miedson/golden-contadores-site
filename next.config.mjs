import OFFICIAL_SITE_HOSTNAMES from "./src/config/official-site-hostnames.json" with { type: "json" };

/** @type {import('next').NextConfig} */
function isOfficialProductionSite() {
  try {
    const siteUrl = new URL(process.env.SITE_URL?.trim() || "http://localhost:3000");
    return process.env.NODE_ENV === "production" &&
      siteUrl.protocol === "https:" &&
      siteUrl.port === "" &&
      !siteUrl.username &&
      !siteUrl.password &&
      siteUrl.pathname === "/" &&
      !siteUrl.search &&
      !siteUrl.hash &&
      OFFICIAL_SITE_HOSTNAMES.includes(siteUrl.hostname);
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
          "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://static.cloudflareinsights.com https://www.googletagmanager.com",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: https://*.googleusercontent.com https://www.googletagmanager.com https://*.google-analytics.com",
          "font-src 'self'",
          "connect-src 'self' https://challenges.cloudflare.com https://cloudflareinsights.com https://www.googletagmanager.com https://*.google-analytics.com https://*.google.com",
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
