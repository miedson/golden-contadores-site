import assert from "node:assert/strict";
import test from "node:test";
import { renderContactNotificationEmail } from "./contact-notification-template";

const contact = {
  name: "João & <script>alert(1)</script>",
  whatsapp: "+5511987654321",
  email: null,
  subject: "Dúvida <img onerror=alert(1)>",
  service: null,
  source: "contact-section",
  message: "Linha 1\n<img src=x onerror=alert(1)>",
  createdAt: new Date("2026-12-07T15:00:00.000Z")
};

test("notification builds HTML and plain text while escaping visitor content", () => {
  const result = renderContactNotificationEmail(contact);
  assert.match(result.html, /João &amp; &lt;script&gt;/);
  assert.match(result.html, /&lt;img onerror=alert\(1\)&gt;/);
  assert.match(result.html, /https:\/\/wa\.me\/5511987654321/);
  assert.match(result.html, /12:00/); // 15:00 UTC appears as noon in São Paulo.
  assert.match(result.text, /Linha 1\n<img src=x onerror=alert\(1\)>/);
  assert.doesNotMatch(result.html, /<script>alert/);
  assert.match(result.subject, /^Nova solicitação de contato/);
});

test("invalid WhatsApp numbers never become links and optional fields stay readable", () => {
  const result = renderContactNotificationEmail({ ...contact, whatsapp: "javascript:alert(1)", message: null });
  assert.doesNotMatch(result.html, /href="javascript:/);
  assert.doesNotMatch(result.html, /Abrir conversa no WhatsApp/);
  assert.match(result.html, /Não informado/);
  assert.doesNotMatch(result.html, />Mensagem</);
});
