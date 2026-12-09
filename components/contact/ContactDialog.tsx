"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type MouseEvent, type RefObject } from "react";
import { trackAnalyticsEvent, trackSuccessfulLead } from "@/components/analytics/analytics-events";
import { institutionalLinks } from "@/components/site-data";
import {
  CONTACT_DIALOG_OPEN_EVENT,
  readContactPublicConfiguration,
  submitContactRequest,
  ContactSubmissionError,
  type ContactOpenRequest,
  type ContactOrigin,
  type ContactPublicConfiguration
} from "./contact-flow";
import {
  contactServiceReasons,
  generalContactReasons,
  isServiceId,
  type ServiceId,
  type SolutionCategoryId
} from "@/components/solutions/solution-data";
import {
  contactRequestInputSchema,
  nationalPhoneDigits,
  normalizeBrazilianPhone
} from "@/src/modules/contacts/contact-request-schema";
import { SiteIcon } from "@/components/icons/SiteIcon";
import {
  createTurnstileWidget,
  loadTurnstileApi,
  type TurnstileWidgetController
} from "./turnstile-client";

type ContactFields = {
  name: string;
  whatsapp: string;
  email: string;
  reasonId: string;
  notes: string;
};

function contactAnalyticsContext(
  origin: ContactOrigin,
  categoryId?: SolutionCategoryId,
  serviceId?: ServiceId,
) {
  const location = {
    header: { source_section: "header", cta_location: "header" },
    hero: { source_section: "hero", cta_location: "hero" },
    solution: { source_section: "solutions", cta_location: "solutions" },
    other: { source_section: "contact_dialog", cta_location: "contact_dialog" },
    "contact-section": { source_section: "contact", cta_location: "contact_section" },
    dentistry: { source_section: "dentistry", cta_location: "dentistry" },
  } satisfies Record<ContactOrigin, {
    source_section: "header" | "hero" | "solutions" | "contact_dialog" | "contact" | "dentistry";
    cta_location: "header" | "hero" | "solutions" | "contact_dialog" | "contact_section" | "dentistry";
  }>;
  return {
    ...location[origin],
    ...(categoryId ? { service_category: categoryId } : {}),
    ...(serviceId ? { service_id: serviceId } : {}),
  };
}

function recordContactOpen(request: ContactOpenRequest) {
  trackAnalyticsEvent(
    "contact_open",
    contactAnalyticsContext(request.origin, request.categoryId, request.serviceId),
  );
  if (request.origin === "dentistry") {
    trackAnalyticsEvent("dentistry_interest", {
      source_section: "dentistry",
      cta_location: "dentistry",
    });
  }
}

type ContactErrors = Partial<Record<keyof ContactFields, string>>;
type SubmissionState = "idle" | "processing" | "success" | "unavailable" | "error";
type ContactAvailability = "loading" | "available" | "unavailable";

const emptyFields: ContactFields = {
  name: "",
  whatsapp: "",
  email: "",
  reasonId: "",
  notes: ""
};

const fieldLabels: Record<keyof ContactFields, string> = {
  name: "Nome completo",
  whatsapp: "WhatsApp",
  email: "E-mail",
  reasonId: "Como podemos ajudar?",
  notes: "Conte um pouco mais"
};

function formatBrazilianPhone(value: string) {
  const digits = nationalPhoneDigits(value);
  if (!digits && /^\s*(?:\+|00)/u.test(value)) return value.slice(0, 16);
  if (!digits) return "";

  const area = digits.slice(0, 2);
  const number = digits.slice(2);
  if (digits.length <= 2) return `(${area}`;
  if (number.length <= 4) return `(${area}) ${number}`;

  const split = number.length - 4;
  return `(${area}) ${number.slice(0, split)}-${number.slice(split)}`;
}

function validateFields(
  fields: ContactFields,
  origin: ContactOrigin
): ContactErrors {
  const errors: ContactErrors = {};
  const result = contactRequestInputSchema.safeParse({
    ...fields,
    origin
  });

  if (result.success) return errors;

  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (
      typeof field === "string" &&
      field in fieldLabels &&
      !errors[field as keyof ContactFields]
    ) {
      errors[field as keyof ContactFields] = issue.message;
    }
  }

  return errors;
}

