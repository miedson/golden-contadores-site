import type { MetadataRoute } from "next";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://goldencontadores.com.br";
const siteHost = new URL(siteUrl).host;
const siteIndexingEnabled = process.env.SITE_INDEXING_ENABLED === "true";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      ...(siteIndexingEnabled ? { allow: "/" } : { disallow: "/" })
    },
    ...(siteIndexingEnabled ? { sitemap: `${siteUrl}/sitemap.xml`, host: siteHost } : {})
  };
}
