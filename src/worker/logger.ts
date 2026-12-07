export type LogFields = Record<string, string | number | boolean | null>;

export function workerLog(
  level: "info" | "warn" | "error",
  event: string,
  fields: LogFields = {}
) {
  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    component: "golden-contadores-worker",
    event,
    ...fields
  });

  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}
