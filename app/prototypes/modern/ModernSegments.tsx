import { sectors } from "@/components/site-data";
import { ModernIcon, type ModernIconName } from "./ModernIcon";

const sectorIcons: Record<string, ModernIconName> = {
  "Comércio e varejo": "shopping-bag",
  "Serviços e agências": "briefcase-business",
  "Saúde e clínicas": "heart-pulse",
  "Tecnologia e infoprodutos": "workflow",
  "Construção e engenharia": "building-2",
  "Transportes e logística": "truck",
};

export function ModernSegments() {
  return (
    <section className="modern-sectors" aria-labelledby="modern-sectors-title">
      <div className="proposal-section modern-sectors-inner">
        <div className="modern-sectors-heading" data-scroll-reveal>
          <p className="proposal-eyebrow">
            DIFERENTES NEGÓCIOS. O MESMO COMPROMISSO.
          </p>
          <h2 id="modern-sectors-title">
            Cada negócio
            <br />
            <em>tem seu ritmo.</em>
          </h2>
          <p className="modern-sectors-description">
            Soluções contábeis que acompanham as particularidades de diferentes
            segmentos.
          </p>
        </div>

        <ul
          className="modern-sector-list"
          data-scroll-reveal-stagger
          aria-label="Segmentos atendidos"
        >
          {sectors.map((sector) => (
            <li key={sector} data-scroll-reveal-item>
              <ModernIcon
                name={sectorIcons[sector] ?? "building-2"}
                size={21}
              />
              <span>{sector}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
