import type { MetadataRoute } from "next";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://goldencontadores.com.br";
const siteIndexingEnabled = process.env.SITE_INDEXING_ENABLED === "true";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!siteIndexingEnabled) return [];

  return [
    {
      url: siteUrl,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1
    }
  ];
}
