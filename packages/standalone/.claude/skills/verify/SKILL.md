---
name: verify
description: Run the real MAMA daemon against local stand-ins for Telegram, the Claude API, Trello and Chatwork, and drive it by chat, CLI and Viewer.
---

# Verify the daemon without touching a real account

Pick an empty working folder `V`, with its own home `V/h`. Never use the real `~/.mama`.

1. `apt-get install -y bubblewrap socat` (the Claude sandbox needs both) and `pnpm build`.
2. Make a test CA and a certificate for `api.telegram.org`, `api.anthropic.com`, `api.trello.com`
   and `api.chatwork.com`: `V/ca/ca.crt`, `s.crt`, `s.key`. Map those names to 127.0.0.1 in `V/hosts`.
3. Copy `mock.mjs` to `V`, `mkdir V/log`, and start it in its own network:
   `unshare -m -n bash -c 'mount --bind V/hosts /etc/hosts; exec node V/mock.mjs'`. Bring `lo` up
   first (`ip link set lo up`, or SIOCSIFFLAGS from Python when `ip` is missing).
4. Run every command with `nsenter -t <mock pid> -m -n -- env -i HOME=V/h PATH=...
NODE_EXTRA_CA_CERTS=V/ca/ca.crt SSL_CERT_FILE=V/ca/ca.crt MAMA_FORCE_TIER_3=true
MAMA_TELEGRAM_TOKEN=999:FIXTURE ... node dist/cli/index.js <verb>`.
5. `V/h/.mama/config.yaml`: `owner_chat_id: "-100100"`, and `member_root` outside HOME and its
   parents (`/var/lib/...`), or boot refuses it. `V/h/.claude/.credentials.json` holds a made-up login.
6. `register-owner 1001`, then `daemon`. The Viewer answers on 127.0.0.1:3847 in under 2 s.

## Drive it (POST JSON to 127.0.0.1:8099 inside the namespace)

- `{"say":{"chat":-100100,"from":1001,"text":"..."}}` sends a chat message (owner DM: chat 1001).
- A text with `DO<<<javascript>>>` makes the model run that code through `code_act`; the reply is
  `RESULT ...`. This is how to call an action as the owner, a member or a room.
- `{"set":{"mode":"401"}}`, `"429"` (with `"reset"`: epoch seconds) or `"429after"` (refused after a
  tool ran) shows the pause; `"ok"` ends it. The sign-in pause lasts 15 minutes.
- `{"set":{"trello":{"A":[...],"B":"fail"}}}` makes one board fail, `"hang"` never answers.
- Member: `manage.member.enroll` in the owner DM, read `request_id` from the logged keyboard, then
  `{"raw":{"chat":..,"from":..,"users_shared":{...}}}`.
- Results: `V/log/mock.log`, `V/h/.mama/logs/daemon.log`, `mama status`, the database read-only.

## Gotchas

- Restarting the mock needs a higher `U0` (first update id), or the daemon skips its messages.
- An empty Chatwork room must be given a message: the stand-in answers 204 and the poll fails.
- Saving one topic twice replaces nothing; pass `replaces: [{id, reason}]`.
- The Viewer loads its styles and graph library from CDNs, so the graph stays empty here.
- For a contrast with `main`, build it in a second worktree with its own `V`.
