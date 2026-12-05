import Image from "next/image";
import Link from "next/link";

import {
  featuredReview,
  googleMapsSearchUrl,
  prototypePillars,
  prototypeSectors,
  prototypeServices,
  prototypeSite,
  prototypeSocialLinks,
  prototypeStats,
  reviewProof,
  seededReviews,
  worstCaseCopy
} from "../prototype-data";
import type { PrototypeSlug } from "./PrototypeStage";
import { ReviewAvatar } from "./ReviewAvatar";
import { ProposalMenu } from "./ProposalMenu";
import { ReviewWall } from "./ReviewWall";
import { ModernContactTrigger } from "../modern/ModernContactTrigger";
import { ModernSocialIcon } from "../modern/ModernIcon";
import { ModernMotionControl } from "../modern/ModernMotionControl";

const navLinks = [
  { href: "#inicio", label: "Início" },
  { href: "#solucoes", label: "Soluções" },
  { href: "#sobre", label: "Sobre a Golden" },
  { href: "#avaliacoes", label: "Avaliações" },
  { href: "#contato", label: "Contato" }
];

export function ProposalNav({ variant }: { variant: PrototypeSlug }) {
  const dark = variant !== "modern";

  return (
    <header
      className={"proposal-header proposal-header--" + variant}
      data-brand-state={variant === "modern" ? "hero" : undefined}
    >
      <div className="proposal-header-inner">
        <Link
          className={"proposal-brand" + (variant === "modern" ? " proposal-brand--modern" : "")}
          href="#inicio"
          aria-label="Golden Contadores, início da página"
        >
          {variant === "modern" ? (
            <span className="proposal-brand-mark-slot" aria-hidden="true">
              <Image
                src="/logo_only_dourado.svg"
                alt=""
                width={48}
                height={48}
                loading="eager"
              />
            </span>
          ) : (
            <Image
              src={dark ? "/logo_only_white.svg" : "/logo_only_dourado.svg"}
              alt=""
              width={48}
              height={48}
              {...(dark ? { priority: true } : { loading: "eager" })}
            />
          )}
          <span className={variant === "modern" ? "proposal-brand-wordmark" : undefined}>
            <strong>GOLDEN</strong><small>CONTADORES</small>
          </span>
        </Link>
        <ProposalMenu whatsappHref={prototypeSite.whatsappHref} activeTracking={variant === "modern"} />
      </div>
    </header>
  );
}

