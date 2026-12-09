import Image from "next/image";
import {
  institutionalLinks,
  institutionalSocialLinks,
  site,
} from "@/components/site-data";
import { SiteIcon, SocialIcon } from "@/components/icons/SiteIcon";
import { CookiePreferencesLink } from "@/components/analytics/AnalyticsProvider";

const footerNavigation = [
  { href: "#inicio", label: "Início" },
  { href: "#sobre", label: "Sobre a Golden" },
  { href: "#avaliacoes", label: "Avaliações" },
  { href: "#solucoes", label: "Nossas soluções" },
  { href: "#especialidades", label: "Especialização em odontologia" },
];

export function SiteFooter() {
  return (
    <footer className="golden-footer" aria-label="Rodapé institucional Golden Contadores">
      <div className="golden-footer-inner">
        <div className="golden-footer-grid" data-scroll-reveal-stagger>
          <section className="golden-footer-brand" data-scroll-reveal-item>
            <a className="golden-footer-logo" href="#inicio">
              <Image src="/logo_only_white.svg" alt="" width={48} height={48} />
              <span>
                <strong>GOLDEN</strong>
                <small>CONTADORES</small>
              </span>
            </a>
            <p>Excelência, transparência e proximidade, todos os dias.</p>
            <ul className="golden-footer-socials" aria-label="Redes sociais da Golden">
              {institutionalSocialLinks.map((social) => (
                <li key={social.name}>
                  <a
                    href={social.href}
                    target="_blank"
                    rel="noreferrer noopener"
                    aria-label={`${social.name} da Golden Contadores (abre em nova aba)`}
                    data-analytics-event="social_click"
                    data-analytics-source-section="footer"
                    data-analytics-social-network={social.name.toLowerCase()}
                  >
                    <SocialIcon name={social.name} />
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <nav className="golden-footer-navigation" aria-label="Navegação do rodapé" data-scroll-reveal-item>
            <h2>Navegação</h2>
            <ul>
              {footerNavigation.map((item) => (
                <li key={item.href}><a href={item.href}>{item.label}</a></li>
              ))}
              <li><CookiePreferencesLink className="golden-footer-cookie-preferences" /></li>
            </ul>
          </nav>

          <section className="golden-footer-contact" aria-labelledby="golden-footer-contact-title" data-scroll-reveal-item>
            <h2 id="golden-footer-contact-title">Atendimento</h2>
            <ul>
              <li>
                <a
                  href={institutionalLinks.whatsapp}
                  target="_blank"
                  rel="noreferrer noopener"
                  data-analytics-event="whatsapp_click"
                  data-analytics-source-section="footer"
                  data-analytics-cta-location="footer"
                >
                  <Image src="/brand/whatsapp-mark-white.svg" alt="" width={19} height={19} />
                  <span><strong>WhatsApp</strong><small>{site.phone}</small></span>
                </a>
              </li>
              <li>
                <a href={`mailto:${site.email}`}>
                  <SiteIcon name="mail" size={19} />
                  <span><strong>E-mail</strong><small>{site.email}</small></span>
                </a>
              </li>
              <li>
                <span className="golden-footer-location">
                  <SiteIcon name="map-pin" size={19} />
                  <span><strong>Localização</strong><small>{site.address}</small></span>
                </span>
              </li>
            </ul>
          </section>

          <section className="golden-footer-access" aria-labelledby="golden-footer-access-title" data-scroll-reveal-item>
            <h2 id="golden-footer-access-title">Acesso do cliente</h2>
            <a
              className="golden-footer-client-link"
              href={institutionalLinks.customerArea}
              target="_blank"
              rel="noreferrer noopener"
              data-analytics-event="client_portal_click"
              data-analytics-source-section="footer"
            >
              Área do cliente <SiteIcon name="arrow-up-right" size={15} />
            </a>
            <div className="golden-footer-store-links" aria-label="Aplicativo Golden Contadores">
              <a
                href={institutionalLinks.googlePlay}
                target="_blank"
                rel="noreferrer noopener"
                aria-label="Baixar na Google Play (abre em nova aba)"
                data-analytics-event="app_download_click"
                data-analytics-source-section="footer"
                data-analytics-platform="google_play"
              >
                <Image src="/store-badges/google-play-pt-br.png" alt="Disponível no Google Play" width={130} height={50} />
              </a>
              <a
                href={institutionalLinks.appStore}
                target="_blank"
                rel="noreferrer noopener"
                aria-label="Baixar na App Store (abre em nova aba)"
                data-analytics-event="app_download_click"
                data-analytics-source-section="footer"
                data-analytics-platform="app_store"
              >
                <Image src="/store-badges/app-store-pt-br.svg" alt="Baixar na App Store" width={120} height={40} />
              </a>
            </div>
          </section>
        </div>

        <div className="golden-footer-bottom">
          <p>© {new Date().getFullYear()} Golden Contadores</p>
          <p className="golden-footer-developer">
            Desenvolvido por{" "}
            <a
              className="golden-footer-developer-link"
              href="https://www.instagram.com/miedsonfernandes/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram de Miedson Fernandes (abre em nova aba)"
            >
              Miedson Fernandes <SiteIcon name="arrow-up-right" size={12} />
            </a>
          </p>
          <a className="golden-footer-top-link" href="#inicio">Voltar ao topo <SiteIcon name="arrow-up" size={15} /></a>
        </div>
      </div>
    </footer>
  );
}
