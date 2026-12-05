import Image from "next/image";
import { institutionalLinks } from "@/components/site-data";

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
  ReviewsExperience,
  SectorList,
  ServiceCatalogue
} from "../_components/PrototypeParts";

export function GoldenExperience({ stress }: { stress: boolean }) {
  return (
    <main className="proto-page proto-proposal proposal--experience" id="conteudo-principal" tabIndex={-1}>
      <ProposalNav variant="experience" />

      <section className="experience-hero" id="inicio" aria-labelledby="experience-title">
        <div className="experience-hero-copy">
          <Eyebrow>Golden Contadores · São Luís — MA</Eyebrow>
          <h1 id="experience-title">Uma contabilidade<br />que entende a<br /><em>vida da empresa.</em></h1>
          <p>
            A rotina pede atenção, organização e uma conversa próxima. A Golden acompanha
            os departamentos essenciais da empresa com visão estratégica.
          </p>
          <div className="experience-hero-actions">
            <PrimaryLink>Falar com um especialista</PrimaryLink>
            <a className="text-link text-link--light" href="#avaliacoes">Ler experiências <span aria-hidden="true">↓</span></a>
          </div>
          <InlineReputation variant="experience" />
        </div>
        <figure className="experience-hero-image">
          <Image
            src="/team-golden.jpg"
            alt="Equipe da Golden Contadores reunida no escritório"
            width={1280}
            height={960}
            sizes="(max-width: 860px) 100vw, 53vw"
            priority
          />
          <figcaption><span>Uma equipe próxima da rotina da empresa</span><span>São Luís — MA</span></figcaption>
        </figure>
        <span className="experience-hero-index" aria-hidden="true">01 <i /> PRESENÇA</span>
      </section>

      <section className="experience-intro" id="sobre" aria-label="Sobre a Golden">
        <div className="proposal-section experience-intro-inner">
          <div className="experience-intro-number" aria-hidden="true">G<span>.</span></div>
          <div>
            <AboutStatement variant="experience" />
            <p className="experience-intro-extra">
              Leitura real da operação, ritmo de atendimento próximo e uma base para crescer com controle.
            </p>
          </div>
        </div>
      </section>

      <section className="experience-pillars" aria-label="Como a Golden acompanha sua empresa">
        <div className="proposal-section">
          <PillarList variant="experience" />
        </div>
      </section>

      <section className="proposal-section experience-services" id="solucoes" aria-labelledby="experience-services-title">
        <div className="experience-services-heading">
          <div>
            <Eyebrow>Soluções contábeis</Eyebrow>
            <h2 id="experience-services-title">O que a empresa<br /><em>precisa resolver.</em></h2>
          </div>
          <p>Suporte contábil, fiscal, societário e trabalhista para diferentes momentos da operação.</p>
        </div>
        <ServiceCatalogue variant="experience" />
        <div className="experience-service-closer">Precisa de outra solução? <a href={institutionalLinks.whatsapp} target="_blank" rel="noreferrer noopener">Converse com a equipe ↗</a></div>
      </section>

      <section className="experience-sectors" aria-labelledby="experience-sectors-title">
        <div className="proposal-section experience-sectors-inner">
          <div>
            <Eyebrow>Segmentos atendidos</Eyebrow>
            <h2 id="experience-sectors-title">Contextos diferentes.<br /><em>Um cuidado atento.</em></h2>
          </div>
          <SectorList variant="experience" />
        </div>
      </section>

      <div className="experience-reputation-strip" aria-label="Indicadores institucionais">
        <div className="proposal-section"><MetricStrip variant="experience" /></div>
      </div>

      <ReviewsExperience stress={stress} />

      <section className="proposal-section experience-contact" id="contato" aria-labelledby="experience-contact-title">
        <div className="experience-contact-copy">
          <Eyebrow>Um próximo passo simples</Eyebrow>
          <h2 id="experience-contact-title">Vamos conversar<br /><em>sobre a sua empresa?</em></h2>
          <p>Fale com a Golden e conheça as soluções para as necessidades da sua operação.</p>
        </div>
        <ContactDetails variant="experience" />
      </section>

      <BrandFooter variant="experience" />
    </main>
  );
}
