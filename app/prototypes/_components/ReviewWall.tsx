"use client";

import { useEffect, useRef, useState } from "react";

export function ReviewWall({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    setReady(true);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.12 }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className="wall-of-love"
      aria-label="Comentários do seed local de avaliações do Google"
      data-ready={ready ? "true" : "false"}
      data-visible={visible ? "true" : "false"}
    >
      {children}
    </div>
  );
}
