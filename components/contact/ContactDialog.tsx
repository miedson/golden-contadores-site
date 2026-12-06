"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type MouseEvent } from "react";
import { institutionalLinks } from "@/components/site-data";
import {
  CONTACT_DIALOG_OPEN_EVENT,
  submitContactRequestDemo,
  type ContactOpenRequest,
  type ContactOrigin
} from "./contact-flow";
import {
  contactServiceReasons,
  generalContactReasons,
  isServiceId,
  type SolutionCategoryId
} from "@/components/solutions/solution-data";
import { SiteIcon } from "@/components/icons/SiteIcon";

type ContactFields = {
  name: string;
  whatsapp: string;
  email: string;
  reasonId: string;
  notes: string;
};

type ContactErrors = Partial<Record<keyof ContactFields, string>>;
type SubmissionState = "idle" | "processing" | "demo" | "unavailable" | "error";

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

function nationalPhoneDigits(value: string) {
  let digits = value.replace(/\D/g, "");
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) {
    digits = digits.slice(2);
  }
  return digits.slice(0, 11);
}

function formatBrazilianPhone(value: string) {
  const digits = nationalPhoneDigits(value);
  if (!digits) return "";

  const area = digits.slice(0, 2);
  const number = digits.slice(2);
  if (digits.length <= 2) return `(${area}`;
  if (number.length <= 4) return `(${area}) ${number}`;

  const split = number.length - 4;
  return `(${area}) ${number.slice(0, split)}-${number.slice(split)}`;
}

function normalizeBrazilianPhone(value: string) {
  const digits = nationalPhoneDigits(value);
  return digits.length === 10 || digits.length === 11 ? `+55${digits}` : "";
}

function validateFields(fields: ContactFields): ContactErrors {
  const errors: ContactErrors = {};
  const name = fields.name.trim();
  if (name.length < 2 || !/^[\p{L}\p{M}][\p{L}\p{M}'’.-]*(?:[ \t]+[\p{L}\p{M}'’.-]+)*$/u.test(name)) {
    errors.name = "Informe seu nome completo.";
  }

  const phone = nationalPhoneDigits(fields.whatsapp);
  if ((phone.length !== 10 && phone.length !== 11) || Number(phone.slice(0, 2)) < 11) {
    errors.whatsapp = "Informe um número com DDD e telefone válidos.";
  }

  if (fields.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(fields.email.trim())) {
    errors.email = "Confira o formato do e-mail ou deixe o campo vazio.";
  }

  const reasonIsValid =
    generalContactReasons.some((reason) => reason.value === fields.reasonId) ||
    contactServiceReasons.some((reason) => reason.value === fields.reasonId);
  if (!reasonIsValid) errors.reasonId = "Selecione como podemos ajudar.";

  return errors;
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
    <a
      className={`golden-whatsapp-shortcut${entering ? " is-entering" : ""}`}
      href={institutionalLinks.whatsapp}
      target="_blank"
      rel="noreferrer noopener"
      aria-label="Conversar com a Golden pelo WhatsApp (abre em nova aba)"
      hidden={hidden || contactAreaVisible}
    >
      <Image src="/brand/whatsapp-mark-white.svg" alt="" width={30} height={30} />
    </a>
  );
}

