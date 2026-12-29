# paseo-yolo

A [Paseo](https://paseo.sh) plugin that adds YOLO mode: automatic approval of agent permission requests across every active workspace on a daemon, with an optional auto-disarm safety timer and a live session approval log, while leaving interactive questions for you to answer.

> [!CAUTION]
> **WARNING: NO APPROVAL PROMPTS.** While YOLO mode is on, commands, file edits, tool calls, mode changes, and plans of every agent on the daemon are approved without asking you. Agents can run arbitrary shell commands and modify or delete any of your files. Only turn it on when you accept full autonomous execution on that host, and turn it off as soon as you finish.

![Confirmation popover opened from the sidebar footer Zap icon showing the warning, scope breakdown, and auto-disarm timer presets](assets/screenshot-popover.png)

![YOLO mode console with YOLO mode armed, live countdown timer, +15m extend, sidebar 30m badge, and session approval log](assets/screenshot-screen.png)

![Mobile layout of the YOLO mode console](assets/screenshot-mobile.png)

## How it works

Approval and countdown timers run inside the daemon using the `agent.permission.before` hook, so arming YOLO mode from desktop, web, or a phone keeps every connected client in sync and continues approving requests (and auto-disarming on schedule) even when your phone is locked or in the background.

- Approves `tool`, `plan`, `mode`, and `other` permission requests using the primary `allow` action (or the first `allow` action, or bare `allow` when no actions are listed).
- Leaves `question` requests and deny-only requests pending for you.
- On Paseo 0.23.0 and later, approves before the daemon shows the request, so phones get no "Agent needs permission" notification for it. Paseo 0.22 notifies before it tells plugins.
- Supports auto-disarm timers (`15m`, `30m`, `1h`, or `Always`) with a `+15m` extend action and live countdown badges in the sidebar footer and composer pill.
- Previews waiting requests before arming and streams auto-approved commands, edits, tools, and plans in the session approval log with tap-to-open agent links.
- Persists the armed state and expiry timestamp on the daemon host in `$PASEO_HOME/plugin-data/paseo-yolo/state.json`.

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
