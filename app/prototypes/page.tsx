import Image from "next/image";
import Link from "next/link";

const directions = [
  {
    slug: "signature",
    number: "01",
    name: "Golden Signature",
    axis: "Autoridade editorial",
    description:
      "Azul profundo, dourado contido e uma composição assimétrica que coloca a equipe e a reputação no primeiro plano.",
    tone: "signature"
  },
  {
    slug: "modern",
    number: "02",
    name: "Golden Modern",
    axis: "Clareza contemporânea",
    description:
      "Uma experiência clara e precisa, com espaço para respirar, navegação direta e avaliações organizadas para leitura.",
    tone: "modern"
  },
  {
    slug: "experience",
    number: "03",
    name: "Golden Experience",
    axis: "Narrativa humana",
    description:
      "Fotografia, reputação e serviços se alternam em uma história institucional mais imersiva e próxima.",
    tone: "experience"
  }
];

export default function PrototypesIndex() {
  return (
    <main className="proto-page proto-index" id="conteudo-principal" tabIndex={-1}>
      <header className="hub-header">
        <Link className="hub-brand" href="/prototypes" aria-label="Central de propostas Golden Contadores">
          <Image src="/logo_only_dourado.svg" alt="" width={44} height={44} priority />
          <span>
            <strong>GOLDEN</strong>
            <small>CONTADORES</small>
          </span>
        </Link>
        <span className="hub-status"><i /> Exploração visual · 3 propostas</span>
      </header>

      <section className="hub-intro" aria-labelledby="hub-title">
        <p className="hub-kicker">Uma nova presença para a Golden</p>
        <h1 id="hub-title">Três caminhos.<br /><em>Uma mesma confiança.</em></h1>
        <div className="hub-intro-bottom">
          <p>
            Três páginas iniciais completas para explorar composição, narrativa e ritmo.
            Entre em uma proposta para percorrer a experiência inteira.
          </p>
          <a href="#propostas" className="hub-scroll">
            Ver propostas <span aria-hidden="true">↓</span>
          </a>
        </div>
      </section>

      <section id="propostas" className="hub-directions" aria-label="Propostas visuais">
        {directions.map((direction) => (
          <article key={direction.slug} className={"hub-card hub-card--" + direction.tone}>
            <Link className="hub-card-link" href={"/prototypes/" + direction.slug}>
              <div className="hub-preview" aria-hidden="true">
                <div className="preview-browser">
                  <span /><span /><span />
                  <div className="preview-wordmark">GOLDEN <i>CONTADORES</i></div>
                  <div className="preview-lines"><b /><b /><b /></div>
                </div>
                {direction.slug === "signature" ? (
                  <div className="preview-signature">
                    <div className="preview-copy">
                      <span>CONTABILIDADE ESTRATÉGICA</span>
                      <b>Confiança<br /><i>em cada decisão.</i></b>
                      <small>5,0 no Google · 32 avaliações</small>
                    </div>
                    <Image src="/team-golden-2.jpg" alt="" width={1280} height={960} />
                  </div>
                ) : direction.slug === "modern" ? (
                  <div className="preview-modern">
                    <div className="preview-modern-type">
                      <span>GESTÃO COM MAIS CLAREZA</span>
                      <b>Contabilidade<br />que acompanha<br /><i>o seu ritmo.</i></b>
                      <small>5,0 <span>★★★★★</span> · 32 avaliações</small>
                    </div>
                    <div className="preview-modern-mark">
                      <span>G</span>
                      <b>Precisão<br />para avançar.</b>
                      <small>Fiscal · Societário · Trabalhista</small>
                    </div>
                  </div>
                ) : (
                  <div className="preview-experience">
                    <Image src="/team-golden-2.jpg" alt="" width={1280} height={960} />
                    <div>
                      <span>GOLDEN CONTADORES</span>
                      <b>Próximos<br />da sua história.</b>
                      <small>Uma equipe real, uma conversa de cada vez.</small>
                    </div>
                    <span className="preview-experience-score">5,0 <i>★★★★★</i></span>
                  </div>
                )}
              </div>
              <div className="hub-card-copy">
                <div className="hub-card-heading">
                  <span className="hub-number">{direction.number}</span>
                  <div>
                    <span className="hub-axis">{direction.axis}</span>
                    <h2>{direction.name}</h2>
                  </div>
                  <span className="hub-arrow" aria-hidden="true">↗</span>
                </div>
                <p>{direction.description}</p>
                <span className="hub-open">Explorar a página completa</span>
              </div>
            </Link>
          </article>
        ))}
      </section>

      <footer className="hub-footer">
        <span>Golden Contadores</span>
        <span>Protótipos locais para avaliação visual</span>
      </footer>
    </main>
  );
}
