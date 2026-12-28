# YOLO mode

> **Warning: no approval prompts.** While YOLO mode is on, commands, file edits, tool calls, mode changes, and plans of every agent on the daemon are approved without asking you. Agents can run arbitrary shell commands and modify or delete any files accessible to the daemon host. Only enable YOLO mode when you accept unattended execution on that machine, and turn it off when you no longer need it.

Auto-approve agent permission requests across all active workspaces on a Paseo daemon while leaving interactive questions for you to answer.

## How it works

The daemon side of the plugin watches incoming `agent.permission.before` hooks. When YOLO mode is turned on, it approves waiting and incoming `tool`, `plan`, `mode`, and `other` requests using the primary `allow` action (or the first `allow` action when no primary action is marked, or bare `allow` when no actions are listed). Requests of kind `question` and requests with no `allow` action stay pending for you.

Because approval runs on the daemon, toggling YOLO mode from desktop, web, or a phone keeps every connected client in sync and continues approving requests while the phone is locked or in the background.

## Setup

No accounts, tokens, or external tools are required. Works on Paseo 0.22.4 and later across desktop, web, iOS, and Android. For installation from source or development commands, see the repository README.

## Controls

- Sidebar footer Zap icon (desktop bottom strip or phone sidebar More sheet): opens a warning confirmation prompt before turning on; turns off immediately when on.
- Composer `YOLO ON` pill: appears above the composer while YOLO mode is active so you can see the status and turn it off from any agent chat on phone or desktop.
- Command Center action `Toggle YOLO mode`: turns off immediately when on, or opens the confirmation screen when off.
- Slash command `/yolo` (or `/yolo off`) in any workspace or agent composer.
- Settings > Plugins > YOLO mode.

## Data, permissions, and limits

- Reads active agent snapshots from the local Paseo daemon to find waiting permission requests and sends allow responses through the Paseo SDK.
- Stores only the boolean enabled flag in `$PASEO_HOME/plugin-data/paseo-yolo/state.json` on the daemon host.
- Sends no data outside Paseo and installs no external software.
- Applies daemon-wide across all active agents while enabled, not per workspace.
