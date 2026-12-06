import Image from "next/image";
import { ModernContactTrigger } from "./ModernContactTrigger";
import { ModernIcon } from "./ModernIcon";
import { dentistryContent } from "./dentistry-content";

export function ModernDentistry() {
  return (
    <section
      className="modern-dentistry"
      id={dentistryContent.anchor}
      aria-labelledby="modern-dentistry-title"
    >
      <div className="proposal-section modern-dentistry-inner">
        <div className="modern-dentistry-main">
          <div className="modern-dentistry-copy">
            <p
              className="proposal-eyebrow modern-dentistry-eyebrow"
              data-scroll-reveal
            >
              {dentistryContent.eyebrow}
            </p>
            <h2
              id="modern-dentistry-title"
              className="modern-dentistry-title"
              data-scroll-reveal
            >
              <span>{dentistryContent.title[0]}</span>
              <em>{dentistryContent.title[1]}</em>
            </h2>
            <p className="modern-dentistry-introduction" data-scroll-reveal>
              {dentistryContent.introduction}
            </p>

            <ul
              className="modern-dentistry-benefits"
              data-scroll-reveal-stagger
              aria-label="Frentes de apoio para negócios odontológicos"
            >
              {dentistryContent.benefits.map((benefit) => (
                <li key={benefit.title} data-scroll-reveal-item>
                  <ModernIcon name={benefit.icon} size={19} />
                  <span>{benefit.title}</span>
                </li>
              ))}
            </ul>

            <div className="modern-dentistry-action" data-scroll-reveal>
              <ModernContactTrigger
                className="proposal-button modern-contact-trigger modern-dentistry-cta"
                request={{
                  origin: "dentistry",
                  reasonId: "topic:health-accounting",
                }}
              >
                Quero cuidar da minha clínica
                <ModernIcon
                  name="arrow-up-right"
                  className="modern-icon-arrow"
                />
              </ModernContactTrigger>
            </div>
          </div>

          <figure className="modern-dentistry-photo" data-scroll-reveal>
            <Image
              src={dentistryContent.image.src}
              alt={dentistryContent.image.alt}
              width={dentistryContent.image.width}
              height={dentistryContent.image.height}
              sizes="(max-width: 760px) calc(100vw - 40px), (max-width: 980px) calc(100vw - 64px), 46vw"
            />
          </figure>
        </div>

        <ul
          className="modern-dentistry-differentiators"
          data-scroll-reveal-stagger
          aria-label="Diferenciais da contabilidade odontológica"
        >
          {dentistryContent.differentiators.map((item) => (
            <li key={item.title} data-scroll-reveal-item>
              <ModernIcon name={item.icon} size={22} />
              <div>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
