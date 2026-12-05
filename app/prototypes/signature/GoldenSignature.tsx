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
  ReviewsSignature,
  SectorList,
  ServiceCatalogue,
  TeamImage
} from "../_components/PrototypeParts";

export function GoldenSignature({ stress }: { stress: boolean }) {
  return (
    <main className="proto-page proto-proposal proposal--signature" id="conteudo-principal" tabIndex={-1}>
      <ProposalNav variant="signature" />

      <section className="sig-hero" id="inicio" aria-labelledby="sig-title">
        <div className="sig-hero-copy">
          <Eyebrow>Contabilidade estratégica para empresas</Eyebrow>
          <h1 id="sig-title">Contabilidade com clareza.<br /><em>Decisões com segurança.</em></h1>
          <p>
            Atendemos os departamentos essenciais da empresa com visão estratégica,
            organização e proximidade no atendimento.
          </p>
          <div className="sig-hero-actions">
            <PrimaryLink>Falar com um especialista</PrimaryLink>
            <a className="text-link text-link--light" href="#solucoes">Conheça as soluções <span aria-hidden="true">↓</span></a>
          </div>
          <InlineReputation variant="signature" />
        </div>

        <figure className="sig-hero-image">
          <Image
            src="/team-golden.jpg"
            alt="Equipe da Golden Contadores reunida no escritório"
            width={1280}
            height={960}
            sizes="(max-width: 900px) 100vw, 55vw"
            priority
          />
          <figcaption><span>Golden Contadores</span><span>São Luís — MA</span></figcaption>
          <span className="sig-photo-index" aria-hidden="true">01 / 03</span>
        </figure>
      </section>

      <div className="sig-metrics-wrap"><MetricStrip variant="signature" /></div>

      <section className="proposal-section sig-about" id="sobre" aria-labelledby="sig-about-title">
        <div className="sig-about-heading">
          <AboutStatement variant="signature" />
          <span className="sig-about-mark" aria-hidden="true">G</span>
        </div>
        <PillarList variant="signature" />
      </section>

      <section className="proposal-section sig-services" id="solucoes" aria-labelledby="sig-services-title">
        <div className="section-heading section-heading--signature">
          <div>
            <Eyebrow>Soluções Golden</Eyebrow>
            <h2 id="sig-services-title">Um suporte completo<br /><em>para a rotina da empresa.</em></h2>
          </div>
          <p>Da abertura às obrigações recorrentes, organização para cada etapa da operação.</p>
        </div>
        <ServiceCatalogue variant="signature" />
        <p className="more-solutions">
          Precisa de outra solução contábil, fiscal ou societária?{" "}
          <a href={institutionalLinks.whatsapp} target="_blank" rel="noreferrer noopener">Converse com a Golden ↗</a>
        </p>
      </section>

      <section className="sig-sectors" aria-labelledby="sig-sectors-title">
        <div className="proposal-section sig-sectors-inner">
          <div>
            <Eyebrow>Experiência em diferentes rotinas</Eyebrow>
            <h2 id="sig-sectors-title">Segmentos<br /><em>atendidos.</em></h2>
          </div>
          <SectorList variant="signature" />
        </div>
      </section>

      <ReviewsSignature stress={stress} />

      <section className="proposal-section sig-contact" id="contato" aria-labelledby="sig-contact-title">
        <div>
          <Eyebrow>Vamos conversar?</Eyebrow>
          <h2 id="sig-contact-title">Uma conversa clara<br /><em>é um bom começo.</em></h2>
          <p>Fale com a equipe da Golden para conhecer o suporte contábil para a rotina da sua empresa.</p>
        </div>
        <ContactDetails variant="signature" />
      </section>

      <BrandFooter variant="signature" />
    </main>
  );
}
