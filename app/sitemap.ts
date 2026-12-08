import type { MetadataRoute } from "next";
import { getSiteConfiguration } from "@/src/config/site";

const { url: siteUrl, indexable: siteIndexingEnabled } = getSiteConfiguration();

export default function sitemap(): MetadataRoute.Sitemap {
  if (!siteIndexingEnabled) return [];

  return [
    {
      url: siteUrl,
      changeFrequency: "weekly",
      priority: 1
    }
  ];
}
