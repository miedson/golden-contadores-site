import type { ReactNode } from "react";

export function AboutSection({ children }: { children: ReactNode }) {
  return (
    <section
      className="golden-about-section"
      id="sobre"
      aria-labelledby="golden-about-title"
    >
      {children}
    </section>
  );
}
