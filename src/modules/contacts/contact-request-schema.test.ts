import assert from "node:assert/strict";
import test from "node:test";
import {
  contactRequestInputSchema,
  normalizeBrazilianPhone
} from "./contact-request-schema";

const validContact = {
  name: "  João D’Ávila  ",
  whatsapp: "(98) 98123-4567",
  email: "  JOAO@Example.com  ",
  reasonId: "service:tax-analysis",
  serviceId: "tax-analysis",
  notes: "  Gostaria de conversar sobre a empresa.  ",
  origin: "solution"
};

test("normalizes the approved form contract and maps the selected catalog entry", () => {
  const result = contactRequestInputSchema.parse(validContact);

  assert.deepEqual(result, {
    name: "João D’Ávila",
    whatsapp: "+5598981234567",
    email: "JOAO@example.com",
    subject: "Análise Fiscal",
    message: "Gostaria de conversar sobre a empresa.",
    source: "solution",
    service: "tax-analysis"
  });
});

test("keeps email and message optional and preserves Unicode names", () => {
  const result = contactRequestInputSchema.parse({
    name: "  Luísa Maria  ",
    whatsapp: "5598981234567",
    reasonId: "topic:other",
    origin: "header"
  });

  assert.equal(result.name, "Luísa Maria");
  assert.equal(result.whatsapp, "+5598981234567");
  assert.equal(result.email, null);
  assert.equal(result.message, null);
  assert.equal(result.subject, "Outros assuntos");
  assert.equal(result.service, null);
});

test("normalizes valid Brazilian phone numbers and rejects an invalid area code", () => {
  assert.equal(normalizeBrazilianPhone("(98) 98123-4567"), "+5598981234567");
  assert.equal(normalizeBrazilianPhone("(08) 98123-4567"), "");
  assert.equal(normalizeBrazilianPhone("+1 (212) 555-0180"), "");

  const result = contactRequestInputSchema.safeParse({
    ...validContact,
    whatsapp: "(08) 98123-4567"
  });
  assert.equal(result.success, false);
});

test("rejects values outside the current catalog and mismatched services", () => {
  const invalidReason = contactRequestInputSchema.safeParse({
    ...validContact,
    reasonId: "service:unknown"
  });
  assert.equal(invalidReason.success, false);

  const mismatchedService = contactRequestInputSchema.safeParse({
    ...validContact,
    serviceId: "payroll"
  });
  assert.equal(mismatchedService.success, false);
});

test("rejects internal fields and overlong or malformed contact data", () => {
  const withInternalStatus = contactRequestInputSchema.safeParse({
    ...validContact,
    status: "closed"
  });
  assert.equal(withInternalStatus.success, false);

  const overlongMessage = contactRequestInputSchema.safeParse({
    ...validContact,
    notes: "x".repeat(601)
  });
  assert.equal(overlongMessage.success, false);

  const invalidEmail = contactRequestInputSchema.safeParse({
    ...validContact,
    email: "not-an-email"
  });
  assert.equal(invalidEmail.success, false);

  if (!invalidEmail.success) {
    const errorText = invalidEmail.error.issues.map((issue) => issue.message).join(" ");
    assert.doesNotMatch(errorText, /not-an-email/);
  }
});
