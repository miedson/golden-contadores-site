"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { moreServicesCard } from "@/components/site-data";
import { requestModernContact } from "./contact-flow";
import { getServiceById, modernSolutionCategories, type ModernSolutionCategory } from "./solution-data";

function CategoryIcon({ category, large = false }: { category: ModernSolutionCategory["id"]; large?: boolean }) {
  const className = large ? "modern-solution-art" : "modern-solution-tab-icon";

  if (category === "start") {
    return (
      <svg className={className} viewBox="0 0 120 120" fill="none" aria-hidden="true">
        <path d="M23 90h74M31 90V54l29-23 29 23v36" />
        <path d="M45 90V68h30v22M22 50l38-30 38 30" />
        <path className="modern-solution-art-accent" d="M60 20v-8M52 12h16M44 51h.1M76 51h.1" />
        <path d="M16 101h88" />
      </svg>
    );
  }

  if (category === "grow") {
    return (
      <svg className={className} viewBox="0 0 120 120" fill="none" aria-hidden="true">
        <path d="M22 97V22M22 97h79" />
        <path d="m31 79 20-20 16 11 31-37" />
        <path className="modern-solution-art-accent" d="M82 33h16v16" />
        <path d="M51 59h.1M67 70h.1M98 33h.1" />
      </svg>
    );
  }

  if (category === "manage") {
    return (
      <svg className={className} viewBox="0 0 120 120" fill="none" aria-hidden="true">
        <rect x="25" y="23" width="70" height="74" rx="5" />
        <path d="M42 43h39M42 60h39M42 77h23" />
        <path className="modern-solution-art-accent" d="m32 42 3 3 6-7M32 59l3 3 6-7M32 76l3 3 6-7" />
      </svg>
    );
  }

  return (
    <svg className={className} viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <path d="m60 17 34 13v25c0 22-13 39-34 50-21-11-34-28-34-50V30l34-13Z" />
      <path className="modern-solution-art-accent" d="m45 59 10 10 21-22" />
      <path d="M42 87h36" />
    </svg>
  );
}

export function ModernSolutions() {
  const [activeCategory, setActiveCategory] = useState<ModernSolutionCategory["id"]>("start");
  const [expandedServiceId, setExpandedServiceId] = useState<string | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function selectCategory(index: number) {
    const category = modernSolutionCategories[index];
    if (!category) return;
    setActiveCategory(category.id);
    setExpandedServiceId(null);
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") nextIndex = (index + 1) % modernSolutionCategories.length;
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") nextIndex = (index - 1 + modernSolutionCategories.length) % modernSolutionCategories.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = modernSolutionCategories.length - 1;
    if (nextIndex === null) return;

    event.preventDefault();
    selectCategory(nextIndex);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <section className="proposal-section modern-solutions" id="solucoes" aria-labelledby="modern-solutions-title">
      <header className="modern-solutions-heading">
        <div>
          <p className="proposal-eyebrow">Nossas soluções</p>
          <h2 id="modern-solutions-title">
            <span>Sua empresa evolui.</span>
            <em>A Golden evolui com você.</em>
          </h2>
        </div>
        <p className="modern-solutions-lead">
          Soluções contábeis para cada etapa da sua jornada empresarial, com estratégia, segurança e proximidade.
        </p>
      </header>

      <div className="modern-solutions-showcase">
        <div className="modern-solutions-tabs" role="tablist" aria-label="Momentos da jornada empresarial">
          {modernSolutionCategories.map((category, index) => (
            <button
              key={category.id}
              ref={(element) => { tabRefs.current[index] = element; }}
              className="modern-solutions-tab"
              type="button"
              role="tab"
              id={`modern-solution-tab-${category.id}`}
              aria-controls={`modern-solution-panel-${category.id}`}
              aria-selected={activeCategory === category.id}
              tabIndex={activeCategory === category.id ? 0 : -1}
              onClick={() => selectCategory(index)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              <CategoryIcon category={category.id} />
              <span className="modern-solutions-tab-number">{category.number}</span>
              <span className="modern-solutions-tab-label">{category.label}</span>
            </button>
          ))}
        </div>

        <div className="modern-solutions-panels">
          {modernSolutionCategories.map((category) => {
            const selected = category.id === activeCategory;

            return (
              <section
                key={category.id}
                className="modern-solution-panel"
                id={`modern-solution-panel-${category.id}`}
                role="tabpanel"
                aria-labelledby={`modern-solution-tab-${category.id}`}
                tabIndex={0}
                hidden={!selected}
                data-selected={selected ? "true" : undefined}
              >
                <div className="modern-solution-context">
                  <div className="modern-solution-art-wrap">
                    <CategoryIcon category={category.id} large />
                    <span className="modern-solution-art-number">{category.number}</span>
                  </div>
                  <div className="modern-solution-context-copy">
                    <p className="modern-solution-kicker">{category.label}</p>
                    <h3>{category.concept}</h3>
                    <p>{category.description}</p>
                  </div>
                </div>

                <div className="modern-solution-services" aria-label={`Soluções para ${category.label.toLowerCase()}`}>
                  {category.serviceIds.map((serviceId) => {
                    const service = getServiceById(serviceId);
                    if (!service) return null;

                    const expanded = expandedServiceId === service.id;
                    const descriptionId = `modern-solution-description-${service.id}`;

                    return (
                      <article className="modern-solution-service" key={service.id} data-expanded={expanded ? "true" : "false"}>
                        <h4>
                          <button
                            className="modern-solution-service-toggle"
                            type="button"
                            aria-expanded={expanded}
                            aria-controls={descriptionId}
                            onClick={() => setExpandedServiceId(expanded ? null : service.id)}
                          >
                            <span>{service.title}</span>
                            <span className="modern-solution-service-mark" aria-hidden="true">{expanded ? "−" : "+"}</span>
                          </button>
                        </h4>
                        <div id={descriptionId} className="modern-solution-service-detail" hidden={!expanded}>
                          <p>{service.text}</p>
                          <button
                            className="modern-solution-service-link"
                            type="button"
                            onClick={() => requestModernContact({ origin: "solution", serviceId: service.id })}
                          >
                            Saiba mais sobre esta solução <span aria-hidden="true">→</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      <div className="modern-solutions-other">
        <p>{moreServicesCard.text}</p>
        <button
          className="modern-solutions-other-action"
          type="button"
          onClick={() => requestModernContact({ origin: "other", reasonId: "topic:other" })}
        >
          Outras soluções <span aria-hidden="true">→</span>
        </button>
      </div>
    </section>
  );
}
