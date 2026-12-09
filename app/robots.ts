import type { MetadataRoute } from "next";
import { getSiteConfiguration } from "@/src/config/site";

const { url: siteUrl, indexable: siteIndexingEnabled } = getSiteConfiguration();
const siteHost = new URL(siteUrl).host;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      ...(siteIndexingEnabled ? { allow: "/" } : { disallow: "/" })
    },
    ...(siteIndexingEnabled ? { sitemap: `${siteUrl}/sitemap.xml`, host: siteHost } : {})
  };
}
