type ReviewTextMarker = "translated" | "original";

type ReviewTextPart = {
  text: string;
  original: boolean;
};

const parentheticalPattern = /\(([^()\n]{2,80})\)/gu;
const portugueseWords = new Set([
  "atendimento", "atualizados", "boa", "bom", "colaboradores", "contabilidade",
  "educados", "empresa", "equipe", "excelente", "feliz", "obrigada", "obrigado",
  "parceria", "parceiros", "perfeito", "perfeita", "profissionais", "qualidade",
  "recomendo", "satisfeita", "satisfeito", "sempre", "serviço", "prestação",
  "muito", "muita", "muitos", "muitas", "ótima", "ótimo", "vocês", "nosso",
  "nossa", "estão", "são", "não", "com", "para", "pela", "pelo"
]);
const englishWords = new Set([
  "always", "company", "customer", "employees", "excellent", "great", "happy",
  "helpful", "highly", "polite", "professional", "professionals", "provided",
  "quality", "recommend", "service", "services", "staff", "satisfied", "team",
  "thank", "thanks", "the", "their", "they", "true", "up", "very", "with",
  "your", "you"
]);

function markerType(value: string): ReviewTextMarker | null {
  const label = value.trim().toLocaleLowerCase("pt-BR").replace(/\s+/gu, " ");

  if (
    label === "translated by google" ||
    label === "traduzido pelo google" ||
    label === "traduzida pelo google"
  ) {
    return "translated";
  }

  if (
    /^original(?:\s+(?:(?:text|language)(?:\s+(?:in|em)\s+[\p{L}\p{M} -]{2,32})?|(?:in|em)\s+[\p{L}\p{M} -]{2,32}))?$/u.test(label) ||
    /^(?:texto|idioma)\s+original(?:\s+(?:em|no idioma)\s+[\p{L}\p{M} -]{2,32})?$/u.test(label)
  ) {
    return "original";
  }

  return null;
}

function languageScores(value: string) {
  const words = value.normalize("NFC").toLocaleLowerCase("pt-BR").match(/[\p{L}\p{M}]+/gu) ?? [];
  const portuguese = words.filter((word) => portugueseWords.has(word)).length;
  const english = words.filter((word) => englishWords.has(word)).length;
  const hasPortugueseDiacritic = /[ãõçáéêíóú]/iu.test(value);

  return {
    portuguese,
    english,
    wordCount: words.length,
    hasPortugueseDiacritic
  };
}

function isClearlyPortuguese(value: string) {
  const score = languageScores(value);
  return (
    (score.portuguese >= 2 && score.portuguese > score.english) ||
    (score.portuguese > 0 && score.english === 0 && (score.wordCount <= 3 || score.hasPortugueseDiacritic))
  );
}

/**
 * Selects the Portuguese section of a Google review string when a recognized
 * Google translation/original marker separates it. The snapshot value itself
 * is never changed; comments without a reliable marker stay byte-for-byte intact.
 */
export function getPortugueseGoogleReviewText(value: string): string {
  const matches = Array.from(value.matchAll(parentheticalPattern))
    .map((match) => ({
      start: match.index ?? 0,
      end: (match.index ?? 0) + match[0].length,
      kind: markerType(match[1] ?? "")
    }))
    .filter((match): match is { start: number; end: number; kind: ReviewTextMarker } => match.kind !== null);

  if (matches.length === 0) return value;

  const parts: ReviewTextPart[] = [];
  const markerKinds: ReviewTextMarker[] = [];
  let cursor = 0;

  for (const match of matches) {
    parts.push({ text: value.slice(cursor, match.start).trim(), original: false });
    markerKinds.push(match.kind);
    cursor = match.end;
  }
  parts.push({ text: value.slice(cursor).trim(), original: false });

  for (let index = 0; index < markerKinds.length; index += 1) {
    const kind = markerKinds[index];
    if (kind === "original") {
      const precedingPart = parts[index];
      const followingPart = parts[index + 1];
      const originalPart = precedingPart?.text ? precedingPart : followingPart;
      if (originalPart) originalPart.original = true;
    } else {
      const sourcePart = parts[index];
      if (sourcePart?.text) sourcePart.original = true;
    }
  }

  const portuguesePart = parts
    .map((part, index) => ({ ...part, index, score: languageScores(part.text) }))
    .filter((part) => part.text && isClearlyPortuguese(part.text))
    .sort((left, right) => (
      (right.score.portuguese - right.score.english) - (left.score.portuguese - left.score.english) ||
      Number(right.original) - Number(left.original) ||
      left.index - right.index
    ))[0];

  if (portuguesePart) return portuguesePart.text;

  const originalPart = parts.find((part) => part.text && part.original);
  if (originalPart) return originalPart.text;

  return parts.find((part) => part.text)?.text ?? "";
}
