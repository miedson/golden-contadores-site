"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { requestModernContact } from "./contact-flow";
import { ModernIcon, type ModernIconName } from "./ModernIcon";
import {
  getServiceById,
  modernSolutionCategories,
  type ModernSolutionCategory,
} from "./solution-data";

const categoryIcons: Record<ModernSolutionCategory["id"], ModernIconName> = {
  start: "building",
  grow: "trend-up",
  manage: "workflow",
  regularize: "shield-check",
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
  const gold = `solution-${category}-gold`;
  const blue = `solution-${category}-blue`;

  return (
    <svg
      className={`modern-solution-art modern-solution-art--${category}`}
      viewBox="0 0 320 250"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient
          id={gold}
          x1="38"
          y1="36"
          x2="288"
          y2="215"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#E7D2A3" />
          <stop offset=".52" stopColor="#A9844B" />
          <stop offset="1" stopColor="#D8BE8A" />
        </linearGradient>
        <linearGradient
          id={blue}
          x1="76"
          y1="30"
          x2="241"
          y2="222"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#041D42" stopOpacity=".72" />
          <stop offset="1" stopColor="#49617D" stopOpacity=".24" />
        </linearGradient>
      </defs>

      <circle
        cx="162"
        cy="124"
        r="96"
        stroke={`url(#${blue})`}
        strokeWidth="1"
      />
      <circle
        cx="162"
        cy="124"
        r="74"
        stroke={`url(#${gold})`}
        strokeWidth="1"
        strokeDasharray="2 8"
      />
      <path d="M42 216h236" stroke="#041D42" strokeOpacity=".18" />

      {category === "start" ? (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M76 208v-80l48-34 48 34v80M92 208v-54h64v54"
            stroke={`url(#${blue})`}
            strokeWidth="1.5"
          />
          <path
            d="M68 130 124 88l56 42M109 208v-30h30v30M124 88V64h25v42"
            stroke={`url(#${gold})`}
            strokeWidth="1.7"
          />
          <path
            d="M61 218h127M202 207v-39h28v39M212 168v-20h20v20"
            stroke={`url(#${blue})`}
            strokeWidth="1.3"
          />
          <circle cx="149" cy="74" r="4" fill="#D8BE8A" />
          <path
            d="M202 124h42M216 110l14 14-14 14"
            stroke={`url(#${gold})`}
            strokeWidth="1.4"
          />
        </g>
      ) : null}

      {category === "grow" ? (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M68 210V59M68 210h196"
            stroke={`url(#${blue})`}
            strokeWidth="1.4"
          />
          <path
            d="m87 181 42-38 32 17 70-79"
            stroke={`url(#${gold})`}
            strokeWidth="2"
          />
          <path d="M211 81h22v22" stroke={`url(#${gold})`} strokeWidth="1.7" />
          <path
            d="M89 195h35M130 195h39M174 195h42"
            stroke={`url(#${blue})`}
            strokeWidth="1.1"
            strokeDasharray="2 6"
          />
          <circle cx="129" cy="143" r="4" fill="#FFF8E5" stroke="#A9844B" />
          <circle cx="161" cy="160" r="4" fill="#FFF8E5" stroke="#A9844B" />
          <circle cx="231" cy="81" r="4" fill="#D8BE8A" />
          <path
            d="M218 55c14-13 37-11 48 4"
            stroke="#A9844B"
            strokeOpacity=".42"
            strokeWidth="1.1"
          />
        </g>
      ) : null}

      {category === "manage" ? (
        <g strokeLinecap="round" strokeLinejoin="round">
          <rect
            x="90"
            y="58"
            width="140"
            height="144"
            rx="12"
            stroke={`url(#${blue})`}
            strokeWidth="1.5"
          />
          <path
            d="M115 94h88M115 124h88M115 154h47"
            stroke={`url(#${blue})`}
            strokeWidth="1.35"
          />
          <path
            d="m100 92 5 5 9-11m-14 38 5 5 9-11m-14 38 5 5 9-11"
            stroke={`url(#${gold})`}
            strokeWidth="1.8"
          />
          <path
            d="M215 80h24v24m-6-18 7-7"
            stroke={`url(#${gold})`}
            strokeWidth="1.4"
          />
          <circle cx="239" cy="80" r="3.2" fill="#D8BE8A" />
          <path d="M76 218h168" stroke={`url(#${blue})`} strokeWidth="1.1" />
        </g>
      ) : null}

      {category === "regularize" ? (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="m162 48 65 25v45c0 44-26 75-65 95-39-20-65-51-65-95V73l65-25Z"
            stroke={`url(#${blue})`}
            strokeWidth="1.6"
          />
          <path
            d="m132 123 21 21 42-46"
            stroke={`url(#${gold})`}
            strokeWidth="2.2"
          />
          <path
            d="M119 170h86M124 184h76"
            stroke={`url(#${blue})`}
            strokeWidth="1.2"
          />
          <circle cx="86" cy="95" r="4" fill="#D8BE8A" />
          <circle cx="239" cy="156" r="3" fill="#A9844B" />
          <path
            d="M79 95h-17m197 61h-17"
            stroke={`url(#${gold})`}
            strokeWidth="1.2"
          />
          <path
            d="M84 75c9-17 25-29 43-34m68 0c18 5 34 17 43 34"
            stroke={`url(#${blue})`}
            strokeWidth="1.1"
            strokeDasharray="2 6"
          />
        </g>
      ) : null}
    </svg>
  );
}

export function ModernSolutions() {
  const [activeCategory, setActiveCategory] =
    useState<ModernSolutionCategory["id"]>("start");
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
              <span
                className="modern-solutions-tab-indicator"
                aria-hidden="true"
              />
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
                                serviceId: service.id,
                              })
                            }
                          >
                            Saiba mais sobre esta solução{" "}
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
            <strong>Não encontrou o que procura?</strong>
            <span>Temos outras soluções para sua empresa.</span>
          </p>
          <button
            className="modern-solutions-other-action"
            type="button"
            onClick={() =>
              requestModernContact({ origin: "other", reasonId: "topic:other" })
            }
          >
            Conversar com a equipe{" "}
            <ModernIcon name="arrow-right" className="modern-icon-arrow" />
          </button>
        </div>
      </div>
    </section>
  );
}
