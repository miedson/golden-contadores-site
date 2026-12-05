"use client";

import { useEffect, useRef, useState } from "react";

const phrases = [
  "com excelência.",
  "com transparência.",
  "com proximidade.",
  "todos os dias."
];

type TypingPhase = "typing" | "holding" | "erasing" | "gap";

export function ModernHeadline() {
  const blockRef = useRef<HTMLDivElement | null>(null);
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [visibleCharacters, setVisibleCharacters] = useState(phrases[0].length);
  const [phase, setPhase] = useState<TypingPhase>("holding");
  const [heroInView, setHeroInView] = useState(false);
  const [documentVisible, setDocumentVisible] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [paused, setPaused] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const phrase = reducedMotion ? phrases[0] : phrases[phraseIndex];
  const characterCount = reducedMotion ? phrases[0].length : visibleCharacters;
  const shouldAnimate = hydrated && heroInView && documentVisible && !paused && !reducedMotion;

  useEffect(() => {
    setHydrated(true);

    const hero = blockRef.current?.closest<HTMLElement>(".modern-hero");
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

    return () => {
      observer?.disconnect();
      motionPreference.removeEventListener("change", updateMotionPreference);
      document.removeEventListener("visibilitychange", updateDocumentVisibility);
    };
  }, []);

  useEffect(() => {
    const hero = blockRef.current?.closest<HTMLElement>(".modern-hero");
    if (!hero) return;

    if (paused) hero.dataset.motionPaused = "true";
    else delete hero.dataset.motionPaused;

    return () => {
      delete hero.dataset.motionPaused;
    };
  }, [paused]);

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
      className="modern-hero-title-block"
      data-hydrated={hydrated ? "true" : "false"}
    >
      <h1 id="modern-title" className="modern-hero-title">
        <span className="modern-hero-title-semantic">
          Cuidando da contabilidade com excelência, transparência e proximidade, todos os dias.
        </span>
        <span className="modern-hero-title-visual" aria-hidden="true">
          <span className="modern-hero-title-static">Cuidando da<br />contabilidade</span>
          <span className="modern-hero-title-dynamic">
            <span className="modern-hero-title-measure" />
            <span className="modern-hero-title-current">
              {phrase.slice(0, characterCount)}
              {!reducedMotion && (
                <span
                  className={
                    "modern-hero-title-cursor" +
                    (cursorIsSteady ? " is-steady" : cursorIsPaused ? " is-paused" : "")
                  }
                />
              )}
            </span>
          </span>
        </span>
      </h1>
      <div className="modern-motion-control-slot">
        <button
          className="modern-motion-control"
          type="button"
          aria-label={paused ? "Retomar movimento do título e das órbitas" : "Pausar movimento do título e das órbitas"}
          aria-pressed={paused}
          onClick={() => setPaused((current) => !current)}
          tabIndex={hydrated && !reducedMotion ? 0 : -1}
        >
          <span className="modern-motion-control-icon" aria-hidden="true">{paused ? "▶" : "Ⅱ"}</span>
          <span>{paused ? "Retomar movimento" : "Pausar movimento"}</span>
        </button>
      </div>
    </div>
  );
}
