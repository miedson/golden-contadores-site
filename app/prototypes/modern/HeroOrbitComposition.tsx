"use client";

import Image from "next/image";
import { useLayoutEffect, useRef } from "react";

export function HeroOrbitComposition() {
  const compositionRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const composition = compositionRef.current;
    const hero = composition?.closest<HTMLElement>(".modern-hero");
    const visual = composition?.closest<HTMLElement>(".modern-hero-visual");
    const header = document.querySelector<HTMLElement>(".proposal-header--modern");

    if (!composition || !hero || !visual || !header) return;

    const showCompactBrand = (show: boolean) => {
      header.dataset.brandState = show ? "header" : "hero";
    };

    const visibleRatio = (element: HTMLElement) => {
      const rect = element.getBoundingClientRect();
      const visibleHeight = Math.max(
        0,
        Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0)
      );

      return rect.height > 0 ? visibleHeight / rect.height : 0;
    };

    let compactBrandVisible = visibleRatio(hero) <= 0.42;
    showCompactBrand(compactBrandVisible);

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === hero) {
            if (entry.intersectionRatio <= 0.42) compactBrandVisible = true;
            else if (entry.intersectionRatio >= 0.58) compactBrandVisible = false;

            showCompactBrand(compactBrandVisible);
          } else if (entry.target === visual) {
            visual.dataset.orbitsActive = String(entry.isIntersecting);
          }
        }
      },
      { threshold: [0, 0.42, 0.58] }
    );

    observer.observe(hero);
    observer.observe(visual);

    return () => {
      observer.disconnect();
      delete visual.dataset.orbitsActive;
      header.dataset.brandState = "hero";
    };
  }, []);

  return (
    <div className="modern-orbit-composition" ref={compositionRef} aria-hidden="true">
      <svg
        className="modern-orbit-art"
        viewBox="-8 -8 516 516"
        aria-hidden="true"
        focusable="false"
      >
        <g className="modern-orbit-track modern-orbit-track--outer">
          <ellipse
            cx="255"
            cy="247"
            rx="250"
            ry="204"
            fill="none"
            stroke="var(--brand-gold-line)"
            strokeWidth="1"
          />
          <circle cx="255" cy="43" r="2.2" fill="var(--brand-gold-mid)" />
        </g>
        <g className="modern-orbit-track modern-orbit-track--middle">
          <ellipse
            cx="244"
            cy="256"
            rx="219"
            ry="211"
            fill="none"
            stroke="var(--brand-blue-line)"
            strokeWidth="1"
          />
          <circle cx="244" cy="37" r="1.9" fill="var(--brand-blue)" opacity="0.44" />
        </g>
        <g className="modern-orbit-track modern-orbit-track--inner">
          <ellipse
            cx="256"
            cy="246"
            rx="178"
            ry="170"
            fill="none"
            stroke="var(--brand-gold-line-strong)"
            strokeWidth="1"
          />
          <circle cx="256" cy="68" r="2" fill="var(--brand-gold-deep)" />
        </g>
      </svg>
      <div className="modern-brand-mark-wrap">
        <Image
          className="modern-brand-mark"
          src="/logo_only_dourado.svg"
          alt=""
          aria-hidden="true"
          width={380}
          height={327}
          loading="eager"
          fetchPriority="high"
        />
      </div>
    </div>
  );
}
