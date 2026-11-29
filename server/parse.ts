export interface UsageNumbers {
  fiveHourPct: number | null;
  weekPct: number | null;
  fiveHourResetsAt: string | null;
  weekResetsAt: string | null;
}

const num = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const str = (value: unknown): string | null => (typeof value === "string" && value ? value : null);

/** `GET /api/oauth/usage`: utilization is already a percent. */
export function parseUsageEndpoint(json: unknown): UsageNumbers {
  const body = (json ?? {}) as Record<string, { utilization?: unknown; resets_at?: unknown } | undefined>;
  return {
    fiveHourPct: num(body.five_hour?.utilization),
    weekPct: num(body.seven_day?.utilization),
    fiveHourResetsAt: str(body.five_hour?.resets_at),
    weekResetsAt: str(body.seven_day?.resets_at),
  };
}

/** Rate-limit headers on any `/v1/messages` response (also on a 429): fractions and unix seconds. */
export function parseRateLimitHeaders(get: (name: string) => string | null): UsageNumbers {
  const header = (name: string) => {
    const raw = get(`anthropic-ratelimit-unified-${name}`);
    const value = raw === null || raw.trim() === "" ? NaN : Number(raw);
    return Number.isFinite(value) ? value : null;
  };
  const pct = (name: string) => {
    const value = header(name);
    return value === null ? null : Math.round(value * 1000) / 10;
  };
  const time = (name: string) => {
    const value = header(name);
    return value === null ? null : new Date(value * 1000).toISOString();
  };
  return {
    fiveHourPct: pct("5h-utilization"),
    weekPct: pct("7d-utilization"),
    fiveHourResetsAt: time("5h-reset"),
    weekResetsAt: time("7d-reset"),
  };
}

export function isExpired(expiresAtMs: unknown, now: number): boolean {
  return typeof expiresAtMs !== "number" || expiresAtMs <= now;
}
