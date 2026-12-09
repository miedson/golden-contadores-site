export function retryDelayMs(
  attempt: number,
  baseDelayMs: number,
  maximumDelayMs: number,
  random: () => number = Math.random
) {
  const exponent = Math.max(0, Math.min(attempt - 1, 30));
  const ceiling = Math.min(maximumDelayMs, baseDelayMs * 2 ** exponent);
  const jitter = 0.5 + Math.min(1, Math.max(0, random())) * 0.5;
  return Math.min(maximumDelayMs, Math.max(1, Math.floor(ceiling * jitter)));
}
