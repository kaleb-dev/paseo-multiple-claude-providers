import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { AccountUsage } from "../shared/contracts";
import { launchEnv, type AccountConfig } from "./accounts";
import { isExpired, parseRateLimitHeaders, parseUsageEndpoint, type UsageNumbers } from "./parse";

const API = "https://api.anthropic.com";
const OAUTH_BETA = "oauth-2025-04-20";
const TIMEOUT_MS = 10_000;
const USAGE_TTL_MS = 60_000;
const run = promisify(execFile);
// ponytail: react-native's DOM-less AbortSignal type clashes with bun-types' fetch; same object at runtime.
const timeout = () => AbortSignal.timeout(TIMEOUT_MS) as unknown as RequestInit["signal"];

/** Account A's access token from Claude Code's keychain item. Read only: never refreshed here. */
export async function keychainToken(): Promise<string | null> {
  try {
    const { stdout } = await run("security", ["find-generic-password", "-s", "Claude Code-credentials", "-w"], { timeout: 5000 });
    const oauth = JSON.parse(stdout).claudeAiOauth;
    if (isExpired(oauth?.expiresAt, Date.now()) || typeof oauth?.accessToken !== "string") return null;
    return oauth.accessToken;
  } catch {
    return null;
  }
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}`, "anthropic-beta": OAUTH_BETA });

const emails = new Map<string, string>();

export async function accountEmail(account: AccountConfig): Promise<string | null> {
  if (account.auth === "tokenFile") return account.email || null;
  const cached = emails.get(account.id);
  if (cached) return cached;
  const token = await keychainToken();
  if (!token) return null;
  try {
    const response = await fetch(`${API}/api/oauth/profile`, { headers: auth(token), signal: timeout() });
    if (!response.ok) return null;
    const email = ((await response.json()) as { account?: { email?: unknown } })?.account?.email;
    if (typeof email !== "string" || !email) return null;
    emails.set(account.id, email);
    return email;
  } catch {
    return null;
  }
}

async function readUsage(account: AccountConfig): Promise<UsageNumbers | null> {
  if (account.auth === "keychain") {
    const token = await keychainToken();
    if (!token) return null;
    const response = await fetch(`${API}/api/oauth/usage`, { headers: auth(token), signal: timeout() });
    return response.ok ? parseUsageEndpoint(await response.json()) : null;
  }
  const token = launchEnv(account).CLAUDE_CODE_OAUTH_TOKEN;
  if (!token) return null;
  // The token can't read /api/oauth/usage (403), so read the rate-limit headers of a 1-token request.
  const response = await fetch(`${API}/v1/messages`, {
    method: "POST",
    headers: { ...auth(token), "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: "claude-haiku-4-5",
      max_tokens: 1,
      system: "You are Claude Code, Anthropic's official CLI for Claude.",
      messages: [{ role: "user", content: "hi" }],
    }),
    signal: timeout(),
  });
  await response.body?.cancel();
  const numbers = parseRateLimitHeaders((name) => response.headers.get(name));
  return numbers.fiveHourPct === null && numbers.weekPct === null ? null : numbers;
}

const usageCache = new Map<string, AccountUsage>();

/** Cached for a minute; on failure returns the last reading marked stale. */
export async function accountUsageFor(account: AccountConfig): Promise<AccountUsage> {
  const last = usageCache.get(account.id);
  if (last && !last.stale && last.checkedAt && Date.now() - Date.parse(last.checkedAt) < USAGE_TTL_MS) return last;
  const numbers = await readUsage(account).catch(() => null);
  if (!numbers) {
    console.error(`usage unavailable for account ${account.id}`);
    return last
      ? { ...last, stale: true }
      : { id: account.id, fiveHourPct: null, weekPct: null, fiveHourResetsAt: null, weekResetsAt: null, checkedAt: null, stale: true };
  }
  const fresh = { id: account.id, ...numbers, checkedAt: new Date().toISOString(), stale: false };
  usageCache.set(account.id, fresh);
  return fresh;
}
