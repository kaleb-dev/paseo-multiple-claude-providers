# Claude accounts for Paseo

A [Paseo](https://paseo.sh) plugin that lets you use two Claude subscriptions on one Mac and switch between them per agent, without logging out of Claude Code.

- Each Claude agent gets a button under its message box showing which account it's on (`A · you@work.com`). Tap it to move that chat to the other account. The chat keeps its history; if the agent is mid-turn, it asks before stopping the turn.
- A row at the bottom of the sidebar sets the default account for new agents and shows each account's 5-hour and weekly usage.
- Agents started by another agent use their parent's account.

## How it works

Account **A** is your normal Claude Code login (the one `claude` is signed in to). Account **B** uses a long-lived token from `claude setup-token`. When an agent starts on B, the plugin adds that token to the agent's environment; agents on A get nothing added.

Limits of account B (they come from the kind of token `claude setup-token` makes):
- No claude.ai connectors (Google Drive, Figma and so on) and no Claude in Chrome. Use A for those.
- To show B's usage, the plugin sends a one-token request when you open the sidebar popover (at most once a minute).

## Requirements

- macOS (account A's login is read from the macOS keychain)
- Paseo 0.17.4 or later, with plugins turned on (**Settings → Plugins**)
- Claude Code installed and signed in to your main account (A)

## Install

```bash
paseo plugin install github:kaleb-dev/claude-accounts
```

If `paseo` isn't on your PATH, use `/Applications/Paseo.app/Contents/Resources/bin/paseo`.

## Add your second account

Download and run the setup script on the Mac where Paseo runs:

```bash
curl -fsSL https://raw.githubusercontent.com/kaleb-dev/claude-accounts/main/scripts/add-account.sh -o add-account.sh
zsh add-account.sh
```

It runs `claude setup-token` (sign in with your **second** account in the browser), asks you to paste the token it prints, and saves it to `~/.config/claude-accounts/b.token`, readable only by you. It then writes `~/.config/claude-accounts/accounts.json`:

```json
{
  "default": "a",
  "accounts": [
    { "id": "a", "label": "A", "auth": "keychain" },
    { "id": "b", "label": "B", "auth": "tokenFile", "tokenFile": "b.token", "email": "you@example.com" }
  ]
}
```

Account A's email is looked up automatically. B's token can't look up its own email, so the script asks for it. You can edit the file any time; no reload needed.

Never paste the token into a chat or commit it anywhere: it lasts a year and gives full use of that account.

## Update and remove

```bash
paseo plugin update claude-accounts
paseo plugin remove claude-accounts
```

## If something looks wrong

- `paseo plugin ls` should show `claude-accounts` as `running`.
- `paseo plugin logs claude-accounts` shows one line per agent start (`open <agent> account=b`). It never logs tokens.
- If the plugin isn't running, agents start on account A.

## Develop

```bash
npm install
npm test           # bun test
npx tsc --noEmit
paseo plugin install "$PWD" --id claude-accounts   # run from a local folder
paseo plugin reload claude-accounts                # after edits
```
