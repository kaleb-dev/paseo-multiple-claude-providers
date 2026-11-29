import { chmodSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export type AccountId = string;

export interface AccountConfig {
  id: AccountId;
  label: string;
  auth: "keychain" | "tokenFile";
  tokenFile?: string;
  email?: string;
}

export interface AccountsFile {
  default: AccountId;
  accounts: AccountConfig[];
}

export const CONFIG_DIR = join(homedir(), ".config", "claude-accounts");

const FALLBACK: AccountsFile = { default: "a", accounts: [{ id: "a", label: "A", auth: "keychain" }] };

function isAccount(value: unknown): value is AccountConfig {
  const a = value as AccountConfig;
  return typeof a?.id === "string" && typeof a.label === "string" && (a.auth === "keychain" || a.auth === "tokenFile");
}

/** Never throws: a missing or broken file means "account A only". */
export function readAccounts(dir = CONFIG_DIR): AccountsFile {
  try {
    const raw = JSON.parse(readFileSync(join(dir, "accounts.json"), "utf8"));
    const accounts = Array.isArray(raw?.accounts) ? raw.accounts.filter(isAccount) : [];
    if (accounts.length === 0) return FALLBACK;
    const known = accounts.some((a: AccountConfig) => a.id === raw.default);
    return { default: known ? raw.default : accounts[0].id, accounts };
  } catch {
    return FALLBACK;
  }
}

export function writeDefault(id: AccountId, dir = CONFIG_DIR): void {
  const path = join(dir, "accounts.json");
  const raw = JSON.parse(readFileSync(path, "utf8"));
  if (!readAccounts(dir).accounts.some((a) => a.id === id)) throw new Error(`unknown account ${id}`);
  writeFileSync(`${path}.tmp`, `${JSON.stringify({ ...raw, default: id }, null, 2)}\n`, { mode: 0o600 });
  chmodSync(`${path}.tmp`, 0o600);
  renameSync(`${path}.tmp`, path);
}

export function resolveAccount(input: { own: unknown; parent: unknown; config: AccountsFile }): AccountId {
  const known = (id: unknown): id is AccountId => input.config.accounts.some((a) => a.id === id);
  if (known(input.own)) return input.own;
  if (known(input.parent)) return input.parent;
  return input.config.default;
}

/** Env to add when an agent opens on this account. Never logs the token. */
export function launchEnv(account: AccountConfig, dir = CONFIG_DIR): Record<string, string> {
  if (account.auth !== "tokenFile" || !account.tokenFile) return {};
  try {
    const token = readFileSync(join(dir, account.tokenFile), "utf8").trim();
    if (token) return { CLAUDE_CODE_OAUTH_TOKEN: token };
  } catch {}
  console.error(`token file unreadable for account ${account.id}`);
  return {};
}

/**
 * Which account an opening agent uses, and whether to save it. Only an agent with no saved account gets one
 * saved: an id the config doesn't list (say, accounts.json is mid-edit) runs on the fallback this time but is kept.
 */
export function planOpen(input: { own: unknown; parent: unknown; config: AccountsFile }): { id: AccountId; save: boolean } {
  return { id: resolveAccount(input), save: input.own === undefined || input.own === null };
}
