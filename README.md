# paseo-yolo

A [Paseo](https://paseo.sh) plugin that adds YOLO mode: automatic approval of agent permission requests across every active workspace on a daemon, while leaving interactive questions for you to answer.

> [!CAUTION]
> **WARNING: NO APPROVAL PROMPTS.** While YOLO mode is on, commands, file edits, tool calls, mode changes, and plans of every agent on the daemon are approved without asking you. Agents can run arbitrary shell commands and modify or delete any of your files. Only turn it on when you accept full autonomous execution on that host, and turn it off as soon as you finish.

![Confirmation popover opened from the sidebar footer Zap icon showing the warning before enabling YOLO mode](assets/screenshot-popover.png)

![YOLO mode screen with YOLO mode active, sidebar ON badge, warning box, and session counters](assets/screenshot-screen.png)

![Mobile layout of the YOLO mode confirmation screen](assets/screenshot-mobile.png)

## How it works

Approval runs inside the daemon using the `agent.permission.before` hook, so toggling YOLO mode from desktop, web, or a phone keeps every connected client in sync and continues approving requests even when your phone is locked or in the background.

- Approves `tool`, `plan`, `mode`, and `other` permission requests using the primary `allow` action (or the first `allow` action, or bare `allow` when no actions are listed).
- Leaves `question` requests and deny-only requests pending for you.
- Approves already-waiting requests across all active workspaces when enabled.
- Persists the enabled state on the daemon host in `$PASEO_HOME/plugin-data/paseo-yolo/state.json`.

See [OVERVIEW.md](OVERVIEW.md) for controls, data handling, and limits.

## Install

Requires Paseo 0.22.4 or later on the daemon and on each client.

```sh
paseo plugin install github:maci0/paseo-yolo
```

## Development

```sh
bun install
bun run typecheck
bun test
paseo plugin install "$PWD"
paseo plugin reload paseo-yolo
```

## License

MIT, see [LICENSE](LICENSE).
