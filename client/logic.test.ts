import { expect, test } from "bun:test";
import { otherAccount, pillLabel, switchAllowed } from "./logic";

test("switchAllowed: idle and error switch now, running asks, others can't", () => {
  expect(switchAllowed("idle")).toBe("now");
  expect(switchAllowed("error")).toBe("now");
  expect(switchAllowed("running")).toBe("confirm");
  expect(switchAllowed("initializing")).toBe("no");
  expect(switchAllowed("closed")).toBe("no");
});

test("pillLabel shows label and full email on wide layouts", () => {
  expect(pillLabel({ label: "A", email: "work@example.com" }, false)).toBe("A · work@example.com");
});

test("pillLabel shortens the email on compact layouts", () => {
  expect(pillLabel({ label: "A", email: "work@example.com" }, true)).toBe("A · work…");
  expect(pillLabel({ label: "B", email: "me@example.com" }, true)).toBe("B · me…");
});

test("pillLabel without email or account", () => {
  expect(pillLabel({ label: "B", email: null }, false)).toBe("B");
  expect(pillLabel(undefined, false)).toBe("Claude account?");
});

test("otherAccount picks the next account, or null when there is only one", () => {
  expect(otherAccount("a", ["a", "b"])).toBe("b");
  expect(otherAccount("b", ["a", "b"])).toBe("a");
  expect(otherAccount("a", ["a"])).toBeNull();
});

import { formatUsage } from "./logic";

const usage = {
  id: "a",
  fiveHourPct: 6,
  weekPct: 44,
  fiveHourResetsAt: "2026-11-27T01:30:00Z", // 20:30 Toronto, same day
  weekResetsAt: "2026-11-29T05:00:00Z", // Sun 00:00 Toronto
  checkedAt: "2026-11-26T21:05:00Z",
  stale: false,
};
const now = new Date("2026-11-26T22:00:00Z"); // Thu 17:00 Toronto

test("formatUsage shows both windows with local reset times", () => {
  expect(formatUsage(usage, now)).toBe("5-hour 6% · resets 20:30 · weekly 44% · resets Sun 00:00");
});

test("formatUsage marks stale readings with their time", () => {
  expect(formatUsage({ ...usage, stale: true }, now)).toBe("5-hour 6% · resets 20:30 · weekly 44% · resets Sun 00:00 · as of 16:05");
});

test("formatUsage with no numbers", () => {
  expect(formatUsage({ ...usage, fiveHourPct: null, weekPct: null, stale: true, checkedAt: null }, now)).toBe("no data");
});

import { moveAgent, switchTargets } from "./logic";

test("switchTargets offers the other account, or every account when the current one is unknown", () => {
  expect(switchTargets("a", ["a", "b"])).toEqual(["b"]);
  expect(switchTargets(null, ["a", "b"])).toEqual(["a", "b"]);
  expect(switchTargets("zzz", ["a", "b"])).toEqual(["a", "b"]);
  expect(switchTargets("a", ["a"])).toEqual([]);
});

test("moveAgent sets the account then reloads", async () => {
  const calls: string[] = [];
  const ref = { setMetadata: async (p: Record<string, unknown>) => void calls.push(`set ${p.claudeAccount}`), reload: async () => void calls.push("reload") };
  await moveAgent(ref, "a", "b");
  expect(calls).toEqual(["set b", "reload"]);
});

test("moveAgent restores the previous account when the reload fails", async () => {
  const calls: string[] = [];
  const ref = {
    setMetadata: async (p: Record<string, unknown>) => void calls.push(`set ${p.claudeAccount}`),
    reload: async () => {
      throw new Error("reload failed");
    },
  };
  await expect(moveAgent(ref, "a", "b")).rejects.toThrow("reload failed");
  expect(calls).toEqual(["set b", "set a"]);
});

test("moveAgent clears the account on failure when there was none", async () => {
  const sets: unknown[] = [];
  const ref = { setMetadata: async (p: Record<string, unknown>) => void sets.push(p.claudeAccount), reload: async () => { throw new Error("x"); } };
  await expect(moveAgent(ref, null, "b")).rejects.toThrow();
  expect(sets).toEqual(["b", null]);
});