export function ContactDialog() {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const nameRef = useRef<HTMLInputElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const isSubmittingRef = useRef(false);
  const [isOpen, setIsOpen] = useState(false);
  const [origin, setOrigin] = useState<ContactOrigin>("header");
  const [categoryId, setCategoryId] = useState<SolutionCategoryId | undefined>();
  const [fields, setFields] = useState<ContactFields>(emptyFields);
  const [errors, setErrors] = useState<ContactErrors>({});
  const [submission, setSubmission] = useState<SubmissionState>("idle");
  const demoEnabled = process.env.NODE_ENV !== "production";

  const openDialog = useCallback((request: ContactOpenRequest) => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    openerRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    setOrigin(request.origin);
    setCategoryId(request.categoryId);
    const reasonId = request.reasonId ?? (request.serviceId ? `service:${request.serviceId}` : "");
    setFields({ ...emptyFields, reasonId });
    setErrors({});
    setSubmission("idle");
    isSubmittingRef.current = false;

    window.requestAnimationFrame(() => {
      if (!dialog.open) dialog.showModal();
      setIsOpen(true);
      nameRef.current?.focus({ preventScroll: true });
    });
  }, []);

  useEffect(() => {
    const handleOpen = (event: Event) => {
      const request = (event as CustomEvent<ContactOpenRequest>).detail;
      if (!request) return;
      openDialog(request);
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
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    const computedPadding = Number.parseFloat(window.getComputedStyle(body).paddingRight) || 0;

    root.style.scrollbarGutter = "stable";
    root.style.overflow = "hidden";
    body.style.overflow = "hidden";
    if (scrollbarWidth > 0 && !CSS.supports("scrollbar-gutter: stable")) {
      body.style.paddingRight = `${computedPadding + scrollbarWidth}px`;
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
    setIsOpen(false);
    setFields(emptyFields);
    setCategoryId(undefined);
    setErrors({});
    setSubmission("idle");
    isSubmittingRef.current = false;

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
    setFields((current) => ({ ...current, [field]: value }));
    setErrors((current) => current[field] ? { ...current, [field]: undefined } : current);
    if (submission === "error" || submission === "unavailable") setSubmission("idle");
  }

  function handlePhoneChange(event: ChangeEvent<HTMLInputElement>) {
    updateField("whatsapp", formatBrazilianPhone(event.currentTarget.value));
  }

  function startAnotherRequest() {
    setFields({ ...emptyFields, reasonId: fields.reasonId });
    setErrors({});
    setSubmission("idle");
    window.requestAnimationFrame(() => nameRef.current?.focus({ preventScroll: true }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmittingRef.current || submission === "processing" || !demoEnabled) return;

    const nextErrors = validateFields(fields);
    setErrors(nextErrors);
    setSubmission("idle");

    const firstInvalid = (Object.keys(fieldLabels) as Array<keyof ContactFields>)
      .find((field) => nextErrors[field]);
    if (firstInvalid) {
      document.getElementById(`golden-contact-${firstInvalid}`)?.focus();
      return;
    }

    const whatsapp = normalizeBrazilianPhone(fields.whatsapp);
    if (!whatsapp) {
      setErrors({ whatsapp: "Informe um número com DDD e telefone válidos." });
      document.getElementById("golden-contact-whatsapp")?.focus();
      return;
    }

    const serviceId = fields.reasonId.startsWith("service:")
      ? fields.reasonId.slice("service:".length)
      : undefined;
    const payload = {
      name: fields.name.trim(),
      whatsapp,
      email: fields.email.trim(),
      reasonId: fields.reasonId,
      notes: fields.notes.trim(),
      origin,
      ...(categoryId ? { categoryId } : {}),
      ...(serviceId && isServiceId(serviceId) ? { serviceId } : {})
    };

    isSubmittingRef.current = true;
    setSubmission("processing");
    try {
      const result = await submitContactRequestDemo(payload, demoEnabled);
      setFields({ ...emptyFields, reasonId: fields.reasonId });
      setErrors({});
      setSubmission(result);
    } catch {
      setSubmission("error");
    } finally {
      isSubmittingRef.current = false;
    }
  }

  const hasFieldError = Object.keys(errors).length > 0;

  return (
    <>
      <WhatsAppShortcut hidden={isOpen} />
      <dialog
        ref={dialogRef}
        className="golden-contact-dialog"
        aria-labelledby={submission === "demo" ? "golden-contact-confirmation-title" : "golden-contact-title"}
        aria-describedby={submission === "demo" ? undefined : "golden-contact-description"}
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

            {submission === "demo" ? (
              <section className="golden-contact-confirmation" aria-labelledby="golden-contact-confirmation-title" role="status">
                <ConfirmationMark />
                <p className="golden-contact-kicker">Prévia de confirmação</p>
                <h2 id="golden-contact-confirmation-title">Vamos conversar!</h2>
                <p>A confirmação visual da solicitação está pronta.</p>
                <p className="golden-contact-demo-notice">
                  Demonstração concluída. Nenhuma informação foi enviada, salva ou registrada.
                </p>
                <button className="golden-contact-confirmation-action" type="button" onClick={startAnotherRequest}>
                  Fazer outra solicitação <SiteIcon name="arrow-right" className="golden-icon-arrow" />
                </button>
              </section>
            ) : (
              <>
                <div className="golden-contact-form-heading">
                  <p className="golden-contact-kicker">Vamos conversar</p>
                  <h2 id="golden-contact-title">Fale com um especialista.</h2>
                  <p id="golden-contact-description">Conte um pouco sobre você. Nossa equipe entrará em contato para entender suas necessidades.</p>
                </div>

                <p className="golden-contact-production-note" role="status">
                  {demoEnabled
                    ? "Prévia local: não envie dados reais. As informações não são transmitidas, salvas ou registradas."
                    : "Este formulário ainda não está conectado ao atendimento. Nenhuma informação será enviada, salva ou registrada."}
                </p>

                <form className="golden-contact-form" method="dialog" noValidate onSubmit={handleSubmit}>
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
                      onChange={(event) => updateField("notes", event.currentTarget.value)}
                    />
                    <span className="golden-contact-character-count">{fields.notes.length}/600</span>
                  </div>

                  {submission === "error" || submission === "unavailable" ? (
                    <p className="golden-contact-submit-message" role="alert">
                      {submission === "error"
                        ? "Não foi possível concluir a demonstração. Tente novamente."
                        : "Esta demonstração está indisponível neste ambiente. Nenhuma informação foi enviada."}
                    </p>
                  ) : null}

                  <button className="golden-contact-submit" type="submit" disabled={!demoEnabled || submission === "processing"}>
                    {submission === "processing" ? "Preparando demonstração…" : demoEnabled ? "Ver prévia de confirmação" : "Solicitação indisponível"}
                    {demoEnabled && submission !== "processing" ? <SiteIcon name="arrow-right" className="golden-icon-arrow" /> : null}
                  </button>

                </form>
              </>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
