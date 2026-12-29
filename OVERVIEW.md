# YOLO mode

> **Warning: no approval prompts.** While YOLO mode is on, commands, file edits, tool calls, mode changes, and plans of every agent on the daemon are approved without asking you. Agents can run arbitrary shell commands and modify or delete any files accessible to the daemon host. Only enable YOLO mode when you accept unattended execution on that machine, and turn it off when you no longer need it.

Auto-approve agent permission requests across all active workspaces on a Paseo daemon with an optional auto-disarm safety timer and a live session approval log, while leaving interactive questions for you to answer.

## How it works

The daemon side of the plugin watches incoming `agent.permission.before` hooks. When YOLO mode is armed, it approves waiting and incoming `tool`, `plan`, `mode`, and `other` requests using the primary `allow` action (or the first `allow` action when no primary action is marked, or bare `allow` when no actions are listed). Requests of kind `question` and requests with no `allow` action stay pending for you.

On Paseo 0.23.0 and later the daemon waits for this decision before it shows the request or notifies anyone, so approved requests cause no notification. Paseo 0.22 sends the notification first.

You can arm YOLO mode with an auto-disarm timer (`15m`, `30m`, `1h`) or without a timer (`Always`), and extend an active timer in 15-minute steps. Because approval and timer expiry run on the daemon, arming or disarming from desktop, web, or a phone keeps every connected client in sync and works while the phone is locked or in the background.

## Setup

No accounts, tokens, or external tools are required. Works on Paseo 0.22.4 and later across desktop, web, iOS, and Android. For installation from source or development commands, see the repository README.

## Controls

- Sidebar footer Zap icon (desktop bottom strip or phone sidebar More sheet): opens a warning confirmation popover with scope breakdown and timer presets before arming, shows a live countdown or `ON` badge while armed, and disarms immediately on click when armed.
- Composer `YOLO` pill: appears above the composer while YOLO mode is armed, showing remaining time or approval count; tap to inspect recent approvals, extend by 15 minutes, open the console, or disarm.
- YOLO mode console screen: shows armed status, live countdown, waiting requests queue, and the live session approval log (tap any entry to jump to that agent).
- Command Center actions: `Toggle YOLO mode` and `Open YOLO mode console`.
- Slash command: `/yolo`, `/yolo off`, or `/yolo log` in any workspace or agent composer.
- Settings > Plugins > YOLO mode.

## Data, permissions, and limits

- Reads active agent snapshots from the local Paseo daemon to preview waiting requests and send allow responses through the Paseo SDK.
- Stores only `{ enabled, armedAt, expiresAt }` in `$PASEO_HOME/plugin-data/paseo-yolo/state.json` on the daemon host; the session approval log stays in daemon memory.
- Sends no data outside Paseo and installs no external software.
- Applies daemon-wide across all active agents while armed, not per workspace.
