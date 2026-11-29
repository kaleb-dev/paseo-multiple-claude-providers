import type { PluginButtonContentProps, PluginButtonRegistration, PluginClientContext } from "@getpaseo/plugin/client";
import { useAgent, usePaseo, useRpc } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { accountsList } from "../shared/contracts";
import { moveAgent, pillLabel, switchAllowed, switchTargets } from "./logic";

type Accounts = { default: string; accounts: { id: string; label: string; email: string | null }[] };

// ponytail: the pill label is a plain string with no layout info, so phones (native) get the short form.
const COMPACT_PILL = Platform.OS !== "web";

function AccountPopover(props: PluginButtonContentProps) {
  const { theme, close } = props;
  const agentId = props.context === "agent" ? props.agentId : null;
  const paseo = usePaseo();
  const list = useRpc(accountsList);
  const { data } = useQuery({ queryKey: ["claude-accounts", "list"], queryFn: () => list({}) });
  const status = useAgent(agentId ?? "", (a) => a.status) ?? "closed";
  const current = useAgent(agentId ?? "", (a) => a.metadata?.claudeAccount) as string | null;
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const styles = useMemo(
    () => ({
      box: { padding: 12, gap: 10, minWidth: 260 },
      text: { color: theme.colors.foreground },
      muted: { color: theme.colors.foregroundMuted },
      button: { padding: 10, borderRadius: 8, backgroundColor: theme.colors.accent },
      buttonText: { color: theme.colors.accentForeground, textAlign: "center" as const },
      row: { flexDirection: "row" as const, gap: 8 },
    }),
    [theme],
  );

  const accounts = data?.accounts ?? [];
  const here = accounts.find((a) => a.id === current);
  const targets = switchTargets(current, accounts.map((a) => a.id))
    .map((id) => accounts.find((a) => a.id === id))
    .filter((a): a is (typeof accounts)[number] => Boolean(a));
  const [target, setTarget] = useState<(typeof accounts)[number] | null>(null);
  const mode = switchAllowed(status);

  async function move(to: (typeof accounts)[number]) {
    if (!agentId) return;
    setBusy(true);
    setError(null);
    try {
      await moveAgent(paseo.agents.ref(agentId), current, to.id);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <View style={styles.box}>
      <Text style={styles.text}>On {here ? pillLabel(here, false) : "an unknown account"}</Text>
      {targets.length === 0 ? null : confirming && target ? (
        <>
          <Text style={styles.muted}>This stops the current turn. Move anyway?</Text>
          <View style={styles.row}>
            <Pressable accessibilityRole="button" style={styles.button} disabled={busy} onPress={() => move(target)}>
              <Text style={styles.buttonText}>{busy ? "Moving…" : "Move"}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" style={styles.button} onPress={() => setConfirming(false)}>
              <Text style={styles.buttonText}>Cancel</Text>
            </Pressable>
          </View>
        </>
      ) : (
        targets.map((t) => (
          <Pressable
            key={t.id}
            accessibilityRole="button"
            accessibilityLabel={`Move this chat to account ${t.label}`}
            style={[styles.button, mode === "no" || busy ? { opacity: 0.5 } : null]}
            disabled={mode === "no" || busy}
            onPress={() => {
              setTarget(t);
              if (mode === "confirm") setConfirming(true);
              else void move(t);
            }}
          >
            <Text style={styles.buttonText}>{busy ? "Moving…" : `Move this chat to ${pillLabel(t, false)}`}</Text>
          </Pressable>
        ))
      )}
      {mode === "no" ? <Text style={styles.muted}>Available once the agent has started.</Text> : null}
      {error ? <Text style={{ color: theme.colors.foreground }}>Couldn't move: {error}</Text> : null}
    </View>
  );
}

export function contributePills(client: PluginClientContext): () => void {
  const pills = new Map<string, PluginButtonRegistration>();
  const shown = new Map<string, string | undefined>();
  const lifetime = new AbortController();
  let accounts: Accounts | null = null;

  const label = (accountId: string | undefined) => pillLabel(accounts?.accounts.find((a) => a.id === accountId), COMPACT_PILL);

  const register = (agent: { id: string; workspaceId?: string | null; provider?: string; metadata?: Record<string, unknown> | null }) => {
    if (lifetime.signal.aborted) return;
    if (agent.provider !== "claude" || !agent.workspaceId) return remove(agent.id);
    const accountId = typeof agent.metadata?.claudeAccount === "string" ? agent.metadata.claudeAccount : undefined;
    const existing = pills.get(agent.id);
    if (existing) {
      if (shown.get(agent.id) !== accountId) existing.update({ label: label(accountId) });
      shown.set(agent.id, accountId);
      return;
    }
    shown.set(agent.id, accountId);
    pills.set(
      agent.id,
      client.addComposerPill({
        id: "claude-account",
        workspaceId: agent.workspaceId,
        agentId: agent.id,
        button: { title: "Claude account", icon: "UserRound", label: label(accountId), behavior: { kind: "popover", Content: AccountPopover } },
      }),
    );
  };
  const remove = (agentId: string) => {
    pills.get(agentId)?.remove();
    pills.delete(agentId);
    shown.delete(agentId);
  };
  const relabel = () => {
    for (const [agentId, pill] of pills) pill.update({ label: label(shown.get(agentId)) });
  };

  void client
    .rpc(accountsList, {})
    .then((result) => {
      accounts = result;
      relabel();
    })
    .catch((error) => console.error("claude-accounts: could not load accounts", error));

  void client.paseo.agents
    .list({ subscribe: {}, signal: lifetime.signal })
    .then(({ subscription }) => {
      subscription.subscribe({
        snapshot: ({ entries }) => {
          for (const agentId of [...pills.keys()]) remove(agentId);
          for (const { agent } of entries) register(agent);
        },
        update: (message) => {
          if (message.type !== "agent_update") return;
          const update = message.payload;
          if (update.kind === "upsert") return register(update.agent);
          remove(update.agentId);
        },
      });
      return undefined;
    })
    .catch((error) => {
      if (!lifetime.signal.aborted) console.error("claude-accounts: agent observation failed", error);
    });

  return () => {
    lifetime.abort();
    for (const agentId of [...pills.keys()]) remove(agentId);
  };
}
