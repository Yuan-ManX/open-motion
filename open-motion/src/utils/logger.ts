type Level = "debug" | "info" | "warn" | "error";
const LEVELS: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const requested = process.env.LOG_LEVEL ?? "info";
const current: Level = Object.hasOwn(LEVELS, requested) ? requested as Level : "info";

// Only emit operational counters. Error objects, tool inputs and arbitrary strings
// can contain prompts, credentials or paths even when nested under innocuous keys.
const fields = [
  "status", "count", "attempt", "backoff", "delayMs", "durationMs", "latencyMs",
  "fps", "tokensIn", "tokensOut", "consecutiveFailures", "transient", "contextWindow",
  "db", "puppeteer", "ffmpeg", "retryable", "success", "elapsedMs", "port",
] as const;

function metrics(meta: unknown): string {
  if (!meta || typeof meta !== "object") return "";
  const result: Record<string, number | boolean> = {};
  for (const key of fields) {
    const value = Object.getOwnPropertyDescriptor(meta, key)?.value;
    if (typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value))) {
      result[key] = value;
    }
  }
  return Object.keys(result).length ? " " + JSON.stringify(result) : "";
}

function log(level: Level, msg: string, meta?: unknown) {
  if (LEVELS[level] < LEVELS[current]) return;
  const out = level === "error" || level === "warn" ? process.stderr : process.stdout;
  // Keep messages to static event names and public route templates.
  const event = /(?:[a-z]+:\/\/|[a-z]:[\\/]|@|\\|\b(?:bearer|password|secret|token|api[_-]?key|cookie)\b|\b(?:sk-|gh[pousr]_|github_pat_|xox[baprs]-|AIza|AKIA)|(?:^|\s)\/(?:users|home|private|root|var|tmp|volumes|mnt)\b|[\x00-\x1f\x7f])/i.test(msg)
    ? "[redacted]" : msg;
  out.write(`${new Date().toISOString()} [${level}] ${event}${metrics(meta)}\n`);
}

export const logger = {
  debug: (m: string, meta?: unknown) => log("debug", m, meta),
  info: (m: string, meta?: unknown) => log("info", m, meta),
  warn: (m: string, meta?: unknown) => log("warn", m, meta),
  error: (m: string, meta?: unknown) => log("error", m, meta),
};
