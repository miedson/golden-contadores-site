import reviewSeed from "@/data/google-reviews.seed.json";
import { pillars, sectors, services, site, socialLinks, stats } from "@/components/site-data";

export const prototypeSite = site;
export const prototypeServices = services;
export const prototypeSectors = sectors;
export const prototypePillars = pillars;
export const prototypeStats = stats;
export const prototypeSocialLinks = socialLinks;

export const reviewProof = {
  rating: reviewSeed.rating,
  total: reviewSeed.userRatingsTotal
};

export const seededReviews = reviewSeed.reviews;

export const featuredReview = [...seededReviews].sort((a, b) => b.text.length - a.text.length)[0];

export const googleMapsSearchUrl =
  "https://www.google.com/maps/search/?api=1&query=Golden%20Contadores%20S%C3%A3o%20Lu%C3%ADs%20MA";

export const worstCaseCopy = [
  "Demonstração de conteúdo longo para testar a leitura, a quebra de linhas e a expansão deste espaço em telas estreitas. Este texto é sintético, não descreve a empresa e não é uma avaliação de cliente.",
  "Demonstração de conteúdo longo para testar a leitura, a quebra de linhas e a expansão deste espaço em telas estreitas. Este texto é sintético, não descreve a empresa e não é uma avaliação de cliente.",
  "Demonstração de conteúdo longo para testar a leitura, a quebra de linhas e a expansão deste espaço em telas estreitas. Este texto é sintético, não descreve a empresa e não é uma avaliação de cliente.",
  "Demonstração de conteúdo longo para testar a leitura, a quebra de linhas e a expansão deste espaço em telas estreitas. Este texto é sintético, não descreve a empresa e não é uma avaliação de cliente."
].join(" ");