type TurnstileChallengeProps = {
  active: boolean;
  siteKey: string;
  retry: number;
  containerRef: RefObject<HTMLDivElement | null>;
  lifecycleRef: RefObject<TurnstileWidgetController | null>;
  onLoading: () => void;
  onReady: () => void;
  onToken: (token: string) => void;
  onExpired: () => void;
  onError: () => void;
};

function TurnstileChallenge({
  active,
  siteKey,
  retry,
  containerRef,
  lifecycleRef,
  onLoading,
  onReady,
  onToken,
  onExpired,
  onError
}: TurnstileChallengeProps) {
  useEffect(() => {
    if (!active || !siteKey || !containerRef.current) return;

    let current = true;
    let widget: TurnstileWidgetController | null = null;
    const lifecycle: TurnstileWidgetController = {
      reset() {
        if (!current || !widget) throw new Error("Turnstile widget is not ready to reset.");
        widget.reset();
      },
      remove() {
        if (!current) return;
        current = false;
        widget?.remove();
      }
    };
    lifecycleRef.current = lifecycle;
    onLoading();

    void loadTurnstileApi().then((api) => {
      const container = containerRef.current;
      if (!current || !container) return;

      widget = createTurnstileWidget(api, container, {
        sitekey: siteKey,
        action: "contact_request",
        language: "pt-BR",
        size: "flexible",
        callback: onToken,
        "expired-callback": onExpired,
        "error-callback": () => {
          onError();
          return false;
        }
      });
      onReady();
    }).catch(() => {
      if (current) onError();
    });

    return () => {
      try {
        lifecycle.remove();
      } catch {
        // The widget is already invalidated locally; closing the dialog must still complete.
      }
      if (lifecycleRef.current === lifecycle) lifecycleRef.current = null;
    };
  }, [active, containerRef, lifecycleRef, onError, onExpired, onLoading, onReady, onToken, retry, siteKey]);

  return null;
}

function ContactSidePanel() {
  return (
    <aside className="golden-contact-aside" aria-label="Conheça o atendimento da Golden">
      <div className="golden-contact-brand" aria-label="Golden Contadores">
        <Image src="/logo_only_dourado.svg" alt="" width={174} height={150} />
        <span className="golden-contact-brand-name"><strong>GOLDEN</strong><small>CONTADORES</small></span>
      </div>

      <div className="golden-contact-aside-copy">
        <p className="golden-contact-aside-kicker">Parcerias feitas com propósito</p>
        <h2>Grandes parcerias começam com uma conversa.</h2>
        <p>Estamos prontos para conhecer sua empresa e entender como podemos ajudar.</p>
      </div>

      <ul className="golden-contact-benefits">
        <li>
          <SiteIcon name="user-round" size={20} />
          <span>Atendimento humano</span>
        </li>
        <li>
          <SiteIcon name="shield-check" size={20} />
          <span>Orientação especializada</span>
        </li>
        <li>
          <SiteIcon name="message-circle" size={20} />
          <span>Conversa sem compromisso</span>
        </li>
      </ul>
    </aside>
  );
}

function ConfirmationMark() {
  return (
    <svg className="golden-contact-confirmation-mark" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="32" r="27" />
      <path d="m19 32 8.5 8.5L45 23" />
      <path className="golden-contact-confirmation-accent" d="m11 12 2 2m38 36 2 2M50 13l2-2" />
    </svg>
  );
}

