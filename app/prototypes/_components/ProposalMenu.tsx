"use client";

import { useEffect, useRef, useState } from "react";
import { modernSocialLinks } from "@/components/site-data";
import { requestModernContact } from "../modern/contact-flow";
import { ModernIcon, ModernSocialIcon } from "../modern/ModernIcon";

const links = [
  { href: "#inicio", label: "Início" },
  { href: "#sobre", label: "Sobre a Golden" },
  { href: "#solucoes", label: "Soluções" },
  { href: "#especialidades", label: "Odontologia" },
  { href: "#contato", label: "Contato" }
];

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
            <ModernSocialIcon name={social.name} />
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

    const header = buttonRef.current?.closest<HTMLElement>(".proposal-header--modern");
    if (!header) return;

    const root = document.documentElement;
    const updateAnchorOffset = () => {
      const headerBottom = header.getBoundingClientRect().bottom;
      root.style.setProperty("--modern-anchor-offset", `${Math.ceil(headerBottom + 16)}px`);
    };

    updateAnchorOffset();
    const observer = "ResizeObserver" in window
      ? new ResizeObserver(updateAnchorOffset)
      : null;
    observer?.observe(header);
    window.addEventListener("resize", updateAnchorOffset);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateAnchorOffset);
      root.style.removeProperty("--modern-anchor-offset");
    };
  }, [activeTracking]);

  useEffect(() => {
    if (!activeTracking) return;

    let frame = 0;
    const updateActiveSection = () => {
      if (frame) return;

      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const headerBottom = buttonRef.current
          ?.closest<HTMLElement>(".proposal-header--modern")
          ?.getBoundingClientRect().bottom ?? 78;
        const activationLine = headerBottom + 20;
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
        const passedSections = positions.filter((section) => section.top <= activationLine);
        let currentHref = passedSections.length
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
          onClick={() => requestModernContact({ origin: "header", reasonId: "topic:prospective-client" })}
        >
          Seja nosso cliente <ModernIcon name="arrow-up-right" className="modern-icon-arrow" />
        </button>
      ) : (
        <a className="proposal-nav-cta" href={whatsappHref} target="_blank" rel="noreferrer noopener">
          Falar com um especialista{activeTracking ? <ModernIcon name="arrow-up-right" className="modern-icon-arrow" /> : <span aria-hidden="true">↗</span>}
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
              requestModernContact({ origin: "header", reasonId: "topic:prospective-client" });
            }}
          >
            Seja nosso cliente <ModernIcon name="arrow-right" className="modern-icon-arrow" />
          </button>
        ) : null}
        <a href={whatsappHref} target="_blank" rel="noreferrer noopener" tabIndex={open ? 0 : -1} onClick={() => setOpen(false)}>
          Falar pelo WhatsApp {activeTracking ? <ModernIcon name="arrow-up-right" className="modern-icon-arrow" /> : <span aria-hidden="true">↗</span>}
        </a>
        {activeTracking ? <ModernSocialLinks mobile open={open} /> : null}
      </nav>
    </div>
  );
}
