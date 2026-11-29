import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const accountsList = defineRpc({
  name: "accounts.list",
  input: z.object({}),
  output: z.object({
    default: z.string(),
    accounts: z.array(z.object({ id: z.string(), label: z.string(), email: z.string().nullable() })),
  }),
});

export const accountsSetDefault = defineRpc({
  name: "accounts.set-default",
  input: z.object({ accountId: z.string() }),
  output: z.object({ default: z.string() }),
});

export const accountUsage = z.object({
  id: z.string(),
  fiveHourPct: z.number().nullable(),
  weekPct: z.number().nullable(),
  fiveHourResetsAt: z.string().nullable(),
  weekResetsAt: z.string().nullable(),
  checkedAt: z.string().nullable(),
  stale: z.boolean(),
});
export type AccountUsage = z.infer<typeof accountUsage>;

export const accountsUsage = defineRpc({
  name: "accounts.usage",
  input: z.object({}),
  output: z.object({ accounts: z.array(accountUsage) }),
});
