import Image from "next/image";
import { SiteNavigation } from "./SiteNavigation";

export function SiteHeader() {
  return (
    <header className="golden-header" data-brand-state="hero">
      <div className="golden-header-inner">
        <a
          className="golden-brand golden-brand--hero"
          href="#inicio"
          aria-label="Golden Contadores, início da página"
        >
          <span className="golden-brand-mark-slot" aria-hidden="true">
            <Image src="/logo_only_dourado.svg" alt="" width={48} height={48} loading="eager" />
          </span>
          <span className="golden-brand-wordmark">
            <strong>GOLDEN</strong><small>CONTADORES</small>
          </span>
        </a>
        <SiteNavigation />
      </div>
    </header>
  );
}
