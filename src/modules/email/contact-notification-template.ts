export const CONTACT_NOTIFICATION_TEMPLATE_VERSION = "contact-internal-v1";

export type ContactNotificationData = {
  name: string;
  whatsapp: string;
  email: string | null;
  subject: string;
  service: string | null;
  source: string;
  message: string | null;
  createdAt: Date;
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]!);
}

function paragraph(value: string | null, fallback = "Não informado") {
  return value ? escapeHtml(value).replace(/\r\n?|\n/g, "<br>") : fallback;
}

export function renderContactNotificationEmail(data: ContactNotificationData) {
  const localDate = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo"
  }).format(data.createdAt);
  const normalizedWhatsapp = /^\+55\d{10,11}$/.test(data.whatsapp)
    ? data.whatsapp.slice(1)
    : null;
  const whatsappLink = normalizedWhatsapp
    ? `https://wa.me/${normalizedWhatsapp}`
    : null;
  const sourceLabel = escapeHtml(data.source);
  const html = `<!doctype html>
<html lang="pt-BR">
  <body style="margin:0;padding:24px;background:#f5f6f8;font-family:Arial,Helvetica,sans-serif;color:#263238;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e3e7eb;border-radius:12px;overflow:hidden;">
      <tr><td style="padding:22px 28px;background:#041D42;color:#ffffff;border-bottom:4px solid #A8844F;">
        <div style="font-size:20px;font-weight:700;letter-spacing:.2px;">Golden Contadores</div>
        <div style="margin-top:5px;color:#e6edf7;font-size:12px;">Notificação do site institucional</div>
      </td></tr>
      <tr><td style="padding:26px 28px 10px;">
        <h1 style="margin:0;color:#041D42;font-size:23px;line-height:1.3;">Nova solicitação de contato</h1>
        <p style="margin:9px 0 0;color:#66727b;font-size:14px;line-height:1.5;">Recebida em ${escapeHtml(localDate)} (horário de Brasília).</p>
      </td></tr>
      <tr><td style="padding:12px 28px 24px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:14px;line-height:1.5;">
          <tr><td style="padding:11px 0;border-bottom:1px solid #edf0f2;color:#66727b;width:150px;">Nome</td><td style="padding:11px 0;border-bottom:1px solid #edf0f2;color:#263238;font-weight:600;">${paragraph(data.name)}</td></tr>
          <tr><td style="padding:11px 0;border-bottom:1px solid #edf0f2;color:#66727b;">WhatsApp</td><td style="padding:11px 0;border-bottom:1px solid #edf0f2;">${escapeHtml(data.whatsapp)}</td></tr>
          <tr><td style="padding:11px 0;border-bottom:1px solid #edf0f2;color:#66727b;">E-mail</td><td style="padding:11px 0;border-bottom:1px solid #edf0f2;">${paragraph(data.email)}</td></tr>
          <tr><td style="padding:11px 0;border-bottom:1px solid #edf0f2;color:#66727b;">Assunto</td><td style="padding:11px 0;border-bottom:1px solid #edf0f2;">${paragraph(data.subject)}</td></tr>
          <tr><td style="padding:11px 0;border-bottom:1px solid #edf0f2;color:#66727b;">Serviço</td><td style="padding:11px 0;border-bottom:1px solid #edf0f2;">${paragraph(data.service)}</td></tr>
          <tr><td style="padding:11px 0;border-bottom:1px solid #edf0f2;color:#66727b;">Origem</td><td style="padding:11px 0;border-bottom:1px solid #edf0f2;">${sourceLabel}</td></tr>
        </table>
        ${data.message ? `<div style="margin-top:22px;padding:16px 18px;background:#FFF8E5;border-left:3px solid #A8844F;border-radius:4px;"><div style="margin-bottom:8px;color:#69481D;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.5px;">Mensagem</div><div style="font-size:14px;line-height:1.65;overflow-wrap:anywhere;">${paragraph(data.message)}</div></div>` : ""}
        ${whatsappLink ? `<p style="margin:24px 0 4px;"><a href="${whatsappLink}" style="display:inline-block;padding:11px 17px;background:#041D42;border-radius:8px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;">Abrir conversa no WhatsApp</a></p>` : ""}
      </td></tr>
      <tr><td style="padding:15px 28px;border-top:1px solid #edf0f2;color:#808A8E;font-size:11px;line-height:1.5;">Mensagem interna gerada pelo formulário do site Golden Contadores.</td></tr>
    </table>
  </body>
</html>`;
  const text = [
    "GOLDEN CONTADORES — Notificação do site institucional",
    "Nova solicitação de contato",
    `Recebida em ${localDate} (horário de Brasília).`,
    "",
    `Nome: ${data.name}`,
    `WhatsApp: ${data.whatsapp}`,
    `E-mail: ${data.email ?? "Não informado"}`,
    `Assunto: ${data.subject}`,
    `Serviço: ${data.service ?? "Não informado"}`,
    `Origem: ${data.source}`,
    ...(data.message ? ["", "Mensagem:", data.message] : []),
    ...(whatsappLink ? ["", `WhatsApp: ${whatsappLink}`] : []),
    "",
    "Mensagem interna gerada pelo formulário do site Golden Contadores."
  ].join("\n");

  return {
    subject: "Nova solicitação de contato — Golden Contadores",
    html,
    text
  };
}
