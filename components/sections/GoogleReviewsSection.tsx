"use client";

import Image from "next/image";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type MouseEvent
} from "react";
import type { PublicGoogleReview, PublicGoogleReviewsSnapshot } from "@/lib/google-reviews";
import { SiteIcon } from "@/components/icons/SiteIcon";
import { isSiteMotionPaused, subscribeToSiteMotionPreference } from "@/lib/site-motion-preference";
import { getPortugueseGoogleReviewText } from "@/lib/google-review-text";

type ReviewItem = PublicGoogleReview & { isDemo?: boolean };

const demoTexts = [
  "Exemplo curto de conteúdo para conferir a leitura do cartão. Não é uma avaliação de cliente.",
  "Demonstração de tamanho médio para testar o espaço, a hierarquia tipográfica e o ritmo do mural. Nenhum cliente ou avaliação real está sendo representado.",
  "Exemplo longo de conteúdo para verificar o truncamento e a leitura completa em uma janela acessível. Este texto é sintético e não descreve uma experiência real. Ele também permite observar como o cartão mantém sua altura estável enquanto a pessoa escolhe abrir o conteúdo completo. O texto inteiro deve aparecer na janela de leitura, com o mesmo conteúdo de demonstração, sem alterar a altura do cartão nem sugerir uma autoria inexistente.",
  "Prévia visual com texto curto. Este cartão existe apenas para mostrar a composição da seção.",
  "Conteúdo fictício de demonstração para testar como uma avaliação sem fotografia e sem nome aparece no layout.",
  "Texto de exemplo para avaliar a densidade do mural em telas maiores. Não corresponde a uma opinião publicada no Google.",
  "Demonstração de leitura extensa para testar a opção Ler mais, o foco do teclado e o retorno ao cartão.",
  "Conteúdo visual sintético para revisar o espaçamento e o contraste em fundo claro. Não representa um cliente.",
  "Exemplo de cartão com avaliação sem nome público e sem fotografia externa. O texto é apenas ilustrativo.",
  "Demonstração breve para revisar o intervalo entre cartões e o desaparecimento suave nas extremidades.",
  "Conteúdo sintético de tamanho médio para avaliar contraste e legibilidade em notebook.",
  "Prévia longa para testar como o texto completo permanece acessível sem aumentar a altura do cartão.",
  "Exemplo de avaliação sem comentário para conferir o estado em que o Google não retorna texto.",
  "Demonstração de texto curto para verificar o ritmo visual da linha em movimento.",
  "Exemplo fictício com mais palavras para revisar a pausa, o foco e a ação Ler mais.",
  "Conteúdo de desenvolvimento. Não pertence a um cliente e não foi publicado no Google."
];

const demoReviews: ReviewItem[] = demoTexts.map((text, index) => ({
  id: "demo-review-" + index,
  authorName: "",
  rating: null,
  relativePublishTimeDescription: "",
  text,
  isDemo: true
}));

function formatRating(value: number) {
  return (Number.isInteger(value) ? value.toFixed(1) : String(value)).replace(".", ",");
}

function formatCount(value: number) {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(value);
}

function safeGoogleMapsUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      (url.hostname === "www.google.com" || url.hostname === "maps.google.com")
      ? value
      : null;
  } catch {
    return null;
  }
}

function RatingStars({ rating, label }: { rating: number; label: string }) {
  const style = { "--review-star-fill": (rating / 5) * 100 + "%" } as CSSProperties;
  return (
    <span className="reviews-stars" role="img" aria-label={label} style={style}>
      <span className="reviews-stars-base" aria-hidden="true">
        {Array.from({ length: 5 }, (_, index) => <SiteIcon key={index} name="star" size={17} />)}
      </span>
      <span className="reviews-stars-fill" aria-hidden="true">
        {Array.from({ length: 5 }, (_, index) => <SiteIcon key={index} name="star" size={17} />)}
      </span>
    </span>
  );
}

function GoogleAttribution() {
  return (
    <span className="reviews-google-attribution">
      <Image className="reviews-google-wordmark" src="/brand/google-logo.svg" alt="Google" width={74} height={24} />
    </span>
  );
}

