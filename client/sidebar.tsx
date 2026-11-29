import type { PluginClientContext, PluginPopoverProps, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { useRpc } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { accountsList, accountsSetDefault, accountsUsage } from "../shared/contracts";
import { formatUsage, pillLabel } from "./logic";

const LIST_KEY = ["claude-accounts", "list"];
const USAGE_KEY = ["claude-accounts", "usage"];

function useAccounts() {
  const list = useRpc(accountsList);
  return useQuery({ queryKey: LIST_KEY, queryFn: () => list({}) });
}

function AccountsPopover({ theme, layout }: PluginPopoverProps) {
  const queryClient = useQueryClient();
  const setDefault = useRpc(accountsSetDefault);
  const usage = useRpc(accountsUsage);
  const accounts = useAccounts();
  const usageQuery = useQuery({ queryKey: USAGE_KEY, queryFn: () => usage({}) });
  const [error, setError] = useState<string | null>(null);
  const styles = useMemo(
    () => ({
      box: { padding: layout.compact ? 12 : 16, gap: 10, minWidth: layout.compact ? 0 : 340 },
      heading: { color: theme.colors.foreground, fontWeight: "600" as const },
      text: { color: theme.colors.foreground },
      muted: { color: theme.colors.foregroundMuted },
      choice: { padding: 8, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.border },
      chosen: { borderColor: theme.colors.accent },
    }),
    [theme, layout.compact],
  );

  const data = accounts.data;
  const now = new Date();

  async function choose(accountId: string) {
    setError(null);
    try {
      await setDefault({ accountId });
      await queryClient.invalidateQueries({ queryKey: LIST_KEY });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <View style={styles.box}>
      <Text style={styles.heading}>Default for new agents</Text>
      {data?.accounts.map((a) => (
        <Pressable
          key={a.id}
          accessibilityRole="radio"
          accessibilityState={{ selected: a.id === data.default }}
          style={[styles.choice, a.id === data.default ? styles.chosen : null]}
          onPress={() => choose(a.id)}
        >
          <Text style={styles.text}>
            {a.id === data.default ? "● " : "○ "}
            {pillLabel(a, false)}
          </Text>
        </Pressable>
      ))}
      <Text style={styles.muted}>Existing agents keep their account.</Text>
      <Text style={styles.heading}>Usage</Text>
      {usageQuery.isPending ? <Text style={styles.muted}>Loading…</Text> : null}
      {data?.accounts.map((a) => {
        const u = usageQuery.data?.accounts.find((x) => x.id === a.id);
        return (
          <View key={a.id}>
            <Text style={styles.text}>{pillLabel(a, false)}</Text>
            <Text style={styles.muted}>{u ? formatUsage(u, now) : usageQuery.isPending ? "" : "no data"}</Text>
          </View>
        );
      })}
      {error ? <Text style={styles.text}>Couldn't change the default: {error}</Text> : null}
    </View>
  );
}

function AccountsRow({ openPopover }: PluginSidebarItemProps) {
  const { data } = useAccounts();
  const current = data?.accounts.find((a) => a.id === data.default);
  return <SidebarRow icon="UserRound" label={`Claude: ${pillLabel(current, false)}`} onPress={() => openPopover(AccountsPopover)} />;
}

export function contributeSidebar(client: PluginClientContext): () => void {
  return client.addSidebarFooterItem({ id: "claude-accounts", title: "Claude accounts", Component: AccountsRow });
}
