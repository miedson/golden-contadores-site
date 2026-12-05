"use client";

import { useEffect } from "react";

export function ModernScrollReveal() {
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;

    const elements = new Set(
      document.querySelectorAll<HTMLElement>("[data-scroll-reveal]"),
    );
    document
      .querySelectorAll<HTMLElement>("[data-scroll-reveal-stagger]")
      .forEach((group) => {
        group
          .querySelectorAll<HTMLElement>(":scope > [data-scroll-reveal-item]")
          .forEach((item, index) => {
            item.style.setProperty(
              "--scroll-reveal-delay",
              `${Math.min(index, 4) * 90}ms`,
            );
            elements.add(item);
          });
      });
    if (elements.size === 0) return;

    const root = document.documentElement;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const revealed = new WeakSet<HTMLElement>();
    let observer: IntersectionObserver | null = null;

    const show = (element: HTMLElement) => {
      element.dataset.scrollRevealState = "visible";
      revealed.add(element);
      observer?.unobserve(element);
    };

    const containsFocus = (element: HTMLElement, target: Element | null) =>
      Boolean(target && (element === target || element.contains(target)));

    const isAnchorTarget = (element: HTMLElement, target: Element | null) =>
      Boolean(
        target &&
        (element === target ||
          element.contains(target) ||
          target.contains(element)),
      );

    const revealAnchor = () => {
      if (!window.location.hash) return;
      let targetId = window.location.hash.slice(1);
      try {
        targetId = decodeURIComponent(targetId);
      } catch {
        // Keep the literal hash when a malformed escape is present.
      }
      const target = document.getElementById(targetId);
      if (!target) return;
      elements.forEach((element) => {
        if (isAnchorTarget(element, target)) show(element);
      });
    };

    const intersectsNow = (element: HTMLElement) => {
      const bounds = element.getBoundingClientRect();
      return bounds.top < window.innerHeight && bounds.bottom > 0;
    };

    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) show(entry.target as HTMLElement);
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -7% 0px" },
    );

    const prepare = () => {
      revealAnchor();
      const focused = document.activeElement;

      for (const element of elements) {
        if (revealed.has(element)) {
          element.dataset.scrollRevealState = "visible";
          continue;
        }

        if (intersectsNow(element) || containsFocus(element, focused)) {
          show(element);
          continue;
        }

        if (reducedMotion.matches) {
          delete element.dataset.scrollRevealState;
          observer?.observe(element);
        } else {
          element.dataset.scrollRevealState = "pending";
          observer?.observe(element);
        }
      }

      root.dataset.scrollRevealReady = "true";
    };

    const handleMotionChange = () => {
      if (reducedMotion.matches) {
        for (const element of elements) {
          if (!revealed.has(element)) delete element.dataset.scrollRevealState;
        }
        return;
      }
      prepare();
    };

    const handleFocus = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      elements.forEach((element) => {
        if (containsFocus(element, target)) show(element);
      });
    };

    prepare();
    reducedMotion.addEventListener("change", handleMotionChange);
    document.addEventListener("focusin", handleFocus);
    window.addEventListener("hashchange", revealAnchor);

    return () => {
      observer?.disconnect();
      reducedMotion.removeEventListener("change", handleMotionChange);
      document.removeEventListener("focusin", handleFocus);
      window.removeEventListener("hashchange", revealAnchor);
      if (root.dataset.scrollRevealReady === "true")
        delete root.dataset.scrollRevealReady;
      for (const element of elements) {
        if (element.dataset.scrollRevealState === "pending") {
          delete element.dataset.scrollRevealState;
        }
        element.style.removeProperty("--scroll-reveal-delay");
      }
    };
  }, []);

  return null;
}
