import { windowFromUsedPct, type UsageAccount, type UsageReport, type UsageScope, type UsageSourceRegistration } from "@getpaseo/plugin/server/usage";
import { z } from "zod";
import { launchEnv, readAccounts, type AccountConfig } from "./accounts";
import { accountUsageFor } from "./anthropic";

const FIVE_HOURS = 5 * 3600;
const WEEK = 7 * 24 * 3600;

const input = z.object({ accountId: z.string() });

// ponytail: token accounts only; the built-in Claude card already shows the keychain account (A).
const tokenAccounts = () => readAccounts().accounts.filter((a) => a.auth === "tokenFile");

const toUsageAccount = (a: AccountConfig): UsageAccount => ({
  key: `claude-accounts.${a.id}`,
  label: a.email || `Account ${a.label}`,
  harness: "Claude",
  provider: "claude",
  input: { accountId: a.id },
});

export function discover(scope: UsageScope): UsageAccount[] {
  if (scope.kind === "global") return tokenAccounts().map(toUsageAccount);
  const token = scope.provider === "claude" ? scope.env.CLAUDE_CODE_OAUTH_TOKEN : undefined;
  if (!token) return [];
  const own = tokenAccounts().find((a) => launchEnv(a).CLAUDE_CODE_OAUTH_TOKEN === token);
  return own ? [toUsageAccount(own)] : [];
}

export async function fetchReport(raw: unknown): Promise<UsageReport> {
  const { accountId } = input.parse(raw);
  const account = tokenAccounts().find((a) => a.id === accountId);
  if (!account) throw new Error(`account ${accountId} is no longer in accounts.json`);
  const u = await accountUsageFor(account);
  if (!u.checkedAt) return { status: "error", error: "Rate-limit headers unavailable for this token" };
  return {
    status: "available",
    ...(u.stale ? { observedAt: u.checkedAt } : {}),
    windows: [
      // Names come from Anthropic's anthropic-ratelimit-unified-5h / -7d headers.
      windowFromUsedPct({ id: "five_hour", label: "Session", shortLabel: "5h", summary: true, utilizationPct: u.fiveHourPct, durationSeconds: FIVE_HOURS, resetsAt: u.fiveHourResetsAt }),
      windowFromUsedPct({ id: "seven_day", label: "Weekly", shortLabel: "wk", summary: true, utilizationPct: u.weekPct, durationSeconds: WEEK, resetsAt: u.weekResetsAt }),
    ],
  };
}

export const usageSource: UsageSourceRegistration = {
  id: "claude-accounts",
  label: "Claude",
  providers: ["claude"],
  input,
  discover: async (scope) => discover(scope),
  fetch: fetchReport,
};
