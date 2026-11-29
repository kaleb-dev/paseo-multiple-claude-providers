import type { PluginHookContext, PluginServerContext } from "@getpaseo/plugin/server";
import { accountsList, accountsSetDefault, accountsUsage } from "./shared/contracts";
import { launchEnv, planOpen, readAccounts, writeDefault } from "./server/accounts";
import { accountEmail, accountUsageFor } from "./server/anthropic";
import { usageSource } from "./server/usage-source";

// @getpaseo/client is not a host module for plugins, so take its type from the hook context.
type PaseoApi = PluginHookContext["paseo"];

const PARENT_LOOKUP_MS = 3000;
const SAVE_DELAY_MS = 1000;

const PARENT_LABEL = "paseo.parent-agent-id";

async function parentAccount(paseo: PaseoApi | undefined, parentId: string | undefined): Promise<unknown> {
  if (!paseo || !parentId) return null;
  const lookup = async () => {
    const parent = await paseo.agents.ref(parentId).refresh();
    return parent?.agent.metadata?.claudeAccount ?? null;
  };
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), PARENT_LOOKUP_MS));
  return Promise.race([lookup().catch(() => null), timeout]);
}

async function listAccounts() {
  const config = readAccounts();
  const accounts = await Promise.all(
    config.accounts.map(async (a) => ({ id: a.id, label: a.label, email: await accountEmail(a) })),
  );
  return { default: config.default, accounts };
}

async function usage() {
  return { accounts: await Promise.all(readAccounts().accounts.map(accountUsageFor)) };
}

export default function contribute(server: PluginServerContext) {
  server.handle(accountsList, listAccounts);
  server.handle(accountsSetDefault, ({ accountId }) => {
    writeDefault(accountId);
    return { default: readAccounts().default };
  });
  server.handle(accountsUsage, usage);
  server.registerUsageSource(usageSource);
  server.addHook("agent.open.before", async ({ request }, { paseo }) => {
    if (request.provider !== "claude") return request;
    try {
      const config = readAccounts();
      const own = request.metadata?.claudeAccount;
      const unsaved = own === undefined || own === null;
      const parent = unsaved ? await parentAccount(paseo, request.labels?.[PARENT_LABEL]) : null;
      const { id, save } = planOpen({ own, parent, config });
      const account = config.accounts.find((a) => a.id === id)!;
      const note = save ? " (new)" : id === own ? "" : ` (saved ${String(own)} not in accounts.json)`;
      console.log(`open ${request.agentId} reason=${request.reason} account=${id}${note}`);
      // Open hooks may not change metadata, so save the choice once the open has gone through.
      if (save && paseo) {
        setTimeout(() => {
          paseo.agents.ref(request.agentId).setMetadata({ claudeAccount: id })
            .catch((error: unknown) => console.error(`could not save account for ${request.agentId}: ${error instanceof Error ? error.message : String(error)}`));
        }, SAVE_DELAY_MS);
      }
      return { ...request, env: { ...request.env, ...launchEnv(account) } };
    } catch (error) {
      console.error(`open hook failed for ${request.agentId}: ${error instanceof Error ? error.message : String(error)}`);
      return request;
    }
  });
  return () => {};
}
