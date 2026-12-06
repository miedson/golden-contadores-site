import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Golden Contadores",
    short_name: "Golden",
    description:
      "Contabilidade estratégica, planejamento tributário e suporte consultivo para empresas.",
    start_url: "/",
    display: "standalone",
    background_color: "#FBFAF6",
    theme_color: "#041D42",
    lang: "pt-BR",
    icons: [
      {
        src: "/logo_only_dourado.svg",
        sizes: "any",
        type: "image/svg+xml"
      }
    ]
  };
}
