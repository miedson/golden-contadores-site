import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";

import "./prototypes.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Exploração visual | Golden Contadores",
  description: "Protótipos locais da nova página inicial da Golden Contadores.",
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false
    }
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f3ee" },
    { media: "(prefers-color-scheme: dark)", color: "#101c31" }
  ]
};

export default function PrototypesLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  return children;
}
