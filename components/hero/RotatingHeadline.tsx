"use client";

import { useEffect, useRef, useState } from "react";
import { isSiteMotionPaused, subscribeToSiteMotionPreference } from "@/lib/site-motion-preference";

const phrases = [
  "com excelência.",
  "com transparência.",
  "com proximidade.",
  "todos os dias."
];

type TypingPhase = "typing" | "holding" | "erasing" | "gap";

export function RotatingHeadline() {
  const blockRef = useRef<HTMLDivElement | null>(null);
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [visibleCharacters, setVisibleCharacters] = useState(phrases[0].length);
  const [phase, setPhase] = useState<TypingPhase>("holding");
  const [heroInView, setHeroInView] = useState(false);
  const [documentVisible, setDocumentVisible] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [siteMotionPaused, setSiteMotionPaused] = useState(false);

  const phrase = reducedMotion ? phrases[0] : phrases[phraseIndex];
  const characterCount = reducedMotion || siteMotionPaused
    ? phrase.length
    : visibleCharacters;
  const shouldAnimate = heroInView && documentVisible && !reducedMotion && !siteMotionPaused;

  useEffect(() => {
    blockRef.current?.setAttribute("data-hydrated", "true");

    const hero = blockRef.current?.closest<HTMLElement>(".golden-hero");
    let observer: IntersectionObserver | null = null;

    if (hero && "IntersectionObserver" in window) {
      observer = new IntersectionObserver(
        ([entry]) => setHeroInView(Boolean(entry?.isIntersecting)),
        { threshold: 0 }
      );
      observer.observe(hero);
    } else {
      setHeroInView(true);
    }

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = () => {
      setReducedMotion(motionPreference.matches);

      if (!motionPreference.matches) {
        setPhraseIndex(0);
        setVisibleCharacters(phrases[0].length);
        setPhase("holding");
      }
    };
    const updateDocumentVisibility = () => {
      setDocumentVisible(document.visibilityState === "visible");
    };

    updateMotionPreference();
    updateDocumentVisibility();
    motionPreference.addEventListener("change", updateMotionPreference);
    document.addEventListener("visibilitychange", updateDocumentVisibility);
    const unsubscribeMotionPreference = subscribeToSiteMotionPreference(() => {
      setSiteMotionPaused(isSiteMotionPaused());
    });

    return () => {
      observer?.disconnect();
      motionPreference.removeEventListener("change", updateMotionPreference);
      document.removeEventListener("visibilitychange", updateDocumentVisibility);
      unsubscribeMotionPreference();
    };
  }, []);

  useEffect(() => {
    if (!shouldAnimate) return;

    let delay = 0;
    if (phase === "holding") delay = 2200;
    if (phase === "typing") delay = 85;
    if (phase === "erasing") delay = 45;
    if (phase === "gap") delay = 220;

    const timeout = window.setTimeout(() => {
      if (phase === "holding") {
        setPhase("erasing");
      } else if (phase === "erasing") {
        const remaining = Math.max(0, visibleCharacters - 1);
        setVisibleCharacters(remaining);
        if (remaining === 0) setPhase("gap");
      } else if (phase === "gap") {
        const nextIndex = (phraseIndex + 1) % phrases.length;
        setPhraseIndex(nextIndex);
        setVisibleCharacters(0);
        setPhase("typing");
      } else {
        const nextLength = Math.min(phrase.length, visibleCharacters + 1);
        setVisibleCharacters(nextLength);
        if (nextLength === phrase.length) setPhase("holding");
      }
    }, delay);

    return () => window.clearTimeout(timeout);
  }, [shouldAnimate, phase, visibleCharacters, phraseIndex, phrase]);

  const cursorIsSteady = shouldAnimate && (phase === "typing" || phase === "erasing");
  const cursorIsPaused = !shouldAnimate;

  return (
    <div
      ref={blockRef}
      className="golden-hero-title-block"
      data-hydrated="false"
    >
      <h1 id="golden-title" className="golden-hero-title">
        <span className="golden-hero-title-semantic">
          Cuidando da contabilidade com excelência, transparência e proximidade, todos os dias.
        </span>
        <span className="golden-hero-title-visual" aria-hidden="true">
          <span className="golden-hero-title-static">Cuidando da<br />contabilidade</span>
          <span className="golden-hero-title-dynamic">
            <span className="golden-hero-title-measure" />
            <span className="golden-hero-title-current">
              {phrase.slice(0, characterCount)}
              {!reducedMotion && (
                <span
                  className={
                    "golden-hero-title-cursor" +
                    (cursorIsSteady ? " is-steady" : cursorIsPaused ? " is-paused" : "")
                  }
                />
              )}
            </span>
          </span>
        </span>
      </h1>
    </div>
  );
}