export function Eyebrow({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <p className={"proposal-eyebrow " + className}>{children}</p>;
}

export function PrimaryLink({
  href = prototypeSite.whatsappHref,
  children,
  external = false,
  className = ""
}: {
  href?: string;
  children: React.ReactNode;
  external?: boolean;
  className?: string;
}) {
  return (
    <a
      className={"proposal-button " + className}
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noreferrer" : undefined}
    >
      {children}<span aria-hidden="true">↗</span>
    </a>
  );
}

export function BrandFooter({ variant }: { variant: PrototypeSlug }) {
  return (
    <footer className={"proposal-footer proposal-footer--" + variant}>
      <div className="proposal-footer-main" data-scroll-reveal={variant === "modern" ? "" : undefined}>
        <Link className="proposal-brand" href="#inicio" aria-label="Voltar ao início">
          <Image
            src={variant === "modern" ? "/logo_only_dourado.svg" : "/logo_only_white.svg"}
            alt=""
            width={48}
            height={48}
          />
          <span><strong>GOLDEN</strong><small>CONTADORES</small></span>
        </Link>
        <p>Contabilidade estratégica, fiscal, societária e trabalhista para empresas.</p>
        <div className="proposal-footer-links">
          {navLinks.slice(1).map((item) => <a key={item.href} href={item.href}>{item.label}</a>)}
        </div>
        <div className="proposal-footer-contact">
          <a href={"tel:" + prototypeSite.phone.replace(/\D/g, "")}>{prototypeSite.phone}</a>
          <a href={"mailto:" + prototypeSite.email}>{prototypeSite.email}</a>
          <span>{prototypeSite.address}</span>
        </div>
      </div>
      <div className="proposal-footer-bottom" data-scroll-reveal={variant === "modern" ? "" : undefined}>
        <span>© Golden Contadores</span>
        <div>
          {prototypeSocialLinks.map((social) => (
              <a
                key={social.name}
                href={social.href}
                target="_blank"
                rel="noreferrer noopener"
                aria-label={variant === "modern" ? `${social.name} da Golden Contadores (abre em nova aba)` : undefined}
              >
                {variant === "modern" ? <ModernSocialIcon name={social.name} /> : <>{social.name}<span aria-hidden="true">↗</span></>}
              </a>
          ))}
        </div>
          {variant === "modern" ? <ModernMotionControl /> : null}
        <Link href="/prototypes">Central de propostas</Link>
      </div>
    </footer>
  );
}

export function MetricStrip({ variant }: { variant: PrototypeSlug }) {
  return (
    <div className={"metric-strip metric-strip--" + variant} aria-label="Indicadores institucionais">
      {prototypeStats.map((item) => (
        <div className="metric-item" key={item.label}>
          <strong>{item.value}</strong><span>{item.label}</span>
        </div>
      ))}
    </div>
  );
}

export function ServiceCatalogue({ variant }: { variant: PrototypeSlug }) {
  return (
    <div className={"service-catalogue service-catalogue--" + variant}>
      {prototypeServices.map((service) => (
        <article className="service-row" key={service.title}>
          <span className="service-number">{service.icon}</span>
          <div className="service-row-copy">
            <h3>{service.title}</h3>
            <p>{service.text}</p>
          </div>
          <span className="service-mark" aria-hidden="true">↗</span>
        </article>
      ))}
    </div>
  );
}

export function PillarList({ variant }: { variant: PrototypeSlug }) {
  return (
    <div className={"pillar-list pillar-list--" + variant}>
      {prototypePillars.map((pillar, index) => (
        <article className="pillar-item" key={pillar.title}>
          <span className="pillar-number">0{index + 1}</span>
          <div><h3>{pillar.title}</h3><p>{pillar.text}</p></div>
        </article>
      ))}
    </div>
  );
}

export function SectorList({ variant }: { variant: PrototypeSlug }) {
  return (
    <ul className={"sector-list sector-list--" + variant}>
      {prototypeSectors.map((sector, index) => (
        <li key={sector}><span>0{index + 1}</span>{sector}</li>
      ))}
    </ul>
  );
}

export function TeamImage({ variant, priority = false }: { variant: PrototypeSlug; priority?: boolean }) {
  return (
    <figure className={"team-image team-image--" + variant}>
      <Image
        src={variant === "modern" ? "/team-golden-modern.webp" : "/team-golden-2.jpg"}
        alt="Equipe da Golden Contadores reunida no escritório"
        width={variant === "modern" ? 1824 : 1280}
        height={variant === "modern" ? 1376 : 960}
        sizes={
          variant === "modern"
            ? "(max-width: 520px) calc(100vw - 36px), (max-width: 720px) calc(100vw - 40px), (max-width: 1120px) calc(100vw - 48px), (max-width: 1304px) calc(100vw - 64px), 1240px"
            : "(max-width: 720px) 100vw, (max-width: 1100px) 70vw, 50vw"
        }
        {...(priority ? { preload: true } : { loading: "lazy" })}
      />
      {variant === "modern" ? (
        <figcaption><span>EQUIPE GOLDEN CONTADORES</span><span>São Luís · MA</span></figcaption>
      ) : (
        <figcaption><span>São Luís — MA</span><span>Golden Contadores</span></figcaption>
      )}
    </figure>
  );
}

export function GoogleWordmark() {
  return <span className="google-wordmark"><b aria-hidden="true">G</b><span>Google</span></span>;
}

export function ReviewScore({ variant }: { variant: PrototypeSlug }) {
  const rating = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(reviewProof.rating);

  return (
    <div className={"review-score review-score--" + variant}>
      <GoogleWordmark />
      <div className="review-score-main">
        <strong>{rating}</strong>
        <span aria-label={reviewProof.rating + " de 5 estrelas"}>★★★★★</span>
      </div>
      <p><b>{reviewProof.total}</b> avaliações no perfil da Golden</p>
      <a href={googleMapsSearchUrl} target="_blank" rel="noreferrer">
        Encontrar a Golden no Google Maps <span aria-hidden="true">↗</span>
      </a>
      <small>Nota e total do seed versionado · {seededReviews.length} comentários nesta prévia local</small>
    </div>
  );
}

export function InlineReputation({ variant }: { variant: PrototypeSlug }) {
  const rating = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(reviewProof.rating);

  return (
    <a className={"inline-reputation inline-reputation--" + variant} href="#avaliacoes">
      <GoogleWordmark />
      <span className="inline-reputation-stars" aria-hidden="true">★★★★★</span>
      <strong>{rating}</strong>
      <span>{reviewProof.total} avaliações</span>
      <i aria-hidden="true">↘</i>
    </a>
  );
}

function ReviewComment({ text, isDemo = false }: { text: string; isDemo?: boolean }) {
  if (text.length <= 165) return <p className="review-comment">{text}</p>;

  const excerpt = text.slice(0, 165).trimEnd() + "…";
  return (
    <details className={"review-comment-details" + (isDemo ? " is-demo" : "")}>
      <summary>
        <span className="review-comment-excerpt">{excerpt}</span>
        <span className="review-read-more">Ler comentário completo</span>
      </summary>
      <p className="review-comment">{text}</p>
    </details>
  );
}

export function ReviewCard({
  review,
  variant,
  featured = false,
  order = 0
}: {
  review: (typeof seededReviews)[number];
  variant: PrototypeSlug;
  featured?: boolean;
  order?: number;
}) {
  const stagger = [0, 52, 96, 136, 170, 205, 232, 267, 298];
  return (
    <article
      className={"review-card review-card--" + variant + (featured ? " is-featured" : "")}
      style={{
        "--review-order": order,
        "--review-delay": variant === "experience" ? stagger[order] ?? 0 : 0
      } as React.CSSProperties}
      data-length={review.text.length > 125 ? "long" : "short"}
    >
      <div className="review-card-top">
        <span className="review-card-stars" aria-label={review.rating + " estrelas"}>
          {"★".repeat(review.rating)}
        </span>
        <span className="review-source">Google</span>
      </div>
      <ReviewComment text={review.text} />
      <footer className="review-author">
        <ReviewAvatar name={review.authorName} photo={review.profilePhotoUrl} />
        <span className="review-author-copy">
          {review.authorUrl ? (
            <a href={review.authorUrl} target="_blank" rel="noreferrer">{review.authorName}</a>
          ) : (
            <strong>{review.authorName}</strong>
          )}
          {review.relativePublishTimeDescription ? <small>{review.relativePublishTimeDescription}</small> : null}
        </span>
      </footer>
    </article>
  );
}

export function ReviewsSignature({ stress }: { stress: boolean }) {
  const complementary = seededReviews.filter((review) => review !== featuredReview);

  return (
    <section className="proposal-section reviews-signature" id="avaliacoes" aria-labelledby="reviews-signature-title">
      <div className="signature-reviews-intro">
        <Eyebrow>Reputação no Google</Eyebrow>
        <h2 id="reviews-signature-title">A confiança aparece<br /><em>no que os clientes contam.</em></h2>
        <ReviewScore variant="signature" />
      </div>
      <div className="signature-review-layout">
        <ReviewCard review={featuredReview} variant="signature" featured order={0} />
        <div className="signature-review-list">
          {complementary.map((review, index) => (
            <ReviewCard key={review.authorName + "-" + index} review={review} variant="signature" order={index + 1} />
          ))}
        </div>
      </div>
      {stress ? <StressReviewFixture variant="signature" /> : null}
    </section>
  );
}

export function ReviewsModern({ stress }: { stress: boolean }) {
  return (
    <section className="proposal-section reviews-modern" id="avaliacoes" aria-labelledby="reviews-modern-title">
      <div className="reviews-modern-heading">
        <div>
          <Eyebrow>Reputação no Google</Eyebrow>
          <h2 id="reviews-modern-title">A experiência de quem<br />já conversa com a Golden.</h2>
        </div>
        <ReviewScore variant="modern" />
      </div>
      <div className="modern-review-grid">
        {seededReviews.map((review, index) => (
          <ReviewCard key={review.authorName + "-" + index} review={review} variant="modern" order={index} />
        ))}
      </div>
      {stress ? <StressReviewFixture variant="modern" /> : null}
    </section>
  );
}

export function ReviewsExperience({ stress }: { stress: boolean }) {
  const columns = [
    seededReviews.filter((_, index) => index % 3 === 0),
    seededReviews.filter((_, index) => index % 3 === 1),
    seededReviews.filter((_, index) => index % 3 === 2)
  ];
  let order = 0;

  return (
    <section className="proposal-section reviews-experience" id="avaliacoes" aria-labelledby="reviews-experience-title">
      <div className="reviews-experience-top">
        <div>
          <Eyebrow>Vozes da comunidade</Eyebrow>
          <h2 id="reviews-experience-title">A confiança se constrói<br /><em>em cada conversa.</em></h2>
        </div>
        <ReviewScore variant="experience" />
      </div>
      <ReviewWall>
        {columns.map((column, columnIndex) => (
          <div className={"wall-column wall-column--" + (columnIndex + 1)} key={"column-" + columnIndex}>
            {column.map((review) => (
              <ReviewCard
                key={review.authorName + "-" + order}
                review={review}
                variant="experience"
                order={order++}
              />
            ))}
          </div>
        ))}
      </ReviewWall>
      {stress ? <StressReviewFixture variant="experience" /> : null}
    </section>
  );
}

function StressReviewFixture({ variant }: { variant: PrototypeSlug }) {
  return (
    <aside className={"stress-review-fixture stress-review-fixture--" + variant} aria-label="Conteúdo de teste, não é uma avaliação">
      <span>DEMONSTRAÇÃO VISUAL · NÃO É AVALIAÇÃO DO GOOGLE</span>
      <ReviewComment text={worstCaseCopy} isDemo />
    </aside>
  );
}

export function AboutStatement({ variant }: { variant: PrototypeSlug }) {
  return (
    <div className={"about-statement about-statement--" + variant}>
      <Eyebrow>Sobre a Golden</Eyebrow>
      <h2>Estrutura contábil próxima da realidade da sua empresa.</h2>
      <p>
        Nossa equipe reúne experiência contábil, fiscal, trabalhista e financeira para entregar
        uma operação organizada, segura e mais alinhada às necessidades reais da empresa.
      </p>
    </div>
  );
}

export function ContactDetails({ variant }: { variant: PrototypeSlug }) {
  return (
    <div className={"contact-details contact-details--" + variant}>
      <a href={"tel:" + prototypeSite.phone.replace(/\D/g, "")}>{prototypeSite.phone}</a>
      <a href={"mailto:" + prototypeSite.email}>{prototypeSite.email}</a>
      <span>{prototypeSite.address}</span>
      {variant === "modern" ? (
        <ModernContactTrigger className="proposal-button" request={{ origin: "contact-section" }}>
          Falar com um especialista<span aria-hidden="true">↗</span>
        </ModernContactTrigger>
      ) : (
        <PrimaryLink external>Falar com um especialista</PrimaryLink>
      )}
    </div>
  );
}

export function FeaturedSeedReview() {
  return (
    <div className="featured-seed-review">
      <span aria-label={featuredReview.rating + " estrelas"}>★★★★★</span>
      <blockquote>“{featuredReview.text}”</blockquote>
      <div><strong>{featuredReview.authorName}</strong><small>{featuredReview.relativePublishTimeDescription}</small></div>
    </div>
  );
}
