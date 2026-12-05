import {
  BrandFooter,
  ContactDetails,
  Eyebrow,
  ProposalNav,
  SectorList,
  TeamImage
} from "../_components/PrototypeParts";
import { HeroOrbitComposition } from "./HeroOrbitComposition";
import { ModernHeadline } from "./ModernHeadline";
import { EditorialMetrics } from "./EditorialMetrics";
import { ModernAboutSection } from "./ModernAboutSection";
import { ModernReviews } from "./ModernReviews";
import { ModernTechnology } from "./ModernTechnology";
import { ModernSolutions } from "./ModernSolutions";
import { ModernContactExperience } from "./ModernContactExperience";
import { ModernContactTrigger } from "./ModernContactTrigger";
import { ModernIcon } from "./ModernIcon";
import { ModernScrollReveal } from "./ModernScrollReveal";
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
    <>
    <main className="proto-page proto-proposal proposal--modern" id="conteudo-principal" tabIndex={-1}>
      <ModernScrollReveal />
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
            <ModernContactTrigger className="proposal-button modern-contact-trigger" request={{ origin: "hero" }}>
              Falar com um especialista <ModernIcon name="arrow-up-right" className="modern-icon-arrow" />
            </ModernContactTrigger>
            <a className="text-link" href="#solucoes">Explorar soluções <ModernIcon name="arrow-down" className="modern-icon-arrow" /></a>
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
          <div className="modern-about-heading" data-scroll-reveal>
            <Eyebrow>Sobre a Golden</Eyebrow>
            <h2 id="modern-about-title">Mais que números.<br /><em>Pessoas que cuidam.</em></h2>
            <p>
              Unimos conhecimento técnico e atendimento humano para cuidar da sua empresa em cada etapa, com excelência, transparência e proximidade.
            </p>
          </div>

          <div className="modern-about-image" data-scroll-reveal>
            <TeamImage variant="modern" />
          </div>

          <ul className="modern-about-values" data-scroll-reveal-stagger aria-label="Valores institucionais da Golden">
            <li className="modern-about-value" data-scroll-reveal-item>
              <ModernIcon className="modern-about-value-icon" name="people" size={24} />
              <h3>Proximidade</h3>
              <p>Entendemos a realidade da sua empresa.</p>
            </li>
            <li className="modern-about-value" data-scroll-reveal-item>
              <ModernIcon className="modern-about-value-icon" name="shield-check" size={24} />
              <h3>Excelência</h3>
              <p>Responsabilidade em cada entrega.</p>
            </li>
            <li className="modern-about-value" data-scroll-reveal-item>
              <ModernIcon className="modern-about-value-icon" name="message" size={24} />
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

      <ModernSolutions />

      <section className="modern-sectors" aria-labelledby="modern-sectors-title">
        <div className="proposal-section modern-sectors-inner">
          <div data-scroll-reveal>
            <Eyebrow>Segmentos</Eyebrow>
            <h2 id="modern-sectors-title">Cada negócio<br /><em>tem seu ritmo.</em></h2>
          </div>
          <div data-scroll-reveal><SectorList variant="modern" /></div>
        </div>
      </section>

      <section className="proposal-section modern-contact" id="contato" aria-labelledby="modern-contact-title">
        <div className="modern-contact-copy" data-scroll-reveal>
          <Eyebrow>Vamos começar</Eyebrow>
          <h2 id="modern-contact-title">Organização para hoje.<br /><em>Clareza para o próximo passo.</em></h2>
          <p>Conte à Golden o que a sua empresa precisa organizar.</p>
        </div>
        <div data-scroll-reveal><ContactDetails variant="modern" /></div>
      </section>

      <BrandFooter variant="modern" />
    </main>
    <ModernContactExperience />
    </>
  );
}