function AuthorAvatar({
  authorName,
  photoUrl,
  size = 40
}: {
  authorName: string;
  photoUrl?: string;
  size?: number;
}) {
  const [photoUnavailable, setPhotoUnavailable] = useState(false);
  const initials = authorName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((namePart) => Array.from(namePart)[0]?.toLocaleUpperCase("pt-BR") ?? "")
    .join("");

  return (
    <span
      className="reviews-golden-card-avatar"
      aria-hidden="true"
      style={{ "--review-avatar-size": size + "px" } as CSSProperties}
    >
      <span>{initials}</span>
      {photoUrl && !photoUnavailable ? (
        <Image
          className="reviews-golden-card-avatar-image"
          src={photoUrl}
          alt=""
          width={size}
          height={size}
          unoptimized
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setPhotoUnavailable(true)}
        />
      ) : null}
    </span>
  );
}

function ReviewCard({
  review,
  onReadMore,
  copy
}: {
  review: ReviewItem;
  onReadMore: (review: ReviewItem, card: HTMLButtonElement, copy: boolean) => void;
  copy: boolean;
}) {
  const reviewText = getPortugueseGoogleReviewText(review.text);

  return (
    <button
      className="reviews-golden-card"
      type="button"
      data-review-id={review.id}
      data-review-copy={copy ? "true" : undefined}
      data-demo={review.isDemo ? "true" : undefined}
      tabIndex={copy ? -1 : undefined}
      onClick={(event) => onReadMore(review, event.currentTarget, copy)}
    >
      <span className="reviews-golden-card-top">
        {review.rating !== null ? (
          <RatingStars
            rating={review.rating}
            label={review.rating + (review.rating === 1 ? " estrela" : " estrelas")}
          />
        ) : <span className="reviews-card-rating-space" aria-hidden="true" />}
        <GoogleAttribution />
      </span>

      <span className="reviews-golden-card-content">
        {review.isDemo ? <span className="reviews-demo-badge">Exemplo · não é avaliação</span> : null}
        {reviewText.trim() ? (
          <span className="reviews-golden-card-copy">{reviewText}</span>
        ) : (
          <span className="reviews-golden-card-no-copy">Avaliação sem comentário.</span>
        )}
      </span>

      <span className="reviews-golden-card-identification">
        <AuthorAvatar authorName={review.authorName} photoUrl={review.profilePhotoUrl} />
        <span className="reviews-golden-card-author-details">
          {review.authorName ? <span className="reviews-golden-card-author">{review.authorName}</span> : null}
          {review.relativePublishTimeDescription ? (
            <span className="reviews-golden-card-date">{review.relativePublishTimeDescription}</span>
          ) : null}
        </span>
      </span>

      <span className="reviews-golden-card-more">
        Ler avaliação completa <SiteIcon name="arrow-up-right" className="golden-icon-arrow" />
      </span>
    </button>
  );
}

