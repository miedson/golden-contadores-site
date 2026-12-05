import type { ReactNode } from "react";

export function ModernAboutSection({ children }: { children: ReactNode }) {
  return (
    <section
      className="modern-about-section"
      id="sobre"
      aria-labelledby="modern-about-title"
    >
      {children}
    </section>
  );
}
