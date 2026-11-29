import { expect, test } from "bun:test";
import { isExpired, parseRateLimitHeaders, parseUsageEndpoint } from "./parse";

const empty = { fiveHourPct: null, weekPct: null, fiveHourResetsAt: null, weekResetsAt: null };

test("parseUsageEndpoint reads percents and reset times", () => {
  const json = {
    five_hour: { utilization: 6, resets_at: "2026-11-27T01:30:00Z" },
    seven_day: { utilization: 44, resets_at: "2026-11-29T05:00:00Z" },
  };
  expect(parseUsageEndpoint(json)).toEqual({
    fiveHourPct: 6,
    weekPct: 44,
    fiveHourResetsAt: "2026-11-27T01:30:00Z",
    weekResetsAt: "2026-11-29T05:00:00Z",
  });
});

test("parseUsageEndpoint returns nulls for junk", () => {
  expect(parseUsageEndpoint(null)).toEqual(empty);
});

test("parseRateLimitHeaders converts fractions to percents and seconds to ISO", () => {
  const headers: Record<string, string> = {
    "anthropic-ratelimit-unified-5h-utilization": "0.0",
    "anthropic-ratelimit-unified-7d-utilization": "0.24",
    "anthropic-ratelimit-unified-5h-reset": "1795743000",
    "anthropic-ratelimit-unified-7d-reset": "1795978800",
  };
  expect(parseRateLimitHeaders((name) => headers[name] ?? null)).toEqual({
    fiveHourPct: 0,
    weekPct: 24,
    fiveHourResetsAt: new Date(1795743000000).toISOString(),
    weekResetsAt: new Date(1795978800000).toISOString(),
  });
});

test("parseRateLimitHeaders returns nulls when headers are absent", () => {
  expect(parseRateLimitHeaders(() => null)).toEqual(empty);
});

test("isExpired treats missing and past expiry as expired", () => {
  expect(isExpired(undefined, 0)).toBe(true);
  expect(isExpired(2000, 1000)).toBe(false);
  expect(isExpired(1000, 1000)).toBe(true);
});
