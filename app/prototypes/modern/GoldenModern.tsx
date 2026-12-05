import {
  BrandFooter,
  ContactDetails,
  Eyebrow,
  PrimaryLink,
  ProposalNav,
  SectorList,
  ServiceCatalogue,
  TeamImage
} from "../_components/PrototypeParts";
import { HeroOrbitComposition } from "./HeroOrbitComposition";
import { ModernHeadline } from "./ModernHeadline";
import { EditorialMetrics } from "./EditorialMetrics";
import { ModernAboutSection } from "./ModernAboutSection";
import { ModernReviews } from "./ModernReviews";
import { ModernTechnology } from "./ModernTechnology";
import { institutionalLinks } from "@/components/site-data";
import type { PublicGoogleReviewsSnapshot } from "@/lib/google-reviews";
import { googleMapsSearchUrl } from "../prototype-data";

export function GoldenModern({
  stress,
  reviewsSnapshot = null
}: {
  stress: boolean;
  reviewsSnapshot?: PublicGoogleReviewsSnapshot | null;
}) {
  return (
    <main className="proto-page proto-proposal proposal--modern" id="conteudo-principal" tabIndex={-1}>
      <ProposalNav variant="modern" />

      <section className="modern-hero" id="inicio" aria-labelledby="modern-title">
        <div className="modern-hero-copy">
          <Eyebrow>Golden Contadores · São Luís — MA</Eyebrow>
          <ModernHeadline />
          <p>
            Contabilidade estratégica, planejamento tributário e suporte consultivo
            para organizar a gestão da sua empresa.
          </p>
          <div className="modern-hero-actions">
            <PrimaryLink>Falar com um especialista</PrimaryLink>
            <a className="text-link" href="#solucoes">Explorar soluções <span aria-hidden="true">↓</span></a>
          </div>
        </div>

        <div className="modern-hero-visual">
          <HeroOrbitComposition />
          <span className="modern-visual-caption"><i /> Contabilidade para empresas</span>
        </div>
      </section>

      <section className="modern-indicators-section" aria-label="Indicadores da Golden">
        <div className="proposal-section">
          <EditorialMetrics />
        </div>
      </section>

      <ModernTechnology
        links={{
          appStore: institutionalLinks.appStore,
          googlePlay: institutionalLinks.googlePlay,
          whatsapp: institutionalLinks.whatsapp,
          customerArea: institutionalLinks.customerArea
        }}
      />

      <ModernAboutSection>
        <div className="proposal-section modern-about">
          <div className="modern-about-heading">
            <Eyebrow>Sobre a Golden</Eyebrow>
            <h2 id="modern-about-title">Mais que números.<br /><em>Pessoas que cuidam.</em></h2>
            <p>
              Unimos conhecimento técnico e atendimento humano para cuidar da sua empresa em cada etapa, com excelência, transparência e proximidade.
            </p>
          </div>

          <div className="modern-about-image">
            <TeamImage variant="modern" />
          </div>

          <ul className="modern-about-values" aria-label="Valores institucionais da Golden">
            <li className="modern-about-value">
              <svg className="modern-about-value-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M16 20v-1.4a3.2 3.2 0 0 0-3.2-3.2H6.2A3.2 3.2 0 0 0 3 18.6V20" />
                <circle cx="9.5" cy="7.5" r="3.5" />
                <path d="M16 4.2a3.5 3.5 0 0 1 0 6.7M17.8 15.4a3.2 3.2 0 0 1 3.2 3.2V20" />
              </svg>
              <h3>Proximidade</h3>
              <p>Entendemos a realidade da sua empresa.</p>
            </li>
            <li className="modern-about-value">
              <svg className="modern-about-value-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="m12 3 7 3v5.2c0 4.2-2.8 7.6-7 9.8-4.2-2.2-7-5.6-7-9.8V6l7-3Z" />
                <path d="m9 11.8 2 2 4-4" />
              </svg>
              <h3>Excelência</h3>
              <p>Responsabilidade em cada entrega.</p>
            </li>
            <li className="modern-about-value">
              <svg className="modern-about-value-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l-1.5 2v-6.4a7.5 7.5 0 1 1 16.5-3.1Z" />
                <path d="M8 11.5h.01M12 11.5h.01M16 11.5h.01" />
              </svg>
              <h3>Transparência</h3>
              <p>Clareza para decisões mais seguras.</p>
            </li>
          </ul>
        </div>
      </ModernAboutSection>

      <ModernReviews
        snapshot={reviewsSnapshot}
        sourceUrl={googleMapsSearchUrl}
        stress={stress}
      />

      <section className="proposal-section modern-services" id="solucoes" aria-labelledby="modern-services-title">
        <div className="modern-services-heading">
          <div>
            <Eyebrow>Serviços</Eyebrow>
            <h2 id="modern-services-title">Apoio contábil<br /><em>em cada etapa.</em></h2>
          </div>
          <p>Um portfólio pensado para as rotinas fiscal, societária e trabalhista da empresa.</p>
        </div>
        <ServiceCatalogue variant="modern" />
        <a className="modern-service-footer" href={institutionalLinks.whatsapp} target="_blank" rel="noreferrer noopener">
          Conheça outras soluções da Golden <span aria-hidden="true">↗</span>
        </a>
      </section>

      <section className="modern-sectors" aria-labelledby="modern-sectors-title">
        <div className="proposal-section modern-sectors-inner">
          <div>
            <Eyebrow>Segmentos</Eyebrow>
            <h2 id="modern-sectors-title">Cada negócio<br /><em>tem seu ritmo.</em></h2>
          </div>
          <SectorList variant="modern" />
        </div>
      </section>

      <section className="proposal-section modern-contact" id="contato" aria-labelledby="modern-contact-title">
        <div className="modern-contact-copy">
          <Eyebrow>Vamos começar</Eyebrow>
          <h2 id="modern-contact-title">Organização para hoje.<br /><em>Clareza para o próximo passo.</em></h2>
          <p>Conte à Golden o que a sua empresa precisa organizar.</p>
        </div>
        <ContactDetails variant="modern" />
      </section>

      <BrandFooter variant="modern" />
    </main>
  );
}
