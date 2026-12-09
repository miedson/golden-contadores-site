import type { Metadata, Viewport } from "next";
import { getSiteConfiguration } from "@/src/config/site";
import { AnalyticsProvider } from "@/components/analytics/AnalyticsProvider";

import "./globals.css";
import "./site.css";

const { url: siteUrl, indexable: siteIndexingEnabled } = getSiteConfiguration();
const siteDescription =
  "Contabilidade estratégica, fiscal, societária e trabalhista para empresas, com excelência, transparência e proximidade.";
const socialImage = "/golden-contadores-enhanced-transparent.svg";

export const viewport: Viewport = {
  themeColor: "#041D42",
  colorScheme: "light"
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Golden Contadores | Contabilidade para empresas",
    template: "%s | Golden Contadores"
  },
  description: siteDescription,
  applicationName: "Golden Contadores",
  authors: [{ name: "Golden Contadores" }],
  creator: "Golden Contadores",
  publisher: "Golden Contadores",
  category: "business",
  alternates: {
    canonical: "/"
  },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: siteUrl,
    siteName: "Golden Contadores",
    title: "Golden Contadores | Contabilidade para empresas",
    description: siteDescription,
    images: [
      {
        url: socialImage,
        width: 512,
        height: 512,
        alt: "Símbolo oficial da Golden Contadores"
      }
    ]
  },
  twitter: {
    card: "summary_large_image",
    title: "Golden Contadores | Contabilidade para empresas",
    description: siteDescription,
    images: [socialImage]
  },
  robots: {
    index: siteIndexingEnabled,
    follow: siteIndexingEnabled,
    googleBot: {
      index: siteIndexingEnabled,
      follow: siteIndexingEnabled,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1
    }
  }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>
        <AnalyticsProvider>
          <a className="skip-link" href="#conteudo-principal">
            Pular para o conteúdo principal
          </a>
          <div className="site-shell">{children}</div>
        </AnalyticsProvider>
      </body>
    </html>
  );
}
