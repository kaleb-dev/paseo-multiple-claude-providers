#!/bin/zsh
# Adds a second Claude account (B) for the claude-accounts Paseo plugin.
# Run it on the Mac where Paseo runs. Account A is whatever `claude` is already signed in to.
set -e
DIR="$HOME/.config/claude-accounts"
mkdir -p "$DIR" && chmod 700 "$DIR"

echo "A browser will open. Sign in with your SECOND Claude account"
echo "(use a private window if the browser is already signed in to your main one)."
echo
claude setup-token
echo
echo "Copy the token printed above: the long line starting with sk-ant-oat01-"
echo "(not the code from the browser). Paste it here; nothing will show while you paste:"
read -rs TOKEN
echo
case "$TOKEN" in
  sk-ant-oat01-*) ;;
  *) echo "That doesn't look like the token (it should start with sk-ant-oat01-). Nothing was saved."; exit 1 ;;
esac
umask 077
printf '%s' "$TOKEN" > "$DIR/b.token"
unset TOKEN
echo "Saved the token to $DIR/b.token (only you can read it)."

if [ -f "$DIR/accounts.json" ]; then
  echo "$DIR/accounts.json already exists, so it was left alone."
  exit 0
fi
printf "Email of the second account, shown in Paseo (Enter to skip): "
read -r EMAIL
cat > "$DIR/accounts.json" <<EOF
{
  "default": "a",
  "accounts": [
    { "id": "a", "label": "A", "auth": "keychain" },
    { "id": "b", "label": "B", "auth": "tokenFile", "tokenFile": "b.token", "email": "$EMAIL" }
  ]
}
EOF
chmod 600 "$DIR/accounts.json"
echo "Created $DIR/accounts.json. Done: new Claude agents in Paseo now show an account button."
