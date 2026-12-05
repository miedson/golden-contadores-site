"use client";

import Image from "next/image";
import { useLayoutEffect, useRef } from "react";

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
  horizontalStart: number;
  horizontalRun: number;
};

export function ScrollBrandMark() {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const sourceRef = useRef<HTMLImageElement | null>(null);

  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    const source = sourceRef.current;
    const target = document.querySelector<HTMLImageElement>(
      ".proposal-header--modern .proposal-brand img"
    );
    const copy = document.querySelector<HTMLElement>(".modern-hero-copy");

    if (!wrapper || !source || !target || !copy) return;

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
      const horizontalProgress = Math.min(
        Math.max((window.scrollY - geometry.horizontalStart) / geometry.horizontalRun, 0),
        1
      );
      const centerX = geometry.fromX + (geometry.toX - geometry.fromX) * horizontalProgress;
      const y = geometry.fromY + (geometry.toY - geometry.fromY) * progress;
      const scale = 1 + (geometry.scale - 1) * progress;
      const x = centerX - (geometry.width * scale) / 2;
      source.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;

      if (progress >= 1) {
        source.style.visibility = "hidden";
        source.style.opacity = "0";
        target.style.removeProperty("visibility");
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
      const targetRect = target.getBoundingClientRect();
      if (!sourceRect.width || !sourceRect.height || !targetRect.width || !targetRect.height) return;

      const visibleWidth = Math.min(targetRect.width, targetRect.height * MARK_ASPECT_RATIO);
      const visibleHeight = visibleWidth / MARK_ASPECT_RATIO;
      const toX = targetRect.left + targetRect.width / 2;
      const toY = targetRect.top + (targetRect.height - visibleHeight) / 2;
      const fromY = sourceRect.top + window.scrollY;
      const copyBottom = copy.getBoundingClientRect().bottom + window.scrollY;
      const horizontalStart = Math.max(0, copyBottom - toY - targetRect.height);
      const horizontalRun = Math.max(targetRect.width * 2, sourceRect.width * 0.55);

      geometry = {
        fromX: sourceRect.left + sourceRect.width / 2,
        fromY,
        width: sourceRect.width,
        height: sourceRect.height,
        toX,
        toY,
        scale: visibleWidth / sourceRect.width,
        distance: Math.max(1, fromY - toY, horizontalStart + horizontalRun),
        horizontalStart,
        horizontalRun
      };

      scheduleUpdate();
    };

    const onPreferenceChange = () => {
      if (reducedMotion.matches) showStaticMarks();
      else measure();
    };

    const observer = new ResizeObserver(measure);
    observer.observe(wrapper);
    observer.observe(target);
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

  return (
    <div className="modern-brand-mark-wrap" ref={wrapperRef}>
      <Image
        ref={sourceRef}
        className="modern-brand-mark"
        src="/logo_only_dourado.svg"
        alt="Símbolo dourado da Golden Contadores"
        width={380}
        height={327}
        loading="eager"
        fetchPriority="high"
      />
    </div>
  );
}
