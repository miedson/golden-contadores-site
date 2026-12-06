import Image from "next/image";
import { InstitutionalMetrics } from "@/components/hero/InstitutionalMetrics";
import { OrbitComposition } from "@/components/hero/OrbitComposition";
import { RotatingHeadline } from "@/components/hero/RotatingHeadline";
import { ContactDialog } from "@/components/contact/ContactDialog";
import { ContactTrigger } from "@/components/contact/ContactTrigger";
import { SiteIcon } from "@/components/icons/SiteIcon";
import { ScrollReveal } from "@/components/motion/ScrollReveal";
import { AboutSection } from "@/components/sections/AboutSection";
import { DentistrySection } from "@/components/sections/DentistrySection";
import { GoogleReviewsSection } from "@/components/sections/GoogleReviewsSection";
import { SolutionsSection } from "@/components/sections/SolutionsSection";
import { TechnologySection } from "@/components/sections/TechnologySection";
import { TeamPhoto } from "@/components/sections/TeamPhoto";
import { site, institutionalLinks, institutionalSocialLinks, services } from "@/components/site-data";
import type { PublicGoogleReviewsSnapshot } from "@/lib/google-reviews";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";
import { Eyebrow } from "@/components/ui/Eyebrow";

export function HomePage({
  showDevelopmentReviewExamples,
  reviewsSnapshot = null
}: {
  showDevelopmentReviewExamples: boolean;
  reviewsSnapshot?: PublicGoogleReviewsSnapshot | null;
}) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://goldencontadores.com.br";
  const metricsConfirmed = process.env.INSTITUTIONAL_METRICS_CONFIRMED === "true";
  const showMetrics = process.env.SITE_STAGE !== "production" || metricsConfirmed;
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "AccountingService",
    name: site.name,
    url: siteUrl,
    email: site.email,
    telephone: site.phone,
    areaServed: "Brasil",
    address: {
      "@type": "PostalAddress",
      addressLocality: "São Luís",
      addressRegion: "MA",
      addressCountry: "BR"
    },
    sameAs: institutionalSocialLinks.map((item) => item.href),
    serviceType: services.map((item) => item.title),
    description:
      "Contabilidade estratégica, planejamento tributário, abertura de empresa, departamento pessoal e suporte consultivo para empresas."
  };

  return (
    <>
      <main className="golden-site" id="conteudo-principal" tabIndex={-1}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        <ScrollReveal />
        <SiteHeader />

        <section className="golden-hero" id="inicio" aria-labelledby="golden-title">
          <div className="golden-hero-copy">
            <Eyebrow>Golden Contadores · São Luís — MA</Eyebrow>
            <RotatingHeadline />
            <p>
              Contabilidade estratégica, planejamento tributário e suporte consultivo
              para organizar a gestão da sua empresa.
            </p>
            <div className="golden-hero-actions">
              <ContactTrigger className="golden-button golden-contact-trigger" request={{ origin: "hero" }}>
                Vamos conversar <SiteIcon name="arrow-up-right" className="golden-icon-arrow" />
              </ContactTrigger>
              <a className="text-link" href="#solucoes">Explorar soluções <SiteIcon name="arrow-down" className="golden-icon-arrow" /></a>
            </div>
          </div>

          <div className="golden-hero-visual">
            <OrbitComposition />
            <span className="golden-visual-caption"><i /> Contabilidade para empresas</span>
          </div>
        </section>

        {showMetrics ? (
          <section className="golden-indicators-section" aria-label="Indicadores da Golden">
            <div className="golden-section">
              <InstitutionalMetrics provisional={!metricsConfirmed} />
            </div>
          </section>
        ) : null}

        <TechnologySection
          links={{
            appStore: institutionalLinks.appStore,
            googlePlay: institutionalLinks.googlePlay,
            whatsapp: institutionalLinks.whatsapp,
            whatsappService: institutionalLinks.whatsappService,
            customerArea: institutionalLinks.customerArea
          }}
        />

        <AboutSection>
          <div className="golden-section golden-about">
            <div className="golden-about-heading" data-scroll-reveal>
              <Eyebrow>Sobre a Golden</Eyebrow>
              <h2 id="golden-about-title">Mais que números.<br /><em>Pessoas que cuidam.</em></h2>
              <p>
                Unimos conhecimento técnico e atendimento humano para cuidar da sua empresa em cada etapa, com excelência, transparência e proximidade.
              </p>
            </div>

            <div className="golden-about-image" data-scroll-reveal>
              <TeamPhoto />
            </div>

            <ul className="golden-about-values" data-scroll-reveal-stagger aria-label="Valores institucionais da Golden">
              <li className="golden-about-value" data-scroll-reveal-item>
                <SiteIcon className="golden-about-value-icon" name="users-round" size={24} />
                <h3>Proximidade</h3>
                <p>Entendemos a realidade da sua empresa.</p>
              </li>
              <li className="golden-about-value" data-scroll-reveal-item>
                <SiteIcon className="golden-about-value-icon" name="award" size={24} />
                <h3>Excelência</h3>
                <p>Responsabilidade em cada entrega.</p>
              </li>
              <li className="golden-about-value" data-scroll-reveal-item>
                <SiteIcon className="golden-about-value-icon" name="eye" size={24} />
                <h3>Transparência</h3>
                <p>Clareza para decisões mais seguras.</p>
              </li>
            </ul>
          </div>
        </AboutSection>

        <GoogleReviewsSection
          snapshot={reviewsSnapshot}
          sourceUrl={institutionalLinks.googleReviews}
          showDevelopmentExamples={showDevelopmentReviewExamples}
        />

        <SolutionsSection />
        <DentistrySection />

        <section className="golden-section golden-contact golden-contact--closing" id="contato" aria-labelledby="golden-contact-closing-title">
          <div className="golden-contact-copy" data-scroll-reveal>
            <Eyebrow>Vamos conversar</Eyebrow>
            <h2 id="golden-contact-closing-title">
              <span>Grandes parcerias começam</span>
              <em>com uma conversa.</em>
            </h2>
            <p>Estamos prontos para conhecer sua empresa e entender como podemos ajudar.</p>
          </div>
          <div className="golden-contact-actions" data-scroll-reveal-stagger>
            <div data-scroll-reveal-item>
              <ContactTrigger
                className="golden-contact-primary"
                request={{ origin: "contact-section" }}
              >
                Dê o próximo passo
                <SiteIcon name="arrow-up-right" className="golden-icon-arrow" />
              </ContactTrigger>
            </div>
            <a
              className="golden-contact-secondary"
              href={institutionalLinks.whatsapp}
              target="_blank"
              rel="noreferrer noopener"
              aria-label="Conversar com a Golden pelo WhatsApp (abre em nova aba)"
              data-scroll-reveal-item
            >
              <Image src="/brand/whatsapp-mark.svg" alt="" width={20} height={20} />
              Conversar pelo WhatsApp
            </a>
          </div>
        </section>

        <SiteFooter />
      </main>
      <ContactDialog />
    </>
  );
}
