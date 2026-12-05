"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type ModernHeroMotionState = {
  paused: boolean;
  setPaused: (paused: boolean | ((current: boolean) => boolean)) => void;
  hydrated: boolean;
};

const ModernHeroMotionContext = createContext<ModernHeroMotionState | null>(null);

export function ModernHeroMotionProvider({ children }: { children: ReactNode }) {
  const [paused, setPaused] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  return (
    <ModernHeroMotionContext.Provider value={{ paused, setPaused, hydrated }}>
      {children}
    </ModernHeroMotionContext.Provider>
  );
}

export function useModernHeroMotion() {
  const motion = useContext(ModernHeroMotionContext);

  if (!motion) {
    throw new Error("ModernHeroMotionProvider is required for Golden Modern motion controls.");
  }

  return motion;
}

export function ModernHeroMotionControl() {
  const { paused, setPaused, hydrated } = useModernHeroMotion();

  return (
    <button
      className="modern-hero-motion-control"
      type="button"
      aria-label={paused ? "Retomar animações do Hero" : "Pausar animações do Hero"}
      aria-pressed={paused}
      aria-controls="modern-title"
      data-hydrated={hydrated ? "true" : "false"}
      onClick={() => setPaused((current) => !current)}
      tabIndex={hydrated ? 0 : -1}
    >
      <span className="modern-hero-motion-control-icon" aria-hidden="true">
        {paused ? "▶" : "Ⅱ"}
      </span>
    </button>
  );
}
