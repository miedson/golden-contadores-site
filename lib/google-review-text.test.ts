import assert from "node:assert/strict";
import test from "node:test";
import { getPortugueseGoogleReviewText } from "./google-review-text";

test("keeps Portuguese text without a Google translation marker unchanged", () => {
  const review = "  Atendimento excelente.\nEquipe atenciosa!  ";
  assert.equal(getPortugueseGoogleReviewText(review), review);
});

test("selects Portuguese before an English translation on separate lines", () => {
  const review = "Empresa com excelente atendimento, colaboradores sempre muito educados.\nPrestação de serviço com qualidade.\n\n(Translated by Google)\nCompany with excellent customer service, employees are always very polite.\nQuality service provided.";
  assert.equal(
    getPortugueseGoogleReviewText(review),
    "Empresa com excelente atendimento, colaboradores sempre muito educados.\nPrestação de serviço com qualidade."
  );
});

test("selects Portuguese before an English translation with an inline marker", () => {
  const review = "Extremamente profissionais, atualizados e parceiros de verdade! Feliz com a parceria! (Translated by Google) Extremely professional, up-to-date, and true partners! Happy with the partnership!";
  assert.equal(
    getPortugueseGoogleReviewText(review),
    "Extremamente profissionais, atualizados e parceiros de verdade! Feliz com a parceria!"
  );
});

test("selects a Portuguese translation after the original English text", () => {
  const review = "The company provides excellent service and quality. (Original) A empresa oferece um serviço excelente e de qualidade. (Translated by Google)";
  assert.equal(
    getPortugueseGoogleReviewText(review),
    "A empresa oferece um serviço excelente e de qualidade."
  );
});

test("recognizes Portuguese translation and original-text markers", () => {
  assert.equal(
    getPortugueseGoogleReviewText("Atendimento muito bom. (Traduzido pelo Google) Very good service."),
    "Atendimento muito bom."
  );
  assert.equal(
    getPortugueseGoogleReviewText("Great service. (Original) Atendimento excelente."),
    "Atendimento excelente."
  );
  assert.equal(
    getPortugueseGoogleReviewText("Atendimento excelente. (Texto original) Excellent service."),
    "Atendimento excelente."
  );
});

test("preserves a comment in another language when no Portuguese version is present", () => {
  const review = "Excellent service and very polite staff. (Translated by Google) Service excellent et personnel très poli.";
  assert.equal(getPortugueseGoogleReviewText(review), "Excellent service and very polite staff.");
  assert.equal(getPortugueseGoogleReviewText("Excelente atención y trato muy amable."), "Excelente atención y trato muy amable.");
});

test("keeps empty comments empty", () => {
  assert.equal(getPortugueseGoogleReviewText(""), "");
  assert.equal(getPortugueseGoogleReviewText("   "), "   ");
});

test("preserves paragraph breaks, punctuation, accents, emojis, and special characters", () => {
  const portuguese = "Ótimo atendimento! 😊\n\nA equipe é muito atenciosa — nota 10/10.\nObrigada pela parceria. ✨";
  const review = `${portuguese}\n\n(Translated by Google)\nExcellent service.`;
  assert.equal(getPortugueseGoogleReviewText(review), portuguese);
});

test("does not split unrecognized or ambiguous parenthetical text", () => {
  const review = "Este plano (Original idea) preserva a qualidade e o atendimento.";
  const ambiguousMarker = "The comment says (Translated by Google can help) both a plan and an item.";
  assert.equal(getPortugueseGoogleReviewText(review), review);
  assert.equal(getPortugueseGoogleReviewText(ambiguousMarker), ambiguousMarker);
});
