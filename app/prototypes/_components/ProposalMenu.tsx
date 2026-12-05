"use client";

import { useEffect, useRef, useState } from "react";

const links = [
  { href: "#inicio", label: "Início" },
  { href: "#solucoes", label: "Soluções" },
  { href: "#sobre", label: "Sobre a Golden" },
  { href: "#avaliacoes", label: "Avaliações" },
  { href: "#contato", label: "Contato" }
];

export function ProposalMenu({ whatsappHref }: { whatsappHref: string }) {
  const [open, setOpen] = useState(false);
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

  return (
    <div className="proposal-menu">
      <nav className="proposal-nav-links" aria-label="Navegação principal">
        {links.map((item) => <a key={item.href} href={item.href}>{item.label}</a>)}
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
          <a key={item.href} href={item.href} tabIndex={open ? 0 : -1} onClick={() => setOpen(false)}>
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
