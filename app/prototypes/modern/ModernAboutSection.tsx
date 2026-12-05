"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function ModernAboutSection({ children }: { children: ReactNode }) {
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!("IntersectionObserver" in window)) return;

    const bounds = section.getBoundingClientRect();
    if (bounds.top < window.innerHeight && bounds.bottom > 0) {
      section.dataset.motionReady = "true";
      section.dataset.motionVisible = "true";
      return;
    }

    section.dataset.motionReady = "true";
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        section.dataset.motionVisible = "true";
        observer.disconnect();
      },
      { threshold: 0.08 }
    );

    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      className="modern-about-section"
      id="sobre"
      aria-labelledby="modern-about-title"
      ref={sectionRef}
    >
      {children}
    </section>
  );
}
