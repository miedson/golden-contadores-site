"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, useState } from "react";

const MARK_ASPECT_RATIO = 1909.8 / 1641.69;

type MarkGeometry = {
  fromX: number;
  fromY: number;
  width: number;
  height: number;
  toX: number;
  toY: number;
  scale: number;
  distance: number;
};

export function ScrollBrandMark() {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const sourceRef = useRef<HTMLImageElement | null>(null);
  const [orbitsPaused, setOrbitsPaused] = useState(false);

  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    const source = sourceRef.current;
    const targetSlot = document.querySelector<HTMLElement>(
      ".proposal-header--modern .proposal-brand-mark-slot"
    );
    const target = targetSlot?.querySelector<HTMLImageElement>("img");

    if (!wrapper || !source || !targetSlot || !target) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let geometry: MarkGeometry | null = null;
    let frame = 0;
    let active = true;
    let inFlight = false;

    const showStaticMarks = () => {
      inFlight = false;
      source.style.removeProperty("position");
      source.style.removeProperty("left");
      source.style.removeProperty("top");
      source.style.removeProperty("width");
      source.style.removeProperty("height");
      source.style.removeProperty("z-index");
      source.style.removeProperty("transform-origin");
      source.style.removeProperty("transform");
      source.style.removeProperty("visibility");
      source.style.removeProperty("opacity");
      target.style.removeProperty("visibility");
    };

    const startFlight = () => {
      if (inFlight || !geometry) return;
      inFlight = true;
      source.style.position = "fixed";
      source.style.left = "0";
      source.style.top = "0";
      source.style.width = `${geometry.width}px`;
      source.style.height = `${geometry.height}px`;
      source.style.zIndex = "101";
      source.style.transformOrigin = "top left";
    };

    const update = () => {
      frame = 0;
      if (!geometry) return;

      if (reducedMotion.matches) {
        showStaticMarks();
        return;
      }

      const progress = Math.min(Math.max(window.scrollY / geometry.distance, 0), 1);

      if (progress === 0) {
        showStaticMarks();
        return;
      }

      startFlight();
      const centerX = geometry.fromX + (geometry.toX - geometry.fromX) * progress;
      const y = geometry.fromY + (geometry.toY - geometry.fromY) * progress;
      const scale = 1 + (geometry.scale - 1) * progress;
      const x = centerX - (geometry.width * scale) / 2;
      source.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;

      if (progress >= 1) {
        source.style.visibility = "hidden";
        source.style.opacity = "0";
        target.style.visibility = "visible";
        return;
      }

      target.style.visibility = "hidden";
      source.style.visibility = "visible";
      source.style.opacity = "1";
    };

    const scheduleUpdate = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(update);
    };

    const measure = () => {
      const sourceRect = wrapper.getBoundingClientRect();
      const targetRect = targetSlot.getBoundingClientRect();
      if (!sourceRect.width || !sourceRect.height || !targetRect.width || !targetRect.height) return;

      const visibleWidth = Math.min(targetRect.width, targetRect.height * MARK_ASPECT_RATIO);
      const visibleHeight = visibleWidth / MARK_ASPECT_RATIO;
      const fromY = sourceRect.top + window.scrollY;
      const toY = targetRect.top + (targetRect.height - visibleHeight) / 2;
      const scale = visibleWidth / sourceRect.width;

      if (fromY <= toY || scale >= 1) {
        geometry = null;
        showStaticMarks();
        return;
      }

      const fromX = sourceRect.left + sourceRect.width / 2;
      const toX = targetRect.left + targetRect.width / 2;
      const verticalTravel = fromY - toY;

      geometry = {
        fromX,
        fromY,
        width: sourceRect.width,
        height: sourceRect.height,
        toX,
        toY,
        scale,
        distance: Math.max(1, verticalTravel, Math.abs(toX - fromX))
      };

      scheduleUpdate();
    };

    const onPreferenceChange = () => {
      if (reducedMotion.matches) showStaticMarks();
      else measure();
    };

    const observer = new ResizeObserver(measure);
    observer.observe(wrapper);
    observer.observe(targetSlot);
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    reducedMotion.addEventListener("change", onPreferenceChange);
    document.fonts?.ready.then(() => {
      if (active) measure();
    });

    measure();

    return () => {
      active = false;
      observer.disconnect();
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
      reducedMotion.removeEventListener("change", onPreferenceChange);
      if (frame) window.cancelAnimationFrame(frame);
      showStaticMarks();
    };
  }, []);

  useLayoutEffect(() => {
    const visual = wrapperRef.current?.closest<HTMLElement>(".modern-hero-visual");
    if (!visual) return;

    visual.dataset.orbitsPaused = String(orbitsPaused);
  }, [orbitsPaused]);

  useLayoutEffect(() => {
    const visual = wrapperRef.current?.closest<HTMLElement>(".modern-hero-visual");
    if (!visual) return;

    visual.dataset.orbitsReady = "true";
    const observer = new IntersectionObserver(([entry]) => {
      visual.dataset.orbitsActive = String(entry.isIntersecting);
    });

    observer.observe(visual);
    return () => {
      observer.disconnect();
      delete visual.dataset.orbitsReady;
      delete visual.dataset.orbitsActive;
    };
  }, []);

  return (
    <>
      <div className="modern-brand-mark-wrap" ref={wrapperRef}>
        <Image
          ref={sourceRef}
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
      <button
        className="modern-orbit-toggle"
        type="button"
        aria-label={orbitsPaused ? "Retomar movimento das linhas" : "Pausar movimento das linhas"}
        aria-pressed={orbitsPaused}
        onClick={() => setOrbitsPaused((paused) => !paused)}
      >
        <span aria-hidden="true">{orbitsPaused ? "▶" : "Ⅱ"}</span>
      </button>
    </>
  );
}
