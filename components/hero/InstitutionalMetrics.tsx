"use client";

import { useEffect, useRef } from "react";

const indicators = [
  { prefix: "+", value: 250, suffix: "", label: "Empresas atendidas" },
  { prefix: "", value: 98, suffix: "%", label: "Retenção de clientes" },
  { prefix: "", value: 24, suffix: "h", label: "Prazo médio de retorno" },
  { prefix: "", value: 100, suffix: "%", label: "Foco em conformidade" }
];
const staggerDelays = [0, 80, 180, 300] as const;

export function InstitutionalMetrics({ provisional }: { provisional: boolean }) {
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || !("IntersectionObserver" in window)) return;

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionPreference.matches) return;

    const counters = Array.from(panel.querySelectorAll<HTMLElement>("[data-counter]"));
    let animationFrame = 0;
    let animationStarted = false;

    const revealFinalValues = () => {
      for (const counter of counters) {
        counter.textContent = counter.dataset.target ?? "0";
      }
    };

    const animate = (now: number, startedAt: number) => {
      let isComplete = true;

      counters.forEach((counter, index) => {
        const target = Number(counter.dataset.target ?? 0);
        const delay = Number(counter.dataset.delay ?? index * 95);
        const progress = Math.min(1, Math.max(0, (now - startedAt - delay) / 1400));
        const easedProgress = 1 - Math.pow(1 - progress, 3);
        const value = Math.round(target * easedProgress);

        if (counter.textContent !== String(value)) counter.textContent = String(value);
        if (progress < 1) isComplete = false;
      });

      if (!isComplete) animationFrame = window.requestAnimationFrame((time) => animate(time, startedAt));
    };

    const onMotionPreferenceChange = () => {
      if (!motionPreference.matches) return;
      animationStarted = true;
      observer.disconnect();
      window.cancelAnimationFrame(animationFrame);
      panel.removeAttribute("data-motion-ready");
      panel.dataset.visible = "true";
      revealFinalValues();
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (animationStarted || !entry?.isIntersecting || entry.intersectionRatio < 0.35) return;
        animationStarted = true;
        observer.disconnect();
        panel.dataset.visible = "true";
        const startedAt = performance.now();
        animationFrame = window.requestAnimationFrame((time) => animate(time, startedAt));
      },
      { threshold: [0, 0.35] }
    );

    panel.dataset.motionReady = "true";
    observer.observe(panel);
    motionPreference.addEventListener("change", onMotionPreferenceChange);

    return () => {
      observer.disconnect();
      motionPreference.removeEventListener("change", onMotionPreferenceChange);
      window.cancelAnimationFrame(animationFrame);
    };
  }, []);

  return (
    <div className="golden-indicators-panel" ref={panelRef}>
      <div className="golden-indicators-grid">
        {indicators.map((indicator, index) => (
          <div className="golden-indicator" key={indicator.label}>
            <strong
              aria-label={`${indicator.prefix}${indicator.value}${indicator.suffix}`}
              className="golden-indicator-value"
            >
              {indicator.prefix && <span className="golden-indicator-accent">{indicator.prefix}</span>}
              <span
                className="golden-indicator-count"
                data-counter
                data-target={indicator.value}
                data-delay={staggerDelays[index] ?? 0}
                style={{ minWidth: `${String(indicator.value).length}ch` }}
              >
                {indicator.value}
              </span>
              {indicator.suffix && <span className="golden-indicator-accent">{indicator.suffix}</span>}
            </strong>
            <span className="golden-indicator-label">{indicator.label}</span>
          </div>
        ))}
      </div>
      {provisional ? (
        <p className="golden-indicators-note">
          Indicadores provisórios para avaliação interna. Confirmar com a Golden antes da publicação.
        </p>
      ) : null}
    </div>
  );
}
