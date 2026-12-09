"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { requestContactDialog } from "@/components/contact/contact-flow";
import { trackAnalyticsEvent } from "@/components/analytics/analytics-events";
import { SiteIcon, type IconName } from "@/components/icons/SiteIcon";
import { SolutionIllustration } from "@/components/solutions/SolutionIllustrations";
import {
  getServiceById,
  solutionCategories,
  type SolutionCategory,
} from "@/components/solutions/solution-data";

const categoryIcons: Record<SolutionCategory["id"], IconName> = {
  start: "building-2",
  grow: "chart-no-axes-combined",
  manage: "chart-pie",
  regularize: "file-check",
};

function CategoryIcon({
  category,
}: {
  category: SolutionCategory["id"];
}) {
  return (
    <SiteIcon
      className="golden-solution-tab-icon"
      name={categoryIcons[category]}
      size={22}
    />
  );
}

function CategoryIllustration({
  category,
}: {
  category: SolutionCategory["id"];
}) {
  return <SolutionIllustration category={category} />;
}

export function SolutionsSection() {
  const [activeCategory, setActiveCategory] =
    useState<SolutionCategory["id"]>("start");
  const activeCategoryDetails = solutionCategories.find(
    (category) => category.id === activeCategory,
  ) ?? solutionCategories[0];
  const [expandedServiceId, setExpandedServiceId] = useState<string | null>(
    null,
  );
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const panelsRef = useRef<HTMLDivElement | null>(null);
  const previousHeightRef = useRef<number | null>(null);

  function selectCategory(index: number, animate = true) {
    const category = solutionCategories[index];
    if (!category || category.id === activeCategory) return;

    const panels = panelsRef.current;
    if (
      panels &&
      animate &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      previousHeightRef.current = panels.getBoundingClientRect().height;
    } else {
      previousHeightRef.current = null;
    }

    setActiveCategory(category.id);
    setExpandedServiceId(null);
    trackAnalyticsEvent("service_view", {
      source_section: "solutions",
      service_category: category.id,
    });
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

    const reset = () => {
      panels.style.height = "";
      delete panels.dataset.resizing;
    };
    panels.style.height = `${startHeight}px`;
    panels.dataset.resizing = "true";
    const topPadding =
      Number.parseFloat(window.getComputedStyle(panels).paddingTop) || 0;
    const endHeight = selectedPanel.offsetHeight + topPadding;
    const frame = window.requestAnimationFrame(() => {
      panels.style.height = `${endHeight}px`;
    });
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
      reset();
    };
  }, [activeCategory]);

  function handleTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown")
      nextIndex = (index + 1) % solutionCategories.length;
    if (event.key === "ArrowLeft" || event.key === "ArrowUp")
      nextIndex =
        (index - 1 + solutionCategories.length) %
        solutionCategories.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = solutionCategories.length - 1;
    if (nextIndex === null) return;

    event.preventDefault();
    selectCategory(nextIndex, false);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <section
      className="golden-solutions"
      id="solucoes"
      aria-labelledby="golden-solutions-title"
    >
      <div className="golden-section golden-solutions-inner">
        <header className="golden-solutions-heading" data-scroll-reveal>
          <div>
            <p className="golden-eyebrow">Nossas soluções</p>
            <h2 id="golden-solutions-title">
              <span>Sua empresa evolui.</span>
              <em>A Golden evolui com você.</em>
            </h2>
          </div>
          <p className="golden-solutions-lead">
            Soluções contábeis para cada etapa da sua jornada empresarial, com
            estratégia, segurança e proximidade.
          </p>
        </header>

        <div
          className="golden-solutions-tabs"
          role="tablist"
          aria-label="Momentos da jornada empresarial"
          data-scroll-reveal
        >
          {solutionCategories.map((category, index) => (
            <button
              key={category.id}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              className="golden-solutions-tab"
              type="button"
              role="tab"
              id={`golden-solution-tab-${category.id}`}
              aria-controls={`golden-solution-panel-${category.id}`}
              aria-selected={activeCategory === category.id}
              tabIndex={activeCategory === category.id ? 0 : -1}
              onClick={(event) => selectCategory(index, event.detail !== 0)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              <span className="golden-solutions-tab-topline">
                <span className="golden-solutions-tab-number">
                  {category.number}
                </span>
                <CategoryIcon category={category.id} />
              </span>
              <span className="golden-solutions-tab-label">
                {category.label}
              </span>
              <span className="golden-solutions-tab-description">
                {category.tabDescription}
              </span>
            </button>
          ))}
        </div>

        <div
          className="golden-solutions-panels"
          ref={panelsRef}
          data-scroll-reveal
        >
          {solutionCategories.map((category) => {
            const selected = category.id === activeCategory;

            return (
              <section
                key={category.id}
                className="golden-solution-panel"
                id={`golden-solution-panel-${category.id}`}
                role="tabpanel"
                aria-labelledby={`golden-solution-tab-${category.id}`}
                tabIndex={0}
                hidden={!selected}
                data-selected={selected ? "true" : undefined}
              >
                <div className="golden-solution-context">
                  <div className="golden-solution-art-wrap">
                    <CategoryIllustration category={category.id} />
                    <span className="golden-solution-art-index">
                      {category.number}
                    </span>
                  </div>
                  <div className="golden-solution-context-copy">
                    <p className="golden-solution-kicker">
                      {category.number} / {category.label}
                    </p>
                    <h3>{category.concept}</h3>
                    <p>{category.description}</p>
                  </div>
                </div>

                <div
                  className="golden-solution-services"
                  aria-label={`Soluções para ${category.label.toLowerCase()}`}
                >
                  {category.serviceIds.map((serviceId) => {
                    const service = getServiceById(serviceId);
                    if (!service) return null;

                    const expanded = expandedServiceId === service.id;
                    const detailId = `golden-solution-detail-${service.id}`;

                    return (
                      <article
                        className="golden-solution-service"
                        key={service.id}
                        data-expanded={expanded ? "true" : "false"}
                      >
                        <div className="golden-solution-service-heading">
                          <span className="golden-solution-service-number">
                            {service.icon}
                          </span>
                          <h4>
                            <button
                              className="golden-solution-service-toggle"
                              type="button"
                              aria-expanded={expanded}
                              aria-controls={detailId}
                              onClick={() => {
                                if (!expanded) {
                                  trackAnalyticsEvent("service_view", {
                                    source_section: "solutions",
                                    service_category: category.id,
                                    service_id: service.id,
                                  });
                                }
                                setExpandedServiceId(expanded ? null : service.id);
                              }}
                            >
                              <span>{service.title}</span>
                              <span
                                className="golden-solution-service-mark"
                                aria-hidden="true"
                              >
                                <SiteIcon name="plus" size={16} />
                              </span>
                            </button>
                          </h4>
                        </div>
                        <p className="golden-solution-service-summary">
                          {service.summary}
                        </p>
                        <div
                          id={detailId}
                          className="golden-solution-service-detail"
                          hidden={!expanded}
                        >
                          <p>{service.text}</p>
                          <button
                            className="golden-solution-service-link"
                            type="button"
                            onClick={() =>
                              requestContactDialog({
                                origin: "solution",
                                categoryId: category.id,
                                serviceId: service.id,
                              })
                            }
                          >
                            Conversar sobre {service.title}{" "}
                            <SiteIcon
                              name="arrow-right"
                              className="golden-icon-arrow"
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

        <div className="golden-solutions-other" data-scroll-reveal>
          <p>
            <strong>Qual é o próximo passo da sua empresa?</strong>
            <span>Conte o que você precisa neste momento e converse com nossa equipe.</span>
          </p>
          <button
            className="golden-solutions-other-action"
            type="button"
            onClick={() =>
              requestContactDialog({
                origin: "solution",
                categoryId: activeCategoryDetails.id,
                reasonId: activeCategoryDetails.contactReasonId,
              })
            }
          >
            {activeCategoryDetails.contactCta}{" "}
            <SiteIcon name="arrow-right" className="golden-icon-arrow" />
          </button>
        </div>
      </div>
    </section>
  );
}
