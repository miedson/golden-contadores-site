import Image from "next/image";
import {
  institutionalLinks,
  modernSocialLinks,
  site,
} from "@/components/site-data";
import { ModernIcon, ModernSocialIcon } from "./ModernIcon";

const footerNavigation = [
  { href: "#inicio", label: "Início" },
  { href: "#sobre", label: "Sobre a Golden" },
  { href: "#avaliacoes", label: "Avaliações" },
  { href: "#solucoes", label: "Nossas soluções" },
  { href: "#especialidades", label: "Especialização em odontologia" },
];

export function ModernFooter() {
  return (
    <footer className="modern-footer" aria-label="Rodapé institucional Golden Contadores">
      <div className="modern-footer-inner">
        <div className="modern-footer-grid" data-scroll-reveal-stagger>
          <section className="modern-footer-brand" data-scroll-reveal-item>
            <a className="modern-footer-logo" href="#inicio" aria-label="Golden Contadores — voltar ao início">
              <Image src="/logo_only_white.svg" alt="" width={48} height={48} />
              <span>
                <strong>GOLDEN</strong>
                <small>CONTADORES</small>
              </span>
            </a>
            <p>Excelência, transparência e proximidade, todos os dias.</p>
            <ul className="modern-footer-socials" aria-label="Redes sociais da Golden">
              {modernSocialLinks.map((social) => (
                <li key={social.name}>
                  <a
                    href={social.href}
                    target="_blank"
                    rel="noreferrer noopener"
                    aria-label={`${social.name} da Golden Contadores (abre em nova aba)`}
                  >
                    <ModernSocialIcon name={social.name} />
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <nav className="modern-footer-navigation" aria-label="Navegação do rodapé" data-scroll-reveal-item>
            <h2>Navegação</h2>
            <ul>
              {footerNavigation.map((item) => (
                <li key={item.href}><a href={item.href}>{item.label}</a></li>
              ))}
            </ul>
          </nav>

          <section className="modern-footer-contact" aria-labelledby="modern-footer-contact-title" data-scroll-reveal-item>
            <h2 id="modern-footer-contact-title">Atendimento</h2>
            <ul>
              <li>
                <a href={institutionalLinks.whatsapp} target="_blank" rel="noreferrer noopener">
                  <Image src="/brand/whatsapp-mark-white.svg" alt="" width={19} height={19} />
                  <span><strong>WhatsApp</strong><small>{site.phone}</small></span>
                </a>
              </li>
              <li>
                <a href={`mailto:${site.email}`}>
                  <ModernIcon name="mail" size={19} />
                  <span><strong>E-mail</strong><small>{site.email}</small></span>
                </a>
              </li>
              <li>
                <span className="modern-footer-location">
                  <ModernIcon name="map-pin" size={19} />
                  <span><strong>Localização</strong><small>{site.address}</small></span>
                </span>
              </li>
            </ul>
          </section>

          <section className="modern-footer-access" aria-labelledby="modern-footer-access-title" data-scroll-reveal-item>
            <h2 id="modern-footer-access-title">Acesso do cliente</h2>
            <a className="modern-footer-client-link" href={institutionalLinks.customerArea} target="_blank" rel="noreferrer noopener">
              Área do cliente <ModernIcon name="arrow-up-right" size={15} />
            </a>
            <div className="modern-footer-store-links" aria-label="Aplicativo Golden Contadores">
              <a href={institutionalLinks.googlePlay} target="_blank" rel="noreferrer noopener" aria-label="Baixar na Google Play (abre em nova aba)">
                <Image src="/store-badges/google-play-pt-br.png" alt="Disponível no Google Play" width={130} height={50} />
              </a>
              <a href={institutionalLinks.appStore} target="_blank" rel="noreferrer noopener" aria-label="Baixar na App Store (abre em nova aba)">
                <Image src="/store-badges/app-store-pt-br.svg" alt="Baixar na App Store" width={120} height={40} />
              </a>
            </div>
          </section>
        </div>

        <div className="modern-footer-bottom">
          <p>© {new Date().getFullYear()} Golden Contadores</p>
          <a href="#inicio">Voltar ao topo <ModernIcon name="arrow-up" size={15} /></a>
        </div>
      </div>
    </footer>
  );
}
