"use client";

import { useState } from "react";
import { setSiteMotionPaused } from "./motion-preference";

export function ModernMotionControl() {
  const [paused, setPaused] = useState(false);

  function toggleMotion() {
    const next = !paused;
    setSiteMotionPaused(next);
    setPaused(next);
  }

  return (
    <button
      className="modern-motion-preference"
      type="button"
      aria-pressed={paused}
      onClick={toggleMotion}
    >
      {paused ? "Retomar animações" : "Pausar animações"}
    </button>
  );
}
