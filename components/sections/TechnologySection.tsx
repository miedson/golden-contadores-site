import Image from "next/image";
import { SiteIcon } from "@/components/icons/SiteIcon";

type TechnologyLinks = {
  appStore: string;
  googlePlay: string;
  whatsapp: string;
  whatsappService: string;
  customerArea: string;
};

export function TechnologySection({ links }: { links: TechnologyLinks }) {
  return (
    <section
      className="golden-technology"
      id="atendimento-tecnologia"
      aria-labelledby="golden-technology-title"
    >
      <div className="golden-section golden-technology-inner">
        <header className="golden-technology-heading" data-scroll-reveal>
          <div>
            <p className="golden-eyebrow">Conectados com você</p>
            <h2 id="golden-technology-title">
              <span>Mais facilidade.</span>
              <em>Mais perto de você.</em>
            </h2>
          </div>
          <p className="golden-technology-lead">
            Tecnologia e atendimento humano para simplificar a rotina da sua empresa, onde quer que você esteja.
          </p>
        </header>

        <div className="golden-technology-grid" data-scroll-reveal-stagger>
          <article className="golden-tech-app" data-scroll-reveal-item aria-labelledby="golden-tech-app-title">
            <div className="golden-tech-app-copy">
              <p className="golden-tech-kicker">Aplicativo Golden Contadores</p>
              <h3 id="golden-tech-app-title">Golden na palma da sua mão.</h3>
              <p className="golden-tech-description">
                Tenha acesso ao aplicativo Golden Contadores e acompanhe sua empresa de onde estiver.
              </p>

              <div className="golden-tech-store-links" aria-label="Baixe o aplicativo Golden Contadores">
                <a
                  href={links.appStore}
                  target="_blank"
                  rel="noreferrer noopener"
                  aria-label="Baixar Golden Contadores na App Store (abre em nova aba)"
                  data-analytics-event="app_download_click"
                  data-analytics-source-section="technology"
                  data-analytics-platform="app_store"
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
                  data-analytics-event="app_download_click"
                  data-analytics-source-section="technology"
                  data-analytics-platform="google_play"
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

            <div className="golden-tech-app-art">
              <div className="golden-tech-phone">
                <div className="golden-tech-phone-screen">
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

          <article className="golden-tech-whatsapp" data-scroll-reveal-item aria-labelledby="golden-tech-whatsapp-title">
            <div className="golden-tech-whatsapp-copy">
              <div className="golden-tech-channel-label">
                <Image src="/brand/whatsapp-mark.svg" alt="" width={26} height={26} />
                <span>Atendimento pelo WhatsApp</span>
              </div>
              <h3 id="golden-tech-whatsapp-title">Atendimento próximo, de verdade.</h3>
              <p>Converse diretamente com nossa equipe pelo WhatsApp e tenha um atendimento mais próximo da realidade da sua empresa.</p>
              <a
                className="golden-tech-text-link"
                href={links.whatsappService}
                target="_blank"
                rel="noreferrer noopener"
                data-analytics-event="whatsapp_click"
                data-analytics-source-section="technology"
                data-analytics-cta-location="technology"
              >
                Conversar pelo WhatsApp <SiteIcon name="arrow-up-right" className="golden-icon-arrow" />
              </a>
            </div>

            <div className="golden-tech-message" aria-hidden="true">
              <span>Golden Atendimento</span>
              <p>Olá! Como podemos ajudar sua empresa hoje?</p>
            </div>
          </article>

          <article className="golden-tech-client" data-scroll-reveal-item aria-labelledby="golden-tech-client-title">
            <div className="golden-tech-client-copy">
              <p className="golden-tech-client-label">Área do cliente</p>
              <h3 id="golden-tech-client-title">Sua empresa, sempre conectada.</h3>
              <p>Acesse sua área do cliente e acompanhe as informações da sua empresa com praticidade.</p>
              <a
                className="golden-tech-text-link"
                href={links.customerArea}
                target="_blank"
                rel="noreferrer noopener"
                data-analytics-event="client_portal_click"
                data-analytics-source-section="technology"
              >
                Acessar área do cliente <SiteIcon name="arrow-up-right" className="golden-icon-arrow" />
              </a>
            </div>

            <div className="golden-tech-browser" aria-hidden="true">
              <div className="golden-tech-browser-bar"><i /><i /><i /><span /></div>
              <div className="golden-tech-browser-screen">
                <Image src="/logo_only_dourado.svg" alt="" width={174} height={150} />
                <span>Área do cliente</span>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
