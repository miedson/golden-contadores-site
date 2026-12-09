"use client";

import { useEffect, useRef, useState } from "react";
import { institutionalLinks, institutionalSocialLinks } from "@/components/site-data";
import { requestContactDialog } from "@/components/contact/contact-flow";
import { SiteIcon, SocialIcon } from "@/components/icons/SiteIcon";

const navigationLinks = [
  { href: "#inicio", label: "Início" },
  { href: "#sobre", label: "Sobre a Golden" },
  { href: "#solucoes", label: "Soluções" },
  { href: "#especialidades", label: "Odontologia" },
  { href: "#contato", label: "Contato" }
];

function SocialLinks({ mobile = false, open = false }: { mobile?: boolean; open?: boolean }) {
  return (
    <div className={mobile ? "golden-mobile-socials" : "golden-header-socials"}>
      {mobile ? <span className="golden-mobile-socials-label">Redes sociais</span> : null}
      <div className="golden-social-links">
        {institutionalSocialLinks.map((social) => (
          <a
            key={social.name}
            href={social.href}
            target="_blank"
            rel="noreferrer noopener"
            aria-label={`${social.name} da Golden Contadores (abre em nova aba)`}
            data-analytics-event="social_click"
            data-analytics-source-section="header"
            data-analytics-social-network={social.name.toLowerCase()}
            tabIndex={mobile ? (open ? 0 : -1) : undefined}
          >
            <SocialIcon name={social.name} />
          </a>
        ))}
      </div>
    </div>
  );
}

