import {
  AboutStatement,
  BrandFooter,
  ContactDetails,
  Eyebrow,
  InlineReputation,
  MetricStrip,
  PillarList,
  PrimaryLink,
  ProposalNav,
  ReviewsModern,
  SectorList,
  ServiceCatalogue,
  TeamImage
} from "../_components/PrototypeParts";
import { ScrollBrandMark } from "./ScrollBrandMark";

export function GoldenModern({ stress }: { stress: boolean }) {
  return (
    <main className="proto-page proto-proposal proposal--modern" id="conteudo-principal" tabIndex={-1}>
      <ProposalNav variant="modern" />

      <section className="modern-hero" id="inicio" aria-labelledby="modern-title">
        <div className="modern-hero-copy">
          <Eyebrow>Golden Contadores · São Luís — MA</Eyebrow>
          <h1 id="modern-title">Mais clareza<br />para <em>seguir em frente.</em></h1>
          <p>
            Contabilidade estratégica, planejamento tributário e suporte consultivo
            para organizar a gestão da sua empresa.
          </p>
          <div className="modern-hero-actions">
            <PrimaryLink>Falar com um especialista</PrimaryLink>
            <a className="text-link" href="#solucoes">Explorar soluções <span aria-hidden="true">↓</span></a>
          </div>
          <InlineReputation variant="modern" />
        </div>

        <div className="modern-hero-visual">
          <div className="modern-orbit modern-orbit--one" aria-hidden="true" />
          <div className="modern-orbit modern-orbit--two" aria-hidden="true" />
          <ScrollBrandMark />
          <span className="modern-visual-caption"><i /> Contabilidade para empresas</span>
        </div>
      </section>

      <section className="modern-metrics-section" aria-label="Indicadores institucionais">
        <div className="proposal-section">
          <MetricStrip variant="modern" />
        </div>
      </section>

      <section className="proposal-section modern-about" id="sobre" aria-labelledby="modern-about-title">
        <div className="modern-about-image"><TeamImage variant="modern" priority /></div>
        <div className="modern-about-copy">
          <AboutStatement variant="modern" />
          <PillarList variant="modern" />
        </div>
      </section>

      <section className="proposal-section modern-services" id="solucoes" aria-labelledby="modern-services-title">
        <div className="modern-services-heading">
          <div>
            <Eyebrow>Serviços</Eyebrow>
            <h2 id="modern-services-title">Apoio contábil<br /><em>em cada etapa.</em></h2>
          </div>
          <p>Um portfólio pensado para as rotinas fiscal, societária e trabalhista da empresa.</p>
        </div>
        <ServiceCatalogue variant="modern" />
        <a className="modern-service-footer" href="https://wa.me/5598981790800" target="_blank" rel="noreferrer">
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

      <ReviewsModern stress={stress} />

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
