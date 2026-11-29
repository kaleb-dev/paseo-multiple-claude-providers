export type SwitchMode = "now" | "confirm" | "no";

/** Switching reloads the agent, which stops a running turn. */
export function switchAllowed(status: string): SwitchMode {
  if (status === "idle" || status === "error") return "now";
  if (status === "running") return "confirm";
  return "no";
}

const COMPACT_MAX = 12;

export function pillLabel(account: { label: string; email: string | null } | undefined, compact: boolean): string {
  if (!account) return "Claude account?";
  if (!account.email) return account.label;
  if (!compact) return `${account.label} · ${account.email}`;
  const local = account.email.split("@")[0].slice(0, COMPACT_MAX);
  return `${account.label} · ${local}…`;
}

export function otherAccount(current: string, ids: string[]): string | null {
  if (ids.length < 2) return null;
  const index = ids.indexOf(current);
  return ids[(index + 1) % ids.length];
}

export interface UsageView {
  fiveHourPct: number | null;
  weekPct: number | null;
  fiveHourResetsAt: string | null;
  weekResetsAt: string | null;
  checkedAt: string | null;
  stale: boolean;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const pad = (n: number) => String(n).padStart(2, "0");
const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Local 24 h time; the weekday is added when it isn't today. */
function when(iso: string | null, now: Date): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toDateString() === now.toDateString() ? clock(d) : `${DAYS[d.getDay()]} ${clock(d)}`;
}

function windowText(name: string, pct: number | null, resetsAt: string | null, now: Date): string | null {
  if (pct === null) return null;
  const reset = when(resetsAt, now);
  return reset ? `${name} ${Math.round(pct)}% · resets ${reset}` : `${name} ${Math.round(pct)}%`;
}

export function formatUsage(u: UsageView, now: Date): string {
  const parts = [windowText("5-hour", u.fiveHourPct, u.fiveHourResetsAt, now), windowText("weekly", u.weekPct, u.weekResetsAt, now)].filter(Boolean);
  if (parts.length === 0) return "no data";
  const asOf = u.stale && u.checkedAt ? ` · as of ${clock(new Date(u.checkedAt))}` : "";
  return parts.join(" · ") + asOf;
}

/** Accounts the pill can move an agent to; all of them when its current account is unknown. */
export function switchTargets(current: string | null, ids: string[]): string[] {
  if (!current || !ids.includes(current)) return ids;
  return ids.filter((id) => id !== current);
}

interface AgentRefLike {
  setMetadata(patch: Record<string, string | null>): Promise<void>;
  reload(): Promise<unknown>;
}

/** Save the new account, then reload onto it; if the reload fails, put the old account back. */
export async function moveAgent(ref: AgentRefLike, from: string | null, to: string): Promise<void> {
  await ref.setMetadata({ claudeAccount: to });
  try {
    await ref.reload();
  } catch (error) {
    await ref.setMetadata({ claudeAccount: from }).catch(() => {});
    throw error;
  }
}
