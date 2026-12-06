"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { requestModernContact } from "./contact-flow";
import { ModernIcon, type ModernIconName } from "./ModernIcon";
import { SolutionIllustration } from "./SolutionIllustrations";
import {
  getServiceById,
  modernSolutionCategories,
  type ModernSolutionCategory,
} from "./solution-data";

const categoryIcons: Record<ModernSolutionCategory["id"], ModernIconName> = {
  start: "building-2",
  grow: "chart-no-axes-combined",
  manage: "chart-pie",
  regularize: "file-check",
};

function CategoryIcon({
  category,
}: {
  category: ModernSolutionCategory["id"];
}) {
  return (
    <ModernIcon
      className="modern-solution-tab-icon"
      name={categoryIcons[category]}
      size={22}
    />
  );
}

function CategoryIllustration({
  category,
}: {
  category: ModernSolutionCategory["id"];
}) {
  return <SolutionIllustration category={category} />;
}

export function ModernSolutions() {
  const [activeCategory, setActiveCategory] =
    useState<ModernSolutionCategory["id"]>("start");
  const activeCategoryDetails = modernSolutionCategories.find(
    (category) => category.id === activeCategory,
  ) ?? modernSolutionCategories[0];
  const [expandedServiceId, setExpandedServiceId] = useState<string | null>(
    null,
  );
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const panelsRef = useRef<HTMLDivElement | null>(null);
  const previousHeightRef = useRef<number | null>(null);

  function selectCategory(index: number) {
    const category = modernSolutionCategories[index];
    if (!category || category.id === activeCategory) return;

    const panels = panelsRef.current;
    if (
      panels &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      previousHeightRef.current = panels.getBoundingClientRect().height;
    } else {
      previousHeightRef.current = null;
    }

    setActiveCategory(category.id);
    setExpandedServiceId(null);
  }

  useLayoutEffect(() => {
    const panels = panelsRef.current;
    const startHeight = previousHeightRef.current;
    previousHeightRef.current = null;
    if (
      !panels ||
      startHeight === null ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;

    const selectedPanel = panels.querySelector<HTMLElement>(
      '[role="tabpanel"][data-selected="true"]',
    );
    if (!selectedPanel) return;

    panels.style.height = `${startHeight}px`;
    panels.dataset.resizing = "true";
    const topPadding =
      Number.parseFloat(window.getComputedStyle(panels).paddingTop) || 0;
    const endHeight = selectedPanel.offsetHeight + topPadding;
    const frame = window.requestAnimationFrame(() => {
      panels.style.height = `${endHeight}px`;
    });
    const reset = () => {
      panels.style.height = "";
      delete panels.dataset.resizing;
    };
    const fallback = window.setTimeout(reset, 360);
    const handleTransitionEnd = (event: TransitionEvent) => {
      if (event.target !== panels || event.propertyName !== "height") return;
      window.clearTimeout(fallback);
      reset();
    };
    panels.addEventListener("transitionend", handleTransitionEnd);

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(fallback);
      panels.removeEventListener("transitionend", handleTransitionEnd);
    };
  }, [activeCategory]);

  function handleTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown")
      nextIndex = (index + 1) % modernSolutionCategories.length;
    if (event.key === "ArrowLeft" || event.key === "ArrowUp")
      nextIndex =
        (index - 1 + modernSolutionCategories.length) %
        modernSolutionCategories.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = modernSolutionCategories.length - 1;
    if (nextIndex === null) return;

    event.preventDefault();
    selectCategory(nextIndex);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <section
      className="modern-solutions"
      id="solucoes"
      aria-labelledby="modern-solutions-title"
    >
      <div className="proposal-section modern-solutions-inner">
        <header className="modern-solutions-heading" data-scroll-reveal>
          <div>
            <p className="proposal-eyebrow">Nossas soluções</p>
            <h2 id="modern-solutions-title">
              <span>Sua empresa evolui.</span>
              <em>A Golden evolui com você.</em>
            </h2>
          </div>
          <p className="modern-solutions-lead">
            Soluções contábeis para cada etapa da sua jornada empresarial, com
            estratégia, segurança e proximidade.
          </p>
        </header>

        <div
          className="modern-solutions-tabs"
          role="tablist"
          aria-label="Momentos da jornada empresarial"
          data-scroll-reveal
        >
          {modernSolutionCategories.map((category, index) => (
            <button
              key={category.id}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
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
              <span className="modern-solutions-tab-topline">
                <span className="modern-solutions-tab-number">
                  {category.number}
                </span>
                <CategoryIcon category={category.id} />
              </span>
              <span className="modern-solutions-tab-label">
                {category.label}
              </span>
              <span className="modern-solutions-tab-description">
                {category.tabDescription}
              </span>
            </button>
          ))}
        </div>

        <div
          className="modern-solutions-panels"
          ref={panelsRef}
          data-scroll-reveal
        >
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
                    <CategoryIllustration category={category.id} />
                    <span className="modern-solution-art-index">
                      {category.number}
                    </span>
                  </div>
                  <div className="modern-solution-context-copy">
                    <p className="modern-solution-kicker">
                      {category.number} / {category.label}
                    </p>
                    <h3>{category.concept}</h3>
                    <p>{category.description}</p>
                  </div>
                </div>

                <div
                  className="modern-solution-services"
                  aria-label={`Soluções para ${category.label.toLowerCase()}`}
                >
                  {category.serviceIds.map((serviceId) => {
                    const service = getServiceById(serviceId);
                    if (!service) return null;

                    const expanded = expandedServiceId === service.id;
                    const detailId = `modern-solution-detail-${service.id}`;

                    return (
                      <article
                        className="modern-solution-service"
                        key={service.id}
                        data-expanded={expanded ? "true" : "false"}
                      >
                        <div className="modern-solution-service-heading">
                          <span className="modern-solution-service-number">
                            {service.icon}
                          </span>
                          <h4>
                            <button
                              className="modern-solution-service-toggle"
                              type="button"
                              aria-expanded={expanded}
                              aria-controls={detailId}
                              onClick={() =>
                                setExpandedServiceId(
                                  expanded ? null : service.id,
                                )
                              }
                            >
                              <span>{service.title}</span>
                              <span
                                className="modern-solution-service-mark"
                                aria-hidden="true"
                              >
                                <ModernIcon name="plus" size={16} />
                              </span>
                            </button>
                          </h4>
                        </div>
                        <p className="modern-solution-service-summary">
                          {service.summary}
                        </p>
                        <div
                          id={detailId}
                          className="modern-solution-service-detail"
                          hidden={!expanded}
                        >
                          <p>{service.text}</p>
                          <button
                            className="modern-solution-service-link"
                            type="button"
                            onClick={() =>
                              requestModernContact({
                                origin: "solution",
                                categoryId: category.id,
                                serviceId: service.id,
                              })
                            }
                          >
                            Conversar sobre {service.title}{" "}
                            <ModernIcon
                              name="arrow-right"
                              className="modern-icon-arrow"
                            />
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

        <div className="modern-solutions-other" data-scroll-reveal>
          <p>
            <strong>Qual é o próximo passo da sua empresa?</strong>
            <span>Conte o que você precisa neste momento e converse com nossa equipe.</span>
          </p>
          <button
            className="modern-solutions-other-action"
            type="button"
            onClick={() =>
              requestModernContact({
                origin: "solution",
                categoryId: activeCategoryDetails.id,
                reasonId: activeCategoryDetails.contactReasonId,
              })
            }
          >
            {activeCategoryDetails.contactCta}{" "}
            <ModernIcon name="arrow-right" className="modern-icon-arrow" />
          </button>
        </div>
      </div>
    </section>
  );
}
