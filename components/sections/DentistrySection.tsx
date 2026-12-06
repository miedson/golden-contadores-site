import Image from "next/image";
import { ContactTrigger } from "@/components/contact/ContactTrigger";
import { SiteIcon } from "@/components/icons/SiteIcon";
import { dentistryContent } from "./dentistry-content";

export function DentistrySection() {
  return (
    <section
      className="golden-dentistry"
      id={dentistryContent.anchor}
      aria-labelledby="golden-dentistry-title"
    >
      <div className="golden-section golden-dentistry-inner">
        <div className="golden-dentistry-main">
          <div className="golden-dentistry-copy">
            <p
              className="golden-eyebrow golden-dentistry-eyebrow"
              data-scroll-reveal
            >
              {dentistryContent.eyebrow}
            </p>
            <h2
              id="golden-dentistry-title"
              className="golden-dentistry-title"
              data-scroll-reveal
            >
              <span>{dentistryContent.title[0]}</span>
              <em>{dentistryContent.title[1]}</em>
            </h2>
            <p className="golden-dentistry-introduction" data-scroll-reveal>
              {dentistryContent.introduction}
            </p>

            <ul
              className="golden-dentistry-benefits"
              data-scroll-reveal-stagger
              aria-label="Frentes de apoio para negócios odontológicos"
            >
              {dentistryContent.benefits.map((benefit) => (
                <li key={benefit.title} data-scroll-reveal-item>
                  <SiteIcon name={benefit.icon} size={19} />
                  <span>{benefit.title}</span>
                </li>
              ))}
            </ul>

            <div className="golden-dentistry-action" data-scroll-reveal>
              <ContactTrigger
                className="golden-button golden-contact-trigger golden-dentistry-cta"
                request={{
                  origin: "dentistry",
                  reasonId: "topic:health-accounting",
                }}
              >
                Quero cuidar da minha clínica
                <SiteIcon
                  name="arrow-up-right"
                  className="golden-icon-arrow"
                />
              </ContactTrigger>
            </div>
          </div>

          <figure className="golden-dentistry-photo" data-scroll-reveal>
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
          className="golden-dentistry-differentiators"
          data-scroll-reveal-stagger
          aria-label="Diferenciais da contabilidade odontológica"
        >
          {dentistryContent.differentiators.map((item) => (
            <li key={item.title} data-scroll-reveal-item>
              <SiteIcon name={item.icon} size={22} />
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
