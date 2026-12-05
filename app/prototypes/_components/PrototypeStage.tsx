"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { GoldenExperience } from "../experience/GoldenExperience";
import { GoldenModern } from "../modern/GoldenModern";
import { GoldenSignature } from "../signature/GoldenSignature";
import type { PublicGoogleReviewsSnapshot } from "@/lib/google-reviews";

export const prototypeVariants = [
  { slug: "signature", label: "Signature" },
  { slug: "modern", label: "Modern" },
  { slug: "experience", label: "Experience" }
] as const;

export type PrototypeSlug = (typeof prototypeVariants)[number]["slug"];

const variantPages = {
  signature: GoldenSignature,
  modern: GoldenModern,
  experience: GoldenExperience
};

function selectedFromQuery(value: string | undefined, fallback: PrototypeSlug): PrototypeSlug {
  const selected = Number.parseInt(value ?? "", 10);
  return selected >= 1 && selected <= prototypeVariants.length
    ? prototypeVariants[selected - 1].slug
    : fallback;
}

function selectedIndex(slug: PrototypeSlug) {
  return prototypeVariants.findIndex((item) => item.slug === slug);
}

export function PrototypeStage({
  initialVariant,
  initialSelection,
  initialWorstCase,
  reviewsSnapshot
}: {
  initialVariant: PrototypeSlug;
  initialSelection?: string;
  initialWorstCase: boolean;
  reviewsSnapshot?: PublicGoogleReviewsSnapshot | null;
}) {
  const [active, setActive] = useState(() => selectedFromQuery(initialSelection, initialVariant));
  const [replay, setReplay] = useState(0);
  const [worstCase, setWorstCase] = useState(initialWorstCase);
  const [controlsOpen, setControlsOpen] = useState(false);
  const pickerRef = useRef<HTMLElement | null>(null);
  const highlightRef = useRef<HTMLSpanElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const moveHighlight = useCallback(() => {
    const activeButton = itemRefs.current[selectedIndex(active)];
    const highlight = highlightRef.current;

    if (!activeButton || !highlight) return;

    highlight.style.width = activeButton.offsetWidth + "px";
    highlight.style.transform = "translateX(" + activeButton.offsetLeft + "px)";
  }, [active]);

  const selectVariant = useCallback((index: number) => {
    if (index < 0 || index >= prototypeVariants.length) return;

    const next = prototypeVariants[index].slug;
    setActive(next);
    setControlsOpen(false);
    const query = new URLSearchParams();
    query.set("v", String(index + 1));
    if (worstCase) query.set("data", "worst");
    window.history.pushState(null, "", "/prototypes/" + next + "?" + query.toString());
  }, [worstCase]);

  const setDataMode = useCallback((nextWorstCase: boolean) => {
    setWorstCase(nextWorstCase);
    const url = new URL(window.location.href);
    if (nextWorstCase) url.searchParams.set("data", "worst");
    else url.searchParams.delete("data");
    window.history.replaceState(null, "", url);
  }, []);

  useEffect(() => {
    moveHighlight();
    const firstFrame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => pickerRef.current?.setAttribute("data-ready", ""));
    });
    window.addEventListener("resize", moveHighlight);
    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.removeEventListener("resize", moveHighlight);
    };
  }, [moveHighlight]);

  useEffect(() => {
    const onPopState = () => {
      const pathSlug = window.location.pathname.split("/").filter(Boolean).at(-1);
      const pathSelection = prototypeVariants.find((item) => item.slug === pathSlug)?.slug ?? initialVariant;
      const query = new URLSearchParams(window.location.search);
      setActive(selectedFromQuery(query.get("v") ?? undefined, pathSelection));
      setWorstCase(query.get("data") === "worst");
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [initialVariant]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.key === "Escape") {
        setControlsOpen(false);
        return;
      }
      if (
        target?.closest("button, a[href], input, textarea, select, [role='tab'], [role='menuitem']") ||
        target?.isContentEditable
      ) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const number = Number.parseInt(event.key, 10);
      const currentIndex = selectedIndex(active);
      if (number >= 1 && number <= prototypeVariants.length) {
        event.preventDefault();
        selectVariant(number - 1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        selectVariant((currentIndex + 1) % prototypeVariants.length);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        selectVariant((currentIndex - 1 + prototypeVariants.length) % prototypeVariants.length);
      } else if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        setReplay((value) => value + 1);
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [active, selectVariant]);

  const CurrentPage = variantPages[active];

  return (
    <div className="prototype-stage">
      {active === "modern" ? (
        <GoldenModern
          key={active + "-" + replay}
          stress={worstCase}
          reviewsSnapshot={reviewsSnapshot ?? null}
        />
      ) : (
        <CurrentPage key={active + "-" + replay} stress={worstCase} />
      )}

      <aside className="proto-lab-controls">
        <button
          type="button"
          className="proto-controls-trigger"
          aria-expanded={controlsOpen}
          aria-controls="proto-controls-panel"
          onClick={() => setControlsOpen((value) => !value)}
        >
          <span>Propostas</span><strong>{prototypeVariants[selectedIndex(active)].label}</strong>
          <span aria-hidden="true">{controlsOpen ? "−" : "+"}</span>
        </button>
        <div id="proto-controls-panel" className="proto-controls-panel" data-open={controlsOpen ? "true" : "false"}>
          <nav ref={pickerRef} className="proto-picker" aria-label="Alternar proposta">
            <span ref={highlightRef} className="proto-picker-highlight" aria-hidden="true" />
            {prototypeVariants.map((variant, index) => (
              <button
                key={variant.slug}
                ref={(element) => { itemRefs.current[index] = element; }}
                type="button"
                className="proto-picker-item"
                data-active={active === variant.slug ? "" : undefined}
                aria-current={active === variant.slug ? "true" : undefined}
                onClick={() => selectVariant(index)}
              >
                {variant.label}
              </button>
            ))}
            <span className="proto-picker-divider" aria-hidden="true" />
            <button
              type="button"
              className="proto-picker-item proto-picker-replay"
              aria-label="Repetir animações (R)"
              onClick={() => setReplay((value) => value + 1)}
            >
              ↻
            </button>
          </nav>

          <div className="proto-stress" role="group" aria-label="Demonstração de conteúdo local">
            <span className="proto-stress-label">Dados locais</span>
            <button
              type="button"
              aria-pressed={!worstCase}
              data-active={!worstCase ? "" : undefined}
              onClick={() => setDataMode(false)}
            >
              Demo data
            </button>
            <button
              type="button"
              aria-pressed={worstCase}
              data-active={worstCase ? "" : undefined}
              onClick={() => setDataMode(true)}
            >
              Worst case
            </button>
          </div>
          <p className="proto-controls-help">Teclas 1–3 alternam propostas · R repete a entrada</p>
        </div>
      </aside>
    </div>
  );
}