function WhatsAppShortcut({ hidden }: { hidden: boolean }) {
  const [contactAreaVisible, setContactAreaVisible] = useState(false);
  const [entering, setEntering] = useState(true);

  useEffect(() => {
    const entryTimer = window.setTimeout(() => setEntering(false), 420);
    const occupiedAreas = Array.from(document.querySelectorAll<HTMLElement>(
      ".golden-contact, .golden-footer--golden"
    ));
    if (!occupiedAreas.length || !("IntersectionObserver" in window)) {
      return () => window.clearTimeout(entryTimer);
    }

    const visibleAreas = new Set<Element>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) visibleAreas.add(entry.target);
        else visibleAreas.delete(entry.target);
      }
      setContactAreaVisible(visibleAreas.size > 0);
    }, { threshold: 0.01 });
    occupiedAreas.forEach((area) => observer.observe(area));
    return () => {
      observer.disconnect();
      window.clearTimeout(entryTimer);
    };
  }, []);

  return (
    <aside aria-label="Contato rápido" hidden={hidden || contactAreaVisible}>
      <a
        className={`golden-whatsapp-shortcut${entering ? " is-entering" : ""}`}
        href={institutionalLinks.whatsapp}
        target="_blank"
        rel="noreferrer noopener"
        aria-label="Conversar com a Golden pelo WhatsApp (abre em nova aba)"
        data-analytics-event="whatsapp_click"
        data-analytics-source-section="floating_whatsapp"
        data-analytics-cta-location="floating_whatsapp"
      >
        <Image src="/brand/whatsapp-mark-white.svg" alt="" width={30} height={30} />
      </a>
    </aside>
  );
}

