"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";

type ModernTechnologyLinks = {
  appStore: string;
  googlePlay: string;
  whatsapp: string;
  customerArea: string;
};

export function ModernTechnology({ links }: { links: ModernTechnologyLinks }) {
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion || !("IntersectionObserver" in window)) return;

    section.dataset.motionReady = "true";
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        section.dataset.entered = "true";
        observer.disconnect();
      },
      { threshold: 0.12 }
    );

    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      className="modern-technology"
      id="atendimento-tecnologia"
      aria-labelledby="modern-technology-title"
      ref={sectionRef}
    >
      <div className="proposal-section modern-technology-inner">
        <header className="modern-technology-heading" data-tech-reveal>
          <div>
            <p className="proposal-eyebrow">Conectados com você</p>
            <h2 id="modern-technology-title">
              <span>Mais facilidade.</span>
              <em>Mais perto de você.</em>
            </h2>
          </div>
          <p className="modern-technology-lead">
            Tecnologia e atendimento humano para simplificar a rotina da sua empresa, onde quer que você esteja.
          </p>
        </header>

        <div className="modern-technology-grid">
          <article className="modern-tech-app" data-tech-reveal aria-labelledby="modern-tech-app-title">
            <div className="modern-tech-app-copy">
              <p className="modern-tech-kicker">Aplicativo Golden Contadores</p>
              <h3 id="modern-tech-app-title">Golden na palma da sua mão.</h3>
              <p className="modern-tech-description">
                Tenha acesso ao aplicativo Golden Contadores e acompanhe sua empresa de onde estiver.
              </p>

              <div className="modern-tech-store-links" aria-label="Baixe o aplicativo Golden Contadores">
                <a
                  href={links.appStore}
                  target="_blank"
                  rel="noreferrer noopener"
                  aria-label="Baixar Golden Contadores na App Store (abre em nova aba)"
                >
                  <Image
                    src="/store-badges/app-store-pt-br.svg"
                    alt="Baixar na App Store"
                    width={120}
                    height={40}
                  />
                </a>
                <a
                  href={links.googlePlay}
                  target="_blank"
                  rel="noreferrer noopener"
                  aria-label="Baixar Golden Contadores no Google Play (abre em nova aba)"
                >
                  <Image
                    src="/store-badges/google-play-pt-br.png"
                    alt="Disponível no Google Play"
                    width={130}
                    height={50}
                  />
                </a>
              </div>
            </div>

            <div className="modern-tech-app-art">
              <div className="modern-tech-phone">
                <div className="modern-tech-phone-screen">
                  <Image
                    src="/app-media/golden-app-store-screen-01.webp"
                    alt="Captura promocional oficial do aplicativo Golden Contadores: o Portal do cliente no celular facilita a comunicação e a troca de documentos."
                    width={540}
                    height={1170}
                    sizes="(max-width: 680px) 138px, (max-width: 960px) 184px, 208px"
                  />
                </div>
              </div>
            </div>
          </article>

          <article className="modern-tech-whatsapp" data-tech-reveal aria-labelledby="modern-tech-whatsapp-title">
            <div className="modern-tech-whatsapp-copy">
              <div className="modern-tech-channel-label">
                <Image src="/brand/whatsapp-mark.svg" alt="" width={26} height={26} />
                <span>Atendimento pelo WhatsApp</span>
              </div>
              <h3 id="modern-tech-whatsapp-title">Atendimento próximo, de verdade.</h3>
              <p>Converse diretamente com nossa equipe pelo WhatsApp e tenha um atendimento mais próximo da realidade da sua empresa.</p>
              <a className="modern-tech-text-link" href={links.whatsapp} target="_blank" rel="noreferrer noopener">
                Conversar pelo WhatsApp <span aria-hidden="true">↗</span>
              </a>
            </div>

            <div className="modern-tech-message" aria-hidden="true">
              <span>Golden Atendimento</span>
              <p>Olá! Como podemos ajudar sua empresa hoje?</p>
            </div>
          </article>

          <article className="modern-tech-client" data-tech-reveal aria-labelledby="modern-tech-client-title">
            <div className="modern-tech-client-copy">
              <p className="modern-tech-client-label">Área do cliente</p>
              <h3 id="modern-tech-client-title">Sua empresa, sempre conectada.</h3>
              <p>Acesse sua área do cliente e acompanhe as informações da sua empresa com praticidade.</p>
              <a className="modern-tech-text-link" href={links.customerArea} target="_blank" rel="noreferrer noopener">
                Acessar área do cliente <span aria-hidden="true">↗</span>
              </a>
            </div>

            <div className="modern-tech-browser" aria-hidden="true">
              <div className="modern-tech-browser-bar"><i /><i /><i /><span /></div>
              <div className="modern-tech-browser-screen">
                <Image src="/logo_only_dourado.svg" alt="" width={48} height={48} />
                <span>Área do cliente</span>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