export function GoogleReviewsSection({
  sourceUrl,
  showDevelopmentExamples
}: {
  sourceUrl: string;
  showDevelopmentExamples: boolean;
}) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const desktopClips = useRef<Array<HTMLDivElement | null>>([]);
  const mobileClip = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const dialogCloseRef = useRef<HTMLButtonElement | null>(null);
  const detailOpenRef = useRef(false);
  const [inView, setInView] = useState(false);
  const [documentVisible, setDocumentVisible] = useState(true);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [canMove, setCanMove] = useState(false);
  const [siteMotionPaused, setSiteMotionPaused] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedReview, setSelectedReview] = useState<ReviewItem | null>(null);
  const [snapshot, setSnapshot] = useState<PublicGoogleReviewsSnapshot | null>(null);
  const [snapshotLoaded, setSnapshotLoaded] = useState(false);
  const snapshotRequestStarted = useRef(false);

  const isDemo = process.env.NODE_ENV !== "production" && showDevelopmentExamples && snapshotLoaded && !snapshot;
  const reviews = useMemo<ReviewItem[]>(
    () => snapshot?.reviews.length ? snapshot.reviews : isDemo ? demoReviews : [],
    [snapshot, isDemo]
  );
  const twoDesktopRows = reviews.length >= 8;
  const desktopRows = useMemo(() => {
    if (!twoDesktopRows) return [reviews];
    const splitAt = Math.ceil(reviews.length / 2);
    return [reviews.slice(0, splitAt), reviews.slice(splitAt)];
  }, [reviews, twoDesktopRows]);
  const hasReputation = Boolean(
    snapshot &&
      ((snapshot.rating !== null && snapshot.rating > 0) ||
        snapshot.userRatingsTotal !== null)
  );
  const safeSourceUrl = safeGoogleMapsUrl(sourceUrl);
  const selectedReviewText = selectedReview
    ? getPortugueseGoogleReviewText(selectedReview.text)
    : "";
  const autoMoving =
    canMove &&
    inView &&
    documentVisible &&
    !prefersReducedMotion &&
    !siteMotionPaused &&
    !detailOpen;

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = () => setPrefersReducedMotion(motionQuery.matches);
    const updateDocumentVisibility = () => setDocumentVisible(!document.hidden);
    updateMotionPreference();
    updateDocumentVisibility();

    const observer = new IntersectionObserver(
      ([entry]) => {
        const visible = Boolean(entry?.isIntersecting);
        setInView(visible);

        if (visible && !snapshotRequestStarted.current) {
          snapshotRequestStarted.current = true;
          void fetch("/api/reviews", { cache: "no-store", credentials: "omit" })
            .then((response) => {
              if (!response.ok) throw new Error("Reviews snapshot request failed");
              return response.json() as Promise<PublicGoogleReviewsSnapshot | null>;
            })
            .then(setSnapshot)
            .catch(() => setSnapshot(null))
            .finally(() => setSnapshotLoaded(true));
        }
      },
      { threshold: 0.01 }
    );
    observer.observe(section);

    motionQuery.addEventListener("change", updateMotionPreference);
    document.addEventListener("visibilitychange", updateDocumentVisibility);
    setSiteMotionPaused(isSiteMotionPaused());
    const unsubscribeMotionPreference = subscribeToSiteMotionPreference(() => {
      setSiteMotionPaused(isSiteMotionPaused());
    });
    return () => {
      observer.disconnect();
      motionQuery.removeEventListener("change", updateMotionPreference);
      document.removeEventListener("visibilitychange", updateDocumentVisibility);
      unsubscribeMotionPreference();
    };
  }, []);

  useEffect(() => {
    const clips = [...desktopClips.current, mobileClip.current].filter(
      (clip): clip is HTMLDivElement => Boolean(clip)
    );
    if (!clips.length) {
      setCanMove(false);
      return;
    }

    const updateCapacity = () => {
      const isDesktop = window.matchMedia(
        "(min-width: 761px) and (hover: hover) and (pointer: fine)",
      ).matches;
      const enoughDistinctReviews = reviews.length >= 14 && twoDesktopRows;
      const desktopRowsHaveRoom = desktopClips.current
        .filter((clip): clip is HTMLDivElement => Boolean(clip))
        .every((clip) => {
          const group = clip.querySelector<HTMLElement>(".reviews-golden-track-group");
          if (!group || clip.clientWidth === 0) return false;
          const minimumRepeatDistance = clip.clientWidth + Math.max(360, clip.clientWidth * 0.1);
          return group.getBoundingClientRect().width > minimumRepeatDistance;
        });

      setCanMove((current) => {
        const next = isDesktop && enoughDistinctReviews && desktopRowsHaveRoom && !prefersReducedMotion;
        return current === next ? current : next;
      });
    };

    updateCapacity();
    const observer = "ResizeObserver" in window
      ? new ResizeObserver(updateCapacity)
      : null;
    for (const clip of clips) {
      observer?.observe(clip);
      const group = clip.querySelector<HTMLElement>(".reviews-golden-track-group");
      if (group) observer?.observe(group);
    }
    window.addEventListener("resize", updateCapacity);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateCapacity);
    };
  }, [reviews, twoDesktopRows, prefersReducedMotion]);

  useEffect(() => {
    if (!detailOpen || !selectedReview) return;

    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    dialogCloseRef.current?.focus({ preventScroll: true });
  }, [detailOpen, selectedReview]);

  function openReview(review: ReviewItem, card: HTMLButtonElement, copy: boolean) {
    detailOpenRef.current = true;

    if (copy) {
      const track = card.closest<HTMLElement>(".reviews-golden-track");
      const accessibleCard = Array.from(
        track?.querySelectorAll<HTMLButtonElement>(".reviews-golden-card") ?? []
      ).find((candidate) => (
        candidate.dataset.reviewId === review.id && candidate.dataset.reviewCopy !== "true"
      ));
      accessibleCard?.focus({ preventScroll: true });
    }

    setSelectedReview(review);
    setDetailOpen(true);
  }

  function closeReview() {
    const dialog = dialogRef.current;
    if (!dialog?.open) return;
    detailOpenRef.current = false;
    setDetailOpen(false);
    setSelectedReview(null);
    dialog.close();
  }

  function keepFocusedCardVisible(event: FocusEvent<HTMLDivElement>) {
    if (detailOpen || detailOpenRef.current) return;

    const clip = event.currentTarget;
    const target = event.target as HTMLElement;
    const card = target.closest<HTMLElement>(".reviews-golden-card");
    if (!card) return;

    const clipBounds = clip.getBoundingClientRect();
    const cardBounds = card.getBoundingClientRect();
    if (cardBounds.left < clipBounds.left) {
      clip.scrollLeft += cardBounds.left - clipBounds.left - 18;
    } else if (cardBounds.right > clipBounds.right) {
      clip.scrollLeft += cardBounds.right - clipBounds.right + 18;
    }
  }

  function closeOnBackdrop(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) closeReview();
  }

  function renderGroup(items: ReviewItem[], copy = false) {
    return (
      <div
        className="reviews-golden-track-group"
        aria-hidden={copy ? true : undefined}
      >
        {items.map((review) => (
          <ReviewCard
            key={review.id + (copy ? "-visual-copy" : "")}
            review={review}
            onReadMore={openReview}
            copy={copy}
          />
        ))}
      </div>
    );
  }

  const rating = snapshot?.rating ?? null;
  const total = snapshot?.userRatingsTotal ?? null;

  return (
    <section
      ref={sectionRef}
      className="reviews-golden"
      id="avaliacoes"
      aria-labelledby="reviews-golden-title"
      data-in-view={inView ? "true" : "false"}
      data-auto-moving={autoMoving ? "true" : "false"}
      data-can-move={canMove ? "true" : "false"}
      data-detail-open={detailOpen ? "true" : "false"}
      data-has-reviews={reviews.length ? "true" : "false"}
      data-palette="light"
    >
      <div className="reviews-golden-inner">
        <header className="reviews-golden-heading" data-scroll-reveal>
          <div className="reviews-golden-intro">
            <p className="golden-eyebrow">QUEM CONFIA NA GOLDEN</p>
            <h2 id="reviews-golden-title">
              <span>A confiança de quem</span>
              <em>cresce com a gente.</em>
            </h2>
            <p className="reviews-golden-lead">
              Mais do que apresentar nosso trabalho, queremos que você conheça a experiência de quem caminha conosco.
            </p>
          </div>

          {hasReputation ? (
            <div className="reviews-golden-reputation" aria-label="Reputação da Golden no Google">
              {rating !== null && rating > 0 ? (
                <strong className="reviews-golden-score">{formatRating(rating)}</strong>
              ) : null}
              <div className="reviews-golden-reputation-copy">
                {rating !== null && rating > 0 ? (
                  <RatingStars
                    rating={rating}
                    label={formatRating(rating) + " de 5 estrelas"}
                  />
                ) : null}
                <GoogleAttribution />
                {total !== null ? (
                  <p className="reviews-golden-total">
                    <strong>{formatCount(total)}</strong> avaliações no perfil da Golden
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </header>

        {reviews.length ? (
          <div className="reviews-golden-mural" data-scroll-reveal>
            <div className="reviews-golden-mural-toolbar">
              <span>{isDemo ? "Demonstração do mural" : "Avaliações publicadas no Google"}</span>
            </div>

            <div className="reviews-golden-desktop-lines">
              {desktopRows.map((row, index) => (
                <div
                  className="reviews-golden-line"
                  data-direction={index === 0 ? "left" : "right"}
                  key={"desktop-row-" + index}
                >
                  <div
                    className="reviews-golden-line-clip"
                    ref={(element) => { desktopClips.current[index] = element; }}
                    onFocusCapture={keepFocusedCardVisible}
                    role="region"
                    tabIndex={0}
                    aria-label={"Linha " + (index + 1) + " de avaliações. Use as setas do teclado para consultar todos os cartões."}
                  >
                    <div className="reviews-golden-track">
                      {renderGroup(row)}
                      {canMove ? renderGroup(row, true) : null}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="reviews-golden-mobile-line">
              <div
                className="reviews-golden-line-clip"
                ref={mobileClip}
                onFocusCapture={keepFocusedCardVisible}
                role="region"
                tabIndex={0}
                aria-label="Avaliações. Deslize ou use as setas do teclado para consultar todos os comentários."
              >
                <div className="reviews-golden-track">
                  {renderGroup(reviews)}
                </div>
              </div>
              <p className="reviews-mobile-hint">
                <span>Deslize para ver todas as avaliações</span>
                <span className="reviews-mobile-hint-arrows" aria-hidden="true">
                  <SiteIcon name="arrow-right" size={15} />
                  <SiteIcon name="arrow-right" size={15} />
                </span>
              </p>
            </div>
          </div>
        ) : null}

        <div className="reviews-golden-action" data-scroll-reveal>
          {safeSourceUrl ? (
            <a href={safeSourceUrl} target="_blank" rel="noreferrer noopener" data-analytics-event="google_reviews_click">
              Ver todas as avaliações no Google <SiteIcon name="arrow-up-right" className="golden-icon-arrow" />
            </a>
          ) : null}
        </div>
      </div>

      <dialog
        ref={dialogRef}
        className="reviews-golden-dialog"
        aria-labelledby="reviews-dialog-title"
        onCancel={(event) => {
          event.preventDefault();
          closeReview();
        }}
        onClick={closeOnBackdrop}
      >
        {selectedReview ? (
          <div className="reviews-golden-dialog-content">
            <header className="reviews-golden-dialog-header">
              <div>
                <p className="golden-eyebrow">
                  {selectedReview.isDemo ? "DEMONSTRAÇÃO" : "AVALIAÇÃO NO GOOGLE"}
                </p>
                <h2 id="reviews-dialog-title">Avaliação completa</h2>
              </div>
              <button
                ref={dialogCloseRef}
                className="reviews-golden-dialog-close"
                type="button"
                aria-label="Fechar avaliação completa"
                onClick={closeReview}
              >
                <SiteIcon name="close" size={18} />
              </button>
            </header>
            <GoogleAttribution />
            {selectedReview.rating !== null ? (
              <RatingStars
                rating={selectedReview.rating}
                label={selectedReview.rating + (selectedReview.rating === 1 ? " estrela" : " estrelas")}
              />
            ) : null}
            {selectedReview.authorName || selectedReview.relativePublishTimeDescription ? (
              <div className="reviews-golden-dialog-author">
                {selectedReview.authorName ? (
                  <AuthorAvatar
                    authorName={selectedReview.authorName}
                    photoUrl={selectedReview.profilePhotoUrl}
                    size={56}
                  />
                ) : null}
                <div>
                  {selectedReview.authorName ? <strong>{selectedReview.authorName}</strong> : null}
                  {selectedReview.relativePublishTimeDescription ? (
                    <small>{selectedReview.relativePublishTimeDescription}</small>
                  ) : null}
                </div>
              </div>
            ) : null}
            {selectedReviewText.trim() ? (
              <blockquote>{selectedReviewText}</blockquote>
            ) : (
              <p className="reviews-golden-dialog-no-copy">Avaliação sem comentário.</p>
            )}
            {selectedReview.isDemo ? (
              <p className="reviews-dialog-demo-note">Conteúdo de demonstração. Não é uma avaliação real.</p>
            ) : null}
            {safeSourceUrl ? (
              <a href={safeSourceUrl} target="_blank" rel="noreferrer noopener" data-analytics-event="google_reviews_click">
                Abrir avaliações no Google <SiteIcon name="arrow-up-right" className="golden-icon-arrow" />
              </a>
            ) : null}
          </div>
        ) : null}
      </dialog>
    </section>
  );
}