export function SiteNavigation() {
  const [open, setOpen] = useState(false);
  const [activeHref, setActiveHref] = useState<string | null>("#inicio");
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const mobileNavRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    const markKeyboardInput = () => {
      root.dataset.goldenInputModality = "keyboard";
    };
    const markPointerInput = () => {
      root.dataset.goldenInputModality = "pointer";
    };
    const markClickInput = (event: MouseEvent) => {
      root.dataset.goldenInputModality = event.detail === 0 ? "keyboard" : "pointer";
    };

    document.addEventListener("keydown", markKeyboardInput, true);
    document.addEventListener("pointerdown", markPointerInput, true);
    document.addEventListener("click", markClickInput, true);
    return () => {
      document.removeEventListener("keydown", markKeyboardInput, true);
      document.removeEventListener("pointerdown", markPointerInput, true);
      document.removeEventListener("click", markClickInput, true);
      delete root.dataset.goldenInputModality;
    };
  }, []);

  useEffect(() => {
    const header = buttonRef.current?.closest<HTMLElement>(".golden-header");
    const hero = document.querySelector<HTMLElement>(".golden-hero");
    if (!header || !hero || !("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (entry.intersectionRatio <= 0.42) {
          header.dataset.brandState = "header";
        } else if (entry.intersectionRatio >= 0.58) {
          header.dataset.brandState = "hero";
        }
      },
      { threshold: [0.42, 0.58] },
    );

    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;

    let focusFrame = 0;
    const focusFirstVisibleItem = () => {
      const navigation = mobileNavRef.current;
      const firstItem = navigation?.querySelector<HTMLElement>("a, button");
      if (!navigation || !firstItem) return;

      if (window.getComputedStyle(navigation).visibility !== "visible") {
        focusFrame = window.requestAnimationFrame(focusFirstVisibleItem);
        return;
      }

      firstItem.focus({ preventScroll: true });
    };

    focusFrame = window.requestAnimationFrame(focusFirstVisibleItem);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus({ preventScroll: true });
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (mobileNavRef.current?.contains(target) || buttonRef.current?.contains(target)) return;

      const clickedInteractiveTarget = target instanceof Element &&
        target.closest("a, button, input, select, textarea, [tabindex]:not([tabindex='-1'])");
      const shouldRestoreFocus = !clickedInteractiveTarget;
      setOpen(false);
      if (shouldRestoreFocus) {
        window.requestAnimationFrame(() => buttonRef.current?.focus({ preventScroll: true }));
      }
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  useEffect(() => {
    const root = document.documentElement;
    if (open) root.dataset.mobileMenuOpen = "true";
    else delete root.dataset.mobileMenuOpen;
    return () => {
      delete root.dataset.mobileMenuOpen;
    };
  }, [open]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1081px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  useEffect(() => {
    const header = buttonRef.current?.closest<HTMLElement>(".golden-header");
    if (!header) return;

    const root = document.documentElement;
    const updateAnchorOffset = () => {
      const headerBottom = header.getBoundingClientRect().bottom;
      root.style.setProperty("--golden-anchor-offset", `${Math.ceil(headerBottom + 16)}px`);
    };

    updateAnchorOffset();
    const observer = "ResizeObserver" in window ? new ResizeObserver(updateAnchorOffset) : null;
    observer?.observe(header);
    window.addEventListener("resize", updateAnchorOffset);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateAnchorOffset);
      root.style.removeProperty("--golden-anchor-offset");
    };
  }, []);

  useEffect(() => {
    let frame = 0;
    const updateActiveSection = () => {
      if (frame) return;

      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const headerBottom = buttonRef.current
          ?.closest<HTMLElement>(".golden-header")
          ?.getBoundingClientRect().bottom ?? 78;
        const activationLine = headerBottom + 20;
        const positions: { href: string; top: number }[] = [];
        for (const item of navigationLinks) {
          const section = document.getElementById(item.href.slice(1));
          if (!section) continue;
          positions.push({ href: item.href, top: section.getBoundingClientRect().top });
        }

        positions.sort((first, second) => first.top - second.top);
        const passedSections = positions.filter((section) => section.top <= activationLine);
        let currentHref = passedSections.length
          ? passedSections[passedSections.length - 1].href
          : positions[0]?.href ?? navigationLinks[0].href;

        const pageBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
        if (pageBottom) currentHref = navigationLinks[navigationLinks.length - 1].href;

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
  }, []);

  const openContact = () => requestContactDialog({ origin: "header", reasonId: "topic:prospective-client" });

  return (
    <div className="golden-menu">
      <nav className="golden-nav-links" aria-label="Navegação principal">
        {navigationLinks.map((item) => (
          <a
            key={item.href}
            href={item.href}
            data-label={item.label}
            aria-current={activeHref === item.href ? "location" : undefined}
          >
            <span>{item.label}</span>
          </a>
        ))}
      </nav>
      <SocialLinks />
      <button className="golden-nav-cta golden-nav-contact" type="button" onClick={openContact}>
        Seja nosso cliente <SiteIcon name="arrow-up-right" className="golden-icon-arrow" />
      </button>

      <button
        ref={buttonRef}
        className={"golden-menu-toggle" + (open ? " is-open" : "")}
        type="button"
        aria-expanded={open}
        aria-controls="golden-mobile-navigation"
        aria-label={open ? "Fechar menu" : "Abrir menu"}
        onClick={() => setOpen((value) => !value)}
      >
        <span /><span />
      </button>
      <nav
        ref={mobileNavRef}
        id="golden-mobile-navigation"
        className="golden-mobile-nav"
        aria-label="Navegação móvel"
        aria-hidden={!open}
        inert={!open}
        data-open={open ? "true" : "false"}
      >
        {navigationLinks.map((item) => (
          <a
            key={item.href}
            href={item.href}
            aria-current={activeHref === item.href ? "location" : undefined}
            tabIndex={open ? 0 : -1}
            onClick={() => {
              setOpen(false);
              window.requestAnimationFrame(() => {
                const destination = document.getElementById(item.href.slice(1));
                if (!destination) {
                  buttonRef.current?.focus({ preventScroll: true });
                  return;
                }
                destination.tabIndex = -1;
                destination.focus({ preventScroll: true });
              });
            }}
          >
            {item.label}
          </a>
        ))}
        <button
          className="golden-mobile-contact"
          type="button"
          tabIndex={open ? 0 : -1}
          onClick={() => {
            buttonRef.current?.focus({ preventScroll: true });
            setOpen(false);
            openContact();
          }}
        >
          Seja nosso cliente <SiteIcon name="arrow-right" className="golden-icon-arrow" />
        </button>
        <a
          href={institutionalLinks.whatsapp}
          target="_blank"
          rel="noreferrer noopener"
          data-analytics-event="whatsapp_click"
          data-analytics-source-section="header"
          data-analytics-cta-location="header_mobile"
          tabIndex={open ? 0 : -1}
          onClick={() => {
            buttonRef.current?.focus({ preventScroll: true });
            setOpen(false);
          }}
        >
          Falar pelo WhatsApp <SiteIcon name="arrow-up-right" className="golden-icon-arrow" />
        </a>
        <SocialLinks mobile open={open} />
      </nav>
    </div>
  );
}