export function ContactDialog() {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const nameRef = useRef<HTMLInputElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const widgetContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileLifecycleRef = useRef<TurnstileWidgetController | null>(null);
  const pendingRequestRef = useRef(false);
  const intentContextRef = useRef<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);
  const contactConfigurationRef = useRef<ContactPublicConfiguration | null>(null);
  const contactConfigurationRequestRef = useRef<Promise<ContactPublicConfiguration> | null>(null);
  const pendingSuccessWhileClosedRef = useRef(false);
  const fieldsRef = useRef<ContactFields>(emptyFields);

  const [isOpen, setIsOpen] = useState(false);
  const [origin, setOrigin] = useState<ContactOrigin>("header");
  const [categoryId, setCategoryId] = useState<SolutionCategoryId | undefined>();
  const [fields, setFields] = useState<ContactFields>(emptyFields);
  const [errors, setErrors] = useState<ContactErrors>({});
  const [submission, setSubmission] = useState<SubmissionState>("idle");
  const [availability, setAvailability] = useState<ContactAvailability>("loading");
  const [siteKey, setSiteKey] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileState, setTurnstileState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [turnstileRetry, setTurnstileRetry] = useState(0);
  const [challengeMessage, setChallengeMessage] = useState("");
  const [submissionMessage, setSubmissionMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");

  const handleTurnstileLoading = useCallback(() => {
    setTurnstileToken("");
    setChallengeMessage("");
    setTurnstileState("loading");
  }, []);

  const handleTurnstileReady = useCallback(() => {
    setTurnstileState("ready");
  }, []);

  const handleTurnstileToken = useCallback((token: string) => {
    setTurnstileToken(token);
    setChallengeMessage("");
    setTurnstileState("ready");
  }, []);

  const handleTurnstileExpired = useCallback(() => {
    setTurnstileToken("");
    setTurnstileState("ready");
    setChallengeMessage("A verificação expirou. Conclua-a novamente para continuar.");
  }, []);

  const handleTurnstileError = useCallback(() => {
    setTurnstileToken("");
    setTurnstileState("error");
    setChallengeMessage("Não foi possível carregar a verificação. Tente novamente ou fale com nossa equipe pelo WhatsApp.");
  }, []);

  const setIntentKey = useCallback((key: string | null) => {
    idempotencyKeyRef.current = key;
    setIdempotencyKey(key);
  }, []);

  const loadConfiguration = useCallback(async () => {
    if (contactConfigurationRef.current) return contactConfigurationRef.current;
    if (!contactConfigurationRequestRef.current) {
      contactConfigurationRequestRef.current = readContactPublicConfiguration();
    }
    const config = await contactConfigurationRequestRef.current;
    contactConfigurationRef.current = config;
    setAvailability(config.available ? "available" : "unavailable");
    if (config.available) setSiteKey(config.siteKey);
    return config;
  }, []);

  const openDialog = useCallback((request: ContactOpenRequest) => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (pendingRequestRef.current) {
      openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : openerRef.current;
      window.requestAnimationFrame(() => {
        if (!dialog.open) {
          dialog.showModal();
          recordContactOpen(request);
        }
        setIsOpen(true);
      });
      return;
    }

    const reasonId = request.reasonId ?? (request.serviceId ? "service:" + request.serviceId : "");
    const nextContext = JSON.stringify([
      request.origin,
      request.categoryId ?? null,
      request.serviceId ?? null,
      reasonId
    ]);
    const sameContext = intentContextRef.current === nextContext;
    const keepPendingSuccess = sameContext && pendingSuccessWhileClosedRef.current;
    const keepCurrentIntent = (sameContext && submission !== "success") || keepPendingSuccess;

    openerRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    if (!keepCurrentIntent) {
      intentContextRef.current = nextContext;
      setOrigin(request.origin);
      setCategoryId(request.categoryId);
      fieldsRef.current = { ...emptyFields, reasonId };
      setFields(fieldsRef.current);
      setErrors({});
      setIntentKey(null);
      setSubmission("idle");
      setSubmissionMessage("");
      setTurnstileToken("");
      setChallengeMessage("");
      setHoneypot("");
      pendingSuccessWhileClosedRef.current = false;
      setTurnstileRetry((value) => value + 1);
    }
    if (contactConfigurationRef.current) {
      const config = contactConfigurationRef.current;
      setAvailability(config.available ? "available" : "unavailable");
      if (config.available) setSiteKey(config.siteKey);
    } else {
      setAvailability("loading");
      void loadConfiguration();
    }

    window.requestAnimationFrame(() => {
      if (!dialog.open) {
        dialog.showModal();
        recordContactOpen(request);
      }
      setIsOpen(true);
      headingRef.current?.focus({ preventScroll: true });
    });
  }, [loadConfiguration, setIntentKey, submission]);

  useEffect(() => {
    const handleOpen = (event: Event) => {
      const request = (event as CustomEvent<ContactOpenRequest>).detail;
      if (request) openDialog(request);
    };
    window.addEventListener(CONTACT_DIALOG_OPEN_EVENT, handleOpen);
    return () => window.removeEventListener(CONTACT_DIALOG_OPEN_EVENT, handleOpen);
  }, [openDialog]);

  useEffect(() => {
    if (!isOpen) return;

    const body = document.body;
    const root = document.documentElement;
    const previousOverflow = body.style.overflow;
    const previousPaddingRight = body.style.paddingRight;
    const previousRootOverflow = root.style.overflow;
    const previousScrollbarGutter = root.style.scrollbarGutter;
    const scrollbarWidth = window.innerWidth - root.clientWidth;
    const computedPadding = Number.parseFloat(window.getComputedStyle(body).paddingRight) || 0;

    root.style.scrollbarGutter = "stable";
    root.style.overflow = "hidden";
    body.style.overflow = "hidden";
    if (scrollbarWidth > 0 && !CSS.supports("scrollbar-gutter: stable")) {
      body.style.paddingRight = String(computedPadding + scrollbarWidth) + "px";
    }

    return () => {
      body.style.overflow = previousOverflow;
      body.style.paddingRight = previousPaddingRight;
      root.style.overflow = previousRootOverflow;
      root.style.scrollbarGutter = previousScrollbarGutter;
    };
  }, [isOpen]);

  const closeDialog = useCallback(() => {
    if (dialogRef.current?.open) dialogRef.current.close();
  }, []);

  function handleDialogClose() {
    if (dialogRef.current?.open) return;

    try {
      turnstileLifecycleRef.current?.remove();
    } catch {
      // Closing the dialog must remain available if Cloudflare has already removed the widget.
    }
    turnstileLifecycleRef.current = null;
    setTurnstileToken("");
    setTurnstileState("idle");
    setChallengeMessage("");
    setIsOpen(false);
    const opener = openerRef.current;
    openerRef.current = null;
    window.requestAnimationFrame(() => {
      if (opener?.isConnected && !opener.hasAttribute("disabled")) {
        opener.focus({ preventScroll: true });
      }
    });
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) closeDialog();
  }

  function updateField(field: keyof ContactFields, value: string) {
    const current = fieldsRef.current;
    if (current[field] === value) return;
    const next = { ...current, [field]: value };
    fieldsRef.current = next;
    setFields(next);
    setIntentKey(null);
    if (turnstileToken) resetTurnstile();
    setErrors((previous) => previous[field] ? { ...previous, [field]: undefined } : previous);
    setSubmissionMessage("");
    if (submission === "error") setSubmission("idle");
  }

  function handlePhoneChange(event: ChangeEvent<HTMLInputElement>) {
    updateField("whatsapp", formatBrazilianPhone(event.currentTarget.value));
  }

  function resetTurnstile() {
    setTurnstileToken("");
    setChallengeMessage("");
    const widget = turnstileLifecycleRef.current;
    if (!widget) {
      setTurnstileState("idle");
      return;
    }

    try {
      widget.reset();
      setTurnstileState("ready");
    } catch {
      handleTurnstileError();
    }
  }

  function retryTurnstile() {
    setTurnstileToken("");
    setChallengeMessage("");
    const widget = turnstileLifecycleRef.current;
    if (widget) {
      setTurnstileState("ready");
      try {
        widget.reset();
        return;
      } catch {
        // Recreate the widget below if Cloudflare cannot reset this instance.
      }
    }
    setTurnstileState("loading");
    setTurnstileRetry((value) => value + 1);
  }

  function startAnotherRequest() {
    const next = { ...emptyFields, reasonId: fieldsRef.current.reasonId };
    fieldsRef.current = next;
    setFields(next);
    setErrors({});
    setIntentKey(null);
    setSubmission("idle");
    setSubmissionMessage("");
    setTurnstileToken("");
    setChallengeMessage("");
      setHoneypot("");
    pendingSuccessWhileClosedRef.current = false;
    resetTurnstile();
    window.requestAnimationFrame(() => nameRef.current?.focus({ preventScroll: true }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRequestRef.current || availability !== "available" || submission === "processing") return;

    const currentFields = fieldsRef.current;
    const nextErrors = validateFields(currentFields, origin);
    setErrors(nextErrors);
    setSubmissionMessage("");

    const firstInvalid = (Object.keys(fieldLabels) as Array<keyof ContactFields>)
      .find((field) => nextErrors[field]);
    if (firstInvalid) {
      document.getElementById("golden-contact-" + firstInvalid)?.focus();
      return;
    }

    const whatsapp = normalizeBrazilianPhone(currentFields.whatsapp);
    if (!whatsapp) {
      setErrors({ whatsapp: "Informe um número com DDD e telefone válidos." });
      document.getElementById("golden-contact-whatsapp")?.focus();
      return;
    }
    if (!turnstileToken) {
      setChallengeMessage("Conclua a verificação de segurança para continuar.");
      widgetContainerRef.current?.scrollIntoView({ block: "nearest" });
      return;
    }

    const serviceId = currentFields.reasonId.startsWith("service:")
      ? currentFields.reasonId.slice("service:".length)
      : undefined;
    const payload = {
      name: currentFields.name.trim(),
      whatsapp,
      email: currentFields.email.trim(),
      reasonId: currentFields.reasonId,
      notes: currentFields.notes,
      origin,
      ...(serviceId && isServiceId(serviceId) ? { serviceId } : {})
    };
    const submissionKey = idempotencyKeyRef.current ?? crypto.randomUUID();
    setIntentKey(submissionKey);
    pendingRequestRef.current = true;
    setSubmission("processing");

    try {
      await submitContactRequest(payload, submissionKey, turnstileToken, honeypot);
      const analyticsServiceId = serviceId && isServiceId(serviceId) ? serviceId : undefined;
      try {
        trackSuccessfulLead(
          submissionKey,
          contactAnalyticsContext(origin, categoryId, analyticsServiceId),
        );
      } catch {
        // Analytics failures must not turn an accepted contact request into an error.
      }
      setSubmission("success");
      setSubmissionMessage("");
      setErrors({});
      setIntentKey(null);
      setTurnstileToken("");
      resetTurnstile();
      pendingSuccessWhileClosedRef.current = !dialogRef.current?.open;
      fieldsRef.current = { ...emptyFields, reasonId: currentFields.reasonId };
      setFields(fieldsRef.current);
    } catch (error) {
      setSubmission("error");
      resetTurnstile();
      if (error instanceof ContactSubmissionError) {
        const allowedKeys = new Set(Object.keys(fieldLabels));
        const nextFieldErrors: ContactErrors = {};
        for (const [field, message] of Object.entries(error.fields)) {
          if (allowedKeys.has(field)) nextFieldErrors[field as keyof ContactFields] = message;
        }
        setErrors(nextFieldErrors);
        const firstInvalid = (Object.keys(fieldLabels) as Array<keyof ContactFields>)
          .find((field) => nextFieldErrors[field]);
        if (firstInvalid && dialogRef.current?.open) {
          document.getElementById("golden-contact-" + firstInvalid)?.focus();
        }

        if (error.code === "RATE_LIMITED") {
          setSubmissionMessage("Muitas tentativas foram realizadas. Tente novamente mais tarde.");
        } else if (error.code === "CHALLENGE_REJECTED" || error.code === "CHALLENGE_REQUIRED") {
          setSubmissionMessage("A verificação expirou ou não foi concluída. Tente novamente.");
          setChallengeMessage("Conclua novamente a verificação para enviar sua solicitação.");
        } else if (error.code === "IDEMPOTENCY_CONFLICT") {
          setSubmissionMessage("Esta tentativa está associada a outros dados. Revise os campos e tente novamente.");
        } else {
          setSubmissionMessage("Não foi possível concluir sua solicitação agora. Tente novamente ou fale com nossa equipe pelo WhatsApp.");
        }
      } else {
        setSubmissionMessage("Não foi possível concluir sua solicitação agora. Tente novamente ou fale com nossa equipe pelo WhatsApp.");
      }
    } finally {
      pendingRequestRef.current = false;
    }
  }

  const hasFieldError = Object.keys(errors).some((field) => Boolean(errors[field as keyof ContactFields]));
  const dialogTitle = submission === "success"
    ? "golden-contact-success-title"
    : availability === "unavailable"
      ? "golden-contact-unavailable-title"
      : availability === "loading"
        ? "golden-contact-loading-title"
        : "golden-contact-title";

  return (
    <>
      <WhatsAppShortcut hidden={isOpen} />
      <dialog
        ref={dialogRef}
        className="golden-contact-dialog"
        aria-labelledby={dialogTitle}
        aria-describedby={availability === "available" && submission !== "success" ? "golden-contact-description" : undefined}
        onClose={handleDialogClose}
        onClick={handleBackdropClick}
      >
        <div className="golden-contact-layout">
          <ContactSidePanel />

          <div className="golden-contact-form-panel">
            <button className="golden-contact-close" type="button" aria-label="Fechar formulário de contato" onClick={closeDialog}>
              <SiteIcon name="close" size={18} />
            </button>

            <div className="golden-contact-mobile-brand" aria-label="Golden Contadores">
              <Image src="/logo_only_dourado.svg" alt="" width={174} height={150} />
              <span><strong>GOLDEN</strong><small>CONTADORES</small></span>
            </div>

            {submission === "success" ? (
              <section className="golden-contact-confirmation" aria-labelledby="golden-contact-success-title" role="status">
                <ConfirmationMark />
                <p className="golden-contact-kicker">Solicitação registrada</p>
                <h2 id="golden-contact-success-title" ref={headingRef} tabIndex={-1}>Recebemos sua solicitação.</h2>
                <p>Recebemos sua solicitação! Nossa equipe entrará em contato com você em breve.</p>
                <button className="golden-contact-confirmation-action" type="button" onClick={startAnotherRequest}>
                  Fazer outra solicitação <SiteIcon name="arrow-right" className="golden-icon-arrow" />
                </button>
              </section>
            ) : availability === "unavailable" ? (
              <section className="golden-contact-unavailable" aria-labelledby="golden-contact-unavailable-title" role="status">
                <p className="golden-contact-kicker">Vamos conversar</p>
                <h2 id="golden-contact-unavailable-title" ref={headingRef} tabIndex={-1}>Fale com a nossa equipe.</h2>
                <p>Este canal está temporariamente indisponível. Nossa equipe continua disponível pelo WhatsApp.</p>
                <a
                  className="golden-contact-whatsapp-action"
                  href={institutionalLinks.whatsapp}
                  target="_blank"
                  rel="noreferrer noopener"
                  data-analytics-event="whatsapp_click"
                  data-analytics-source-section="contact_dialog"
                  data-analytics-cta-location="contact_dialog"
                >
                  Falar pelo WhatsApp <SiteIcon name="arrow-right" className="golden-icon-arrow" />
                </a>
              </section>
            ) : availability === "loading" ? (
              <section className="golden-contact-loading" aria-labelledby="golden-contact-loading-title" role="status" aria-live="polite">
                <p className="golden-contact-kicker">Vamos conversar</p>
                <h2 id="golden-contact-loading-title" ref={headingRef} tabIndex={-1}>Fale com um especialista.</h2>
                <p>Estamos preparando este canal de atendimento.</p>
              </section>
            ) : (
              <>
                <div className="golden-contact-form-heading">
                  <p className="golden-contact-kicker">Vamos conversar</p>
                  <h2 id="golden-contact-title" ref={headingRef} tabIndex={-1}>Fale com um especialista.</h2>
                  <p id="golden-contact-description">Conte um pouco sobre você. Nossa equipe entrará em contato para entender suas necessidades.</p>
                </div>

                <form className="golden-contact-form" method="post" noValidate onSubmit={handleSubmit} aria-busy={submission === "processing"}>
                  <p className="golden-contact-visually-hidden" role="status" aria-live="polite">
                    {submission === "processing" ? "Enviando sua solicitação." : ""}
                  </p>
                  {hasFieldError ? <p className="golden-contact-error-summary" role="alert">Revise os campos indicados abaixo.</p> : null}

                  <div className="golden-contact-field">
                    <label htmlFor="golden-contact-name">Nome completo <span aria-hidden="true">*</span></label>
                    <input
                      ref={nameRef}
                      id="golden-contact-name"
                      name="name"
                      type="text"
                      autoComplete="name"
                      maxLength={120}
                      required
                      value={fields.name}
                      aria-invalid={Boolean(errors.name)}
                      aria-describedby={errors.name ? "golden-contact-name-error" : undefined}
                      disabled={submission === "processing"}
                      onChange={(event) => updateField("name", event.currentTarget.value)}
                    />
                    {errors.name ? <span className="golden-contact-field-error" id="golden-contact-name-error">{errors.name}</span> : null}
                  </div>

                  <div className="golden-contact-field-row">
                    <div className="golden-contact-field">
                      <label htmlFor="golden-contact-whatsapp">WhatsApp <span aria-hidden="true">*</span></label>
                      <input
                        id="golden-contact-whatsapp"
                        name="whatsapp"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel-national"
                        placeholder="(00) 00000-0000"
                        maxLength={16}
                        required
                        value={fields.whatsapp}
                        aria-invalid={Boolean(errors.whatsapp)}
                        aria-describedby={errors.whatsapp ? "golden-contact-whatsapp-error" : undefined}
                        disabled={submission === "processing"}
                        onChange={handlePhoneChange}
                      />
                      {errors.whatsapp ? <span className="golden-contact-field-error" id="golden-contact-whatsapp-error">{errors.whatsapp}</span> : null}
                    </div>

                    <div className="golden-contact-field">
                      <label htmlFor="golden-contact-email">E-mail <span className="golden-contact-optional">opcional</span></label>
                      <input
                        id="golden-contact-email"
                        name="email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        maxLength={160}
                        value={fields.email}
                        aria-invalid={Boolean(errors.email)}
                        aria-describedby={errors.email ? "golden-contact-email-error" : undefined}
                        disabled={submission === "processing"}
                        onChange={(event) => updateField("email", event.currentTarget.value)}
                      />
                      {errors.email ? <span className="golden-contact-field-error" id="golden-contact-email-error">{errors.email}</span> : null}
                    </div>
                  </div>

                  <div className="golden-contact-field">
                    <label htmlFor="golden-contact-reason">Como podemos ajudar? <span aria-hidden="true">*</span></label>
                    <select
                      id="golden-contact-reason"
                      name="reasonId"
                      required
                      value={fields.reasonId}
                      aria-invalid={Boolean(errors.reasonId)}
                      aria-describedby={errors.reasonId ? "golden-contact-reason-error" : undefined}
                      disabled={submission === "processing"}
                      onChange={(event) => updateField("reasonId", event.currentTarget.value)}
                    >
                      <option value="">Selecione um assunto</option>
                      <optgroup label="Assuntos gerais">
                        {generalContactReasons.map((reason) => <option key={reason.value} value={reason.value}>{reason.label}</option>)}
                      </optgroup>
                      <optgroup label="Soluções contábeis">
                        {contactServiceReasons.map((reason) => <option key={reason.value} value={reason.value}>{reason.label}</option>)}
                      </optgroup>
                    </select>
                    {errors.reasonId ? <span className="golden-contact-field-error" id="golden-contact-reason-error">{errors.reasonId}</span> : null}
                  </div>

                  <div className="golden-contact-field">
                    <label htmlFor="golden-contact-notes">Conte um pouco mais <span className="golden-contact-optional">opcional</span></label>
                    <textarea
                      id="golden-contact-notes"
                      name="notes"
                      rows={2}
                      maxLength={600}
                      placeholder="Compartilhe apenas o que for importante para esta conversa."
                      value={fields.notes}
                      aria-invalid={Boolean(errors.notes)}
                      aria-describedby={errors.notes ? "golden-contact-notes-error" : "golden-contact-notes-count"}
                      disabled={submission === "processing"}
                      onChange={(event) => updateField("notes", event.currentTarget.value)}
                    />
                    {errors.notes ? <span className="golden-contact-field-error" id="golden-contact-notes-error">{errors.notes}</span> : null}
                    <span className="golden-contact-character-count" id="golden-contact-notes-count">{fields.notes.length}/600</span>
                  </div>

                  <div className="golden-contact-honeypot" aria-hidden="true">
                    <label htmlFor="golden-contact-website">Company website</label>
                    <input
                      id="golden-contact-website"
                      name="company_website"
                      type="text"
                      autoComplete="off"
                      tabIndex={-1}
                      aria-hidden="true"
                      value={honeypot}
                      onChange={(event) => setHoneypot(event.currentTarget.value)}
                    />
                  </div>

                  <div className="golden-contact-security">
                    <div
                      ref={widgetContainerRef}
                      className="golden-contact-turnstile"
                      aria-label="Verificação de segurança"
                      aria-describedby={challengeMessage ? "golden-contact-challenge-message" : undefined}
                    >
                      <TurnstileChallenge
                        active={isOpen}
                        siteKey={siteKey}
                        retry={turnstileRetry}
                        containerRef={widgetContainerRef}
                        lifecycleRef={turnstileLifecycleRef}
                        onLoading={handleTurnstileLoading}
                        onReady={handleTurnstileReady}
                        onToken={handleTurnstileToken}
                        onExpired={handleTurnstileExpired}
                        onError={handleTurnstileError}
                      />
                    </div>
                    <p className="golden-contact-challenge-status" id="golden-contact-challenge-message" role={challengeMessage ? "alert" : "status"} aria-live="polite">
                      {challengeMessage || (turnstileState === "loading" ? "Carregando verificação…" : turnstileToken ? "Verificação concluída." : "Conclua a verificação para continuar.")}
                    </p>
                    {turnstileState === "error" ? (
                      <button className="golden-contact-retry-challenge" type="button" onClick={retryTurnstile}>
                        Tentar carregar a verificação novamente
                      </button>
                    ) : null}
                  </div>

                  {submissionMessage ? <p className="golden-contact-submit-message" role="alert">{submissionMessage}</p> : null}

                  <button
                    className="golden-contact-submit"
                    type="submit"
                    disabled={submission === "processing" || turnstileState !== "ready" || !turnstileToken}
                  >
                    {submission === "processing" ? "Enviando solicitação…" : submission === "error" ? "Tentar novamente" : "Enviar solicitação"}
                    {submission !== "processing" ? <SiteIcon name="arrow-right" className="golden-icon-arrow" /> : null}
                  </button>
                  <p className="golden-contact-privacy">Se preferir, fale diretamente com a nossa equipe pelo WhatsApp.</p>
                </form>
              </>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
