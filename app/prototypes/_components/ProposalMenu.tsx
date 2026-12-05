"use client";

import { useEffect, useRef, useState } from "react";
import { modernSocialLinks } from "@/components/site-data";
import { requestModernContact } from "../modern/contact-flow";

const links = [
  { href: "#inicio", label: "Início" },
  { href: "#solucoes", label: "Soluções" },
  { href: "#sobre", label: "Sobre a Golden" },
  { href: "#avaliacoes", label: "Avaliações" },
  { href: "#contato", label: "Contato" }
];

function SocialIcon({ name }: { name: string }) {
  if (name === "Instagram") {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect className="proposal-social-outline" x="3.2" y="3.2" width="17.6" height="17.6" rx="5.2" />
        <circle className="proposal-social-outline" cx="12" cy="12" r="4.1" />
        <circle className="proposal-social-icon-dot" cx="17.7" cy="6.5" r="1" />
      </svg>
    );
  }

  if (name === "Facebook") {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M13.4 21v-8h2.8l.4-3.1h-3.2v-2c0-.9.3-1.5 1.6-1.5h1.7V3.6c-.8-.1-1.7-.2-2.6-.2-2.6 0-4.2 1.5-4.2 4.3v2.2H7.1V13h2.8v8h3.5Z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6.5 8.6H3.2V21h3.3V8.6ZM4.9 3a1.9 1.9 0 1 0 0 3.8A1.9 1.9 0 0 0 4.9 3ZM20.8 13.9c0-3.7-2-5.5-4.7-5.5a4.1 4.1 0 0 0-3.7 2.1V8.6H9.1V21h3.3v-6.1c0-1.6.3-3.2 2.3-3.2s2 1.9 2 3.3V21h3.3l.8-7.1Z" />
    </svg>
  );
}

function ModernSocialLinks({ mobile = false, open = false }: { mobile?: boolean; open?: boolean }) {
  return (
    <div className={mobile ? "proposal-mobile-socials" : "proposal-header-socials"}>
      {mobile ? <span className="proposal-mobile-socials-label">Redes sociais</span> : null}
      <div className="proposal-social-links">
        {modernSocialLinks.map((social) => (
          <a
            key={social.name}
            href={social.href}
            target="_blank"
            rel="noreferrer noopener"
            aria-label={`${social.name} da Golden Contadores (abre em nova aba)`}
            tabIndex={mobile ? (open ? 0 : -1) : undefined}
          >
            <SocialIcon name={social.name} />
          </a>
        ))}
      </div>
    </div>
  );
}

export function ProposalMenu({
  whatsappHref,
  activeTracking = false
}: {
  whatsappHref: string;
  activeTracking?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [activeHref, setActiveHref] = useState<string | null>("#inicio");
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!activeTracking) return;

    let frame = 0;
    const updateActiveSection = () => {
      if (frame) return;

      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const activationLine = Math.min(190, Math.max(112, window.innerHeight * 0.22));
        const positions: { href: string; top: number }[] = [];
        for (const item of links) {
          const section = document.getElementById(item.href.slice(1));
          if (!section) continue;
          positions.push({
            href: item.href,
            top: section.getBoundingClientRect().top
          });
        }

        positions.sort((first, second) => first.top - second.top);
        const technology = document.getElementById("atendimento-tecnologia");
        const aboutTop = positions.find((section) => section.href === "#sobre")?.top;
        const technologyIsActive = Boolean(
          technology &&
            technology.getBoundingClientRect().top <= activationLine &&
            (aboutTop === undefined || aboutTop > activationLine)
        );
        const passedSections = positions.filter((section) => section.top <= activationLine);
        let currentHref = technologyIsActive
          ? null
          : passedSections.length
            ? passedSections[passedSections.length - 1].href
            : positions[0]?.href ?? links[0].href;

        const pageBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
        if (pageBottom) currentHref = links[links.length - 1].href;

        setActiveHref((current) => current === currentHref ? current : currentHref);
      });
    };

    updateActiveSection();
    window.addEventListener("scroll", updateActiveSection, { passive: true });
    window.addEventListener("resize", updateActiveSection);
    window.addEventListener("pageshow", updateActiveSection);
    window.addEventListener("hashchange", updateActiveSection);
    window.addEventListener("popstate", updateActiveSection);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", updateActiveSection);
      window.removeEventListener("resize", updateActiveSection);
      window.removeEventListener("pageshow", updateActiveSection);
      window.removeEventListener("hashchange", updateActiveSection);
      window.removeEventListener("popstate", updateActiveSection);
    };
  }, [activeTracking]);

  return (
    <div className="proposal-menu">
      <nav className="proposal-nav-links" aria-label="Navegação principal">
        {links.map((item) => (
          <a
            key={item.href}
            href={item.href}
            data-label={item.label}
            aria-current={activeTracking && activeHref === item.href ? "location" : undefined}
          >
            <span>{item.label}</span>
          </a>
        ))}
      </nav>
      {activeTracking ? <ModernSocialLinks /> : null}
      {activeTracking ? (
        <button
          className="proposal-nav-cta proposal-nav-contact"
          type="button"
          onClick={() => requestModernContact({ origin: "header" })}
        >
          Falar com um especialista<span aria-hidden="true">↗</span>
        </button>
      ) : (
        <a className="proposal-nav-cta" href={whatsappHref} target="_blank" rel="noreferrer noopener">
          Falar com um especialista<span aria-hidden="true">↗</span>
        </a>
      )}
      <button
        ref={buttonRef}
        className={"proposal-menu-toggle" + (open ? " is-open" : "")}
        type="button"
        aria-expanded={open}
        aria-controls="proposal-mobile-navigation"
        aria-label={open ? "Fechar menu" : "Abrir menu"}
        onClick={() => setOpen((value) => !value)}
      >
        <span /><span />
      </button>
      <nav
        id="proposal-mobile-navigation"
        className="proposal-mobile-nav"
        aria-label="Navegação móvel"
        aria-hidden={!open}
        data-open={open ? "true" : "false"}
      >
        {links.map((item) => (
          <a
            key={item.href}
            href={item.href}
            aria-current={activeTracking && activeHref === item.href ? "location" : undefined}
            tabIndex={open ? 0 : -1}
            onClick={() => setOpen(false)}
          >
            {item.label}
          </a>
        ))}
        {activeTracking ? (
          <button
            className="proposal-mobile-contact"
            type="button"
            tabIndex={open ? 0 : -1}
            onClick={() => {
              setOpen(false);
              requestModernContact({ origin: "header" });
            }}
          >
            Falar com um especialista <span aria-hidden="true">→</span>
          </button>
        ) : null}
        <a href={whatsappHref} target="_blank" rel="noreferrer noopener" tabIndex={open ? 0 : -1} onClick={() => setOpen(false)}>
          Falar pelo WhatsApp <span aria-hidden="true">↗</span>
        </a>
        {activeTracking ? <ModernSocialLinks mobile open={open} /> : null}
      </nav>
    </div>
  );
}
