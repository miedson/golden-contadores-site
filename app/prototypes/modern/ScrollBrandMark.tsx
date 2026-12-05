"use client";

import Image from "next/image";
import { useLayoutEffect, useRef } from "react";

const MARK_ASPECT_RATIO = 1909.8 / 1641.69;

export function ScrollBrandMark() {
  const compositionRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const composition = compositionRef.current;
    const hero = composition?.closest<HTMLElement>(".modern-hero");
    const visual = composition?.closest<HTMLElement>(".modern-hero-visual");
    const header = document.querySelector<HTMLElement>(".proposal-header--modern");
    const targetSlot = header?.querySelector<HTMLElement>(".proposal-brand-mark-slot");
    const sourceMark = composition?.querySelector<HTMLImageElement>(".modern-brand-mark");

    if (!composition || !hero || !visual || !header || !targetSlot || !sourceMark) return;

    type Destination = "hero" | "header";
    type VisualState = Destination | "transferring-to-header" | "transferring-to-hero";

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const compactLayout = window.matchMedia("(max-width: 760px)");
    let enterThreshold = 0;
    let returnThreshold = 0;
    let state: VisualState = "hero";
    let destination: Destination | null = null;
    let orbitsInView = false;
    let animations: Animation[] = [];
    let primaryAnimation: Animation | null = null;
    let flightElement: HTMLElement | null = null;
    let restoreFrame = 0;
    let readyFrame = 0;

    const transferState = (target: Destination): VisualState =>
      target === "header" ? "transferring-to-header" : "transferring-to-hero";

    const clearFlight = () => {
      for (const animation of animations) {
        animation.onfinish = null;
        animation.cancel();
      }

      animations = [];
      primaryAnimation = null;
      flightElement?.remove();
      flightElement = null;
    };

    const setStableState = (target: Destination) => {
      clearFlight();
      destination = null;
      state = target;
      composition.style.removeProperty("opacity");
      composition.style.removeProperty("transform");
      composition.style.visibility = target === "hero" ? "visible" : "hidden";
      header.dataset.brandState = target;
      visual.dataset.brandState = target;
      visual.dataset.orbitsActive = String(target === "hero" && orbitsInView);
    };

    const completeFlight = () => {
      if (destination) setStableState(destination);
    };

    const measureThresholds = () => {
      const heroRect = hero.getBoundingClientRect();
      const heroTop = heroRect.top + window.scrollY;
      const activationPoint = compactLayout.matches ? 0.3 : 0.22;
      enterThreshold = heroTop + heroRect.height * activationPoint;
      returnThreshold = 0;
    };

    const beginCompactTransfer = (target: Destination) => {
      composition.style.visibility = "visible";

      const frames =
        target === "header"
          ? [
              { opacity: 1, transform: "scale(1)" },
              { opacity: 0, transform: "scale(0.96)" }
            ]
          : [
              { opacity: 0, transform: "scale(0.96)" },
              { opacity: 1, transform: "scale(1)" }
            ];

      primaryAnimation = composition.animate(frames, {
        duration: 240,
        easing: "cubic-bezier(0.23, 1, 0.32, 1)",
        fill: "both"
      });
      animations = [primaryAnimation];
      primaryAnimation.onfinish = completeFlight;
    };

    const beginSpatialTransfer = (target: Destination) => {
      const compositionRect = composition.getBoundingClientRect();
      const markRect = sourceMark.getBoundingClientRect();
      const targetRect = targetSlot.getBoundingClientRect();

      if (
        compositionRect.width <= 0 ||
        markRect.width <= 0 ||
        targetRect.width <= 0 ||
        targetRect.height <= 0
      ) {
        setStableState(target);
        return;
      }

      const destinationMarkWidth = Math.min(
        targetRect.width,
        targetRect.height * MARK_ASPECT_RATIO
      );
      const scale = destinationMarkWidth / markRect.width;
      const deltaX =
        targetRect.left + targetRect.width / 2 - (compositionRect.left + compositionRect.width / 2);
      const deltaY =
        targetRect.top + targetRect.height / 2 - (compositionRect.top + compositionRect.height / 2);
      const destinationTransform =
        "translate3d(" +
        deltaX +
        "px, " +
        deltaY +
        "px, 0) scale(" +
        scale +
        ")";

      const clone = composition.cloneNode(true) as HTMLDivElement;
      clone.removeAttribute("style");
      clone.classList.add("modern-brand-flight");
      clone.setAttribute("aria-hidden", "true");
      clone.style.position = "fixed";
      clone.style.left = compositionRect.left + "px";
      clone.style.top = compositionRect.top + "px";
      clone.style.width = compositionRect.width + "px";
      clone.style.height = compositionRect.height + "px";
      clone.style.margin = "0";
      clone.style.visibility = "visible";
      clone.style.pointerEvents = "none";
      clone.style.transformOrigin = "center";
      clone.style.zIndex = "99";

      const sourceTracks = composition.querySelectorAll<SVGGElement>(".modern-orbit-track");
      const clonedTracks = clone.querySelectorAll<SVGGElement>(".modern-orbit-track");
      sourceTracks.forEach((track, index) => {
        const clonedTrack = clonedTracks[index];
        if (!clonedTrack) return;
        const currentTransform = window.getComputedStyle(track).transform;
        clonedTrack.style.animation = "none";
        if (currentTransform !== "none") clonedTrack.style.transform = currentTransform;
      });

      document.body.appendChild(clone);
      composition.style.visibility = "hidden";

      const fromTransform =
        target === "header" ? "translate3d(0, 0, 0) scale(1)" : destinationTransform;
      const toTransform =
        target === "header" ? destinationTransform : "translate3d(0, 0, 0) scale(1)";
      const primary = clone.animate(
        [{ transform: fromTransform }, { transform: toTransform }],
        {
          duration: 780,
          easing: "cubic-bezier(0.77, 0, 0.175, 1)",
          fill: "both"
        }
      );

      const orbitArt = clone.querySelector<SVGSVGElement>(".modern-orbit-art");
      const orbitAnimation = orbitArt?.animate(
        target === "header"
          ? [
              { opacity: 1, offset: 0 },
              { opacity: 1, offset: 0.44 },
              { opacity: 0, offset: 1 }
            ]
          : [
              { opacity: 0, offset: 0 },
              { opacity: 0, offset: 0.56 },
              { opacity: 1, offset: 1 }
            ],
        {
          duration: 780,
          easing: "cubic-bezier(0.77, 0, 0.175, 1)",
          fill: "both"
        }
      );

      flightElement = clone;
      primaryAnimation = primary;
      animations = orbitAnimation ? [primary, orbitAnimation] : [primary];
      primary.onfinish = completeFlight;
    };

    const retargetSpatialTransfer = (target: Destination) => {
      if (!flightElement) return;

      const currentRect = flightElement.getBoundingClientRect();
      const currentTransform = window.getComputedStyle(flightElement).transform;
      const orbitArt = flightElement.querySelector<SVGSVGElement>(".modern-orbit-art");
      const orbitOpacity = orbitArt ? window.getComputedStyle(orbitArt).opacity : "1";
      const baseLeft = Number.parseFloat(flightElement.style.left);
      const baseTop = Number.parseFloat(flightElement.style.top);
      const baseWidth = Number.parseFloat(flightElement.style.width);
      const baseHeight = Number.parseFloat(flightElement.style.height);

      if (!baseWidth || !baseHeight) {
        setStableState(target);
        return;
      }

      flightElement.style.transform = currentTransform;
      if (orbitArt) orbitArt.style.opacity = orbitOpacity;
      for (const animation of animations) {
        animation.onfinish = null;
        animation.cancel();
      }
      animations = [];

      const targetRect =
        target === "header" ? targetSlot.getBoundingClientRect() : composition.getBoundingClientRect();
      const targetCenterX = targetRect.left + targetRect.width / 2;
      const targetCenterY = targetRect.top + targetRect.height / 2;
      const targetScale =
        target === "header"
          ? Math.min(targetRect.width, targetRect.height * MARK_ASPECT_RATIO) /
            sourceMark.getBoundingClientRect().width
          : 1;
      const targetTransform =
        "translate3d(" +
        (targetCenterX - baseLeft - baseWidth / 2) +
        "px, " +
        (targetCenterY - baseTop - baseHeight / 2) +
        "px, 0) scale(" +
        targetScale +
        ")";
      const headerScale = Math.min(
        targetSlot.getBoundingClientRect().width,
        targetSlot.getBoundingClientRect().height * MARK_ASPECT_RATIO
      ) / sourceMark.getBoundingClientRect().width;
      const currentScale = currentRect.width / baseWidth;
      const remainingScale =
        target === "header" ? currentScale - headerScale : 1 - currentScale;
      const duration = Math.max(
        180,
        Math.round(780 * Math.min(1, Math.max(0, remainingScale / (1 - headerScale))))
      );

      destination = target;
      state = transferState(target);
      header.dataset.brandState = state;
      visual.dataset.brandState = state;
      visual.dataset.orbitsActive = "false";

      const primary = flightElement.animate(
        [{ transform: currentTransform }, { transform: targetTransform }],
        {
          duration,
          easing: "cubic-bezier(0.77, 0, 0.175, 1)",
          fill: "both"
        }
      );
      const nextOrbitOpacity = target === "header" ? "0" : "1";
      const orbitAnimation = orbitArt?.animate(
        [{ opacity: orbitOpacity }, { opacity: nextOrbitOpacity }],
        {
          duration,
          easing: "cubic-bezier(0.77, 0, 0.175, 1)",
          fill: "both"
        }
      );

      primaryAnimation = primary;
      animations = orbitAnimation ? [primary, orbitAnimation] : [primary];
      primary.onfinish = completeFlight;
    };

    const requestState = (target: Destination) => {
      if (destination) {
        if (destination === target) return;

        if (flightElement) {
          retargetSpatialTransfer(target);
        } else {
          destination = target;
          state = transferState(target);
          header.dataset.brandState = state;
          visual.dataset.brandState = state;
          for (const animation of animations) animation.reverse();
        }
        return;
      }

      if (state === target) return;

      destination = target;
      state = transferState(target);
      header.dataset.brandState = state;
      visual.dataset.brandState = state;
      visual.dataset.orbitsActive = "false";

      if (
        reducedMotion.matches ||
        typeof Element.prototype.animate !== "function"
      ) {
        setStableState(target);
      } else if (compactLayout.matches) {
        beginCompactTransfer(target);
      } else {
        beginSpatialTransfer(target);
      }
    };

    const reconcileScroll = () => {
      const scrollY = window.scrollY;

      if (state === "transferring-to-hero" && scrollY > 24) {
        requestState("header");
        return;
      }

      if (
        (state === "hero" || state === "transferring-to-hero") &&
        scrollY >= enterThreshold
      ) {
        requestState("header");
      } else if (
        (state === "header" || state === "transferring-to-header") &&
        scrollY <= returnThreshold
      ) {
        requestState("hero");
      }
    };

    const handleViewportChange = () => {
      const activeDestination = destination;
      measureThresholds();

      if (activeDestination) {
        setStableState(activeDestination);
        return;
      }

      if (state === "hero" && window.scrollY >= enterThreshold) {
        setStableState("header");
      } else if (state === "header" && window.scrollY <= returnThreshold) {
        setStableState("hero");
      }
    };

    const handleRestore = () => {
      if (restoreFrame) window.cancelAnimationFrame(restoreFrame);
      restoreFrame = window.requestAnimationFrame(reconcileScroll);
    };

    const handleMotionPreference = () => {
      if (reducedMotion.matches && destination) {
        setStableState(destination);
      }
    };

    measureThresholds();
    setStableState(window.scrollY >= enterThreshold ? "header" : "hero");

    const intersectionObserver = new IntersectionObserver(([entry]) => {
      orbitsInView = entry.isIntersecting;
      visual.dataset.orbitsActive = String(orbitsInView && state === "hero");
    });
    intersectionObserver.observe(visual);

    const resizeObserver = new ResizeObserver(handleViewportChange);
    resizeObserver.observe(hero);
    resizeObserver.observe(composition);
    resizeObserver.observe(targetSlot);

    window.addEventListener("scroll", reconcileScroll, { passive: true });
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("pageshow", handleRestore);
    window.addEventListener("hashchange", handleRestore);
    window.addEventListener("popstate", handleRestore);
    reducedMotion.addEventListener("change", handleMotionPreference);
    compactLayout.addEventListener("change", handleViewportChange);

    readyFrame = window.requestAnimationFrame(() => {
      header.dataset.brandReady = "true";
      reconcileScroll();
    });

    return () => {
      window.removeEventListener("scroll", reconcileScroll);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("pageshow", handleRestore);
      window.removeEventListener("hashchange", handleRestore);
      window.removeEventListener("popstate", handleRestore);
      reducedMotion.removeEventListener("change", handleMotionPreference);
      compactLayout.removeEventListener("change", handleViewportChange);
      intersectionObserver.disconnect();
      resizeObserver.disconnect();
      if (restoreFrame) window.cancelAnimationFrame(restoreFrame);
      if (readyFrame) window.cancelAnimationFrame(readyFrame);
      clearFlight();
      composition.style.removeProperty("opacity");
      composition.style.removeProperty("transform");
      composition.style.removeProperty("visibility");
      delete visual.dataset.brandState;
      delete visual.dataset.orbitsActive;
      delete header.dataset.brandReady;
      header.dataset.brandState = "hero";
    };
  }, []);

  return (
    <div
      className="modern-orbit-composition"
      ref={compositionRef}
      aria-hidden="true"
    >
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
