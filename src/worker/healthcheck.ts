import { readFileSync, statSync } from "node:fs";

const path = "/tmp/golden-contadores-worker-health.json";
const freshnessLimitMs = 90_000;

try {
  const stat = statSync(path);
  const health = JSON.parse(readFileSync(path, "utf8")) as { state?: string };
  const isFresh = Date.now() - stat.mtimeMs <= freshnessLimitMs;
  const isOperational = health.state === "running" || health.state === "reconnecting";

  if (!isFresh || !isOperational) process.exitCode = 1;
} catch {
  process.exitCode = 1;
}
