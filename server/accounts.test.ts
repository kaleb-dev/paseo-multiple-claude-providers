import { expect, test } from "bun:test";
import { mkdtempSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchEnv, readAccounts, resolveAccount, writeDefault, type AccountsFile } from "./accounts";

const A = { id: "a", label: "A", auth: "keychain" as const };
const B = { id: "b", label: "B", auth: "tokenFile" as const, tokenFile: "b.token", email: "me@example.com" };
const tmp = () => mkdtempSync(join(tmpdir(), "claude-accounts-"));
const withFile = (content: string) => {
  const dir = tmp();
  writeFileSync(join(dir, "accounts.json"), content, { mode: 0o600 });
  return dir;
};

test("readAccounts falls back to keychain account A when the dir is missing", () => {
  expect(readAccounts(join(tmp(), "nope"))).toEqual({ default: "a", accounts: [A] });
});

test("readAccounts falls back on invalid JSON", () => {
  expect(readAccounts(withFile("{not json"))).toEqual({ default: "a", accounts: [A] });
});

test("readAccounts replaces an unknown default with the first account", () => {
  expect(readAccounts(withFile(JSON.stringify({ default: "z", accounts: [A, B] }))).default).toBe("a");
});

test("writeDefault changes only default and keeps mode 600", () => {
  const dir = withFile(JSON.stringify({ default: "a", accounts: [A, B] }));
  writeDefault("b", dir);
  expect(readAccounts(dir)).toEqual({ default: "b", accounts: [A, B] });
  expect(statSync(join(dir, "accounts.json")).mode & 0o777).toBe(0o600);
});

test("writeDefault rejects an unknown account", () => {
  const dir = withFile(JSON.stringify({ default: "a", accounts: [A, B] }));
  expect(() => writeDefault("z", dir)).toThrow();
});

test("resolveAccount prefers own, then parent, then default", () => {
  const config: AccountsFile = { default: "a", accounts: [A, B] };
  expect(resolveAccount({ own: "b", parent: "a", config })).toBe("b");
  expect(resolveAccount({ own: undefined, parent: "b", config })).toBe("b");
  expect(resolveAccount({ own: "zzz", parent: null, config })).toBe("a");
});

test("launchEnv adds nothing for the keychain account", () => {
  expect(launchEnv(A, tmp())).toEqual({});
});

test("launchEnv reads and trims the token file", () => {
  const dir = tmp();
  writeFileSync(join(dir, "b.token"), "tok\n");
  expect(launchEnv(B, dir)).toEqual({ CLAUDE_CODE_OAUTH_TOKEN: "tok" });
});

test("launchEnv adds nothing when the token file is missing", () => {
  expect(launchEnv(B, tmp())).toEqual({});
});

import { planOpen } from "./accounts";

const both: AccountsFile = { default: "a", accounts: [A, B] };

test("planOpen saves only when the agent has no account yet", () => {
  expect(planOpen({ own: undefined, parent: null, config: both })).toEqual({ id: "a", save: true });
  expect(planOpen({ own: undefined, parent: "b", config: both })).toEqual({ id: "b", save: true });
  expect(planOpen({ own: "b", parent: null, config: both })).toEqual({ id: "b", save: false });
});

test("planOpen never overwrites an account the config doesn't list (e.g. a broken accounts.json)", () => {
  const brokenConfig: AccountsFile = { default: "a", accounts: [A] };
  expect(planOpen({ own: "b", parent: null, config: brokenConfig })).toEqual({ id: "a", save: false });
});
