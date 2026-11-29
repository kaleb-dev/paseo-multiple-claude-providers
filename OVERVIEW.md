Runs each Claude agent on one of your Claude accounts and lets you move a chat between them without logging out.

Account A is the Claude Code login on the daemon machine. Other accounts use a long-lived token from `claude setup-token`, listed in `~/.config/claude-accounts/accounts.json` with the token in a file beside it. When an agent opens, the plugin adds that account's token to its environment; agents on the login account get nothing added.

A button under each Claude agent's message box shows its account and email and moves the chat to the other account (the agent reloads and keeps its history; a running turn is stopped after you confirm). A sidebar row sets the default account for new agents and shows each account's 5-hour and weekly usage. Child agents follow their parent's account.

Token accounts can't use claude.ai connectors or Claude in Chrome. Usage for a token account is read from the rate-limit headers of a one-token request, only when you open the sidebar popover. macOS only (reads the login keychain).
