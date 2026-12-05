"use client";

import { useEffect, useRef, useState } from "react";

const links = [
  { href: "#inicio", label: "Início" },
  { href: "#solucoes", label: "Soluções" },
  { href: "#sobre", label: "Sobre a Golden" },
  { href: "#avaliacoes", label: "Avaliações" },
  { href: "#contato", label: "Contato" }
];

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
      <a className="proposal-nav-cta" href={whatsappHref} target="_blank" rel="noreferrer">
        Falar com um especialista<span aria-hidden="true">↗</span>
      </a>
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
        <a href={whatsappHref} target="_blank" rel="noreferrer" tabIndex={open ? 0 : -1} onClick={() => setOpen(false)}>
          Falar pelo WhatsApp <span aria-hidden="true">↗</span>
        </a>
      </nav>
    </div>
  );
}
